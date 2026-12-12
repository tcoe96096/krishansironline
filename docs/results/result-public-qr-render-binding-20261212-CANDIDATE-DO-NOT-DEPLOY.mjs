// Candidate integration, not imported by the live worker.
// Creates a report-specific QR only in the server-side prepared renderer.
// The caller must persist the returned private binding atomically with its
// prepared artifact record, and carry it forward only when that hash is approved.
import {createVerificationCredential,projectIssuedSnapshot} from './result-public-qr-credential-20261212-CANDIDATE-DO-NOT-DEPLOY.mjs';
import {renderFixedLatestFivePrepared} from './result-fixed-latest-five-renderer-20261204-CANDIDATE-DO-NOT-DEPLOY.mjs';
export async function renderPublicVerificationPrepared(snapshot,design,deps){
 const display=projectIssuedSnapshot(snapshot);
 const credential=await createVerificationCredential();
 const artifact=await renderFixedLatestFivePrepared(snapshot,design,{...deps,verificationUrl:credential.verificationUrl});
 if(artifact.attemptId!==snapshot.attemptId||!/^[a-f0-9]{64}$/.test(artifact.sha256))throw Error('Artifact binding unavailable');
 return {
  ...artifact,
  verificationBinding:{
   attemptId:artifact.attemptId,
   // No raw token or URL is stored or logged; raw token exists in the private PDF.
   tokenSha256:credential.tokenSha256,
   artifactSha256:artifact.sha256,
   ...display
  }
 };
}
// The binding is not authorization. Public lookup must still require the
// separately verified adult/guardian authorization and current released version.
