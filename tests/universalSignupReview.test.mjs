import test from 'node:test';
import assert from 'node:assert/strict';
import { completeUniversalSignup } from '../supabase/functions/_shared/universal-signup-review.mjs';
const policy={enabledCategories:['general'],allowedExams:[],schoolClasses:[]};
const input={email:'learner@example.com',password:'Password123',code:'123456',profile:{
 schema_version:2,learner_type:'general',full_name:'Learner',mobile_number:'+919876543210',
 contact_kind:'adult_self',guardian_authorized:false,terms_accepted:true,
 state:'Haryana',district:'Fatehabad',area_type:'town',locality_name:'Fatehabad'
}};
function setup(overrides={}) {
 const calls=[];
 const deps={
 loadPolicy:async()=>policy,
 consumeSignupProof:async x=>{calls.push('proof');return {verified:true,purpose:x.purpose,email:x.email,proofId:'proof-1'};},
 createAccount:async x=>{calls.push('account');return {id:'student-1',email:x.email};},
 finalizeProfile:async x=>{calls.push('profile');return {ok:true,studentId:x.studentId,approved:true};},
 ...overrides};
 return {calls,deps};
}
test('valid signup reaches finalizer in order',async()=>{
 const {calls,deps}=setup();
 assert.deepEqual(await completeUniversalSignup(input,deps),{ok:true,approved:true});
 assert.deepEqual(calls,['proof','account','profile']);
});
test('invalid profile never consumes OTP',async()=>{
 const {calls,deps}=setup();
 const result=await completeUniversalSignup({...input,profile:{...input.profile,terms_accepted:false}},deps);
 assert.equal(result.code,'invalid_profile');assert.deepEqual(calls,[]);
});
test('recovery proof cannot authorize signup',async()=>{
 const {calls,deps}=setup({consumeSignupProof:async()=>{calls.push('proof');return {verified:true,purpose:'recovery',email:input.email,proofId:'proof-1'};}});
 assert.equal((await completeUniversalSignup(input,deps)).ok,false);assert.deepEqual(calls,['proof']);
});
test('wrong email proof cannot authorize signup',async()=>{
 const {calls,deps}=setup({consumeSignupProof:async()=>{calls.push('proof');return {verified:true,purpose:'universal_signup_v2',email:'other@example.com',proofId:'proof-1'};}});
 assert.equal((await completeUniversalSignup(input,deps)).ok,false);assert.deepEqual(calls,['proof']);
});
test('unverified proof stops before account creation',async()=>{
 const {calls,deps}=setup({consumeSignupProof:async()=>{calls.push('proof');return {verified:false};}});
 assert.equal((await completeUniversalSignup(input,deps)).ok,false);assert.deepEqual(calls,['proof']);
});
test('account mismatch stops before profile finalization',async()=>{
 const {calls,deps}=setup({createAccount:async()=>{calls.push('account');return {id:'student-1',email:'other@example.com'};}});
 assert.equal((await completeUniversalSignup(input,deps)).ok,false);assert.deepEqual(calls,['proof','account']);
});
test('finalizer cannot return a different UID',async()=>{
 const {calls,deps}=setup({finalizeProfile:async()=>{calls.push('profile');return {ok:true,studentId:'other',approved:true};}});
 assert.equal((await completeUniversalSignup(input,deps)).ok,false);assert.deepEqual(calls,['proof','account','profile']);
});
test('finalizer failure does not report approval or delete account',async()=>{
 const {calls,deps}=setup({finalizeProfile:async()=>{calls.push('profile');throw Error('temporary');}});
 assert.deepEqual(await completeUniversalSignup(input,deps),{ok:false,code:'signup_unavailable'});
 assert.deepEqual(calls,['proof','account','profile']);
});
test('weak password stops before proof',async()=>{
 const {calls,deps}=setup();
 assert.equal((await completeUniversalSignup({...input,password:'weak'},deps)).ok,false);assert.deepEqual(calls,[]);
});
test('policy failure stops before proof',async()=>{
 const {calls,deps}=setup({loadPolicy:async()=>{throw Error('unavailable');}});
 assert.equal((await completeUniversalSignup(input,deps)).ok,false);assert.deepEqual(calls,[]);
});
