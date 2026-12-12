// REVIEW ONLY: private worker composition. No HTTP listener, secrets, or live deployment.
import type {renderResultDocument} from './result-generation-html-20261127-CANDIDATE-DO-NOT-DEPLOY.ts';
type Snapshot=Parameters<typeof renderResultDocument>[0]&{studentId:string;templateVersion:number};
type Design=Parameters<typeof renderResultDocument>[1];
type Draft={bytes:Uint8Array;sha256:string;templateVersion:number;attemptId:string;verificationBinding?:{attemptId:string;artifactSha256:string;tokenSha256:string}};
type Request={attemptId:string;expectedVersion:number;requestKey:string};
type Approval={state:'approved';version:number;sha256:string};
type PrivateBackend={
  // Implement only with server-verified bearer identity, never browser actor claims.
  verifySuperAdmin(bearer:string):Promise<string>;
  getSnapshot(actorId:string,attemptId:string):Promise<Snapshot>;
  getPublishedDesign():Promise<Design>;
  // Immutable create: conflict must never overwrite existing bytes.
  putPrivatePdf(key:string,bytes:Uint8Array):Promise<void>;
  readPrivatePdf(key:string,maxBytes:number):Promise<Uint8Array>;
  approve(input:{actorId:string;attemptId:string;expectedVersion:number;requestKey:string;sha256:string;expectedSnapshot:Snapshot;tokenSha256?:string}):Promise<'approved'>;
};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash=async(bytes:Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(bytes))),b=>b.toString(16).padStart(2,'0')).join('');

/** Generate and approve a server-produced artifact, only after explicit admin action.
 * The renderer is isolated and the backend never accepts client-supplied scores,
 * template JSON, PDF bytes, recipient ID or object paths. Publication is separate.
 * An uncertain outcome requires status reconciliation, not automatic regeneration.
 */
export async function generateAndApprovePrivateResult(
  backend:PrivateBackend,bearer:string,request:Request,
  renderer:(snapshot:Snapshot,design:Design)=>Promise<Draft>
):Promise<Approval>{
  if(!uuid.test(request.attemptId)||!uuid.test(request.requestKey)||
    !Number.isSafeInteger(request.expectedVersion)||request.expectedVersion<1||
    !bearer)throw new Error('Invalid generation request');
  const attemptId=request.attemptId.toLowerCase();
  const actorId=await backend.verifySuperAdmin(bearer);
  if(!uuid.test(actorId))throw new Error('Authorization unavailable');
  const snapshot=await backend.getSnapshot(actorId,attemptId);
  const design=await backend.getPublishedDesign();
  if(snapshot.templateVersion!==design.version)throw new Error('Template changed; regenerate');
  if(snapshot.attemptId!==attemptId||!uuid.test(snapshot.studentId))throw new Error('Snapshot identity mismatch');
  const artifact=await renderer(snapshot,design);
  if(artifact.attemptId!==attemptId||artifact.templateVersion!==design.version||
    artifact.bytes.length<8||artifact.bytes.length>10485760||
    new TextDecoder().decode(artifact.bytes.subarray(0,5))!=='%PDF-'||
    await hash(artifact.bytes)!==artifact.sha256)throw new Error('Invalid generated artifact');
  const binding=artifact.verificationBinding;
  if(binding!==undefined&&(!binding||binding.attemptId!==attemptId||binding.artifactSha256!==artifact.sha256||! /^[a-f0-9]{64}$/.test(binding.tokenSha256)))throw new Error('Invalid QR binding');
  const key=attemptId+'/v'+request.expectedVersion+'/'+artifact.sha256+'.pdf';
  if(await backend.verifySuperAdmin(bearer)!==actorId)throw new Error('Authorization changed');
  const currentDesign=await backend.getPublishedDesign();
  if(currentDesign.version!==design.version)throw new Error('Template changed; regenerate');
  await backend.putPrivatePdf(key,artifact.bytes);
  const readback=await backend.readPrivatePdf(key,10485760);
  if(readback.length!==artifact.bytes.length||await hash(readback)!==artifact.sha256)throw new Error('Private object verification failed');
  if(await backend.verifySuperAdmin(bearer)!==actorId)throw new Error('Authorization changed');
  const approval=await backend.approve({
    actorId,attemptId,expectedVersion:request.expectedVersion,requestKey:request.requestKey,
    sha256:artifact.sha256,expectedSnapshot:snapshot,...(binding?{tokenSha256:binding.tokenSha256}:{}),
  });
  if(approval!=='approved')throw new Error('Approval not confirmed');
  return {state:'approved',version:request.expectedVersion,sha256:artifact.sha256};
}
// Activation requires a private sandboxed runtime, concrete server-only adapter,
// real JWT and Storage checks, snapshot consistency and independent recovery.
// Keep manual upload disabled until artifact content-to-recipient validation is proven.
