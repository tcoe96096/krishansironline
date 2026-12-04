// @ts-nocheck -- Deno-only candidate, never an automatic deployment.
// Cumulative fixed artwork worker. Disabled regardless of environment flags.
// Prepared renderer only; the adapter and endpoint remain disabled by independent gates.
import PDFDocument from 'npm:pdfkit@0.17.2';
import QRCode from 'npm:qrcode@1.5.4';
import {Buffer} from 'node:buffer';
import {renderFixedLatestFivePrepared} from './result-fixed-latest-five-renderer-20261204-CANDIDATE-DO-NOT-DEPLOY.mjs';
import {createPrivateLatestFiveResultBackend} from './result-latest-five-supabase-adapter-20261204-CANDIDATE-DO-NOT-DEPLOY.ts';
import {createResultGenerationHandler} from './result-generation-edge-handler-20261128-CANDIDATE-DO-NOT-DEPLOY.ts';
import {latinBase64,hindiBase64,latinSha256,hindiSha256} from './generated-verified-fonts.ts';
const packagedArtworkBase64='';
const packagedArtworkSha256='';
const env=(name:string)=>Deno.env.get(name)||'';
async function asset(encoded:string,expected:string,min:number,max:number){
 const bytes=Buffer.from(encoded,'base64');
 if(bytes.length<min||bytes.length>max||!/^[a-f0-9]{64}$/.test(expected))throw Error('Invalid packaged asset');
 const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(actual!==expected)throw Error('Packaged asset digest mismatch');
 return bytes;
}
const config={enabled:false,allowPreparedWrites:false,supabaseUrl:env('SUPABASE_URL'),anonKey:env('SUPABASE_ANON_KEY'),serviceKey:env('SUPABASE_SERVICE_ROLE_KEY')};
const renderer=async(snapshot,design)=>renderFixedLatestFivePrepared(snapshot,design,{
 PDFDocument,QRCode,
 latinFont:await asset(latinBase64,latinSha256,1024,1999999),
 hindiFont:await asset(hindiBase64,hindiSha256,1024,1999999),
 artwork:await asset(packagedArtworkBase64,packagedArtworkSha256,33,8388608),
 artworkSha256:packagedArtworkSha256,
});
Deno.serve(createResultGenerationHandler(config,renderer,createPrivateLatestFiveResultBackend));
