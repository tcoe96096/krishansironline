import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {PROJECT_REFS} from './cloud-stream-backup.mjs';
import {RECOVERY_REF} from './hosted-target-preflight.mjs';
import {planHostedStorage,restoreHostedStorage} from './hosted-storage-transfer.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const bytes=Buffer.from('synthetic recovery fixture');
const obj={bucket:'fixture',key:'test.txt',size:bytes.length,sha256:hash(bytes),id:hash(JSON.stringify(['fixture','test.txt']))};
const manifest={version:1,project:PROJECT_REFS.production,scope:'STORAGE_OBJECT_BYTES_ONLY',buckets:['fixture'],objects:[obj],bytes:bytes.length};
const evidence={projectRef:RECOVERY_REF,confirmationRef:RECOVERY_REF,privateRunner:true,quarantineVerified:true,pairedArchiveVerified:true,zeroCostVerified:true,ownerApproved:true,remainingStorageBytes:1024,remainingEgressBytes:1024};
function fixture(overrides={}){
 let writes=0;
 const args={manifest,evidence,readArchive:async()=>bytes,
 inspectTarget:async()=>({projectRef:RECOVERY_REF,quarantineVerified:true,privateBucket:true,objectAbsent:true}),
 upload:async o=>{assert.equal(o.upsert,false);writes++},
 download:async()=>bytes,...overrides};
 return {args,writes:()=>writes};
}
test('verified synthetic bytes restore with no release approval',async()=>{
 const f=fixture();const result=await restoreHostedStorage(f.args);
 assert.equal(f.writes(),1);assert.equal(result.verifiedObjects,1);
 assert.equal(result.releaseGate,'NO_GO');assert.equal(result.fullSupabaseRestore,'NOT_VERIFIED');
});
test('all evidence gates reject missing or wrong values',()=>{
 for(const key of ['privateRunner','quarantineVerified','pairedArchiveVerified','zeroCostVerified','ownerApproved'])
  assert.throws(()=>planHostedStorage(manifest,{...evidence,[key]:false}));
 for(const key of ['projectRef','confirmationRef'])
  assert.throws(()=>planHostedStorage(manifest,{...evidence,[key]:PROJECT_REFS.production}));
});
test('unknown or insufficient capacity rejects',()=>{
 for(const key of ['remainingStorageBytes','remainingEgressBytes'])
  for(const value of [undefined,0,-1,NaN])assert.throws(()=>planHostedStorage(manifest,{...evidence,[key]:value}));
});
test('public bucket, existing object and missing quarantine reject before upload',async()=>{
 for(const key of ['privateBucket','objectAbsent','quarantineVerified']){
  const f=fixture({inspectTarget:async()=>({projectRef:RECOVERY_REF,privateBucket:true,objectAbsent:true,quarantineVerified:true,[key]:false})});
  await assert.rejects(restoreHostedStorage(f.args));assert.equal(f.writes(),0);
 }
});
test('wrong source bytes never uploaded',async()=>{
 const f=fixture({readArchive:async()=>Buffer.alloc(bytes.length)});
 await assert.rejects(restoreHostedStorage(f.args));assert.equal(f.writes(),0);
});
test('wrong readback stops and cannot report verified',async()=>{
 const f=fixture({download:async()=>Buffer.alloc(bytes.length)});
 await assert.rejects(restoreHostedStorage(f.args));assert.equal(f.writes(),1);
});
