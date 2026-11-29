#!/usr/bin/env node
// Production-only encrypted archive restore. No live DB credentials or writes.
import {spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {PROJECT_REFS,isCryptRemote} from './cloud-stream-backup.mjs';
import {storageMetadataMatches} from './reconcile-production-storage-metadata.mjs';
import {verifyStorageArchive,selectArchiveRun} from './verify-production-storage-archive.mjs';

const remote='ksolcrypt';
const root=remote+':production/';
const pattern=/^ksol-production-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-\d+\.dump\.verified\.json$/;
export function selectDatabaseMarker(markers,requested){
 const valid=markers.filter(n=>pattern.test(n)).sort();
 if(requested==='AUTO_LATEST'){
  if(!valid.length)throw new Error('No verified database marker found');
  return valid.at(-1);
 }
 if(typeof requested!=='string'||!pattern.test(requested)||!valid.includes(requested))
  throw new Error('Explicit verified database archive marker required');
 return requested;
}
export function pairedAutoMode(db,storage,reconcile){
 const auto=db==='AUTO_LATEST'||storage==='AUTO_LATEST';
 if(auto&&!(db==='AUTO_LATEST'&&storage==='AUTO_LATEST'&&reconcile))
  throw new Error('Automatic mode requires both AUTO_LATEST inputs and reconciliation');
 return auto;
}
function safeRead(args,maxBuffer=1024*1024){
 const p=spawnSync('rclone',args,{encoding:'utf8',timeout:60000,maxBuffer});
 if(p.error||p.status!==0)throw new Error('Encrypted remote read failed');
 return p.stdout;
}
function wait(child){
 return new Promise((resolve,reject)=>{
  child.once('error',reject);
  child.once('close',(code,signal)=>resolve(code===0&&!signal));
 });
}
async function run(){
 if(process.env.KSOL_PRODUCTION_ISOLATED_RESTORE_ACK!=='RESTORE_PRODUCTION_TO_DISPOSABLE_ONLY')
  throw new Error('Explicit isolated-only acknowledgment required');
 if(!isCryptRemote(safeRead(['config','show',remote]),remote))
  throw new Error('Encrypted remote validation failed');
 const markers=safeRead(['lsf',root,'--files-only']).split(/\r?\n/).filter(n=>pattern.test(n)).sort();
 const reconcile=process.env.KSOL_RECONCILE_STORAGE==='true';
 const requestedDb=process.env.KSOL_PRODUCTION_DB_ARCHIVE_MARKER;
 const requestedStorage=process.env.KSOL_LOCAL_STORAGE_ARCHIVE_RUN;
 const auto=pairedAutoMode(requestedDb,requestedStorage,reconcile);
 const latest=selectDatabaseMarker(markers,requestedDb);
 if(auto)console.log('PRODUCTION_ARCHIVE_SELECTION=AUTO_LATEST_PAIR_CANDIDATE');
 const marker=JSON.parse(safeRead(['cat',root+latest],131072));
 const archive=latest.slice(0,-'.verified.json'.length);
 if(marker.version!==1||marker.source!=='production'||marker.ref!==PROJECT_REFS.production||
    marker.archive!==archive||marker.scope!=='READABLE_ARCHIVE_ONLY'||
    !Number.isSafeInteger(marker.bytes)||marker.bytes<=5||
    !/^[a-f0-9]{64}$/.test(marker.sha256))
  throw new Error('Production marker invalid');
 // Hash every byte in the same stream sent to the networkless temporary DB.
 // A partial stream, failed restore, or checksum mismatch never passes.
 let manifest;
 if(reconcile){
  const selected=auto?selectArchiveRun(safeRead(['lsf',remote+':production-storage/','--dirs-only']).split(/\r?\n/),undefined):requestedStorage;
  if(!selected)throw new Error('Explicit verified Storage archive run required');
  // Verify the exact selected archive bytes; reconcile the SAME validated manifest.
  // No source or target Supabase credentials and no private values in logs.
  manifest=await verifyStorageArchive(selected);
 }
 const childEnv={...process.env};
 for(const key of Object.keys(childEnv))
  if(/^(RCLONE|PG|KSOL_DB_|KSOL_PRODUCTION_DB_)/.test(key))delete childEnv[key];
 Object.assign(childEnv,{KSOL_DISPOSABLE_RESTORE_ACK:'I_UNDERSTAND_ISOLATED_ONLY',
  KSOL_EXPECT_SUPABASE_SCHEMA:'1',KSOL_VERIFY_EXAM_CATALOG:'1',KSOL_RESTORE_VERIFY_SCOPE:'full'});
 childEnv.KSOL_STORAGE_RECONCILE_PRIVATE_FD=reconcile?'1':'0';
 const read=spawn('rclone',['cat',root+archive],{stdio:['ignore','pipe','ignore'],timeout:18*60*1000});
 const restore=spawn('bash',['scripts/recovery/restore-archive-to-disposable-postgres.sh'],
  {env:childEnv,stdio:['pipe','inherit','inherit',reconcile?'pipe':'ignore'],timeout:25*60*1000});
 const metadataChunks=[];let metadataSize=0,metadataFailed=false;
 if(reconcile){restore.stdio[3].on('data',chunk=>{metadataSize+=chunk.length;if(metadataSize>16*1024*1024){metadataFailed=true;restore.kill();read.kill();return}metadataChunks.push(chunk)});restore.stdio[3].on('error',()=>{metadataFailed=true;restore.kill();read.kill()});}
 const readDone=wait(read),restoreDone=wait(restore);
 const hash=createHash('sha256');let bytes=0,pipeFailed=false;
 read.stdout.on('data',chunk=>{bytes+=chunk.length;hash.update(chunk)});
 restore.stdin.on('error',()=>{pipeFailed=true;read.kill()});
 read.stdout.on('error',()=>{pipeFailed=true;restore.kill()});
 restore.once('close',()=>{if(!read.stdout.readableEnded)read.kill()});
 read.stdout.pipe(restore.stdin);
 try{
  const [readOK,restoreOK]=await Promise.all([readDone,restoreDone]);
  if(!readOK||!restoreOK||pipeFailed||bytes!==marker.bytes||hash.digest('hex')!==marker.sha256)
   throw new Error('Production isolated restore or archive integrity check failed');
 }finally{
  if(read.exitCode===null)read.kill();
  if(restore.exitCode===null)restore.kill();
 }
 if(reconcile){
  if(metadataFailed||!storageMetadataMatches(manifest,JSON.parse(Buffer.concat(metadataChunks).toString('utf8'))))throw new Error('Storage metadata reconciliation failed');
  console.log('PRODUCTION_STORAGE_METADATA_RECONCILIATION=VERIFIED');
  console.log('PRODUCTION_PAIRED_DB_RESTORE_AND_STORAGE_ARCHIVE_INTEGRITY=VERIFIED');
 }
 console.log('PRODUCTION_ISOLATED_DATABASE_RESTORE=VERIFIED');
 console.log('FULL_SUPABASE_RESTORE=NOT_VERIFIED');
 console.log('RELEASE_GATE=NO_GO');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
 run().catch(()=>{console.error('PRODUCTION_ISOLATED_RESTORE_NOT_VERIFIED');process.exitCode=2});
