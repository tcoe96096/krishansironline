import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Readable,Writable} from 'node:stream';
import {once} from 'node:events';
import {PROJECT_REFS,validateCloudSettings,isCryptRemote,assessDownloadedToc,classifyBackupFailure,drainAfterTocInputCloses} from '../scripts/recovery/cloud-stream-backup.mjs';

const base={KSOL_DB_HOST:'db.'+PROJECT_REFS.preview+'.supabase.co',
 KSOL_DB_PORT:'5432',KSOL_DB_USER:'postgres',KSOL_DB_NAME:'postgres',
 KSOL_DB_PASSWORD:'synthetic-test-only'};
test('only exact explicitly selected Supabase source is accepted',()=>{
 assert.equal(validateCloudSettings('preview',base).ok,true);
 assert.equal(validateCloudSettings('production',base).ok,false);
 assert.equal(validateCloudSettings('preview',{...base,KSOL_DB_HOST:'localhost'}).ok,false);
 assert.equal(validateCloudSettings('preview',{...base,KSOL_DB_PASSWORD:''}).ok,false);
 assert.equal(validateCloudSettings('preview',{...base,KSOL_DB_PORT:'65536'}).ok,false);
 assert.equal(validateCloudSettings('preview',base,'../../unsafe').ok,false);
 assert.equal(validateCloudSettings('preview',{...base,KSOL_DB_HOST:'aws-0-ap-south-1.pooler.supabase.com',
    KSOL_DB_USER:'postgres.'+PROJECT_REFS.preview}).ok,true);
 assert.equal(validateCloudSettings('preview',{...base,KSOL_DB_HOST:'aws-0-ap-south-1.pooler.supabase.com',
    KSOL_DB_USER:'postgres.'+PROJECT_REFS.production}).ok,false);
 assert.equal(validateCloudSettings('preview',{...base,KSOL_DB_HOST:'aws-0-ap-south-1.pooler.supabase.co',
    KSOL_DB_USER:'postgres.'+PROJECT_REFS.preview}).ok,false);
 assert.equal(validateCloudSettings('preview',{...base,KSOL_DB_HOST:'aws-0-ap-south-1.pooler.supabase.com.evil.invalid',
    KSOL_DB_USER:'postgres.'+PROJECT_REFS.preview}).ok,false);
 assert.equal(validateCloudSettings('preview',{...base,KSOL_DB_HOST:'aws-0-ap-south-1.pooler.supabase.com',
    KSOL_DB_USER:'postgres.'+PROJECT_REFS.preview,KSOL_DB_PORT:'6543'}).ok,false);
});
test('cloud storage MUST have a crypt overlay, not raw Google Drive remote',()=>{
 const config=String.raw`[gdrive]
type = drive
token = SECRET_SHOULD_NOT_BE_LOGGED

[ksolcrypt]
type = crypt
remote = gdrive:KSOL-Private/Encrypted
password = OBSCURED
password2 = OBSCURED

[another]
type = local
`;
 assert.equal(isCryptRemote(config,'ksolcrypt'),true);
 assert.equal(isCryptRemote(config,'gdrive'),false);
 assert.equal(isCryptRemote('[ksolcrypt]\ntype = drive\nremote = gdrive:KSOL-Private\n','ksolcrypt'),false);
 assert.equal(isCryptRemote('[ksolcrypt]\ntype = crypt\n','ksolcrypt'),false);
 assert.equal(isCryptRemote('[ksolcrypt]\ntype = crypt\nremote = E:/folder\n','ksolcrypt'),true);
});
test('decrypted downloaded TOC checks managed auth/storage and student/attempt data',()=>{
 const content=[
  '21; 0 1 TABLE DATA public student_profiles postgres',
  '22; 0 1 TABLE DATA public test_attempts postgres',
  '23; 0 1 TABLE DATA auth users postgres',
  '24; 0 1 TABLE DATA storage objects postgres'].join('\n');
 assert.equal(assessDownloadedToc(content).tocCoverage,true);
 assert.equal(assessDownloadedToc(content.replace('auth users','auth roles')).tocCoverage,false);
 assert.deepEqual(assessDownloadedToc('').missingTables,
  ['auth users','storage objects','public student_profiles','public test_attempts']);
});
test('script never writes local plaintext dump or mistakes archive success for full restore',()=>{
 const content=readFileSync('scripts/recovery/cloud-stream-backup.mjs','utf8');
 assert.match(content,/pg\.stdout\.pipe\(put\.stdin\)/);
 assert.match(content,/read\.stdout\.pipe\(toc\.stdin\)/);
 assert.match(content,/fullSupabaseRestore:'NOT_VERIFIED'/);
 assert.match(content,/releaseGate:'NO_GO'/);
 assert.doesNotMatch(content,/writeFileSync|--file|DROP DATABASE|pg_restore.*--clean/);
});

