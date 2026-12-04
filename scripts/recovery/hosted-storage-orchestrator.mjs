// Review-only composition of hosted recovery adapters. No entry point, no automatic
// approval and no CLI. The caller must independently establish the evidence and
// supply the exact manifest from its paired DB/Storage reconciliation.
import {planHostedStorage,restoreHostedStorage} from './hosted-storage-transfer.mjs';
import {createHostedArchiveReader} from './hosted-archive-reader.mjs';
import {createHostedCatalogInspector} from './hosted-catalog-inspector.mjs';
import {createHostedStorageApi} from './hosted-storage-api.mjs';
import {RECOVERY_REF,recoveryTarget} from './hosted-target-preflight.mjs';

export async function runHostedStorageRecovery({
 manifest,archiveRun,evidence,env,secretKey,executeArchive,executeCatalog,request
}){
 // The review package does not create buckets, infer capacity, or authorize itself.
 if(!env||!recoveryTarget(env)||evidence?.projectRef!==RECOVERY_REF||
    evidence?.confirmationRef!==RECOVERY_REF)throw Error('Recovery target not confirmed');
 const plan=planHostedStorage(manifest,evidence);
 // The archived manifest is pinned again before any object upload. Snapshot the
 // inputs to avoid caller mutation changing the verified manifest mid-transfer.
 const pinned=structuredClone(manifest);
 const approved=Object.freeze({...evidence});
 const inspectTarget=createHostedCatalogInspector({env,execute:executeCatalog});
 const api=createHostedStorageApi({projectRef:RECOVERY_REF,confirmationRef:RECOVERY_REF,
   secretKey,inspectTarget,request,maxObjectBytes:plan.maxObjectBytes});
 const readArchive=createHostedArchiveReader({archiveRun,manifest:pinned,env,execute:executeArchive,maxObjectBytes:plan.maxObjectBytes});
 // Fail before the first upload if any required destination object/bucket is
 // already inconsistent. The engine and API repeat this check per object.
 for(const object of pinned.objects){
  const state=await inspectTarget(object.bucket,object.key);
  if(state.quarantineVerified!==true||state.privateBucket!==true||state.objectAbsent!==true)
   throw Error('Recovery destination not ready; no transfer started');
 }
 const result=await restoreHostedStorage({manifest:pinned,evidence:approved,readArchive,
   inspectTarget,upload:api.upload,download:api.download});
 if(result.verifiedObjects!==plan.objects||result.verifiedBytes!==plan.bytes)
   throw Error('Recovery totals mismatch');
 return {...result,authRecovery:'NOT_VERIFIED',databaseRecovery:'NOT_VERIFIED',
  storageOwnershipAndMetadata:'NOT_VERIFIED'};
}
