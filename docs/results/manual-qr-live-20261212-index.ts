import {renderPublicVerificationPrepared} from './result-public-qr-render-binding-20261212-CANDIDATE-DO-NOT-DEPLOY.mjs';
import QRCode from 'npm:qrcode@1.5.4';
import {renderFixedLatestFivePrepared} from './result-fixed-latest-five-renderer-20261204-CANDIDATE-DO-NOT-DEPLOY.mjs';
import {createPrivateLatestFiveResultBackend} from './result-latest-five-supabase-adapter-20261204-CANDIDATE-DO-NOT-DEPLOY.ts';
import {renderHostedFixedSynthetic} from './result-fixed-hosted-health-20261204.ts';
// Production admin preparation rollout only. Separate student download remains disabled.
import PDFDocument from 'npm:pdfkit@0.17.2';
import {renderEdgeResultDraft} from './result-generation-edge-renderer-20261127-CANDIDATE-DO-NOT-DEPLOY.mjs';
import {createResultGenerationHandler} from './result-generation-edge-handler-20261128-CANDIDATE-DO-NOT-DEPLOY.ts';
import {verifiedAsset} from './verified-public-assets.ts';
import {createHostedResultHealth} from './result-hosted-pdf-health-20261201.ts';
const env=(name:string)=>Deno.env.get(name)||'';
const config={enabled:env('SUPABASE_URL')==='https://vsqwlkqqsxcehvdsdbna.supabase.co'||env('SUPABASE_URL')==='https://vsqwlkqqsxcehvdsdbna.supabase.co/',supabaseUrl:env('SUPABASE_URL'),anonKey:env('SUPABASE_ANON_KEY'),serviceKey:env('SUPABASE_SERVICE_ROLE_KEY')};
const renderer=async(snapshot,design)=>renderEdgeResultDraft(snapshot,design,{
 purpose:'prepared',portrait:design.theme==='modern'&&design.options.showPortrait!==false&&(design.options.watermarkOpacity??6)>0?await verifiedAsset('portrait'):undefined,logo:design.options.showLogo===false?undefined:await verifiedAsset('logo'),PDFDocument,latinFont:await verifiedAsset('latin'),hindiFont:await verifiedAsset('hindi')
});
// Existing super-admin preparation only; publication remains a separate RPC.
const cumulativeRenderer=async(snapshot,design)=>{
 const artwork=await verifiedAsset('artwork');
 const artworkSha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(artwork))),b=>b.toString(16).padStart(2,'0')).join('');
 return renderPublicVerificationPrepared(snapshot,design,{PDFDocument,QRCode,artwork,artworkSha256,latinFont:await verifiedAsset('latin'),hindiFont:await verifiedAsset('hindi')});
};
const generation=createResultGenerationHandler(config,cumulativeRenderer,c=>createPrivateLatestFiveResultBackend({...c,allowPreparedWrites:c.enabled===true}));
const health=createHostedResultHealth(config,renderer);
const fixedHealth=createHostedResultHealth(config,(snapshot,design)=>renderHostedFixedSynthetic(snapshot,design,verifiedAsset));
Deno.serve(req=>{const path=new URL(req.url).pathname;
 if(path.endsWith('/cumulative-health'))return fixedHealth(req);
 return path.endsWith('/health')?health(req):generation(req);
});
