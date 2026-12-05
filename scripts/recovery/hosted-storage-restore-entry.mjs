// Storage archive pairing and recovery-only transfer. No source credentials.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {archiveEnvironment,createHostedArchiveReader} from './hosted-archive-reader.mjs';
import {discoverLatestVerifiedDatabaseArchive,stageHostedDatabaseArchive} from './hosted-database-archive.mjs';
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
export function readStorageCopy(sql,table,{includeMime=false}={}){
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
   return rows.map(x=>{const m=JSON.parse(x.metadata);return {bucket:x.bucket_id,key:x.name,size:String(m.size),...(includeMime?{mime:m.mimetype}:{})};});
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
 // Only the independently verified 5 December backup runs 47541078327 and 47541113721.
 // Never silently select a different archive if more than one candidate exists.
 const runs=read(['lsf',ROOT,'--dirs-only'],1024*1024).toString('utf8').split(/\r?\n/);
 const approved=runs.filter(s=>/^2026-12-05T16-(?:19|2[0-9]|3[01])-/.test(s));
 if(approved.length!==1)fail('APPROVED_STORAGE_ARCHIVE');
 const archiveRun=selectArchiveRun(runs,approved[0]);
 const raw=read(['cat',ROOT+archiveRun+'manifest.json']);
 const manifest=JSON.parse(raw.toString('utf8'));
 const ids=validateManifest(manifest);
 if(manifest.buckets.length!==6||manifest.objects.length!==95||manifest.bytes!==368958372||manifest.objects.some(o=>o.size>LIMIT))fail('STORAGE_INVENTORY');
 const files=read(['lsf',ROOT+archiveRun+'objects/','--files-only'],1024*1024).toString('utf8').split(/\r?\n/).filter(Boolean);
 if(files.length!==ids.size||new Set(files).size!==ids.size||files.some(n=>!ids.has(n)))fail('ARCHIVE_INVENTORY');
 // Compare the actual archived DB storage rows, not current source counts.
 const selected=discoverLatestVerifiedDatabaseArchive({env,execute});
 if(!/^ksol-production-2026-12-05T16-17-/.test(selected.markerName))fail('APPROVED_DATABASE_ARCHIVE');
 let originalObjects;
 const pair=stageHostedDatabaseArchive({...selected,env,execute,consume:({bytes})=>{
  const metadata={};
  for(const table of ['buckets','objects']){
   const r=execute('pg_restore',['--data-only','--schema=storage','--table='+table,'--no-owner','--no-acl','--file=-'],{env:{PATH:env.PATH},input:bytes,timeout:120000,maxBuffer:16*1024*1024,stdio:['pipe','pipe','pipe']});
   try{if((r.error&&r.error.code!=='EPIPE')||r.status!==0||!Buffer.isBuffer(r.stdout))fail('DB_METADATA_EXTRACT');metadata[table]=readStorageCopy(r.stdout,table,{includeMime:true});}finally{if(Buffer.isBuffer(r.stdout))r.stdout.fill(0);}
  }
  if(!storageMetadataMatches(manifest,metadata))fail('DB_STORAGE_PAIR_MISMATCH');
  originalObjects=metadata.objects;
  return {scope:'VERIFIED_STORAGE_PAIR_ONLY',releaseGate:'NO_GO'};
 }});
 if(pair.scope!=='VERIFIED_STORAGE_PAIR_ONLY')fail('PAIR_NOT_VERIFIED');
 const original=new Map(originalObjects.map(o=>[JSON.stringify([o.bucket,o.key]),o.mime]));
 const allowedMime=new Set(['application/pdf','image/png','image/webp','video/mp4','application/vnd.openxmlformats-officedocument.presentationml.presentation']);
 if(original.size!==manifest.objects.length||[...original.values()].some(m=>!allowedMime.has(m)))fail('ARCHIVED_MIME_INVENTORY');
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
 // Read-only inventory first; prioritize only objects still absent.
 const ordered=[];
 async function checked(label,fn,retry=true){
  for(let i=0;i<(retry?3:1);i++){
   try{return await fn();}catch(e){
    if(i===(retry?2:0))fail(label);
    await new Promise(resolve=>setTimeout(resolve,1000*(i+1)));
   }
  }
 }
 for(const o of manifest.objects){
  const state=await checked('CATALOG_READ',()=>inspectTarget(o.bucket,o.key));
  if(state.projectRef!==RECOVERY_REF||!state.quarantineVerified||!state.privateBucket)fail('DESTINATION_QUARANTINE');
  ordered.push({o,missing:state.objectAbsent});
 }
 console.log('RECOVERY_PRESENT_OBJECTS='+ordered.filter(x=>!x.missing).length);
 console.log('RECOVERY_MISSING_OBJECTS='+ordered.filter(x=>x.missing).length);
 ordered.sort((a,b)=>Number(b.missing)-Number(a.missing)||b.o.size-a.o.size);
 let count=0,bytes=0;
 for(const {o} of ordered){
  let source,restored;
  const mime=original.get(JSON.stringify([o.bucket,o.key]));
  try{
   const state=await checked('CATALOG_READ',()=>inspectTarget(o.bucket,o.key));
   if(state.projectRef!==RECOVERY_REF||!state.quarantineVerified||!state.privateBucket)fail('DESTINATION_QUARANTINE');
   if(state.objectAbsent){
    source=await checked('SOURCE_ARCHIVE_READ',()=>readArchive(o.id,o.size));
    if(source.length!==o.size||digest(source)!==o.sha256)fail('SOURCE_CHECKSUM');
    // Never retry a write blindly. A lost response may follow a completed upload.
    let uploaded=false;
    for(let attempt=0;attempt<3;attempt++){
     const current=await checked('CATALOG_BEFORE_UPLOAD',()=>inspectTarget(o.bucket,o.key));
     if(current.projectRef!==RECOVERY_REF||!current.quarantineVerified||!current.privateBucket)fail('DESTINATION_QUARANTINE');
     if(!current.objectAbsent){uploaded=true;break;}
     try{await api.upload({bucket:o.bucket,key:o.key,bytes:source,upsert:false,contentType:mime});uploaded=true;break;}
     catch(e){
      const message=String(e?.message||'');
      if(/HTTP_(400|401|403|413|422)$/.test(message))fail('UPLOAD_'+message.match(/HTTP_(\d+)$/)[1]);
      if(attempt===2){
       const final=await checked('CATALOG_AFTER_UPLOAD',()=>inspectTarget(o.bucket,o.key));
       if(final.projectRef!==RECOVERY_REF||!final.quarantineVerified||!final.privateBucket||final.objectAbsent)fail('UPLOAD_NOT_CONFIRMED');
       uploaded=true;break;
      }
      await new Promise(resolve=>setTimeout(resolve,2000*(attempt+1)));
     }
    }
    if(!uploaded)fail('UPLOAD_NOT_CONFIRMED');
   }
   restored=await checked('DESTINATION_READBACK',()=>api.download(o.bucket,o.key,o.size,mime));
   if(restored.length!==o.size||digest(restored)!==o.sha256)fail('DESTINATION_CHECKSUM');
   count++;bytes+=o.size;
   if(count<=3||count%10===0||count===manifest.objects.length)console.log('RECOVERY_CHECKSUM_VERIFIED_COUNT='+count);
  }finally{if(Buffer.isBuffer(source))source.fill(0);if(Buffer.isBuffer(restored))restored.fill(0);}
 }
 if(count!==manifest.objects.length||bytes!==manifest.bytes||!raw.equals(read(['cat',ROOT+archiveRun+'manifest.json'])))fail('FINAL_INVENTORY');
 return {verifiedObjects:count,verifiedBytes:bytes,scope:'PRIVATE_STORAGE_BYTES_ONLY',releaseGate:'NO_GO'};
}
