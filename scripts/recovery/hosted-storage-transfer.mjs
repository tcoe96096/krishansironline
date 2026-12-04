// Review-only hosted Storage restore engine. No CLI, secrets, source credentials or automatic execution.
import {createHash} from 'node:crypto';
import {validateManifest} from './verify-production-storage-archive.mjs';
import {RECOVERY_REF} from './hosted-target-preflight.mjs';

export const DEFAULT_OBJECT_BYTES=6*1024*1024;
// The actual provider limit must be independently verified; 50 MiB is only
// an absolute local safety ceiling, not a claim about the project's quota.
export function verifiedObjectLimit(value=DEFAULT_OBJECT_BYTES){
 if(!Number.isSafeInteger(value)||value<0||value>50*1024*1024)
  throw Error('Invalid verified upload limit');
 return value;
}
const MAX_BATCH_BYTES=512*1024*1024;
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');

export function planHostedStorage(manifest, evidence){
 validateManifest(manifest);
 if(evidence?.projectRef!==RECOVERY_REF || evidence?.confirmationRef!==RECOVERY_REF ||
    evidence?.privateRunner!==true || evidence?.quarantineVerified!==true ||
    evidence?.pairedArchiveVerified!==true || evidence?.zeroCostVerified!==true ||
    evidence?.ownerApproved!==true)
  throw Error('Recovery prerequisites missing');
 const {remainingStorageBytes,remainingEgressBytes}=evidence;
 const maxObjectBytes=verifiedObjectLimit(evidence.objectLimitVerified===true?evidence.maxObjectBytes:DEFAULT_OBJECT_BYTES);
 if(!Number.isSafeInteger(remainingStorageBytes)||!Number.isSafeInteger(remainingEgressBytes)||
    remainingStorageBytes<manifest.bytes||remainingEgressBytes<manifest.bytes||
    manifest.bytes>MAX_BATCH_BYTES||manifest.objects.some(o=>o.size>maxObjectBytes))
  throw Error('Recovery capacity or upload bound not verified');
 return {objects:manifest.objects.length,bytes:manifest.bytes,maxObjectBytes};
}

// The trusted private runner must supply archive and catalog adapters. Recheck
// quarantine and private bucket configuration immediately before each write.
// No overwrite, bucket creation, deletion, policy change, or session restoration.
export async function restoreHostedStorage({manifest,evidence,readArchive,inspectTarget,upload,download}){
 const plan=planHostedStorage(manifest,evidence);
 let verified=0;
 for(const object of manifest.objects){
  const state=await inspectTarget(object.bucket,object.key);
  if(state?.projectRef!==RECOVERY_REF||state?.quarantineVerified!==true||
     state?.privateBucket!==true||state?.objectAbsent!==true)
   throw Error('Destination refused; stop and review partial restore');
  const bytes=await readArchive(object.id,object.size);
  if(!Buffer.isBuffer(bytes)||bytes.length!==object.size||sha256(bytes)!==object.sha256)
   throw Error('Archive integrity mismatch; no upload');
  // Byte-only archives may lack MIME; a separately verified source catalog is
  // required for metadata-aware restoration. Never claim ownership parity here.
  await upload({bucket:object.bucket,key:object.key,bytes,upsert:false,...(object.contentType!==undefined?{contentType:object.contentType}:{})});
  const restored=await download(object.bucket,object.key,object.size);
  if(!Buffer.isBuffer(restored)||restored.length!==object.size||sha256(restored)!==object.sha256)
   throw Error('Readback failed; stop and review partial restore');
  verified++;
 }
 return {verifiedObjects:verified,verifiedBytes:plan.bytes,scope:'STORAGE_BYTES_ONLY',
  fullSupabaseRestore:'NOT_VERIFIED',releaseGate:'NO_GO'};
}
