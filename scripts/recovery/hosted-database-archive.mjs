// Hosted database recovery: verified encrypted archive -> private runner memory.
// Read-only; never connects to Production or writes to a database.
// This deliberately does not execute pg_restore SQL against a managed service.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {PROJECT_REFS,isCryptRemote} from './cloud-stream-backup.mjs';
import {archiveEnvironment} from './hosted-archive-reader.mjs';
import {inventoryPublicTableData} from './hosted-database-plan.mjs';
const ROOT='ksolcrypt:production/';
const MARKER=/^ksol-production-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-\d+\.dump\.verified\.json$/;
const MAX_ARCHIVE=128*1024*1024;
const MAX_TOC=16*1024*1024;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function refuse(phase='VALIDATION'){throw Error('HOSTED_ARCHIVE_PHASE='+phase)}
// Discovery is for read-only staging only; a future write must use a separately
// approved exact marker and digest. Never log marker names or cloud paths.
export function discoverLatestVerifiedDatabaseArchive({env=process.env,execute=spawnSync}={}){
 const remoteEnv=archiveEnvironment(env);
 if(!remoteEnv.RCLONE_CONFIG)refuse();
 function read(args,maxBuffer){
  const r=execute('rclone',args,{env:remoteEnv,timeout:60000,maxBuffer,stdio:['ignore','pipe','pipe']});
  if(r.error||r.status!==0||!Buffer.isBuffer(r.stdout)||r.stdout.length>maxBuffer)refuse(args[0]==='config'?'CRYPT_CONFIG_READ':args[0]==='lsf'?'CLOUD_LIST':args[1]?.endsWith('.verified.json')?'MARKER_READ':'ARCHIVE_READ');
  return r.stdout.toString('utf8');
 }
 if(!isCryptRemote(read(['config','show','ksolcrypt'],1024*1024),'ksolcrypt'))refuse();
 const names=read(['lsf',ROOT,'--files-only'],1024*1024).split(/\r?\n/).filter(n=>MARKER.test(n)).sort();
 if(!names.length)refuse('NO_VERIFIED_MARKER');
 const markerName=names.at(-1);
 let marker;try{marker=JSON.parse(read(['cat',ROOT+markerName],131072))}catch{refuse();}
 if(marker?.version!==1||marker.source!=='production'||marker.ref!==PROJECT_REFS.production||
 marker.archive!==markerName.slice(0,-'.verified.json'.length)||marker.scope!=='READABLE_ARCHIVE_ONLY'||
 !/^[a-f0-9]{64}$/.test(marker.sha256||'')||!Number.isSafeInteger(marker.bytes)||marker.bytes<=5||marker.bytes>MAX_ARCHIVE)refuse();
 return {markerName,expectedDigest:marker.sha256};
}
export function stageHostedDatabaseArchive({markerName,expectedDigest,env=process.env,execute=spawnSync,consume}){
 if(typeof markerName!=='string'||!MARKER.test(markerName)||
 typeof expectedDigest!=='string'||!/^[a-f0-9]{64}$/.test(expectedDigest))refuse();
 const remoteEnv=archiveEnvironment(env);
 if(!remoteEnv.RCLONE_CONFIG)refuse();
 function read(args,maxBuffer){
  const r=execute('rclone',args,{env:remoteEnv,timeout:120000,maxBuffer,stdio:['ignore','pipe','pipe']});
  if(r.error||r.status!==0||!Buffer.isBuffer(r.stdout)||r.stdout.length>maxBuffer)refuse(args[0]==='config'?'CRYPT_CONFIG_READ':args[0]==='lsf'?'CLOUD_LIST':args[1]?.endsWith('.verified.json')?'MARKER_READ':'ARCHIVE_READ');
  return r.stdout;
 }
 if(!isCryptRemote(read(['config','show','ksolcrypt'],1024*1024).toString('utf8'),'ksolcrypt'))refuse();
 const rawMarker=read(['cat',ROOT+markerName],131072);
 let marker;try{marker=JSON.parse(rawMarker.toString('utf8'))}catch{refuse();}
 const archive=markerName.slice(0,-'.verified.json'.length);
 if(marker?.version!==1||marker.source!=='production'||marker.ref!==PROJECT_REFS.production||
 marker.archive!==archive||marker.scope!=='READABLE_ARCHIVE_ONLY'||marker.sha256!==expectedDigest||
 !Number.isSafeInteger(marker.bytes)||marker.bytes<=5||marker.bytes>MAX_ARCHIVE)refuse();
 const bytes=read(['cat',ROOT+archive],marker.bytes);
 try{
  if(bytes.length!==marker.bytes||hash(bytes)!==expectedDigest||
    bytes.subarray(0,5).toString('ascii')!=='PGDMP')refuse();
  // pg_restore --list only. No SQL execution, database address, or inherited credentials.
  const toc=execute('pg_restore',['--list'],{env:{PATH:env.PATH},input:bytes,
   timeout:60000,maxBuffer:MAX_TOC,stdio:['pipe','pipe','pipe']});
  // pg_restore --list may exit successfully before consuming the complete stdin.
  // Full bytes were already SHA-256 checked above; tolerate only that closed pipe.
  if((toc.error&&toc.error.code!=='EPIPE')||toc.status!==0||!Buffer.isBuffer(toc.stdout)||toc.stdout.length>MAX_TOC)refuse('PG_RESTORE_LIST');
  const inventory=inventoryPublicTableData(toc.stdout.toString('utf8'));
  if(!inventory.candidates.length)refuse('EMPTY_PUBLIC_INVENTORY');
  if(!read(['cat',ROOT+markerName],131072).equals(rawMarker))refuse('MARKER_CHANGED');
  if(consume!==undefined){
   if(typeof consume!=='function')refuse();
   const result=consume({bytes,toc:toc.stdout.toString('utf8')});
   if(!result||!['QUARANTINED_APPLICATION_TABLES_ONLY','QUARANTINED_AUTH_ACCOUNTS_ONLY','VERIFIED_STORAGE_PAIR_ONLY','QUARANTINED_FUNCTION_DEFINITIONS_ONLY','QUARANTINED_POLICIES_DISABLED_TRIGGERS'].includes(result.scope)||result.releaseGate!=='NO_GO')refuse();
   return result;
  }
  // Return inventory and digest only. No decrypted dump, SQL, row data or credentials.
  return {archiveDigest:expectedDigest,archiveBytes:marker.bytes,
   publicTableDataCount:inventory.candidates.length,excludedCount:inventory.excludedCount,
   scope:'VERIFIED_ARCHIVE_INVENTORY_ONLY',databaseRecovery:'NOT_VERIFIED',releaseGate:'NO_GO'};
 }finally{bytes.fill(0);}
}
