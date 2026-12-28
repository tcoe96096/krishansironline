import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {accountPin} from '../supabase/functions/ksol-drive-files/drive-files.mjs';
import {readConnection,verifyFiles} from '../scripts/drive/verify-files.mjs';

const flag='--write-one-private-sample';
function fixture(t){
  const config={clientId:'test',clientSecret:'test',refreshToken:'test',folderId:'folder',
    standardTierConfirmed:true,filesPin:accountPin('files'),backupPin:accountPin('backup'),
    key:randomBytes(32).toString('base64')};
  const state={login:'files',writes:0,loads:0,body:null,corrupt:false};
  state.load=async()=>{state.loads++;return JSON.stringify(config)};
  t.mock.method(globalThis,'fetch',async (input,init)=>{
    const url=new URL(input);
    if(url.href==='https://oauth2.googleapis.com/token')return Response.json({access_token:'test'});
    assert.equal(url.origin,'https://www.googleapis.com');
    const meta={ownedByMe:true,trashed:false,shared:false};
    if(url.pathname.endsWith('/about'))return Response.json({user:{me:true,permissionId:state.login},
      storageQuota:{limit:String(2**31),usage:'0'}});
    if(url.pathname.endsWith('/folder'))return Response.json({...meta,id:'folder',
      mimeType:'application/vnd.google-apps.folder',capabilities:{canAddChildren:true}});
    if(init.method==='POST'){
      state.writes++;
      const item=JSON.parse(init.body);
      assert.deepEqual(item.parents,['folder']);
      assert.match(item.name,/^[0-9a-f-]{36}-1\.bin$/);
      return new Response(null,{headers:{location:url.href+'&upload_id=mock'}});
    }
    if(init.method==='PUT'){state.body=Buffer.from(init.body);return Response.json({id:'sample'});}
    assert.ok(url.pathname.endsWith('/sample'));
    if(url.searchParams.get('alt')==='media'){
      const buf=Buffer.from(state.body);
      if(state.corrupt)buf[0]^=1;
      return new Response(buf);
    }
    return Response.json({...meta,id:'sample',mimeType:'application/octet-stream',parents:['folder'],size:String(state.body.length)});
  });
  return state;
}
test('read only the single dedicated connection setting',()=>{
  assert.equal(readConnection('KSOL_FILES_DRIVE_JSON={}\r\n'),'{}');
  for(const value of ['OTHER={}','','KSOL_FILES_DRIVE_JSON={}\nOTHER={}'])
    assert.throws(()=>readConnection(value),/INVALID_SETTINGS/);
});
test('default check is read only, and arbitrary flags cannot write',async t=>{
  const s=fixture(t);
  assert.deepEqual(await verifyFiles(s.load),{usableBytes:2**30,sampleVerified:false});
  await assert.rejects(verifyFiles(s.load,'--other'),/UNEXPECTED_ARGUMENT/);
  assert.equal(s.writes,0);
});
test('an explicit pilot encrypts one synthetic sample and restores it with reloaded settings',async t=>{
  const s=fixture(t);
  assert.equal((await verifyFiles(s.load,flag)).sampleVerified,true);
  assert.equal(s.writes,1);
  assert.equal(s.body.length,1024+28);
  assert.equal(s.loads,2);
});
test('pilot cannot write to a backup account or silently retry a corrupt upload',async t=>{
  const s=fixture(t);
  s.login='backup';
  await assert.rejects(verifyFiles(s.load,flag),/WRONG_GOOGLE_ACCOUNT/);
  assert.equal(s.writes,0);
  s.login='files';s.corrupt=true;
  await assert.rejects(verifyFiles(s.load,flag),/VERIFY_FAILED/);
  assert.equal(s.writes,1);
});
