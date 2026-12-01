#!/usr/bin/env node
// Cloud CI synthetic-only helper. Loopback is inside the disposable cloud runner.
// No operator PC restore, production archives, or production/Preview connection.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isCryptRemote} from './cloud-stream-backup.mjs';
import {validateManifest} from './verify-production-storage-archive.mjs';

const BASE='http://127.0.0.1:54321/storage/v1/';
const ROOT='ksolcrypt:production-storage/';
const MAX_OBJECT=64*1024*1024;
const runPattern=/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[a-f0-9-]{36}\/$/;
export function objectPath(bucket,key){
 const segments=[bucket,...key.split('/')];
 if(!segments.every(x=>x&&x!=='.'&&x!=='..'&&!/[\\\x00-\x1f\x7f]/.test(x)))throw Error('Invalid object path');
 return 'object/'+segments.map(encodeURIComponent).join('/');
}
export function exactBytes(data,obj){
 return data.length===obj.size&&createHash('sha256').update(data).digest('hex')===obj.sha256;
}
function cloudRead(args,maxBuffer=16*1024*1024){
 const env={...process.env};
 delete env.KSOL_LOCAL_STORAGE_SERVICE_KEY;
 delete env.KSOL_LOCAL_ANON_KEY;
 const r=spawnSync('rclone',args,{env,maxBuffer,timeout:120000,stdio:['ignore','pipe','ignore']});
 if(r.error||r.status!==0)throw Error('Archive read failed');
 return r.stdout;
}
export function cloudSyntheticContext(env){
 return env.GITHUB_ACTIONS==='true' && env.RUNNER_OS==='Linux' &&
  env.KSOL_SYNTHETIC_REHEARSAL==='true' && !!env.RUNNER_TEMP &&
  env.RCLONE_CONFIG===env.RUNNER_TEMP+'/ksol-synthetic-rclone.conf';
}
async function run(){
 if(!cloudSyntheticContext(process.env))throw Error('Owner PC restore retired; cloud synthetic CI only');
 if(process.env.KSOL_LOCAL_STORAGE_RESTORE_ACK!=='RESTORE_TO_FRESH_ENCRYPTED_LOCAL_STACK_ONLY')
  throw Error('Synthetic isolated acknowledgment required');
 const config=cloudRead(['config','show']).toString();
 const sections=[...config.matchAll(/^\[([^\]]+)\]$/gm)].map(m=>m[1]).sort();
 const remote=config.split(/\r?\n/).find(line=>/^\s*remote\s*=/.test(line))?.split('=')[1]?.trim();
 if(sections.join(',')!=='ksolcrypt,ksolsyntheticlocal'||
    !/^\s*type\s*=\s*local\s*$/m.test(config)||
    remote!=='ksolsyntheticlocal:'+process.env.RUNNER_TEMP+'/ksol-synthetic-encrypted')
  throw Error('Only disposable synthetic cloud fixture config permitted');
 const key=process.env.KSOL_LOCAL_STORAGE_SERVICE_KEY;
 const anon=process.env.KSOL_LOCAL_ANON_KEY;
 if(!key||!anon||key===anon)throw Error('Distinct local service and anonymous keys required');
 // Do not accept configurable hosts, follow redirects, or use live credentials.
 async function request(path,method='GET',body,headers={}){
  const url=new URL(path,BASE);
  if(url.origin!=='http://127.0.0.1:54321'||!url.pathname.startsWith('/storage/v1/'))
   throw Error('Nonlocal target rejected');
  const response=await fetch(url,{method,body,redirect:'error',signal:AbortSignal.timeout(120000),
   headers:{apikey:key,Authorization:'Bearer '+key,...headers}});
  if(!response.ok){await response.body?.cancel();throw Error('Local Storage operation failed')}
  return response;
 }
 if(!isCryptRemote(cloudRead(['config','show','ksolcrypt']).toString(),'ksolcrypt'))throw Error('Crypt remote required');
 const runs=cloudRead(['lsf',ROOT,'--dirs-only']).toString().split(/\r?\n/).filter(n=>runPattern.test(n)).sort();
 if(!runs.length)throw Error('No archive found');
 const selected=process.env.KSOL_LOCAL_STORAGE_ARCHIVE_RUN;
 if(selected!=='2026-11-27T00-00-00-000Z-00000000-0000-4000-8000-000000000000/'||!runPattern.test(selected)||!runs.includes(selected))
  throw Error('Explicit verified Storage archive run required');
 const prefix=ROOT+selected;
 const manifestText=cloudRead(['cat',prefix+'manifest.json']).toString();
 const manifest=JSON.parse(manifestText);
 const ids=validateManifest(manifest);
 if(manifest.buckets.length!==1||manifest.buckets[0]!=='ksol-synthetic-recovery'||manifest.objects.length!==1||manifest.objects[0].key!=='folder/sample.txt')throw Error('Only fixed synthetic fixture permitted');
 if(manifest.objects.some(o=>o.size>MAX_OBJECT))throw Error('Local per-object memory bound exceeded');
 const names=ids.size?cloudRead(['lsf',prefix+'objects/','--files-only']).toString().split(/\r?\n/).filter(Boolean):[];
 if(names.length!==ids.size||new Set(names).size!==ids.size||names.some(n=>!ids.has(n)))throw Error('Archive inventory mismatch');
 const existing=await (await request('bucket')).json();
 if(!Array.isArray(existing)||existing.length)throw Error('Target must have no buckets');
 // Restore only byte payloads; do not invent original ACLs, owners or MIME metadata.
 for(const bucket of manifest.buckets){
  await (await request('bucket','POST',JSON.stringify({id:bucket,name:bucket,public:false}),
   {'Content-Type':'application/json'})).body?.cancel();
 }
 for(const obj of manifest.objects){
  const data=cloudRead(['cat',prefix+'objects/'+obj.id],MAX_OBJECT+1024);
  if(!exactBytes(data,obj))throw Error('Archive object failed integrity check');
  const path=objectPath(obj.bucket,obj.key);
  await (await request(path,'POST',data,{'Content-Type':'application/octet-stream','x-upsert':'false'})).body?.cancel();
  const response=await request('object/authenticated/'+path.slice('object/'.length));
  const hash=createHash('sha256');let size=0;
  for await(const chunk of response.body){
   size+=chunk.length;
   if(size>obj.size)throw Error('Restored object exceeds expected size');
   hash.update(chunk);
  }
  if(size!==obj.size||hash.digest('hex')!==obj.sha256)throw Error('Restored object checksum mismatch');
  // An actual local API denial, with the local anon key rather than the service key.
  // Do not confuse network/server failures or a redirect with authorization denial.
  const denied=await fetch(new URL('object/authenticated/'+path.slice('object/'.length),BASE),{
   redirect:'error',signal:AbortSignal.timeout(30000),headers:{apikey:anon,Authorization:'Bearer '+anon}});
  const deniedStatus=denied.status; await denied.body?.cancel();
  if(![400,401,403,404].includes(deniedStatus))throw Error('Anonymous restored object access was not denied');
 }
 if(cloudRead(['cat',prefix+'manifest.json']).toString()!==manifestText)throw Error('Archive manifest changed during restore');
 const buckets=await (await request('bucket')).json();
 if(!Array.isArray(buckets)||buckets.length!==manifest.buckets.length||
  buckets.some(b=>b.public!==false||!manifest.buckets.includes(b.id)))throw Error('Private bucket verification failed');
 console.log('LOCAL_STORAGE_PAYLOAD_RESTORE=VERIFIED');
 console.log('STORAGE_OBJECT_COUNT='+ids.size);
 console.log('LOCAL_RESTORED_OBJECT_ANON_DENIAL='+ (ids.size>0?'VERIFIED':'NO_OBJECTS_TO_TEST'));
 console.log('ORIGINAL_STORAGE_PERMISSIONS_AND_METADATA=NOT_VERIFIED');
 console.log('AUTH_RUNTIME=NOT_VERIFIED');
 console.log('FULL_SUPABASE_RESTORE=NOT_VERIFIED');
 console.log('RELEASE_GATE=NO_GO');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
 run().catch(()=>{console.error('LOCAL_STORAGE_PAYLOAD_RESTORE_NOT_VERIFIED');process.exitCode=2});