test('backup failure categories never log credential-bearing stderr',()=>{
 assert.equal(classifyBackupFailure('psql: password authentication failed for user postgres.x'), 'DATABASE_AUTH');
 assert.equal(classifyBackupFailure('could not translate host name aws-0.example.com'), 'DNS_HOST');
 assert.equal(classifyBackupFailure('Failed to refresh token: invalid_grant'), 'GOOGLE_AUTH');
 assert.equal(classifyBackupFailure('storage quota exceeded'), 'DRIVE_QUOTA');
 assert.equal(classifyBackupFailure('unclassified secret value 12345'), 'UNCLASSIFIED');
 const content=readFileSync('scripts/recovery/cloud-stream-backup.mjs','utf8');
 assert.ok(content.includes("source+' database preflight failed [DB_"));
 assert.match(content,/Encrypted Drive preflight failed/);
 assert.match(content,/const pgDiagnostic=collectDiagnostic/);
 assert.match(content,/const uploadDiagnostic=collectDiagnostic/);
 assert.doesNotMatch(content,/console\.error\([^\n]*\.stderr/);
});

test('backup exports have phase markers and terminate before workflow timeout',()=>{
 const source=readFileSync('scripts/recovery/cloud-stream-backup.mjs','utf8');
 for(const phase of ['DATABASE_PREFLIGHT_OK','DRIVE_PREFLIGHT_OK','EXPORT_UPLOAD_START','EXPORT_UPLOAD_COMPLETE','READBACK_START','READBACK_INTEGRITY_OK'])
  assert.ok(source.includes('KSOL_BACKUP_PHASE: '+phase),'missing safe phase '+phase);
 assert.match(source,/timeout:18\*60\*1000/);
 assert.match(source,/timeout:8\*60\*1000/);
 assert.match(source,/EXPORT_UPLOAD_STOPPED/);
 assert.match(source,/READBACK_STOPPED/);
 assert.doesNotMatch(source,/console\.log\([^\n]*(password|token|PGPASSWORD)/i);
});

test('readback keeps draining cloud bytes when pg_restore finishes listing early',async()=>{
 const payload=['archive-header','archive-data','archive-trailer'];
 async function* streamChunks(){
  for(const item of payload){
   yield Buffer.from(item);
   await new Promise(resolve=>setImmediate(resolve));
  }
 }
 const source=Readable.from(streamChunks());
 let checkedBytes=0;
 source.on('data',chunk=>{checkedBytes+=chunk.length;});
 const tocInput=new Writable({
  write(_chunk,_enc,done){done();this.destroy();}
 });
 const hadInputError=drainAfterTocInputCloses(source,tocInput);
 source.pipe(tocInput);
 await once(source,'end');
 assert.equal(checkedBytes,payload.join('').length);
 assert.equal(hadInputError(),false);
});

test('production source accepts only its own exact project and session pooler identity',()=>{
 const prod={...base,KSOL_DB_HOST:'db.'+PROJECT_REFS.production+'.supabase.co'};
 assert.equal(validateCloudSettings('production',prod).ok,true);
 assert.equal(validateCloudSettings('preview',prod).ok,false);
 const pool={...prod,KSOL_DB_HOST:'aws-0-ap-south-1.pooler.supabase.com',
  KSOL_DB_USER:'postgres.'+PROJECT_REFS.production};
 assert.equal(validateCloudSettings('production',pool).ok,true);
 assert.equal(validateCloudSettings('production',{...pool,KSOL_DB_USER:'postgres.'+PROJECT_REFS.preview}).ok,false);
 assert.equal(validateCloudSettings('production',{...pool,KSOL_DB_PORT:'6543'}).ok,false);
 assert.equal(validateCloudSettings('production',{...prod,KSOL_DB_PASSWORD:''}).ok,false);
});
test('production backup is manual or separately scheduled opt-in, main-only and does not reuse preview database credentials',()=>{
 const workflow=readFileSync('.github/workflows/ksol-production-cloud-encrypted-backup.yml','utf8');
 assert.match(workflow,/workflow_dispatch:/);
 assert.doesNotMatch(workflow,/^\s+(pull_request|push):/m);
 assert.match(workflow,/schedule:/);
 assert.ok(workflow.includes("github.event_name == 'schedule'"));
 assert.ok(workflow.includes("github.event_name == 'workflow_dispatch'"));
 assert.ok(workflow.includes("vars.KSOL_PRODUCTION_AUTO_BACKUP_ENABLED == 'true'"));
 assert.ok(workflow.includes("7 21 * * 6"));
 assert.match(workflow,/rclone about ksolcrypt:/);
 assert.match(workflow,/rclone size ksolcrypt:production\//);
 assert.doesNotMatch(workflow,/rclone (delete|purge|sync|move)/);
 assert.ok(workflow.includes("github.ref == 'refs/heads/main'"));
 assert.ok(workflow.includes("vars.KSOL_PRODUCTION_BACKUP_ENABLED == 'true'"));
 assert.ok(workflow.includes("inputs.acknowledgment == 'BACKUP_PRODUCTION_READ_ONLY'"));
 for(const name of ['HOST','PORT','USER','NAME','PASSWORD'])
  assert.ok(workflow.includes('secrets.KSOL_PRODUCTION_DB_'+name));
 assert.doesNotMatch(workflow,/secrets\.KSOL_PREVIEW_DB_|secrets\.KSOL_DB_/);
 assert.match(workflow,/persist-credentials: false/);
 assert.match(workflow,/--source production/);
 assert.doesNotMatch(workflow,/pg_restore|--source preview/);
});

test('Production storage export is explicitly opt-in, fixed-source and encrypted',()=>{
 const workflow=readFileSync('.github/workflows/ksol-production-storage-backup.yml','utf8');
 const code=readFileSync('scripts/recovery/backup-production-storage.mjs','utf8');
 assert.match(workflow,/workflow_dispatch:/);
 assert.doesNotMatch(workflow,/^\s+(pull_request|push):/m);
 assert.match(workflow,/schedule:/);
 assert.ok(workflow.includes('7 22 * * 6'));
 assert.ok(workflow.includes("vars.KSOL_PRODUCTION_STORAGE_AUTO_BACKUP_ENABLED == 'true'"));
 assert.ok(workflow.includes("github.event_name == 'workflow_dispatch'"));
 assert.ok(workflow.includes("github.event_name == 'schedule'"));
 assert.match(code,/scheduled\?128:512/);
 assert.match(code,/if\(scheduled\)\{phase='SCHEDULED_QUOTA_PREFLIGHT';scheduledQuotaPreflight\(drive,first\.bytes\);\}/);
 assert.match(code,/PRODUCTION_STORAGE_BACKUP_FAILURE_PHASE='\+phase/);
 assert.match(code,/phase='SOURCE_INVENTORY_AND_RUN_CAP'/);
 assert.match(code,/phase='ENCRYPTED_READBACK'/);
 assert.match(code,/phase='MANIFEST_WRITE_READBACK'/);
 assert.match(code,/phase='INDEPENDENT_ARCHIVE_VERIFICATION'/);
 assert.match(code,/KSOL_STORAGE_VERIFY_ARCHIVE_RUN:archiveRun/);
 assert.match(code,/env:\{\.\.\.cloudEnv,KSOL_STORAGE_VERIFY_ACK:/);
 assert.match(code,/verification\.error\|\|verification\.status!==0/);
 assert.match(code,/main\(\)\.catch\(\(\)=>\{console\.error\('PRODUCTION_STORAGE_BACKUP_FAILURE_PHASE='\+phase\);console\.error\('PRODUCTION_STORAGE_BACKUP_NOT_VERIFIED'\);process\.exitCode=2\}\)/);
 assert.match(code,/capacity\.free<reserve\+estimated/);
 assert.match(code,/usage\.bytes\+estimated>reserve/);
 assert.ok(workflow.includes("github.ref == 'refs/heads/main'"));
 assert.ok(workflow.includes("vars.KSOL_PRODUCTION_STORAGE_BACKUP_ENABLED == 'true'"));
 assert.ok(workflow.includes('BACKUP_PRODUCTION_STORAGE_READ_ONLY'));
 assert.match(code,/PROJECT_REFS\.production/);
 assert.match(code,/isCryptRemote\(config,'ksolcrypt'\)/);
 assert.match(code,/digest!==readback/);
 assert.match(code,/digest!==reread/);
 assert.match(code,/JSON\.stringify\(first\)!==JSON\.stringify\(inventory\(\)\)/);
 assert.match(code,/FULL_SUPABASE_RESTORE=NOT_VERIFIED/);
 assert.doesNotMatch(code,/writeFileSync|\['sync'|\['delete'|\['purge'|\['move'/);
});

test('Storage manifest verification rejects invalid object identity, duplicates and byte totals',async()=>{
 const {validateManifest}=await import('../scripts/recovery/verify-production-storage-archive.mjs');
 const {createHash}=await import('node:crypto');
 const {PROJECT_REFS}=await import('../scripts/recovery/cloud-stream-backup.mjs');
 const obj={bucket:'synthetic',key:'sample.txt',size:3,sha256:createHash('sha256').update('abc').digest('hex')};
 obj.id=createHash('sha256').update(JSON.stringify([obj.bucket,obj.key])).digest('hex');
 const valid={version:1,project:PROJECT_REFS.production,scope:'STORAGE_OBJECT_BYTES_ONLY',
  buckets:['synthetic'],objects:[obj],bytes:3};
 assert.equal(validateManifest(valid).size,1);
 assert.throws(()=>validateManifest({...valid,bytes:4}));
 assert.throws(()=>validateManifest({...valid,objects:[obj,obj],bytes:6}));
 assert.throws(()=>validateManifest({...valid,objects:[{...obj,key:'../escape'}]}));
 assert.throws(()=>validateManifest({...valid,objects:[{...obj,sha256:'bad'}]}));
 assert.throws(()=>validateManifest({...valid,project:PROJECT_REFS.preview}));
 assert.throws(()=>validateManifest({...valid,objects:[{...obj,id:'other'}]}));
});

test('Storage reconciliation requires exact bucket, key and byte size matches',async()=>{
 const {storageMetadataMatches}=await import('../scripts/recovery/reconcile-production-storage-metadata.mjs');
 const {createHash}=await import('node:crypto');
 const {PROJECT_REFS}=await import('../scripts/recovery/cloud-stream-backup.mjs');
 const obj={bucket:'test-bucket',key:'file.txt',size:3,sha256:createHash('sha256').update('abc').digest('hex')};
 obj.id=createHash('sha256').update(JSON.stringify([obj.bucket,obj.key])).digest('hex');
 const manifest={version:1,project:PROJECT_REFS.production,scope:'STORAGE_OBJECT_BYTES_ONLY',buckets:[obj.bucket],objects:[obj],bytes:3};
 const metadata={buckets:[obj.bucket],objects:[{bucket:obj.bucket,key:obj.key,size:'3'}]};
 assert.equal(storageMetadataMatches(manifest,metadata),true);
 assert.equal(storageMetadataMatches(manifest,{...metadata,objects:[{...metadata.objects[0],size:'4'}]}),false);
 assert.equal(storageMetadataMatches(manifest,{...metadata,objects:[{...metadata.objects[0],size:null}]}),false);
 assert.equal(storageMetadataMatches(manifest,{...metadata,objects:[]}),false);
 assert.equal(storageMetadataMatches(manifest,{...metadata,buckets:['wrong']}),false);
 assert.equal(storageMetadataMatches(manifest,{...metadata,objects:[{...metadata.objects[0],key:'wrong'}]}),false);
});

test('backup subprocesses receive only their own service credentials',async()=>{
 const {splitBackupEnvironments}=await import('../scripts/recovery/cloud-stream-backup.mjs');
 const {pgEnv,cloudEnv,tocEnv}=splitBackupEnvironments({
  PATH:'/synthetic',KSOL_DB_PASSWORD:'synthetic-db',KSOL_PRODUCTION_DB_PASSWORD:'synthetic-db',
  RCLONE_CONFIG:'/synthetic-config',RCLONE_CONFIG_PASS:'synthetic-cloud',
  PGOPTIONS:'synthetic-override',KSOL_PRODUCTION_S3_SECRET_ACCESS_KEY:'synthetic-s3'});
 assert.equal(pgEnv.PGPASSWORD,'synthetic-db');
 assert.equal(pgEnv.RCLONE_CONFIG_PASS,undefined);
 assert.equal(pgEnv.PGOPTIONS,undefined);
 assert.equal(cloudEnv.RCLONE_CONFIG_PASS,'synthetic-cloud');
 assert.equal(cloudEnv.PGPASSWORD,undefined);
 assert.equal(cloudEnv.KSOL_DB_PASSWORD,undefined);
 assert.equal(cloudEnv.KSOL_PRODUCTION_DB_PASSWORD,undefined);
 assert.equal(cloudEnv.KSOL_PRODUCTION_S3_SECRET_ACCESS_KEY,undefined);
 assert.deepEqual(tocEnv,{PATH:'/synthetic'});
});

test('cloud synthetic Storage helper rejects owner-PC context and verifies isolated loopback bytes',async()=>{
 const {objectPath,exactBytes,cloudSyntheticContext}=await import('../scripts/recovery/restore-storage-to-local-supabase.mjs');
 assert.equal(cloudSyntheticContext({}),false);
 const ci={GITHUB_ACTIONS:'true',RUNNER_OS:'Linux',KSOL_SYNTHETIC_REHEARSAL:'true',RUNNER_TEMP:'/tmp/runner',RCLONE_CONFIG:'/tmp/runner/ksol-synthetic-rclone.conf'};
 assert.equal(cloudSyntheticContext(ci),true);
 assert.equal(cloudSyntheticContext({...ci,GITHUB_ACTIONS:'false'}),false);
 assert.equal(cloudSyntheticContext({...ci,RCLONE_CONFIG:'/tmp/real-config'}),false);
 const {createHash}=await import('node:crypto');
 const bytes=Buffer.from('synthetic fixture');
 const record={size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
 assert.equal(exactBytes(bytes,record),true);
 assert.equal(exactBytes(Buffer.from('synthetic fail!!!'),record),false);
 assert.equal(objectPath('test-bucket','folder/a b#%.pdf'),'object/test-bucket/folder/a%20b%23%25.pdf');
 for(const invalid of ['../bad','a//b','a/./b','a/../b'])assert.throws(()=>objectPath('test-bucket',invalid));
 const code=readFileSync('scripts/recovery/restore-storage-to-local-supabase.mjs','utf8');
 assert.ok(code.includes("http://127.0.0.1:54321/storage/v1/"));
 assert.ok(code.includes("redirect:'error'"));
 assert.ok(code.includes("existing.length"));
 assert.ok(code.includes("public:false"));
 assert.ok(code.includes("'x-upsert':'false'"));
 assert.ok(code.includes("FULL_SUPABASE_RESTORE=NOT_VERIFIED"));
 assert.doesNotMatch(code,/supabase\.co|secrets\.KSOL_PRODUCTION/);
});

test('Independent Storage verification selects the exact archive or fails closed',async()=>{
 const {selectArchiveRun}=await import('../scripts/recovery/verify-production-storage-archive.mjs');
 const older='2026-11-28T00-00-00-000Z-00000000-0000-0000-0000-000000000001/';
 const newer='2026-11-29T00-00-00-000Z-00000000-0000-0000-0000-000000000002/';
 assert.equal(selectArchiveRun([newer,older],older),older);
 assert.equal(selectArchiveRun([older,newer],undefined),newer);
 assert.throws(()=>selectArchiveRun([newer],older));
 assert.throws(()=>selectArchiveRun([newer],'../other/'));
 assert.throws(()=>selectArchiveRun([newer],''));
 assert.throws(()=>selectArchiveRun([],undefined));
});

test('Paired cloud restore checks exact Storage archive payload before DB metadata comparison',()=>{
 const restore=readFileSync('scripts/recovery/restore-verified-production.mjs','utf8');
 const verifier=readFileSync('scripts/recovery/verify-production-storage-archive.mjs','utf8');
 assert.match(restore,/if\(!selected\)throw new Error/);
 assert.match(restore,/manifest=await verifyStorageArchive\(selected\)/);
 assert.match(restore,/storageMetadataMatches\(manifest,JSON.parse/);
 assert.ok(restore.indexOf('manifest=await verifyStorageArchive(selected)')<restore.indexOf("const read=spawn('rclone'"));
 assert.match(verifier,/if\(read\(\['cat',prefix\+'manifest.json'\]\)!==manifestText\)throw Error/);
 assert.match(verifier,/await digest\(prefix\+'objects\/'\+obj.id,obj.size\)!==obj.sha256/);
 assert.match(restore,/PRODUCTION_PAIRED_DB_RESTORE_AND_STORAGE_ARCHIVE_INTEGRITY=VERIFIED/);
 assert.match(restore,/FULL_SUPABASE_RESTORE=NOT_VERIFIED/);
 assert.match(restore,/RELEASE_GATE=NO_GO/);
});

test('Explicit paired AUTO_LATEST mode never accepts mixed or unverified archive choices',async()=>{
 const {selectDatabaseMarker,pairedAutoMode}=await import('../scripts/recovery/restore-verified-production.mjs');
 const older='ksol-production-2026-11-27T00-00-00-000Z-1.dump.verified.json';
 const newer='ksol-production-2026-11-29T00-00-00-000Z-2.dump.verified.json';
 assert.equal(selectDatabaseMarker([newer,older,'unverified.dump'],'AUTO_LATEST'),newer);
 assert.equal(selectDatabaseMarker([newer,older],older),older);
 assert.throws(()=>selectDatabaseMarker(['unverified.dump'],'AUTO_LATEST'));
 assert.throws(()=>selectDatabaseMarker([newer],older));
 assert.throws(()=>selectDatabaseMarker([newer],''));
 assert.equal(pairedAutoMode('AUTO_LATEST','AUTO_LATEST',true),true);
 assert.equal(pairedAutoMode(older,'explicit',true),false);
 assert.throws(()=>pairedAutoMode('AUTO_LATEST','explicit',true));
 assert.throws(()=>pairedAutoMode(older,'AUTO_LATEST',true));
 assert.throws(()=>pairedAutoMode('AUTO_LATEST','AUTO_LATEST',false));
});

test('Incremental backup reuse requires exact identity and an available full source hash',async()=>{
 const {reuseEligible}=await import('../scripts/recovery/backup-production-storage.mjs');
 const o={bucket:'test',key:'sample.pdf',size:42,modTime:'2026-12-14T00:00:00Z',sourceMd5:'a'.repeat(32)};
 assert.equal(reuseEligible(o,o),true);
 assert.equal(reuseEligible(o,{...o,sourceMd5:undefined}),true);
 for(const p of [null,{...o,sourceMd5:'b'.repeat(32)},{...o,size:43},{...o,modTime:'different'},{...o,key:'other'},{...o,bucket:'other'}])assert.equal(reuseEligible(o,p),false);
 for(const sourceMd5 of [null,'','invalid','a'.repeat(32)+'-2'])assert.equal(reuseEligible({...o,sourceMd5},o),false);
 const source=readFileSync('scripts/recovery/backup-production-storage.mjs','utf8');
 assert.match(source,/digest!==prior\.sha256\|\|checks\.md5!==obj\.sourceMd5/);
 assert.match(source,/checks&&checks\.md5!==obj\.sourceMd5/);
 assert.match(source,/Incremental mode is manual only/);
});

test('Incremental backup reuse estimates two source reads only for nonreused objects',async()=>{
 const {estimateSourceTransfer}=await import('../scripts/recovery/backup-production-storage.mjs');
 const {createHash}=await import('node:crypto');
 const a={bucket:'test',key:'a.pdf',size:42,modTime:'2026-12-14T00:00:00Z',sourceMd5:'a'.repeat(32)};
 const b={...a,key:'b.pdf',size:100,sourceMd5:null};
 const id=createHash('sha256').update(JSON.stringify([a.bucket,a.key])).digest('hex');
 assert.deepEqual(estimateSourceTransfer([a,b],new Map([[id,a]])),{reused:1,sourceBytes:200});
 assert.deepEqual(estimateSourceTransfer([a,b],null),{reused:0,sourceBytes:284});
 const source=readFileSync('scripts/recovery/backup-production-storage.mjs','utf8');
 assert.ok(source.indexOf('STORAGE_ARCHIVE_CREATED=NO')<source.indexOf('const archiveRun=new Date()'));
});

test('Preflight summary reports only bounded aggregate values and no backup or billing claim',async()=>{
 const {preflightSummary}=await import('../scripts/recovery/backup-production-storage.mjs');
 const summary=preflightSummary(1000000,4,{reused:2,sourceBytes:500000});
 assert.match(summary,/1\.00 MB/);
 assert.match(summary,/0\.50 MB/);
 assert.match(summary,/2\.00 MB/);
 assert.match(summary,/Archive created \| No/);
 assert.match(summary,/Billing headroom \/ restore \| Not verified/);
 assert.throws(()=>preflightSummary(10,2,{reused:3,sourceBytes:0}));
 assert.throws(()=>preflightSummary(10,2,{reused:0,sourceBytes:21}));
});

test('Named December checkpoint refuses missing or ambiguous archive and never falls back to latest',async()=>{
 const {selectIncrementalBase,VERIFIED_DEC05_CHECKPOINT,validateCheckpointManifest}=await import('../scripts/recovery/backup-production-storage.mjs');
 const a='2026-12-05T16-20-00-000Z-12345678-1234-1234-1234-123456789abc/';
 const b='2026-12-05T16-21-00-000Z-12345678-1234-1234-1234-123456789abc/';
 const later='2026-12-14T16-20-00-000Z-12345678-1234-1234-1234-123456789abc/';
 assert.equal(selectIncrementalBase([a,later],VERIFIED_DEC05_CHECKPOINT),a);
 assert.throws(()=>selectIncrementalBase([a,b,later],VERIFIED_DEC05_CHECKPOINT));
 assert.throws(()=>selectIncrementalBase([later],VERIFIED_DEC05_CHECKPOINT));
 assert.equal(selectIncrementalBase([a,later],later),later);
 assert.throws(()=>selectIncrementalBase([later],'AUTO_LATEST'));
 assert.throws(()=>validateCheckpointManifest(VERIFIED_DEC05_CHECKPOINT,{}));
});

test('Manual storage backup requires conservative egress headroom before archive creation',async()=>{
 const {manualEgressBudgetAllows}=await import('../scripts/recovery/backup-production-storage.mjs');
 assert.equal(manualEgressBudgetAllows('280',179982742),true);
 assert.equal(manualEgressBudgetAllows('279',179982742),false);
 for(const x of [undefined,'','0','99','4001','-1','1e3','NaN',1000])assert.equal(manualEgressBudgetAllows(x,0),false);
 assert.equal(manualEgressBudgetAllows('100',0),true);
 assert.equal(manualEgressBudgetAllows('4000',Infinity),false);
 const s=readFileSync('scripts/recovery/backup-production-storage.mjs','utf8');
 assert.ok(s.indexOf("phase='MANUAL_EGRESS_BUDGET'")>s.indexOf('STORAGE_ARCHIVE_CREATED=NO'));
 assert.ok(s.indexOf("phase='MANUAL_EGRESS_BUDGET'")<s.indexOf('const archiveRun=new Date()'));
});
