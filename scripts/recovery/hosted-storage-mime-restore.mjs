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
export async function restoreStorageMime({env=process.env,execute=spawnSync,request=fetch}={}){
 if(!recoveryTarget(env)||env.KSOL_HOSTED_STORAGE_MIME_ACK!=='RESTORE_VERIFIED_STORAGE_MIME_ONLY'||env.KSOL_HOSTED_FREE_CAPACITY_CONFIRMED!=='true'||!/^sb_secret_[A-Za-z0-9_-]{10,}$/.test(env.KSOL_RECOVERY_STORAGE_SECRET_KEY||''))fail('TARGET_OR_APPROVAL');
 const cloud=archiveEnvironment(env);
 function read(args,maxBuffer=16*1024*1024){
  const r=execute('rclone',args,{env:cloud,timeout:180000,maxBuffer,stdio:['ignore','pipe','pipe']});
  if(r.error||r.status!==0||!Buffer.isBuffer(r.stdout)||r.stdout.length>maxBuffer)fail('ARCHIVE_READ');
  return r.stdout;
 }
 // Only the independently verified 4 December 16:14 UTC backup run.
 // Never silently select a different archive if more than one candidate exists.
 const runs=read(['lsf',ROOT,'--dirs-only'],1024*1024).toString('utf8').split(/\r?\n/);
 const approved=runs.filter(s=>/^2026-12-04T16-1[4-9]-/.test(s));
 if(approved.length!==1)fail('APPROVED_STORAGE_ARCHIVE');
 const archiveRun=selectArchiveRun(runs,approved[0]);
 const raw=read(['cat',ROOT+archiveRun+'manifest.json']);
 const manifest=JSON.parse(raw.toString('utf8'));
 const ids=validateManifest(manifest);
 if(manifest.buckets.length!==6||manifest.objects.length!==82||manifest.bytes!==318623041||manifest.objects.some(o=>o.size>LIMIT))fail('STORAGE_INVENTORY');
 const files=read(['lsf',ROOT+archiveRun+'objects/','--files-only'],1024*1024).toString('utf8').split(/\r?\n/).filter(Boolean);
 if(files.length!==ids.size||new Set(files).size!==ids.size||files.some(n=>!ids.has(n)))fail('ARCHIVE_INVENTORY');
 // Compare the actual archived DB storage rows, not current source counts.
 const selected=discoverLatestVerifiedDatabaseArchive({env,execute});
 if(!/^ksol-production-2026-12-04T14-3[789]-/.test(selected.markerName))fail('APPROVED_DATABASE_ARCHIVE');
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
 const allowed=new Set(['image/png','image/webp','video/mp4','application/vnd.openxmlformats-officedocument.presentationml.presentation']);
 const original=new Map(originalObjects.map(o=>[JSON.stringify([o.bucket,o.key]),o.mime]));
 if(original.size!==82||[...original.values()].some(m=>!allowed.has(m)))fail('ARCHIVED_MIME_INVENTORY');
 const inspectTarget=createHostedCatalogInspector({env,execute});
 const api=createHostedStorageApi({projectRef:RECOVERY_REF,confirmationRef:RECOVERY_REF,secretKey:env.KSOL_RECOVERY_STORAGE_SECRET_KEY,inspectTarget,request,maxObjectBytes:LIMIT});
 const readArchive=createHostedArchiveReader({archiveRun,manifest,env,execute,maxObjectBytes:LIMIT});
 const t=recoveryTarget(env);
 const pgEnv={PATH:env.PATH,PGPASSWORD:env.KSOL_RECOVERY_DB_PASSWORD,PGSSLMODE:'verify-full',PGSSLROOTCERT:env.KSOL_RECOVERY_CA_FILE,PGCONNECT_TIMEOUT:'15'};
 function catalog(){
  const sql="BEGIN READ ONLY; SELECT json_build_object('objects',(SELECT coalesce(json_agg(json_build_object('bucket',bucket_id,'key',name,'size',metadata->>'size','mime',metadata->>'mimetype','owned',owner_id IS NOT NULL,'custom',user_metadata IS NOT NULL AND user_metadata<>'{}'::jsonb)),'[]'::json) FROM storage.objects),'private_buckets',(SELECT count(*) FROM storage.buckets WHERE public IS FALSE),'all_buckets',(SELECT count(*) FROM storage.buckets)); ROLLBACK;";
  const r=execute('psql',['--no-password','--no-psqlrc','--quiet','--tuples-only','--no-align','--host',t.host,'--port','5432','--username',t.user,'--dbname','postgres','--set','ON_ERROR_STOP=1'],{env:pgEnv,input:sql,encoding:'utf8',timeout:30000,maxBuffer:2*1024*1024});
  if(r.error||r.status!==0)fail('CATALOG_READ');
  let v;try{v=JSON.parse(r.stdout.trim());}catch{fail('CATALOG_READ');}
  if(v.private_buckets!==6||v.all_buckets!==6||!storageMetadataMatches(manifest,{buckets:manifest.buckets,objects:v.objects})||v.objects.some(o=>o.owned||o.custom))fail('CATALOG_BASELINE');
  return new Map(v.objects.map(o=>[JSON.stringify([o.bucket,o.key]),o.mime]));
 }
 let existing=catalog();
 for(const o of manifest.objects){
  const state=await inspectTarget(o.bucket,o.key);
  if(state.projectRef!==RECOVERY_REF||!state.quarantineVerified||!state.privateBucket||state.objectAbsent)fail('QUARANTINE');
 }
 let count=0,updated=0;
 for(const o of manifest.objects){
  const key=JSON.stringify([o.bucket,o.key]),mime=original.get(key);
  let current,source,after;
  try{
   current=await api.download(o.bucket,o.key,o.size);
   if(digest(current)!==o.sha256)fail('EXISTING_CHECKSUM');
   if(existing.get(key)!==mime){
    if(existing.get(key)!=='application/octet-stream')fail('UNEXPECTED_EXISTING_MIME');
    source=await readArchive(o.id,o.size);
    if(digest(source)!==o.sha256||!source.equals(current))fail('ARCHIVE_CHECKSUM');
    // Only re-upload an identical verified payload to the existing quarantined path.
    const state=await inspectTarget(o.bucket,o.key);
    if(state.projectRef!==RECOVERY_REF||!state.quarantineVerified||!state.privateBucket||state.objectAbsent)fail('QUARANTINE');
    const path=[o.bucket,...o.key.split('/')].map(p=>{
     if(!p||p==='.'||p==='..'||/[\x00-\x1f\x7f\\/%]/.test(p))fail('PATH');
     return encodeURIComponent(p);
    }).join('/');
    let response;
    try{response=await request('https://'+RECOVERY_REF+'.supabase.co/storage/v1/object/'+path,{method:'POST',headers:{apikey:env.KSOL_RECOVERY_STORAGE_SECRET_KEY,'content-type':mime,'x-upsert':'true'},body:source,redirect:'error',signal:AbortSignal.timeout(180000),cache:'no-store'});}catch{fail('MIME_API_REQUEST');}
    if(!response.ok){await response.body?.cancel().catch(()=>{});fail('MIME_API_HTTP_'+Number(response.status));}
    await response.body?.cancel().catch(()=>{});
    after=await api.download(o.bucket,o.key,o.size);
    if(digest(after)!==o.sha256)fail('UPDATED_CHECKSUM');
    existing=catalog();
    if(existing.get(key)!==mime)fail('MIME_READBACK');
    updated++;
   }
   count++;
   if(count%10===0||count===82)console.log('RECOVERY_MIME_CHECKED_COUNT='+count);
  }finally{for(const b of [current,source,after])if(Buffer.isBuffer(b))b.fill(0);}
 }
 const final=catalog();
 if(count!==82||[...original].some(([k,v])=>final.get(k)!==v)||!raw.equals(read(['cat',ROOT+archiveRun+'manifest.json'])))fail('FINAL_MIME_VERIFICATION');
 return {verifiedObjects:count,updatedObjects:updated,scope:'STORAGE_MIME_ONLY',releaseGate:'NO_GO'};
}
