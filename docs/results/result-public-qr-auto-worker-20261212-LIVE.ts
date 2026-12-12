// Signed GitHub worker entrypoint. DB opt-in is authoritative.
// No admin identity, no publication and no client-selected attempt or score.
import PDFDocument from 'npm:pdfkit@0.17.2';
import QRCode from 'npm:qrcode@1.5.4';
import {verifyScheduledWorker} from './result-automatic-github-oidc-CANDIDATE-DO-NOT-DEPLOY.ts';
import {prepareNextResult} from './result-automatic-worker-CANDIDATE-DO-NOT-DEPLOY.mjs';
import {createAutomaticPreparationBackend} from './result-automatic-worker-adapter-CANDIDATE-DO-NOT-DEPLOY.mjs';
import {renderFixedLatestFivePrepared} from './result-fixed-latest-five-renderer-20261204-CANDIDATE-DO-NOT-DEPLOY.mjs';
import {verifiedAsset} from './verified-public-assets.ts';
import {renderPublicVerificationPrepared} from './result-public-qr-render-binding-20261212-CANDIDATE-DO-NOT-DEPLOY.mjs';
// New automatic PDFs carry a unique verification link. Existing private access is preserved.
const PUBLIC_QR_ISSUANCE_ENABLED=true;
const URL_BASE='https://vsqwlkqqsxcehvdsdbna.supabase.co';
const env=(n:string)=>Deno.env.get(n)||'';
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
Deno.serve(async req=>{
 if(req.method!=='POST'||req.headers.has('origin'))return reply(403,{error:'Server only'});
 if(env('SUPABASE_URL').replace(/\/+$/,'')!==URL_BASE)return reply(423,{error:'Wrong project'});
 const token=req.headers.get('x-ksol-worker-oidc')||'';
 const verified=await verifyScheduledWorker(token,true);
 if(!verified.ok)return reply(403,{error:'Not authorized'});
 // Edge gateway may represent a zero-byte POST as a non-null stream.
 // Check actual bytes rather than the existence of a body object.
 if(req.body){
  const reader=req.body.getReader();
  try{
   for(;;){const {done,value}=await reader.read();if(done)break;if(value?.byteLength){await reader.cancel();return reply(400,{error:'Empty body required'});}}
  }catch{return reply(400,{error:'Invalid request body'});}
  finally{reader.releaseLock();}
 }
 // A push may only exercise authentication. No data access or mutation.
 if(verified.event==='push')return reply(200,{state:'authenticated_only',worker_enabled:false});
 const slot=req.headers.get('x-ksol-worker-slot')||'1';
 if(!/^[1-7]$/.test(slot))return reply(400,{error:'Invalid dispatch slot'});
 try{
  const serviceKey=env('SUPABASE_SERVICE_ROLE_KEY');
  if(!serviceKey)return reply(503,{error:'Worker configuration unavailable'});
  const r=await fetch(URL_BASE+'/rest/v1/rpc/ksol_dispatch_automatic_result_slot',{
   method:'POST',headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},
   body:JSON.stringify({p_run_id:verified.runId,p_run_attempt:verified.runAttempt,p_slot:Number(slot)}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)
  });
  if(!r.ok)throw Error('Dispatch unavailable');
  const accepted=await r.json();
  if(accepted===false)return reply(200,{state:'disabled_or_duplicate'});
  if(accepted!==true)throw Error('Dispatch unconfirmed');
  const backend=createAutomaticPreparationBackend({enabled:true,supabaseUrl:URL_BASE,serviceKey});
  const render=async(snapshot,design)=>{
   const artwork=await verifiedAsset('artwork');
   const artworkSha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(artwork))),b=>b.toString(16).padStart(2,'0')).join('');
   const deps={PDFDocument,QRCode,artwork,artworkSha256,latinFont:await verifiedAsset('latin'),hindiFont:await verifiedAsset('hindi')};
   return PUBLIC_QR_ISSUANCE_ENABLED ? renderPublicVerificationPrepared(snapshot,design,deps) : renderFixedLatestFivePrepared(snapshot,design,deps);
  };
  const outcome=await prepareNextResult(backend,render);
  return reply(200,{state:outcome.state});
 }catch{return reply(503,{error:'Worker unavailable'});}
});
