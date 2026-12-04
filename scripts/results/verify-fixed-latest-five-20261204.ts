// @ts-nocheck -- Deno-only synthetic renderer fixture. No credentials or live data.
import PDFDocument from 'npm:pdfkit@0.17.2';
import QRCode from 'npm:qrcode@1.5.4';
import {Buffer} from 'node:buffer';
import {renderFixedLatestFiveDraft,renderFixedLatestFivePrepared} from '../../docs/results/result-fixed-latest-five-renderer-20261204-CANDIDATE-DO-NOT-DEPLOY.mjs';
const [latin,hindi,artwork,out]=Deno.args;
if(!latin||!hindi||!artwork||!out)throw Error('Fixture paths required');
const png=Buffer.from(await Deno.readFile(artwork));
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new Uint8Array(b))),x=>x.toString(16).padStart(2,'0')).join('');
const deps={PDFDocument,QRCode,latinFont:Buffer.from(await Deno.readFile(latin)),hindiFont:Buffer.from(await Deno.readFile(hindi)),artwork:png,artworkSha256:await digest(png)};
const id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
const examinations=Array.from({length:5},(_,i)=>({attemptId:id(10+i),testId:'synthetic-test-'+(i+1),testTitle:{en:'Synthetic Exam '+(i+1)},score:8-i,totalMarks:10,submittedAt:new Date(Date.UTC(2026,0,5-i)).toISOString()}));
const snapshot={attemptId:id(10),studentId:id(1),templateVersion:1,studentName:'नमूना Student',courseLabel:'Class 10',rollNo:'SYN-01',schoolName:'Synthetic School',phone:'0000000000',email:'synthetic@example.invalid',state:'Haryana',district:'Sample District',branding:{leftLogo:null,rightLogo:null,watermark:null,signature:null},examinations,examCount:5,aggregateScore:30,aggregateTotalMarks:50,aggregatePercentage:60};
const design={version:1};
const result=await renderFixedLatestFiveDraft(snapshot,design,deps);
if(result.sha256!==await digest(result.bytes)||result.attemptId!==snapshot.attemptId)throw Error('Artifact mismatch');
await Deno.writeFile(out,result.bytes);
const prepared=await renderFixedLatestFivePrepared(snapshot,design,deps);
if(prepared.sha256===result.sha256||prepared.sha256!==await digest(prepared.bytes)||prepared.attemptId!==result.attemptId||prepared.templateVersion!==result.templateVersion)throw Error('Prepared report artifact mismatch');
await Deno.writeFile(out+'.prepared.pdf',prepared.bytes);
for(const bad of [{...snapshot,attemptId:id(99)},{...snapshot,aggregateScore:99},{...snapshot,examinations:[...examinations,examinations[0]]},{...snapshot,branding:null}]){
 let rejected=false;
 try{await renderFixedLatestFiveDraft(bad,design,deps);}catch{rejected=true;}
 if(!rejected)throw Error('Invalid snapshot accepted');
}
console.log('FIXED_LATEST_FIVE_SYNTHETIC_RENDER_PASSED');
