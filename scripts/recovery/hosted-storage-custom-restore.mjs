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
export function readStorageCopy(sql,table,{includeMime=false,includeCustom=false}={}){
 if(!Buffer.isBuffer(sql)||!['buckets','objects'].includes(table)||sql.length>16*1024*1024)fail('COPY_INVALID');
 const lines=sql.toString('utf8').split('\n');
 const prefix='COPY storage.'+table+' (';
 const heads=lines.map((s,i)=>s.startsWith(prefix)?i:-1).filter(i=>i>=0);
 if(heads.length!==1)fail('COPY_MISSING');
 const i=heads[0],head=/^COPY storage\.(buckets|objects) \(([a-z_, ]+)\) FROM stdin;$/.exec(lines[i]);
 if(!head||head[1]!==table)fail('COPY_HEADER');
 const names=head[2].split(',').map(x=>x.trim());
 const wanted=table==='buckets'?['id']:['bucket_id','name','metadata',...(includeCustom?['user_metadata']:[])];
 if(new Set(names).size!==names.length||wanted.some(k=>!names.includes(k)))fail('COPY_COLUMNS');
 const rows=[];
 for(let j=i+1;j<lines.length;j++){
  if(lines[j]==='\\.'){
   if(table==='buckets')return rows.map(x=>x.id);
   return rows.map(x=>{const m=JSON.parse(x.metadata);return {bucket:x.bucket_id,key:x.name,size:String(m.size),...(includeMime?{mime:m.mimetype}:{}),...(includeCustom?{custom:x.user_metadata===null?null:JSON.parse(x.user_metadata)}:{})};});
  }
  const values=lines[j].split('\t');
  if(values.length!==names.length||rows.length>=10000)fail('COPY_ROW');
  rows.push(Object.fromEntries(wanted.map(k=>[k,decodeCopy(values[names.indexOf(k)])])));
 }
 fail('COPY_TERMINATOR');
}
export async function restoreStorageCustomMetadata({env=process.env,execute=spawnSync,request=fetch}={}){
 if(!recoveryTarget(env)||env.KSOL_HOSTED_STORAGE_CUSTOM_ACK!=='RESTORE_VERIFIED_STORAGE_CUSTOM_METADATA_ONLY'||env.KSOL_HOSTED_FREE_CAPACITY_CONFIRMED!=='true'||!/^sb_secret_[A-Za-z0-9_-]{10,}$/.test(env.KSOL_RECOVERY_STORAGE_SECRET_KEY||''))fail('TARGET_OR_APPROVAL');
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
   try{if((r.error&&r.error.code!=='EPIPE')||r.status!==0||!Buffer.isBuffer(r.stdout))fail('DB_METADATA_EXTRACT');metadata[table]=readStorageCopy(r.stdout,table,{includeMime:true,includeCustom:true});}finally{if(Buffer.isBuffer(r.stdout))r.stdout.fill(0);}
  }
  if(!storageMetadataMatches(manifest,metadata))fail('DB_STORAGE_PAIR_MISMATCH');
  originalObjects=metadata.objects;
  return {scope:'VERIFIED_STORAGE_PAIR_ONLY',releaseGate:'NO_GO'};
 }});
 if(pair.scope!=='VERIFIED_STORAGE_PAIR_ONLY')fail('PAIR_NOT_VERIFIED');
 const originals=originalObjects.filter(o=>o.custom!==null&&typeof o.custom==='object'&&!Array.isArray(o.custom)&&Object.keys(o.custom).length>0);
 if(originalObjects.length!==82||originals.length!==1)fail('CUSTOM_METADATA_COUNT');
 const original=originals[0];
 if(original.bucket!=='visual-studio-media'||!['image/png','image/webp','video/mp4','application/vnd.openxmlformats-officedocument.presentationml.presentation'].includes(original.mime))fail('CUSTOM_METADATA_SCOPE');
 const custom=JSON.stringify(original.custom);
 if(Buffer.byteLength(custom)>2048)fail('CUSTOM_METADATA_LIMIT');
 const o=manifest.objects.find(x=>x.bucket===original.bucket&&x.key===original.key);
 if(!o||o.size>16*1024*1024||String(o.size)!==original.size)fail('OBJECT_SCOPE');
 const inspectTarget=createHostedCatalogInspector({env,execute});
 const api=createHostedStorageApi({projectRef:RECOVERY_REF,confirmationRef:RECOVERY_REF,secretKey:env.KSOL_RECOVERY_STORAGE_SECRET_KEY,inspectTarget,request,maxObjectBytes:LIMIT});
 const readArchive=createHostedArchiveReader({archiveRun,manifest,env,execute,maxObjectBytes:LIMIT});
 const t=recoveryTarget(env);
 const pgEnv={PATH:env.PATH,PGPASSWORD:env.KSOL_RECOVERY_DB_PASSWORD,PGSSLMODE:'verify-full',PGSSLROOTCERT:env.KSOL_RECOVERY_CA_FILE,PGCONNECT_TIMEOUT:'15'};
 // Never print object paths, metadata, identities or raw database errors.
 const literal=s=>"convert_from(decode('"+Buffer.from(s).toString('hex')+"','hex'),'UTF8')";
 function catalog(){
  const sql="BEGIN READ ONLY; SELECT json_build_object('files',(SELECT count(*) FROM storage.objects),'private_buckets',(SELECT count(*) FROM storage.buckets WHERE NOT public),'buckets',(SELECT count(*) FROM storage.buckets),'generic',(SELECT count(*) FROM storage.objects WHERE metadata->>'mimetype'='application/octet-stream'),'owned',(SELECT count(*) FROM storage.objects WHERE owner_id IS NOT NULL),'custom_count',(SELECT count(*) FROM storage.objects WHERE user_metadata IS NOT NULL AND user_metadata<>'{}'::jsonb),'match',(SELECT count(*) FROM storage.objects WHERE bucket_id="+literal(o.bucket)+" AND name="+literal(o.key)+" AND metadata->>'size'="+literal(String(o.size))+" AND metadata->>'mimetype'="+literal(original.mime)+" AND user_metadata="+literal(custom)+"::jsonb),'present',(SELECT count(*) FROM storage.objects WHERE bucket_id="+literal(o.bucket)+" AND name="+literal(o.key)+" AND metadata->>'size'="+literal(String(o.size))+" AND metadata->>'mimetype'="+literal(original.mime)+")); ROLLBACK;";
  const r=execute('psql',['--no-password','--no-psqlrc','--quiet','--tuples-only','--no-align','--host',t.host,'--port','5432','--username',t.user,'--dbname','postgres','--set','ON_ERROR_STOP=1'],{env:pgEnv,input:sql,encoding:'utf8',timeout:30000,maxBuffer:1024*1024});
  if(r.error||r.status!==0)fail('CATALOG_READ');
  let v;try{v=JSON.parse(r.stdout.trim());}catch{fail('CATALOG_READ');}
  if(v.files!==82||v.private_buckets!==6||v.buckets!==6||v.generic!==0||v.owned!==0||v.present!==1||v.custom_count>1||v.custom_count!==v.match)fail('CATALOG_BASELINE');
  return v;
 }
 async function guarded(){
  const s=await inspectTarget(o.bucket,o.key);
  if(s.projectRef!==RECOVERY_REF||!s.quarantineVerified||!s.privateBucket||s.objectAbsent)fail('QUARANTINE');
 }
 await guarded();
 const before=catalog();
 let source,current,after;
 try{
  source=await readArchive(o.id,o.size);
  current=await api.download(o.bucket,o.key,o.size);
  if(digest(source)!==o.sha256||digest(current)!==o.sha256||!source.equals(current))fail('CHECKSUM');
  if(before.match!==1){
   await guarded();
   const path=[o.bucket,...o.key.split('/')].map(p=>{
    if(!p||p==='.'||p==='..'||/[\x00-\x1f\x7f\\/%]/.test(p))fail('PATH');
    return encodeURIComponent(p);
   }).join('/');
   let response;
   try{response=await request('https://'+RECOVERY_REF+'.supabase.co/storage/v1/object/'+path,{method:'PUT',headers:{apikey:env.KSOL_RECOVERY_STORAGE_SECRET_KEY,'content-type':original.mime,'x-metadata':Buffer.from(custom,'utf8').toString('base64')},body:source,redirect:'error',signal:AbortSignal.timeout(180000),cache:'no-store'});}catch{fail('CUSTOM_API_REQUEST');}
   if(!response.ok){await response.body?.cancel().catch(()=>{});fail('CUSTOM_API_HTTP_'+Number(response.status));}
   await response.body?.cancel().catch(()=>{});
  }
  await guarded();
  after=await api.download(o.bucket,o.key,o.size);
  if(digest(after)!==o.sha256||!after.equals(source)||catalog().match!==1||!raw.equals(read(['cat',ROOT+archiveRun+'manifest.json'])))fail('CUSTOM_METADATA_VERIFY');
  return {verifiedObjects:1,updatedObjects:before.match===1?0:1,scope:'CUSTOM_METADATA_ONLY',releaseGate:'NO_GO'};
 }finally{for(const b of [source,current,after])if(Buffer.isBuffer(b))b.fill(0);}
}
