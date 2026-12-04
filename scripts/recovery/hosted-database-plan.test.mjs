import test from 'node:test';
import assert from 'node:assert/strict';
import {PROJECT_REFS} from './cloud-stream-backup.mjs';
import {RECOVERY_REF} from './hosted-target-preflight.mjs';
import {planHostedDatabase,inventoryPublicTableData} from './hosted-database-plan.mjs';
const archive='ksol-production-2026-12-01T00-00-00-000Z-123.dump';
const fixture=()=>({markerName:archive+'.verified.json',marker:{version:1,source:'production',ref:PROJECT_REFS.production,archive,scope:'READABLE_ARCHIVE_ONLY',bytes:100,sha256:'a'.repeat(64)},evidence:{projectRef:RECOVERY_REF,confirmationRef:RECOVERY_REF,privateRunner:true,ownerApproved:true,zeroCostVerified:true,archiveDigestVerified:true,pairedArchiveVerified:true,estimatedRestoredBytes:1000,remainingDatabaseBytes:2000},catalog:{major:17,auth_users:0,buckets:0,objects:0,public_tables:0,outbound_extensions:0,auth_columns:275,storage_columns:91,auth_signature:'40acad0d886f68a09d268bd674b43dbf',storage_signature:'ff346f06e5b967a2064d755fc2377399',quarantine_policies:2,storage_rls_tables:2}});
test('verified archive yields review plan only, never release',()=>{const r=planHostedDatabase(fixture());assert.equal(r.managedSchemas,'PRESERVE');assert.equal(r.databaseRecovery,'NOT_VERIFIED');assert.equal(r.releaseGate,'NO_GO');});
test('rejects automatic archive, unverified marker and foreign target',()=>{
 for(const change of [f=>f.markerName='AUTO_LATEST',f=>f.marker.sha256='bad',f=>f.evidence.projectRef=PROJECT_REFS.production,f=>f.evidence.pairedArchiveVerified=false,f=>f.evidence.archiveDigestVerified=false]){
  const f=fixture();change(f);assert.throws(()=>planHostedDatabase(f));
 }
});
test('rejects unknown capacity, nonempty catalog and missing quarantine',()=>{
 for(const change of [f=>delete f.evidence.remainingDatabaseBytes,f=>f.evidence.estimatedRestoredBytes=3000,f=>f.catalog.auth_users=1,f=>f.catalog.quarantine_policies=0]){
  const f=fixture();change(f);assert.throws(()=>planHostedDatabase(f));
 }
});
test('inventory identifies public table data only, not managed or executable objects',()=>{
 const r=inventoryPublicTableData('; archive\n1; 0 1 TABLE DATA public fixture postgres\n2; 0 2 TABLE DATA auth users postgres\n3; 0 3 FUNCTION public send_notice() postgres\n4; 0 4 TABLE DATA storage objects postgres\n');
 assert.deepEqual(r,{candidates:[{id:1,table:'fixture'}],excludedCount:3,scope:'REVIEW_ONLY'});
});
test('inventory rejects duplicate IDs, malformed lines and duplicate table data',()=>{
 for(const toc of ['1; 0 1 TABLE DATA public a postgres\n1; 0 2 TABLE DATA public b postgres','unexpected','1; 0 1 TABLE DATA public a postgres\n2; 0 2 TABLE DATA public a postgres'])
  assert.throws(()=>inventoryPublicTableData(toc));
});
