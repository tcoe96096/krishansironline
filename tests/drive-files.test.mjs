import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { accountPin, createFileStore } from '../supabase/functions/ksol-drive-files/drive-files.mjs';

const pdf = Buffer.from('%PDF synthetic no student data');
const ref = {objectId:'testDoc',version:1};
function fake(t,changes = {}) {
  const s = {login:'files1',quota:{limit:'4000000000',usage:'10000'},shared:false,
    readOnly:false, corrupt:false, wrongParent:false, uploaded:null, calls:[], ...changes};
  const config = {filesPin: accountPin('files1'),backupPin: accountPin('backup1'),
    filesToken:async()=> 'mock-files-only', folderId:'folder',key:randomBytes(32),standardTierConfirmed:true,
    authorize:async user => user==='owner',writesEnabled:true,...s.config};
  const ok = x => Response.json(x);
  t.mock.method(globalThis,'fetch',async (raw, opts) => {
    const url = new URL(raw);
    const method = opts.method || 'GET';
    s.calls.push(method+' '+url.pathname);
    assert.equal(url.origin,'https://www.googleapis.com');
    assert.equal(opts.headers.Authorization,'Bearer mock-files-only');
    assert.equal(opts.redirect,'error');
    if (url.pathname.endsWith('/about')) return ok({user:{me:true,permissionId:s.login}, storageQuota:s.quota});
    const common = {shared:false,trashed:false,ownedByMe:true};
    if (url.pathname.endsWith('/folder')) return ok({...common, id:'folder',
      shared:s.shared, mimeType:'application/vnd.google-apps.folder',capabilities:{canAddChildren:!s.readOnly}});
    if (method === 'POST') {
      const meta = JSON.parse(opts.body);
      assert.equal(meta.parents[0], 'folder');
      assert.equal(meta.name,"testDoc-1.bin");
      return new Response(null,{headers:{location:s.location ||
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=test'}});
    }
    if (method === 'PUT') { s.uploaded = Buffer.from(opts.body); return ok({id:'blob1'}); }
    if (url.pathname.endsWith('/blob1')) {
      if (url.searchParams.get('alt') === 'media') {
        const copy = Buffer.from(s.uploaded);
        if (s.corrupt) copy[15]^=1;
        return new Response(copy);
      }
      return ok({...common,id:'blob1',parents:[s.wrongParent?'moved':'folder'],
        shared:s.fileShared === true, size:String(s.uploaded.length),mimeType:'application/octet-stream'});
    }
    throw new Error('No other API expected');
  });
  s.store = createFileStore(config);
  s.opts = config;
  return s;
}

test('account pins must be present and distinct',t=>{
  const s=fake(t);
  for(const backupPin of [undefined, '',s.opts.filesPin]){
    assert.throws(()=>createFileStore({...s.opts,backupPin}),/TWO_DISTINCT/);
  }
  assert.equal(s.calls.length,0);
});
for (const [name,settings,code] of [
  ['backup login',{login:'backup1'},/WRONG_GOOGLE_ACCOUNT/],
  ['unexpected third account',{login:'wrong'},/WRONG_GOOGLE_ACCOUNT/],
  ['unidentifiable account',{login:undefined},/ACCOUNT_ID_REQUIRED/],
  ['shared folder',{shared:true},/PRIVATE_ITEM_REQUIRED/],
  ['read-only folder',{readOnly:true},/FOLDER_READ_ONLY/],
  ['no available space',{quota:{limit:'1000',usage:'1000'}},/LOW_DRIVE_SPACE/],
  ['missing quota',{quota:{}},/QUOTA_UNKNOWN/],
  ['no dedicated token',{config:{filesToken:async()=>''}},/FILES_LOGIN_REQUIRED/],
  ['writes off',{config:{writesEnabled:undefined}},/WRITES_DISABLED/]
]){
  test(name+' blocks upload before creation',async t=>{
    const s=fake(t,settings);
    await assert.rejects(s.store.put('owner',ref,pdf),code);
    assert.ok(s.calls.every(c=>c.startsWith('GET ')));
    assert.equal(s.uploaded,null);
  });
}
test('preflight is read-only and covers the largest current file',async t=>{
  const s=fake(t,{config:{writesEnabled:false}});
  assert.equal((await s.store.preflight(52248159)).fits,true);
  assert.ok(s.calls.every(c=>c.startsWith('GET ')));
});
test('only the files provider receives encrypted content and readback restores exactly',async t=>{
  const s=fake(t);
  const receipt=await s.store.put('owner',ref,pdf);
  assert.equal(s.uploaded.includes(pdf),false);
  assert.deepEqual(await s.store.get('owner',ref,receipt),pdf);
  await assert.rejects(s.store.get('owner',{...ref,version:2},receipt),/DECRYPTION_FAILED/);
  s.login='backup1';
  await assert.rejects(s.store.get('owner',ref,receipt),/WRONG_GOOGLE_ACCOUNT/);
});
test('access check precedes any operation',async t=>{
  const s=fake(t);
  await assert.rejects(s.store.put('other',ref,pdf),/ACCESS_DENIED/);
  await assert.rejects(s.store.get('other',ref,{}),/ACCESS_DENIED/);
  assert.equal(s.calls.length,0);
});
test('untrusted upload endpoint cannot receive the token or data',async t=>{
  const s=fake(t,{location:'https://example.invalid/upload/drive/v3/files?upload_id=1'});
  await assert.rejects(s.store.put('owner',ref,pdf),/INVALID_SESSION/);
  assert.equal(s.uploaded,null);
});
test('readback must match exactly before returning a receipt',async t=>{
  const s=fake(t,{corrupt:true});
  await assert.rejects(s.store.put('owner',ref,pdf),/VERIFY_FAILED/);
});
test('sharing, moving and tampering all block delivery',async t=>{
  const s=fake(t);
  const receipt=await s.store.put('owner',ref,pdf);
  s.wrongParent=true;
  await assert.rejects(s.store.get('owner',ref,receipt),/OBJECT_MISMATCH/);
  s.wrongParent=false;
  s.fileShared=true;
  await assert.rejects(s.store.get('owner',ref,receipt),/PRIVATE_ITEM_REQUIRED/);
  s.fileShared=false;
  s.corrupt=true;
  await assert.rejects(s.store.get('owner',ref,receipt),/DECRYPTION_FAILED/);
});

test('account preflight deducts the reserve and includes the encrypted envelope',async t=>{
  const reserve=1024**3, size=4*1024*1024, bytes=size+28;
  const s=fake(t,{quota:{limit:String(reserve+bytes+200),usage:'200'}});
  assert.deepEqual(await s.store.preflight(size),{
    separateAccount:true,privateFolder:true,fits:true,writesEnabled:true,usableBytes:bytes
  });
  s.quota.usage='201';
  await assert.rejects(s.store.preflight(size),/LOW_DRIVE_SPACE/);
  assert.ok(s.calls.every(c=>c.startsWith('GET ')));
});
