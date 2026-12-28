import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {checkIdentity,challenge} from '../scripts/drive/connect-files.mjs';
import {accountPin} from '../supabase/functions/ksol-drive-files/drive-files.mjs';
import {canCopyDrivePart,DRIVE_PART_BYTES,driveBatchCapacity} from '../src/lib/universalStorageBudget.ts';
import {assessManualEgress} from '../src/lib/manualEgressReading.ts';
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
 assert.equal(canCopyDrivePart(status,true,'review'),true);
 assert.equal(canCopyDrivePart(status,false,'review'),false);
 for(const flag of ['configured','enabled','budget'])assert.equal(canCopyDrivePart({...status,[flag]:false},true,'review'),false);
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

test('an otherwise enabled Drive copy pauses on overage, expired or missing readings',()=>{
  const now=Date.parse('2026-12-29T03:00:00Z');
  const status={configured:true,enabled:true,budget:true,inventory:{remainingBytes:4194304}};
  const reading={cycleStart:'2026-12-04',cycleEnd:'2027-01-04',observedAt:'2026-12-29T02:50:00Z',uncached:'9.976',cached:'3.239'};
  const ready=(patch={})=>canCopyDrivePart(status,true,assessManualEgress({...reading,...patch},now).status);
  assert.equal(ready(),false);
  assert.equal(ready({uncached:'2',cached:'4.1'}),false);
  assert.equal(ready({uncached:'2',observedAt:''}),false);
  assert.equal(ready({uncached:'2',observedAt:'2026-12-28T02:00:00Z'}),false);
  assert.equal(ready({uncached:'2'}),true);
});
