// Storage archive pairing and recovery-only transfer. No source credentials.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {archiveEnvironment,createHostedArchiveReader} from './hosted-archive-reader.mjs';
import {stageHostedDatabaseArchive} from './hosted-database-archive.mjs';
import {validateManifest,selectArchiveRun} from './verify-production-storage-archive.mjs';
import {storageMetadataMatches} from './reconcile-production-storage-metadata.mjs';
import {createHostedCatalogInspector} from './hosted-catalog-inspector.mjs';
import {createHostedStorageApi} from './hosted-storage-api.mjs';
import {RECOVERY_REF,recoveryTarget} from './hosted-target-preflight.mjs';
const ROOT='ksolcrypt:production-storage/';
const LIMIT=50*1024*1024;
const digest=b=>createHash('sha256').update(b).digest('hex');
function fail(s){throw Error('HOSTED_STORAGE_RESTORE_PHASE='+s)}
function decodeCopy(s){
 if(s==='\\N')return null;
 const escapes={'\\':'\\',t:'\t',n:'\n',r:'\r',b:'\b',f:'\f',v:'\v'};
 let out='';
 for(let i=0;i<s.length;i++){
  if(s[i]!=='\\'){out+=s[i];continue;}
  const c=s[++i];if(!Object.hasOwn(escapes,c))fail('COPY_ESCAPE');out+=escapes[c];
 }
 return out;
}
export function readStorageCopy(sql,table){
 if(!Buffer.isBuffer(sql)||!['buckets','objects'].includes(table)||sql.length>16*1024*1024)fail('COPY_INVALID');
 const lines=sql.toString('utf8').split('\n');
 const prefix='COPY storage.'+table+' (';
 const heads=lines.map((s,i)=>s.startsWith(prefix)?i:-1).filter(i=>i>=0);
 if(heads.length!==1)fail('COPY_MISSING');
 const i=heads[0],head=/^COPY storage\.(buckets|objects) \(([a-z_, ]+)\) FROM stdin;$/.exec(lines[i]);
 if(!head||head[1]!==table)fail('COPY_HEADER');
 const names=head[2].split(',').map(x=>x.trim());
 const wanted=table==='buckets'?['id']:['bucket_id','name','metadata'];
 if(new Set(names).size!==names.length||wanted.some(k=>!names.includes(k)))fail('COPY_COLUMNS');
 const rows=[];
 for(let j=i+1;j<lines.length;j++){
  if(lines[j]==='\\.'){
   if(table==='buckets')return rows.map(x=>x.id);
   return rows.map(x=>({bucket:x.bucket_id,key:x.name,size:String(JSON.parse(x.metadata).size)}));
  }
  const values=lines[j].split('\t');
  if(values.length!==names.length||rows.length>=10000)fail('COPY_ROW');
  rows.push(Object.fromEntries(wanted.map(k=>[k,decodeCopy(values[names.indexOf(k)])])));
 }
 fail('COPY_TERMINATOR');
}
export async function restoreStorage({env=process.env,execute=spawnSync,request=fetch}={}){
 if(!recoveryTarget(env)||env.KSOL_HOSTED_STORAGE_RESTORE_ACK!=='RESTORE_PRIVATE_STORAGE_BYTES_ONLY'||env.KSOL_HOSTED_FREE_CAPACITY_CONFIRMED!=='true'||!/^sb_secret_[A-Za-z0-9_-]{10,}$/.test(env.KSOL_RECOVERY_STORAGE_SECRET_KEY||''))fail('TARGET_OR_APPROVAL');
 const cloud=archiveEnvironment(env);
 function read(args,maxBuffer=16*1024*1024){
  const r=execute('rclone',args,{env:cloud,timeout:180000,maxBuffer,stdio:['ignore','pipe','pipe']});
  if(r.error||r.status!==0||!Buffer.isBuffer(r.stdout)||r.stdout.length>maxBuffer)fail('ARCHIVE_READ');
  return r.stdout;
 }
 // Explicit independent approval pins the exact backup pair; never select latest for a write.
 const approvedRun=env.KSOL_HOSTED_STORAGE_ARCHIVE_RUN;
 const manifestDigest=env.KSOL_HOSTED_STORAGE_MANIFEST_SHA256;
 const markerName=env.KSOL_HOSTED_DATABASE_MARKER;
 const expectedDigest=env.KSOL_HOSTED_DATABASE_SHA256;
 const expectedCount=env.KSOL_HOSTED_STORAGE_OBJECT_COUNT;
 if(!approvedRun||!markerName||!/^\d{1,5}$/.test(expectedCount||'')||
    !/^[a-f0-9]{64}$/.test(manifestDigest||'')||!/^[a-f0-9]{64}$/.test(expectedDigest||''))fail('EXACT_PAIR_APPROVAL');
 const runs=read(['lsf',ROOT,'--dirs-only'],1024*1024).toString('utf8').split(/\r?\n/);
 const archiveRun=selectArchiveRun(runs,approvedRun);
 const raw=read(['cat',ROOT+archiveRun+'manifest.json']);
 if(digest(raw)!==manifestDigest)fail('MANIFEST_DIGEST');
 const manifest=JSON.parse(raw.toString('utf8'));
 const ids=validateManifest(manifest);
 if(String(manifest.objects.length)!==expectedCount||manifest.objects.some(o=>o.size>LIMIT))fail('STORAGE_INVENTORY');
 const files=read(['lsf',ROOT+archiveRun+'objects/','--files-only'],1024*1024).toString('utf8').split(/\r?\n/).filter(Boolean);
 if(files.length!==ids.size||new Set(files).size!==ids.size||files.some(n=>!ids.has(n)))fail('ARCHIVE_INVENTORY');
 // Compare the actual archived DB storage rows, not current source counts.
 const pair=stageHostedDatabaseArchive({markerName,expectedDigest,env,execute,consumeScope:'VERIFIED_STORAGE_PAIR_ONLY',consume:({bytes})=>{
  const metadata={};
  for(const table of ['buckets','objects']){
   const r=execute('pg_restore',['--data-only','--schema=storage','--table='+table,'--no-owner','--no-acl','--file=-'],{env:{PATH:env.PATH},input:bytes,timeout:120000,maxBuffer:16*1024*1024,stdio:['pipe','pipe','pipe']});
   try{if((r.error&&r.error.code!=='EPIPE')||r.status!==0||!Buffer.isBuffer(r.stdout))fail('DB_METADATA_EXTRACT');metadata[table]=readStorageCopy(r.stdout,table);}finally{if(Buffer.isBuffer(r.stdout))r.stdout.fill(0);}
  }
  if(!storageMetadataMatches(manifest,metadata))fail('DB_STORAGE_PAIR_MISMATCH');
  return {scope:'VERIFIED_STORAGE_PAIR_ONLY',releaseGate:'NO_GO'};
 }});
 if(pair.scope!=='VERIFIED_STORAGE_PAIR_ONLY')fail('PAIR_NOT_VERIFIED');
 const inspectTarget=createHostedCatalogInspector({env,execute});
 const api=createHostedStorageApi({projectRef:RECOVERY_REF,confirmationRef:RECOVERY_REF,secretKey:env.KSOL_RECOVERY_STORAGE_SECRET_KEY,inspectTarget,request,maxObjectBytes:LIMIT});
 const readArchive=createHostedArchiveReader({archiveRun,manifest,env,execute,maxObjectBytes:LIMIT});
 // Verify the largest object first. Resume only after byte-for-byte readback;
 // never overwrite or delete anything in the recovery project.
 for(const bucket of manifest.buckets){
  const state=await inspectTarget(bucket,'__ksol_recovery_bucket_probe__');
  if(state.projectRef!==RECOVERY_REF||state.quarantineVerified!==true||!state.objectAbsent)fail('BUCKET_QUARANTINE');
  if(!state.privateBucket)await api.createPrivateBucket({bucket,approvedBuckets:manifest.buckets,quarantineVerified:true});
 }
 let count=0,bytes=0;
 for(const o of [...manifest.objects].sort((a,b)=>b.size-a.size)){
  let source,restored;
  try{
   const state=await inspectTarget(o.bucket,o.key);
   if(state.projectRef!==RECOVERY_REF||!state.quarantineVerified||!state.privateBucket)fail('DESTINATION_QUARANTINE');
   if(state.objectAbsent){
    source=await readArchive(o.id,o.size);
    if(source.length!==o.size||digest(source)!==o.sha256)fail('SOURCE_CHECKSUM');
    await api.upload({bucket:o.bucket,key:o.key,bytes:source,upsert:false});
   }
   restored=await api.download(o.bucket,o.key,o.size);
   if(restored.length!==o.size||digest(restored)!==o.sha256)fail('DESTINATION_CHECKSUM');
   count++;bytes+=o.size;
  }finally{if(Buffer.isBuffer(source))source.fill(0);if(Buffer.isBuffer(restored))restored.fill(0);}
 }
 if(count!==manifest.objects.length||bytes!==manifest.bytes||!raw.equals(read(['cat',ROOT+archiveRun+'manifest.json'])))fail('FINAL_INVENTORY');
 return {verifiedObjects:count,verifiedBytes:bytes,scope:'PRIVATE_STORAGE_BYTES_ONLY',releaseGate:'NO_GO'};
}
