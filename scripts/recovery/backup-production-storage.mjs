#!/usr/bin/env node
// Production Storage object-byte export only. No writes to Supabase.
// Streams through memory to a separate encrypted Drive namespace.
import {spawn,spawnSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {appendFileSync} from 'node:fs';
import {PROJECT_REFS,isCryptRemote} from './cloud-stream-backup.mjs';
import {validateManifest,selectArchiveRun} from './verify-production-storage-archive.mjs';

const source='ksolprodstorage:';
const crypt='ksolcrypt:';
const scheduled=process.env.GITHUB_EVENT_NAME==='schedule';
// Explicit manual opt-in; scheduled/full mode remains unchanged.
const incrementalBase=process.env.KSOL_STORAGE_INCREMENTAL_BASE||'';
const preflightOnly=process.env.KSOL_STORAGE_PREFLIGHT_ONLY==='true';
const limit=(scheduled?128:512)*1024*1024; // scheduled runs have stricter source-byte cap
const maxObjects=10000;
const timeout=120000;
// Log only fixed phase labels, never source object names, paths or credentials.
let phase='ACKNOWLEDGMENT';
const cloudEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>
 !k.startsWith('KSOL_PRODUCTION_S3_')&&!k.startsWith('RCLONE_CONFIG_')));
if(process.env.RCLONE_CONFIG_PASS)cloudEnv.RCLONE_CONFIG_PASS=process.env.RCLONE_CONFIG_PASS;
const sourceEnv={...cloudEnv,
 RCLONE_CONFIG_KSOLPRODSTORAGE_TYPE:'s3',
 RCLONE_CONFIG_KSOLPRODSTORAGE_PROVIDER:'Other',
 RCLONE_CONFIG_KSOLPRODSTORAGE_ENV_AUTH:'false',
 RCLONE_CONFIG_KSOLPRODSTORAGE_ACCESS_KEY_ID:process.env.KSOL_PRODUCTION_S3_ACCESS_KEY_ID||'',
 RCLONE_CONFIG_KSOLPRODSTORAGE_SECRET_ACCESS_KEY:process.env.KSOL_PRODUCTION_S3_SECRET_ACCESS_KEY||'',
 RCLONE_CONFIG_KSOLPRODSTORAGE_REGION:process.env.KSOL_PRODUCTION_S3_REGION||'',
 RCLONE_CONFIG_KSOLPRODSTORAGE_ENDPOINT:'https://'+PROJECT_REFS.production+'.storage.supabase.co/storage/v1/s3',
 RCLONE_CONFIG_KSOLPRODSTORAGE_FORCE_PATH_STYLE:'true',
 RCLONE_CONFIG_KSOLPRODSTORAGE_LIST_VERSION:'2',
 RCLONE_CONFIG_KSOLPRODSTORAGE_NO_CHECK_BUCKET:'true'};
