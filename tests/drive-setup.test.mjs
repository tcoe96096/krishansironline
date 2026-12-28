import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {checkIdentity,challenge} from '../scripts/drive/connect-files.mjs';
import {accountPin} from '../supabase/functions/ksol-drive-files/drive-files.mjs';
import {canCopyDrivePart,DRIVE_PART_BYTES,driveBatchCapacity} from '../src/lib/universalStorageBudget.ts';
import {planMediaRoute} from '../src/lib/universalStoragePolicy.ts';

test('setup checks the actual Google identity before folder creation',()=>{
 const b=accountPin('backup');
 assert.throws(()=>checkIdentity({permissionId:'backup',me:true},b),/BACKUP_ACCOUNT_REJECTED/);
 assert.throws(()=>checkIdentity({permissionId:'files',me:false},b),/LOGIN_REQUIRED/);
 assert.throws(()=>checkIdentity({permissionId:'files',me:true},''),/BACKUP_PIN_REQUIRED/);
 assert.equal(checkIdentity({permissionId:'files',me:true},b),accountPin('files'));
 assert.match(challenge(randomBytes(48).toString('base64url')),/^[0-9a-zA-Z_-]{43}$/);
});
test('file routes cannot switch to the backup login',()=>{
 for(const kind of ['ppt','pdf','word','slide','cover','video','public-image','private-record']){
   const blocked=planMediaRoute({kind,bytes:5},{backupReady:true});
   assert.equal(blocked.provider,'google-drive');assert.equal(blocked.state,'blocked');
   assert.equal(planMediaRoute({kind,bytes:5},{filesAccountVerified:true,privateFolderVerified:true,budgetVerified:true}).state,'eligible');
 }
 assert.equal(planMediaRoute({kind:'backup',bytes:5},{backupReady:true}).provider,'encrypted-drive');
});
test('web panel cannot start a batch without all gates',()=>{
 const status={configured:true,enabled:true,budget:true,inventory:{remainingBytes:2}};
 assert.equal(canCopyDrivePart(status,true),true);
 assert.equal(canCopyDrivePart(status,false),false);
 for(const flag of ['configured','enabled','budget'])assert.equal(canCopyDrivePart({...status,[flag]:false},true),false);
});

test('capacity limits the selected batch to full encrypted parts, capped at eight',()=>{
 const verified={separateAccount:true,privateFolder:true,fits:true};
 const envelope=DRIVE_PART_BYTES+28;
 assert.equal(driveBatchCapacity(verified),1,'older worker only verifies one part');
 for(const [usableBytes,expected] of [[envelope-1,0],[envelope,1],[8*envelope-1,7],[8*envelope,8],[100*envelope,8]]) {
   assert.equal(driveBatchCapacity({...verified,usableBytes}),expected);
 }
 for(const usableBytes of [null,'50000000',NaN,Infinity,-1,Number.MAX_SAFE_INTEGER+1])
   assert.equal(driveBatchCapacity({...verified,usableBytes}),0);
 for(const flag of Object.keys(verified))
   assert.equal(driveBatchCapacity({...verified,[flag]:false,usableBytes:9*envelope}),0);
 assert.equal(driveBatchCapacity(null),0);
});
