import test from 'node:test';
import assert from 'node:assert/strict';
import {beginExistingEmailVerification as begin,completeExistingEmailVerification as complete} from '../supabase/functions/_shared/existing-student-email-review.mjs';
const requestId='12345678-1234-1234-1234-123456789abc';
const input={session:'token',requestId,code:'123456'};
function setup(overrides={}) {
 const calls=[];
 const deps={
 resolveSession:async()=>({authenticated:true,uid:'u',recentAuth:true}),
 loadStudent:async uid=>({uid,kind:'student',accountStatus:'active',approvalStatus:'approved',email:'owner@example.com',emailVerifiedByAuth:true}),
 issueProof:async x=>{calls.push(['issue',x]);return {ok:true,...x};},
 sendEmail:async x=>{calls.push(['send',x]);return {ok:true};},
 consumeProofAndMarkVerified:async x=>{calls.push(['consume',x]);return {ok:true,ownerUid:x.ownerUid,purpose:x.purpose};},
 ...overrides};return {calls,deps};
}
test('begin uses server-owned destination and purpose',async()=>{
 const {calls,deps}=setup();
 assert.equal((await begin({...input,email:'attacker@example.com',ownerUid:'other'},deps)).ok,true);
 assert.equal(calls[0][1].email,'owner@example.com');
 assert.equal(calls[0][1].ownerUid,'u');
 assert.equal(calls[0][1].purpose,'existing_student_email_v1');
});
test('completion only calls atomic owner-bound adapter',async()=>{
 const {calls,deps}=setup();
 assert.deepEqual(await complete(input,deps),{ok:true,alreadyVerified:false});
 assert.deepEqual(calls.map(x=>x[0]),['consume']);
});
for(const [name,patch] of Object.entries({
 staleSession:{resolveSession:async()=>({authenticated:true,uid:'u',recentAuth:false})},
 invalidSession:{resolveSession:async()=>({authenticated:false,uid:'u',recentAuth:true})},
 wrongProfile:{loadStudent:async()=>({uid:'other',kind:'student',accountStatus:'active',approvalStatus:'approved',email:'owner@example.com',emailVerifiedByAuth:true})},
 staff:{loadStudent:async uid=>({uid,kind:'staff',accountStatus:'active',approvalStatus:'approved',email:'owner@example.com',emailVerifiedByAuth:true})},
 suspended:{loadStudent:async uid=>({uid,kind:'student',accountStatus:'suspended',approvalStatus:'approved',email:'owner@example.com',emailVerifiedByAuth:true})},
 deleted:{loadStudent:async uid=>({uid,kind:'student',accountStatus:'active',approvalStatus:'approved',deleted:true,email:'owner@example.com',emailVerifiedByAuth:true})},
 unconfirmedDestination:{loadStudent:async uid=>({uid,kind:'student',accountStatus:'active',approvalStatus:'approved',email:'owner@example.com',emailVerifiedByAuth:false})}
})) test(name+' rejected before mutation',async()=>{const {calls,deps}=setup(patch);assert.equal((await complete(input,deps)).ok,false);assert.equal(calls.length,0);});
test('wrong purpose returned by adapter fails closed',async()=>{const {deps}=setup({consumeProofAndMarkVerified:async()=>({ok:true,ownerUid:'u',purpose:'recovery'})});assert.equal((await complete(input,deps)).ok,false);});
test('wrong owner returned by adapter fails closed',async()=>{const {deps}=setup({consumeProofAndMarkVerified:async()=>({ok:true,ownerUid:'other',purpose:'existing_student_email_v1'})});assert.equal((await complete(input,deps)).ok,false);});
test('malformed code never reaches adapter',async()=>{const {calls,deps}=setup();assert.equal((await complete({...input,code:'abc'},deps)).ok,false);assert.equal(calls.length,0);});
test('idempotent completion does not require a second code',async()=>{const {deps}=setup({consumeProofAndMarkVerified:async()=>({ok:true,ownerUid:'u',purpose:'existing_student_email_v1',alreadyVerified:true})});assert.equal((await complete(input,deps)).alreadyVerified,true);});
test('delivery failure is generic',async()=>{const {deps}=setup({sendEmail:async()=>{throw Error('private transport detail');}});assert.deepEqual(await begin(input,deps),{ok:false,code:'verification_unavailable'});});
test('invalid request ID rejected',async()=>{const {calls,deps}=setup();assert.equal((await begin({...input,requestId:'bad'},deps)).ok,false);assert.equal(calls.length,0);});

test('durably verified owner never receives another OTP',async()=>{
 const {calls,deps}=setup({loadStudent:async uid=>({uid,kind:'student',accountStatus:'active',approvalStatus:'approved',email:'owner@example.com',emailVerifiedByAuth:true,ksolEmailVerified:true})});
 assert.deepEqual(await begin(input,deps),{ok:true,alreadyVerified:true});
 assert.deepEqual(await complete(input,deps),{ok:true,alreadyVerified:true});
 assert.equal(calls.length,0);
});
test('auth confirmation alone still requires purpose-specific verification',async()=>{
 const {calls,deps}=setup();
 assert.equal((await begin(input,deps)).ok,true);
 assert.deepEqual(calls.map(x=>x[0]),['issue','send']);
});
