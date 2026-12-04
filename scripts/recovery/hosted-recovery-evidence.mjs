// Review-only final evidence gate. A green synthetic CI is not hosted recovery.
// No automatic release, writes, external calls or credential handling.
import {RECOVERY_REF} from './hosted-target-preflight.mjs';
export const REQUIRED_HOSTED_EVIDENCE=Object.freeze([
 'pairedArchiveDigest','privateRunner','zeroCostCapacity','managedSchemaCompatibility',
 'applicationDatabaseRestored','authRuntimeRestored','storageBytesRestored',
 'storageOwnershipMetadata','effectiveGrantsRls','outboundDeliveryDisabled'
]);
export function assessHostedRecoveryEvidence(report){
 if(report?.projectRef!==RECOVERY_REF||report?.confirmationRef!==RECOVERY_REF)
  throw Error('Recovery target mismatch');
 const evidence=report.evidence;
 if(!evidence||typeof evidence!=='object'||Array.isArray(evidence))throw Error('Evidence required');
 const missing=REQUIRED_HOSTED_EVIDENCE.filter(name=>{
  const e=evidence[name];
  return e?.status!=='VERIFIED'||e?.scope!=='HOSTED_RECOVERY'||
   e?.projectRef!==RECOVERY_REF||typeof e?.runId!=='string'||!/^\d+$/.test(e.runId);
 });
 // This checks report structure only, never authenticates the referenced run.
 return {missing,reportComplete:missing.length===0,scope:'EVIDENCE_STRUCTURE_ONLY',
   fullSupabaseRestore:'NOT_INDEPENDENTLY_VERIFIED',releaseGate:'NO_GO'};
}
