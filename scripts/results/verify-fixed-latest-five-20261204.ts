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
const replacementWatermark='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8lJCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/2wBDAQoLCw4NDhwQEBw7KCIoOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozv/wAARCAAYABgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCjRRRXvHxoUUUUAFFFFABRRRQB/9k=';
const withWatermark=await renderFixedLatestFivePrepared({...snapshot,branding:{...snapshot.branding,watermark:replacementWatermark}},design,deps);
if(withWatermark.sha256===prepared.sha256||withWatermark.sha256!==await digest(withWatermark.bytes))throw Error('Watermark replacement artifact mismatch');
console.log('REPLACEMENT_WATERMARK_RENDER_PASSED');
for(const bad of [{...snapshot,attemptId:id(99)},{...snapshot,aggregateScore:99},{...snapshot,examinations:[...examinations,examinations[0]]},{...snapshot,branding:null}]){
 let rejected=false;
 try{await renderFixedLatestFiveDraft(bad,design,deps);}catch{rejected=true;}
 if(!rejected)throw Error('Invalid snapshot accepted');
}
console.log('FIXED_LATEST_FIVE_SYNTHETIC_RENDER_PASSED');

// Exercise the exact prepared artifact against the server adapter, with a
// synthetic HTTP transport only. Never contact a live database or Storage.
import assert from 'node:assert/strict';
import {createPrivateLatestFiveResultBackend} from '../../docs/results/result-latest-five-supabase-adapter-20261204-CANDIDATE-DO-NOT-DEPLOY.ts';
import {generateAndApprovePrivateResult} from '../../docs/results/result-generation-orchestrator-20261127-CANDIDATE-DO-NOT-DEPLOY.ts';
const actor=id(99),requestKey=id(98),origin='https://syntheticonly.supabase.co';
const config={enabled:true,allowPreparedWrites:true,supabaseUrl:origin,anonKey:'synthetic-anon',serviceKey:'synthetic-service'};
const key=snapshot.attemptId+'/v1/'+prepared.sha256+'.pdf';
const approval={actorId:actor,attemptId:snapshot.attemptId,expectedVersion:1,requestKey,sha256:prepared.sha256,expectedSnapshot:snapshot};
let stored=false,corrupt=false,authorized=true,approvals=0;
const originalFetch=globalThis.fetch;
globalThis.fetch=async(input,init)=>{
 const url=new URL(String(input));assert.equal(url.origin,origin);
 const headers=new Headers(init?.headers);
 if(url.pathname==='/auth/v1/user'||url.pathname==='/rest/v1/rpc/is_super_admin'){
  assert.equal(headers.get('authorization'),'Bearer synthetic-user');
  assert.equal(headers.get('apikey'),'synthetic-anon');
  return Response.json(url.pathname==='/auth/v1/user'?{id:actor}:authorized);
 }
 assert.equal(headers.get('authorization'),'Bearer synthetic-service');
 if(url.pathname==='/rest/v1/rpc/ksol_result_latest_five_snapshot')return Response.json(snapshot);
 if(url.pathname==='/rest/v1/result_card_templates')return Response.json([{version:1,theme:'modern',options:{}}]);
 if(url.pathname==='/storage/v1/object/result-cards-private/'+key){
  assert.equal(headers.get('x-upsert'),'false');assert.equal(init?.method,'POST');
  assert.deepEqual(new Uint8Array(init.body),new Uint8Array(prepared.bytes));
  stored=true;return Response.json({});
 }
 if(url.pathname==='/storage/v1/object/authenticated/result-cards-private/'+key){
  assert.equal(stored,true);
  return new Response(corrupt?new TextEncoder().encode('%PDF-corrupt'):new Uint8Array(prepared.bytes),{headers:{'Content-Type':'application/pdf'}});
 }
 if(url.pathname==='/rest/v1/rpc/ksol_result_approve_latest_five_pdf'){
  const body=JSON.parse(String(init.body));assert.equal(body.p_actor_id,actor);
  assert.equal(body.p_attempt_id,snapshot.attemptId);assert.equal(body.p_expected_version,1);
  assert.equal(body.p_artifact_sha256,prepared.sha256);assert.equal(body.p_request_key,requestKey);
  assert.deepEqual(body.p_expected_snapshot,snapshot);approvals++;return Response.json('approved');
 }
 throw Error('Unexpected synthetic request');
};
try{
 const disabled=createPrivateLatestFiveResultBackend({...config,allowPreparedWrites:false});
 await assert.rejects(()=>disabled.putPrivatePdf(key,prepared.bytes),/disabled/);
 await assert.rejects(()=>disabled.approve(approval),/disabled/);
 assert.equal(stored,false);
 const unverified=createPrivateLatestFiveResultBackend(config);
 await assert.rejects(()=>unverified.approve(approval),/Unverified/);
 const generate=()=>generateAndApprovePrivateResult(createPrivateLatestFiveResultBackend(config),'Bearer synthetic-user',{attemptId:snapshot.attemptId,expectedVersion:1,requestKey},async()=>prepared);
 assert.deepEqual(await generate(),{state:'approved',version:1,sha256:prepared.sha256});
 assert.equal(approvals,1);
 stored=false;corrupt=true;
 await assert.rejects(generate,/readback mismatch/);assert.equal(approvals,1);
 stored=false;corrupt=false;authorized=false;
 await assert.rejects(generate);assert.equal(stored,false);assert.equal(approvals,1);
 console.log('CUMULATIVE_PREPARED_ADAPTER_SYNTHETIC_ASSERTIONS_PASSED');
}finally{globalThis.fetch=originalFetch;}
