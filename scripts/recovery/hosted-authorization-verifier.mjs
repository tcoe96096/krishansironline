// Review-only authorization verification contract. No live accounts, passwords,
// tokens, database writes, or automatic release approval.
import {RECOVERY_REF} from './hosted-target-preflight.mjs';

export const AUTH_CASES=Object.freeze([
 'synthetic_login','synthetic_refresh','synthetic_logout',
 'invalid_token_denied','expired_token_denied','revoked_session_denied',
 'student_own_allowed','student_other_denied',
 'teacher_assigned_allowed','teacher_unassigned_denied',
 'non_admin_operation_denied','admin_operation_allowed',
 'anonymous_private_storage_denied','unassigned_private_storage_denied'
]);

// The supplied probe must be independently implemented and reviewed. This
// coordinator only checks outcomes; synthetic mocks are never hosted evidence.
export async function verifyHostedAuthorization({projectRef,confirmationRef,syntheticOnly,
 externalDeliveryDisabled,quarantineVerified,probe}){
 if(projectRef!==RECOVERY_REF||confirmationRef!==RECOVERY_REF||syntheticOnly!==true||
 externalDeliveryDisabled!==true||quarantineVerified!==true||typeof probe!=='function')
  throw Error('Authorization rehearsal prerequisites missing');
 let passed=0;
 for(const name of AUTH_CASES){
  const result=await probe(name);
  // Require exact case identity and explicit result, not truthy values.
  if(result?.name!==name||result?.passed!==true||result?.projectRef!==RECOVERY_REF)
   throw Error('Authorization rehearsal case failed: '+name);
  passed++;
 }
 return {casesPassed:passed,scope:'AUTHORIZATION_PROBE_RESULTS_ONLY',
  hostedRuntime:'NOT_INDEPENDENTLY_VERIFIED',fullSupabaseRestore:'NOT_VERIFIED',releaseGate:'NO_GO'};
}
