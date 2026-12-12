// Review-only pure worker. No listener, scheduler, credentials or admin impersonation.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA=/^[0-9a-f]{64}$/;
const LIMIT=10485760;
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes))),x=>x.toString(16).padStart(2,'0')).join('');
const pdf=bytes=>bytes instanceof Uint8Array&&bytes.length>=8&&bytes.length<=LIMIT&&new TextDecoder().decode(bytes.subarray(0,5))==='%PDF-';
export async function prepareNextResult(backend,render){
 const job=await backend.claim();
 if(job===null)return {state:'idle'};
 if(!UUID.test(job?.attemptId)||!UUID.test(job?.claimToken)||!UUID.test(job?.requestKey)||!Number.isInteger(job.try)||job.try<1||job.try>3)throw Error('Invalid worker lease');
 let uploadStarted=false;
 try{
  const snapshot=await backend.snapshot(job);
  const design=await backend.design(snapshot);
  if(snapshot?.attemptId!==job.attemptId||!UUID.test(snapshot.studentId)||!Number.isSafeInteger(design?.version)||design.version<1||snapshot.templateVersion!==design.version||snapshot.examinations?.[0]?.attemptId!==job.attemptId)throw Error('Invalid snapshot');
  const artifact=await render(snapshot,design);
  if(artifact?.attemptId!==job.attemptId||artifact.templateVersion!==design.version||!pdf(artifact.bytes)||!SHA.test(artifact.sha256)||await hash(artifact.bytes)!==artifact.sha256)throw Error('Invalid PDF');
  // Reconfirm lease and snapshot just before the first possible write.
  const latest=await backend.snapshot(job);
  if(JSON.stringify(latest)!==JSON.stringify(snapshot))throw Error('Snapshot changed');
  const key=job.attemptId+'/v1/'+artifact.sha256+'.pdf';
  uploadStarted=true; // Even a thrown upload may have written an object.
  await backend.putImmutable(key,artifact.bytes);
  const readback=await backend.read(key,LIMIT);
  if(!pdf(readback)||readback.length!==artifact.bytes.length||await hash(readback)!==artifact.sha256)throw Error('Private PDF integrity failure');
  // A QR artifact must never fall back to the ordinary record path.
  const binding=artifact.verificationBinding;
  if(binding!==undefined&&(!binding||binding.attemptId!==job.attemptId||binding.artifactSha256!==artifact.sha256||!SHA.test(binding.tokenSha256)||typeof backend.recordWithQr!=='function'))throw Error('QR artifact binding unavailable');
  const state=binding===undefined?await backend.record(job,artifact.sha256,snapshot):await backend.recordWithQr(job,artifact.sha256,snapshot,binding.tokenSha256);
  if(state!=='prepared')throw Error('Preparation unconfirmed');
  return {state:'prepared'};
 }catch{
  // Do not log private snapshot, IDs, paths, tokens or raw server errors.
  try{
   const state=await backend.fail(job,!uploadStarted);
   if(state==='queued'||state==='needs_review')return {state};
  }catch{}
  return {state:'needs_review'};
 }
}
// Background artifacts are prepared only. No release/approval RPC is called.
