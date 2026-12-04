// Review-only hosted database archive planning. Does not execute SQL or restore.
import {PROJECT_REFS} from './cloud-stream-backup.mjs';
import {RECOVERY_REF,managedCatalogMatches,cleanCatalog,quarantineVerified} from './hosted-target-preflight.mjs';
const markerPattern=/^ksol-production-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-\d+\.dump\.verified\.json$/;
export function planHostedDatabase({markerName,marker,evidence,catalog}){
 if(typeof markerName!=='string'||!markerPattern.test(markerName)||
 marker?.version!==1||marker?.source!=='production'||marker?.ref!==PROJECT_REFS.production||
 marker?.archive!==markerName.slice(0,-'.verified.json'.length)||
 marker?.scope!=='READABLE_ARCHIVE_ONLY'||!Number.isSafeInteger(marker.bytes)||
 marker.bytes<=5||!/^[a-f0-9]{64}$/.test(marker.sha256||''))throw Error('Explicit verified production archive required');
 if(evidence?.projectRef!==RECOVERY_REF||evidence?.confirmationRef!==RECOVERY_REF||
 evidence?.privateRunner!==true||evidence?.ownerApproved!==true||evidence?.zeroCostVerified!==true||
 evidence?.archiveDigestVerified!==true||evidence?.pairedArchiveVerified!==true)throw Error('Database recovery evidence missing');
 if(!cleanCatalog(catalog)||!managedCatalogMatches(catalog)||!quarantineVerified(catalog))
 throw Error('Recovery catalog baseline rejected');
 // Compressed archive size does not establish restored database capacity.
 if(!Number.isSafeInteger(evidence.estimatedRestoredBytes)||evidence.estimatedRestoredBytes<=0||
 !Number.isSafeInteger(evidence.remainingDatabaseBytes)||evidence.remainingDatabaseBytes<evidence.estimatedRestoredBytes)
 throw Error('Restored database capacity not verified');
 return {archiveBytes:marker.bytes,scope:'DATABASE_PLAN_ONLY',managedSchemas:'PRESERVE',
 applicationSchemaRestore:'REVIEW_REQUIRED',authRecovery:'NOT_VERIFIED',
 databaseRecovery:'NOT_VERIFIED',releaseGate:'NO_GO'};
}
// Classify only straightforward public table-data TOC entries for further review.
// Never pass this output directly to pg_restore; table names do not prove safety.
// Everything else (including Auth, grants, functions, triggers and managed schemas)
// stays excluded until separately reviewed.
export function inventoryPublicTableData(toc){
 if(typeof toc!=='string'||Buffer.byteLength(toc)>16*1024*1024)throw Error('Invalid archive inventory');
 const entries=[],seen=new Set();
 for(const line of toc.split(/\r?\n/)){
  if(!line.trim()||line.startsWith(';'))continue;
  const id=/^\s*(\d+);/.exec(line);
  if(!id||!Number.isSafeInteger(Number(id[1]))||seen.has(Number(id[1])))throw Error('Invalid archive entry');
  seen.add(Number(id[1]));
  const m=/^\s*(\d+);\s+\d+\s+\d+\s+TABLE DATA public ([a-z_][a-z0-9_]*) [a-z_][a-z0-9_]*\s*$/.exec(line);
  if(m)entries.push({id:Number(m[1]),table:m[2]});
 }
 if(new Set(entries.map(x=>x.table)).size!==entries.length)throw Error('Duplicate public table data');
 return {candidates:entries,excludedCount:seen.size-entries.length,scope:'REVIEW_ONLY'};
}
