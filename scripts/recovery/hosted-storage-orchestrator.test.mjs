import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {PROJECT_REFS} from './cloud-stream-backup.mjs';
import {RECOVERY_REF} from './hosted-target-preflight.mjs';
import {runHostedStorageRecovery} from './hosted-storage-orchestrator.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const bytes=Buffer.from('synthetic integration fixture');
const obj={bucket:'fixture',key:'a.txt',size:bytes.length,sha256:hash(bytes),id:hash(JSON.stringify(['fixture','a.txt']))};
const manifest={version:1,project:PROJECT_REFS.production,scope:'STORAGE_OBJECT_BYTES_ONLY',buckets:['fixture'],objects:[obj],bytes:bytes.length};
const archiveRun='2026-12-01T00-00-00-000Z-12345678-1234-1234-1234-123456789abc/';
function fixture(){
 let absent=true,writes=0,quarantine=true;const calls=[];
 const args={manifest,archiveRun,
 evidence:{projectRef:RECOVERY_REF,confirmationRef:RECOVERY_REF,privateRunner:true,quarantineVerified:true,pairedArchiveVerified:true,zeroCostVerified:true,ownerApproved:true,remainingStorageBytes:1024,remainingEgressBytes:1024},
 env:{PATH:'/bin',KSOL_RESTORE_TARGET_PROJECT_REF:RECOVERY_REF,KSOL_RESTORE_CONFIRM_PROJECT_REF:RECOVERY_REF,KSOL_RESTORE_TARGET_HOST:'db.'+RECOVERY_REF+'.supabase.co',KSOL_RESTORE_TARGET_USER:'postgres',KSOL_RESTORE_TARGET_DB:'postgres',KSOL_RESTORE_TARGET_PORT:'5432',KSOL_RECOVERY_DB_PASSWORD:'synthetic',KSOL_RECOVERY_CA_FILE:'/fixture/ca',RCLONE_CONFIG:'/fixture/crypt'},
 secretKey:'sb_secret_synthetic_fixture_only',
 executeArchive:(cmd,argv,opts)=>{assert.equal(opts.env.KSOL_RECOVERY_DB_PASSWORD,undefined);return {status:0,stdout:Buffer.from(argv[0]==='config'?'[ksolcrypt]\ntype = crypt\nremote = drive:private\n':argv[0]==='lsf'?archiveRun+'\n':argv[1].endsWith('manifest.json')?JSON.stringify(manifest):bytes)}},
 executeCatalog:(cmd,argv,opts)=>{assert.equal(opts.env.RCLONE_CONFIG,undefined);return {status:0,stdout:JSON.stringify({quarantineVerified:quarantine,privateBucket:true,objectAbsent:absent})}},
 request:async(url,opts)=>{calls.push(url);if(opts.method==='POST'){writes++;absent=false;return new Response(null,{status:200})}return new Response(bytes);}
 };
 return {args,writes:()=>writes,disableQuarantine:()=>quarantine=false,calls};
}
test('all hosted adapters compose against synthetic fixtures only',async()=>{
 const f=fixture();const result=await runHostedStorageRecovery(f.args);
 assert.equal(result.verifiedObjects,1);assert.equal(result.verifiedBytes,bytes.length);
 assert.equal(result.databaseRecovery,'NOT_VERIFIED');assert.equal(result.authRecovery,'NOT_VERIFIED');
 assert.equal(result.releaseGate,'NO_GO');assert.equal(f.writes(),1);assert.equal(f.calls.length,2);
});
test('missing quarantine blocks all network operations',async()=>{
 const f=fixture();f.disableQuarantine();await assert.rejects(runHostedStorageRecovery(f.args));assert.equal(f.calls.length,0);
});
test('unconfirmed archive or capacity blocks execution before transfer',async()=>{
 for(const field of ['pairedArchiveVerified','zeroCostVerified','ownerApproved']){
  const f=fixture();f.args.evidence[field]=false;await assert.rejects(runHostedStorageRecovery(f.args));assert.equal(f.calls.length,0);
 }
});
