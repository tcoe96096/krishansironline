import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {PROJECT_REFS} from './cloud-stream-backup.mjs';
import {stageHostedDatabaseArchive} from './hosted-database-archive.mjs';
const archive='ksol-production-2026-12-04T00-00-00-000Z-123.dump';
const markerName=archive+'.verified.json';
const digest=b=>createHash('sha256').update(b).digest('hex');
function fixture({corrupt=false,changed=false,wrongSource=false,failList=false}={}){
 const raw=Buffer.from('PGDMPsynthetic fixture');
 const expectedDigest=digest(raw);
 const marker={version:1,source:wrongSource?'preview':'production',ref:PROJECT_REFS.production,archive,scope:'READABLE_ARCHIVE_ONLY',sha256:expectedDigest,bytes:raw.length};
 let reads=0,staged=null,calls=[];
 const execute=(cmd,argv,opts)=>{
  calls.push(cmd);
  assert.equal(opts.env.PGPASSWORD,undefined);
  assert.equal(opts.env.KSOL_RECOVERY_DB_PASSWORD,undefined);
  if(cmd==='pg_restore'){
   assert.deepEqual(argv,['--list']);
   assert.deepEqual(Object.keys(opts.env),['PATH']);
   assert.equal(opts.input,staged);
   return {status:failList?1:0,stdout:Buffer.from('1; 0 1 TABLE DATA public tests postgres\n')};
  }
  assert.equal(cmd,'rclone');
  if(argv[0]==='config')return {status:0,stdout:Buffer.from('[ksolcrypt]\ntype = crypt\nremote = drive:private\n')};
  assert.equal(argv[0],'cat');
  if(argv[1].endsWith('.verified.json')){
   reads++;
   return {status:0,stdout:Buffer.from(JSON.stringify(marker)+(changed&&reads>1?' ':''))};
  }
  assert.equal(argv[1],'ksolcrypt:production/'+archive);
  staged=Buffer.from(raw);
  if(corrupt)staged[6]^=1;
  return {status:0,stdout:staged};
 };
 return {args:{markerName,expectedDigest,env:{PATH:'/bin',RCLONE_CONFIG:'/private/config',PGPASSWORD:'fixture',KSOL_RECOVERY_DB_PASSWORD:'fixture'},execute},calls,staged:()=>staged};
}
test('verified archive inventory is read-only and wipes decrypted bytes',()=>{
 const f=fixture();const r=stageHostedDatabaseArchive(f.args);
 assert.equal(r.publicTableDataCount,1);assert.equal(r.releaseGate,'NO_GO');
 assert.equal(r.databaseRecovery,'NOT_VERIFIED');assert.equal(r.scope,'VERIFIED_ARCHIVE_INVENTORY_ONLY');
 assert.ok(f.staged().every(b=>b===0));
});
test('corrupt bytes, changed marker and failed archive list fail closed and wipe bytes',()=>{
 for(const options of [{corrupt:true},{changed:true},{failList:true}]){
  const f=fixture(options);assert.throws(()=>stageHostedDatabaseArchive(f.args));
  assert.ok(f.staged().every(b=>b===0));
 }
});
test('wrong source, implicit latest and missing config cannot stage an archive',()=>{
 const f=fixture({wrongSource:true});assert.throws(()=>stageHostedDatabaseArchive(f.args));assert.equal(f.staged(),null);
 for(const override of [{markerName:'AUTO_LATEST'},{env:{PATH:'/bin'}},{expectedDigest:'invalid'}]){
  const g=fixture();assert.throws(()=>stageHostedDatabaseArchive({...g.args,...override}));assert.equal(g.calls.length,0);
 }
});

test('storage metadata pairing requires explicit scope and retains NO_GO',()=>{
 const consume=()=>({scope:'VERIFIED_STORAGE_PAIR_ONLY',releaseGate:'NO_GO'});
 const a=fixture();assert.throws(()=>stageHostedDatabaseArchive({...a.args,consume}));
 assert.ok(a.staged().every(b=>b===0));
 const b=fixture();assert.deepEqual(stageHostedDatabaseArchive({...b.args,consume,consumeScope:'VERIFIED_STORAGE_PAIR_ONLY'}),consume());
 assert.ok(b.staged().every(b=>b===0));
 const c=fixture();assert.throws(()=>stageHostedDatabaseArchive({...c.args,consume:()=>({scope:'VERIFIED_STORAGE_PAIR_ONLY',releaseGate:'GO'}),consumeScope:'VERIFIED_STORAGE_PAIR_ONLY'}));
 assert.ok(c.staged().every(b=>b===0));
});