function cmd(args,env=cloudEnv,input){
 const r=spawnSync('rclone',args,{env,input,encoding:'utf8',timeout,maxBuffer:16*1024*1024});
 if(r.error||r.status!==0)throw Error('Storage command failed');
 return r.stdout;
}
function validateDestination(){
 const config=cmd(['config','show','ksolcrypt']);
 if(!isCryptRemote(config,'ksolcrypt'))throw Error('Crypt remote required');
 const base=/^\s*remote\s*=\s*([a-zA-Z][a-zA-Z0-9_-]*):[^\n]+$/m.exec(config)?.[1];
 if(!base||base.toLowerCase()==='ksolprodstorage'||
    !/^\s*type\s*=\s*drive\s*$/m.test(cmd(['config','show',base])))
  throw Error('Encrypted Google Drive destination required');
 return base;
}
function scheduledQuotaPreflight(base,bytes){
 const capacity=JSON.parse(cmd(['about',base+':','--json']));
 const usage=JSON.parse(cmd(['size',crypt+'production-storage/','--json']));
 const reserve=1024*1024*1024;
 // Allow for encrypted object overhead and manifest; never prune existing backups.
 const estimated=bytes+16*1024*1024;
 if(!Number.isSafeInteger(capacity.free)||capacity.free<reserve+estimated||
    !Number.isSafeInteger(usage.bytes)||usage.bytes<0||usage.bytes+estimated>reserve)
  throw Error('Scheduled Storage quota preflight failed');
 console.log('STORAGE_SCHEDULED_QUOTA_PREFLIGHT=PASSED');
}
// Manual runs must also leave free destination capacity; no pruning or paid upgrade.
function manualQuotaPreflight(base,bytes){
 const capacity=JSON.parse(cmd(['about',base+':','--json']));
 const reserve=1024*1024*1024;
 const estimated=bytes+16*1024*1024;
 if(!Number.isSafeInteger(capacity.free)||capacity.free<reserve+estimated)
  throw Error('Manual Storage destination quota preflight failed');
 console.log('STORAGE_MANUAL_DESTINATION_PREFLIGHT=PASSED');
}
export function estimateSourceTransfer(objects,priorRecords){
 let reused=0,sourceBytes=0;
 for(const obj of objects){
  const id=createHash('sha256').update(JSON.stringify([obj.bucket,obj.key])).digest('hex');
  if(reuseEligible(obj,priorRecords?.get(id)))reused++;
  else sourceBytes+=2*obj.size;
 }
 return {reused,sourceBytes};
}
// Owner-entered remaining headroom below the internal 4 GB target.
// Advisory inputs are not live billing data; reserve 100 MB for other traffic.
export function manualEgressBudgetAllows(raw,estimatedBytes){
 if(typeof raw!=='string'||!/^\d{1,4}$/.test(raw)||!Number.isSafeInteger(estimatedBytes)||estimatedBytes<0)return false;
 const remaining=Number(raw);
 return remaining<=4000&&remaining>=100&&estimatedBytes+100_000_000<=remaining*1_000_000;
}
export function preflightSummary(bytes,count,estimate){
 if(![bytes,count,estimate.reused,estimate.sourceBytes].every(v=>Number.isSafeInteger(v)&&v>=0)||estimate.reused>count||estimate.sourceBytes>2*bytes)
  throw Error('Invalid preflight totals');
 const mb=n=>(n/1000000).toFixed(2)+' MB';
 return [
  '## Read-only storage backup preflight',
  '| Check | Result |','|---|---|',
  '| Inventory size | '+mb(bytes)+' |',
  '| Source objects | '+count+' |',
  '| Potentially reusable objects | '+estimate.reused+' |',
  '| Estimated source payload | '+mb(estimate.sourceBytes)+' |',
  '| Full export plus source recheck | '+mb(2*bytes)+' |',
  '| Drive capacity check | Passed at time of check |',
  '| Archive created | No |',
  '| Billing headroom / restore | Not verified |',
  '',
  'Reuse is provisional until object checksums are verified. Estimates exclude listing overhead, retries and other project traffic. Review official billing usage before dispatching an actual backup.',
  ''
 ].join('\n');
}
function validKey(key){
 return typeof key==='string'&&key.length>0&&key.length<=2048&&
  !/[\x00-\x1f\x7f\\]/.test(key)&&
  key.split('/').every(p=>p!==''&&p!=='.'&&p!=='..');
}
function inventory(){
 const buckets=JSON.parse(cmd(['lsjson',source,'--dirs-only','--max-depth','1'],sourceEnv))
  .map(x=>x.Path).sort();
 if(!buckets.length||new Set(buckets).size!==buckets.length)throw Error('Bucket list invalid');
 const objects=[];
 let bytes=0;
 for(const bucket of buckets){
  if(!validKey(bucket)||bucket.includes('/'))throw Error('Bucket invalid');
  const entries=JSON.parse(cmd(['lsjson',source+bucket,'--recursive','--files-only',...(incrementalBase?['--hash','--hash-type','MD5']:[])],sourceEnv));
  for(const item of entries){
   if(!validKey(item.Path)||!Number.isSafeInteger(item.Size)||item.Size<0)
    throw Error('Object listing invalid');
   bytes+=item.Size;
   if(bytes>limit||objects.length>=maxObjects)throw Error('Run quota bound exceeded');
   const md5=String(item.Hashes?.MD5||'').toLowerCase();
   objects.push({bucket,key:item.Path,size:item.Size,modTime:item.ModTime||'',...(incrementalBase?{sourceMd5:/^[a-f0-9]{32}$/.test(md5)?md5:null}:{})});
  }
 }
 objects.sort((a,b)=>JSON.stringify([a.bucket,a.key]).localeCompare(JSON.stringify([b.bucket,b.key]),'en'));
 if(new Set(objects.map(x=>JSON.stringify([x.bucket,x.key]))).size!==objects.length)
  throw Error('Duplicate object listing');
 return {buckets,objects,bytes};
}
function done(child){
 return new Promise((resolve,reject)=>{
  child.once('error',reject);
  child.once('close',(code,signal)=>resolve(code===0&&!signal));
 });
}
async function streamDigest(remotePath,env,expectedSize,destination,checks){
 const reader=spawn('rclone',['cat',remotePath],{env,stdio:['ignore','pipe','ignore'],timeout});
 const readerDone=done(reader);
 const writer=destination?spawn('rclone',['rcat',destination,'--size',String(expectedSize)],
  {env:cloudEnv,stdio:['pipe','ignore','ignore'],timeout}):null;
 const writerDone=writer?done(writer):Promise.resolve(true);
 let count=0,failed=false;const hash=createHash('sha256');
 const md5=checks?createHash('md5'):null;
 reader.stdout.on('data',chunk=>{
  count+=chunk.length;
  if(count>expectedSize){failed=true;reader.kill();writer?.kill();return}
  hash.update(chunk);md5?.update(chunk);
 });
 reader.stdout.on('error',()=>{failed=true;writer?.kill()});
 if(writer){
  writer.stdin.on('error',()=>{failed=true;reader.kill()});
  writer.once('close',()=>{if(!reader.stdout.readableEnded)reader.kill()});
  reader.stdout.pipe(writer.stdin);
 }else reader.stdout.resume();
 try{
  const [readOK,writeOK]=await Promise.all([readerDone,writerDone]);
  if(!readOK||!writeOK||failed||count!==expectedSize)throw Error('Storage byte stream failed');
  if(checks)checks.md5=md5.digest('hex');
  return hash.digest('hex');
 }finally{
  if(reader.exitCode===null)reader.kill();
  if(writer&&writer.exitCode===null)writer.kill();
 }
}
// Explicit named historical checkpoint, never an automatic latest selection.
// The 5 Dec 2026 independently readback-verified run had 95 objects.
export const VERIFIED_DEC05_CHECKPOINT='VERIFIED_2026_12_05';
export function selectIncrementalBase(runs,requested){
 if(requested!==VERIFIED_DEC05_CHECKPOINT)return selectArchiveRun(runs,requested);
 const candidates=runs.filter(n=>/^2026-12-05T16-(?:19|2[0-9]|3[01])-\d{2}-\d{3}Z-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\/$/.test(n));
 if(candidates.length!==1)throw Error('Historical checkpoint unavailable or ambiguous');
 return selectArchiveRun(runs,candidates[0]);
}
export function validateCheckpointManifest(requested,manifest){
 const ids=validateManifest(manifest);
 if(requested===VERIFIED_DEC05_CHECKPOINT&&(manifest.buckets.length!==6||ids.size!==95||manifest.bytes!==368958372))
  throw Error('Historical checkpoint inventory mismatch');
 return ids;
}
function loadIncrementalBase(){
 if(!incrementalBase)return null;
 if(scheduled||process.env.GITHUB_EVENT_NAME!=='workflow_dispatch')throw Error('Incremental mode is manual only');
 const prefix=crypt+'production-storage/';
 const runs=cmd(['lsf',prefix,'--dirs-only']).split(/\r?\n/);
 const selected=selectIncrementalBase(runs,incrementalBase);
 const root=prefix+selected;
 const manifest=JSON.parse(cmd(['cat',root+'manifest.json']));
 const ids=validateCheckpointManifest(incrementalBase,manifest);
 const names=cmd(['lsf',root+'objects/','--files-only']).split(/\r?\n/).filter(Boolean);
 if(names.length!==ids.size||new Set(names).size!==ids.size||names.some(n=>!ids.has(n)))throw Error('Base archive inventory mismatch');
 return {root,records:new Map(manifest.objects.map(o=>[o.id,o]))};
}
export function reuseEligible(obj,prior){
 // Prior checksum, when recorded, must agree before copying any old bytes.
 // Older archives must still pass a fresh actual SHA-256/MD5 check.
 return Boolean(prior&&/^[a-f0-9]{32}$/.test(obj.sourceMd5||'')&&obj.modTime&&
   obj.size===prior.size&&obj.modTime===prior.modTime&&obj.bucket===prior.bucket&&obj.key===prior.key&&
   (!prior.sourceMd5||prior.sourceMd5===obj.sourceMd5));
}
async function main(){
 if(process.env.KSOL_STORAGE_BACKUP_ACK!=='BACKUP_PRODUCTION_STORAGE_READ_ONLY')
  throw Error('Explicit acknowledgment required');
 if(!sourceEnv.RCLONE_CONFIG_KSOLPRODSTORAGE_ACCESS_KEY_ID||
    !sourceEnv.RCLONE_CONFIG_KSOLPRODSTORAGE_SECRET_ACCESS_KEY||
    !/^[a-z0-9-]{2,40}$/.test(sourceEnv.RCLONE_CONFIG_KSOLPRODSTORAGE_REGION))
  throw Error('Production S3 configuration required');
 phase='DESTINATION_VALIDATION';
 const drive=validateDestination();
 phase='SOURCE_INVENTORY_AND_RUN_CAP';
 const first=inventory();
 phase='INCREMENTAL_BASE_VALIDATION';
 const baseArchive=loadIncrementalBase();
 if(scheduled){phase='SCHEDULED_QUOTA_PREFLIGHT';scheduledQuotaPreflight(drive,first.bytes);}
 else {phase='MANUAL_QUOTA_PREFLIGHT';manualQuotaPreflight(drive,first.bytes);}
 if(preflightOnly){
  if(scheduled||process.env.GITHUB_EVENT_NAME!=='workflow_dispatch')throw Error('Preflight-only mode is manual only');
  const estimate=estimateSourceTransfer(first.objects,baseArchive?.records);
  console.log('STORAGE_PREFLIGHT_ONLY=PASSED');
  console.log('STORAGE_INVENTORY_BYTES='+first.bytes);
  console.log('STORAGE_INVENTORY_OBJECT_COUNT='+first.objects.length);
  console.log('STORAGE_ESTIMATED_REUSABLE_OBJECT_COUNT='+estimate.reused);
  console.log('STORAGE_ESTIMATED_SOURCE_PAYLOAD_BYTES='+estimate.sourceBytes);
  console.log('STORAGE_MAX_SOURCE_PAYLOAD_BYTES='+2*first.bytes);
  console.log('STORAGE_ARCHIVE_CREATED=NO');
  console.log('BILLING_QUOTA_VERIFIED=NO');
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,preflightSummary(first.bytes,first.objects.length,estimate));
  return;
 }
 if(!scheduled){
  phase='MANUAL_EGRESS_BUDGET';
  const estimate=estimateSourceTransfer(first.objects,baseArchive?.records);
  if(!manualEgressBudgetAllows(process.env.KSOL_STORAGE_EGRESS_HEADROOM_MB,estimate.sourceBytes))
   throw Error('Manual egress headroom missing or insufficient');
  console.log('STORAGE_MANUAL_EGRESS_ATTESTATION=PASSED');
 }
 // A unique immutable run namespace; no delete/sync/overwrite of prior backups.
 const archiveRun=new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID()+'/';
 const root=crypt+'production-storage/'+archiveRun;
 const records=[];
 let reused=0,sourceBytes=0;
 for(const obj of first.objects){
  // Object keys only in encrypted manifest; opaque names for archived bytes.
  const id=createHash('sha256').update(JSON.stringify([obj.bucket,obj.key])).digest('hex');
  const destination=root+'objects/'+id;
  const origin=source+obj.bucket+'/'+obj.key;
  const prior=baseArchive?.records.get(id);
  let digest;
  if(reuseEligible(obj,prior)){
   phase='VERIFIED_BASE_COPY';
   const checks={};
   // Recompute SHA-256 of prior archive and compare its actual MD5 to the
   // provider's currently listed full-object hash before accepting the copy.
   digest=await streamDigest(baseArchive.root+'objects/'+id,cloudEnv,obj.size,destination,checks);
   if(digest!==prior.sha256||checks.md5!==obj.sourceMd5)throw Error('Prior archive or source hash mismatch');
   reused++;
  }else{
   phase='SOURCE_EXPORT';
   const checks=obj.sourceMd5?{}:undefined;
   digest=await streamDigest(origin,sourceEnv,obj.size,destination,checks);
   if(checks&&checks.md5!==obj.sourceMd5)throw Error('Source inventory hash mismatch');
   sourceBytes+=obj.size;
  }
  phase='ENCRYPTED_READBACK';
  const readback=await streamDigest(destination,cloudEnv,obj.size);
  if(digest!==readback)throw Error('Encrypted object checksum mismatch');
  if(!reuseEligible(obj,prior)){
   phase='SOURCE_RECHECK';
   const reread=await streamDigest(origin,sourceEnv,obj.size);
   sourceBytes+=obj.size;
   if(digest!==reread)throw Error('Source object changed during backup');
  }
  records.push({...obj,id,sha256:digest});
 }
 phase='FINAL_INVENTORY';
 if(JSON.stringify(first)!==JSON.stringify(inventory()))throw Error('Source listing changed');
 const manifest=JSON.stringify({version:1,project:PROJECT_REFS.production,
  scope:'STORAGE_OBJECT_BYTES_ONLY',buckets:first.buckets,objects:records,bytes:first.bytes})+'\n';
 phase='MANIFEST_WRITE_READBACK';
 const path=root+'manifest.json';
 cmd(['rcat',path,'--size',String(Buffer.byteLength(manifest))],cloudEnv,manifest);
 if(cmd(['cat',path])!==manifest)throw Error('Manifest readback mismatch');
 // No full or point-in-time snapshot claim: separate DB/auth and restore checks needed.
 console.log('PRODUCTION_STORAGE_OBJECT_BYTES=READBACK_VERIFIED');
 console.log('STORAGE_OBJECT_COUNT='+records.length);
 console.log('STORAGE_REUSED_OBJECT_COUNT='+reused);
 console.log('STORAGE_SOURCE_PAYLOAD_BYTES='+sourceBytes);
 // Separate verifier receives only encrypted-cloud credentials and the exact
 // archive identity, not the source S3 credentials or any object names.
 phase='INDEPENDENT_ARCHIVE_VERIFICATION';
 const verification=spawnSync(process.execPath,[fileURLToPath(new URL('./verify-production-storage-archive.mjs',import.meta.url))],{
  env:{...cloudEnv,KSOL_STORAGE_VERIFY_ACK:'VERIFY_PRODUCTION_STORAGE_ARCHIVE_ONLY',KSOL_STORAGE_VERIFY_ARCHIVE_RUN:archiveRun},
  stdio:'inherit',timeout:15*60*1000});
 if(verification.error||verification.status!==0)throw Error('Independent Storage archive verification failed');
 console.log('FULL_SUPABASE_RESTORE=NOT_VERIFIED');
 console.log('RELEASE_GATE=NO_GO');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
 main().catch(()=>{console.error('PRODUCTION_STORAGE_BACKUP_FAILURE_PHASE='+phase);console.error('PRODUCTION_STORAGE_BACKUP_NOT_VERIFIED');process.exitCode=2});
