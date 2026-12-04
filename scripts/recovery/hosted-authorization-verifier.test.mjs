import test from 'node:test';
import assert from 'node:assert/strict';
import {RECOVERY_REF} from './hosted-target-preflight.mjs';
import {AUTH_CASES,verifyHostedAuthorization} from './hosted-authorization-verifier.mjs';
const fixture=()=>({projectRef:RECOVERY_REF,confirmationRef:RECOVERY_REF,syntheticOnly:true,externalDeliveryDisabled:true,quarantineVerified:true,probe:async name=>({name,passed:true,projectRef:RECOVERY_REF})});
test('all authorization cases must pass without granting release',async()=>{
 const seen=[];const f=fixture();f.probe=async name=>{seen.push(name);return {name,passed:true,projectRef:RECOVERY_REF}};
 const r=await verifyHostedAuthorization(f);
 assert.deepEqual(seen,AUTH_CASES);assert.equal(r.casesPassed,AUTH_CASES.length);
 assert.equal(r.hostedRuntime,'NOT_INDEPENDENTLY_VERIFIED');assert.equal(r.releaseGate,'NO_GO');
});
test('foreign destination and unsafe test conditions rejected before probes',async()=>{
 for(const field of ['projectRef','confirmationRef','syntheticOnly','externalDeliveryDisabled','quarantineVerified']){
  let calls=0;const f=fixture();f[field]=false;f.probe=async()=>{calls++};
  await assert.rejects(verifyHostedAuthorization(f));assert.equal(calls,0);
 }
});
test('failed, mislabelled, nonboolean or wrong-project probe results reject',async()=>{
 for(const patch of [{passed:false},{passed:'true'},{name:'other'},{projectRef:'other'}]){
  const f=fixture();f.probe=async name=>({name,passed:true,projectRef:RECOVERY_REF,...patch});
  await assert.rejects(verifyHostedAuthorization(f));
 }
});
test('a late authorization failure never returns partial success',async()=>{
 const f=fixture();let calls=0;f.probe=async name=>({name,passed:++calls!==AUTH_CASES.length,projectRef:RECOVERY_REF});
 await assert.rejects(verifyHostedAuthorization(f));assert.equal(calls,AUTH_CASES.length);
});
