// Review-only bounded archive reader. Explicit pinned archive, no default latest,
// no logging of decrypted payloads or rclone configuration, no destination secrets.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {isCryptRemote} from './cloud-stream-backup.mjs';
import {validateManifest,selectArchiveRun} from './verify-production-storage-archive.mjs';
import {verifiedObjectLimit} from './hosted-storage-transfer.mjs';
const ROOT='ksolcrypt:production-storage/';
function fail(){throw Error('Private archive read refused or failed')}
export function archiveEnvironment(env){
 return Object.fromEntries(Object.entries(env).filter(([key])=>
  ['PATH','HOME','TMPDIR','TEMP','SYSTEMROOT','WINDIR'].includes(key)||
  /^RCLONE_(CONFIG|CONFIG_PASS)$/.test(key)));
}
export function createHostedArchiveReader({archiveRun,manifest,env=process.env,execute=spawnSync,maxObjectBytes}){
 const limit=verifiedObjectLimit(maxObjectBytes);
 validateManifest(manifest);
 if(typeof archiveRun!=='string'||!archiveRun)fail();
 const childEnv=archiveEnvironment(env);
 if(!childEnv.RCLONE_CONFIG)fail();
 function read(args,maxBuffer){
  const r=execute('rclone',args,{env:childEnv,timeout:180000,maxBuffer,windowsHide:true,stdio:['ignore','pipe','pipe']});
  if(r.error||r.status!==0||!Buffer.isBuffer(r.stdout)||r.stdout.length>maxBuffer)fail();
  return r.stdout;
 }
 if(!isCryptRemote(read(['config','show','ksolcrypt'],1024*1024).toString('utf8'),'ksolcrypt'))fail();
 const runs=read(['lsf',ROOT,'--dirs-only'],1024*1024).toString('utf8').split(/\r?\n/);
 const selected=selectArchiveRun(runs,archiveRun);
 const prefix=ROOT+selected;
 const pinned=read(['cat',prefix+'manifest.json'],16*1024*1024);
 const actual=JSON.parse(pinned.toString('utf8'));
 validateManifest(actual);
 // Require the exact previously paired manifest, not a newly selected archive.
 if(JSON.stringify(actual)!==JSON.stringify(manifest))fail();
 const objects=new Map(actual.objects.map(o=>[o.id,{size:o.size,sha256:o.sha256}]));
 return async function readArchive(id,size){
  const record=objects.get(id);
  if(!record||size!==record.size||size>limit)fail();
  if(!read(['cat',prefix+'manifest.json'],16*1024*1024).equals(pinned))fail();
  const bytes=read(['cat',prefix+'objects/'+id],Math.max(1,size));
  if(bytes.length!==size||createHash('sha256').update(bytes).digest('hex')!==record.sha256)fail();
  return bytes;
 };
}
