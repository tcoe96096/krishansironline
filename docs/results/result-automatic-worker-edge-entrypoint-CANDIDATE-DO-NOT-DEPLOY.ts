// @ts-nocheck
// Review-only package; no invocation can prepare real results until both gates enable.
import PDFDocument from 'npm:pdfkit@0.17.2';
import QRCode from 'npm:qrcode@1.5.4';
import {prepareNextResult} from './result-automatic-worker-CANDIDATE-DO-NOT-DEPLOY.mjs';
import {createAutomaticPreparationBackend} from './result-automatic-worker-adapter-CANDIDATE-DO-NOT-DEPLOY.mjs';
import {renderFixedLatestFivePrepared} from './result-fixed-latest-five-renderer-20261204-CANDIDATE-DO-NOT-DEPLOY.mjs';
import {verifiedAsset} from './verified-public-assets.ts';
const REVIEW_DISABLED=true;
const env=(n:string)=>Deno.env.get(n)||'';
const hash=async(bytes:Uint8Array)=>new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
const encoder=new TextEncoder();
async function equalSecret(a:string,b:string){
 if(!b||a.length>512||b.length<32||b.length>512)return false;
 const x=await hash(encoder.encode(a)),y=await hash(encoder.encode(b));
 let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;
}
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
Deno.serve(async req=>{
 if(req.method!=='POST')return reply(405,{error:'Method not allowed'});
 if(req.headers.has('origin'))return reply(403,{error:'Server only'});
 if(REVIEW_DISABLED||env('KSOL_RESULT_AUTO_WORKER_ENABLED')!=='true'||env('SUPABASE_URL').replace(/\/+$/,'')!=='https://vsqwlkqqsxcehvdsdbna.supabase.co')return reply(423,{error:'Worker disabled'});
 if(!await equalSecret(req.headers.get('x-ksol-worker-secret')||'',env('KSOL_RESULT_AUTO_WORKER_SECRET')))return reply(403,{error:'Not authorized'});
 // No caller-provided attempt, score, actor ID, PDF or path.
 if(req.body){await req.body.cancel();return reply(400,{error:'Empty body required'});}
 try{
  const backend=createAutomaticPreparationBackend({enabled:true,supabaseUrl:env('SUPABASE_URL'),serviceKey:env('SUPABASE_SERVICE_ROLE_KEY')});
  const render=async(snapshot,design)=>{
   const artwork=await verifiedAsset('artwork');
   const artworkSha256=Array.from(await hash(new Uint8Array(artwork)),b=>b.toString(16).padStart(2,'0')).join('');
   return renderFixedLatestFivePrepared(snapshot,design,{PDFDocument,QRCode,artwork,artworkSha256,latinFont:await verifiedAsset('latin'),hindiFont:await verifiedAsset('hindi')});
  };
  const outcome=await prepareNextResult(backend,render);
  return reply(200,{state:outcome.state});
 }catch{return reply(503,{error:'Worker unavailable'});}
});
// Keep gateway JWT verification enabled. No auto publication or admin impersonation.
