// Offline synthetic contract assertions. Never contact the hosted API.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
let handler,enabled=true,mode='success',calls=[];
const attempt='00000000-0000-4000-8000-000000000001';
const recipient='00000000-0000-4000-8000-000000000002';
const bytes=Buffer.from('%PDF-1.4\nsynthetic-only fixture\n%%EOF');
const digest=createHash('sha256').update(bytes).digest('hex');
const key=attempt+'/v1/'+digest+'.pdf';
const origin='https://krishansir.online';
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
globalThis.Deno={env:{get(name){return {KSOL_RESULT_CARD_FUNCTIONS_ENABLED:enabled?'true':'false',SUPABASE_URL:'https://synthetic.example.invalid',SUPABASE_ANON_KEY:'synthetic-anon',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service'}[name];}},serve(fn){handler=fn;}};
globalThis.fetch=async (url,options)=>{
 assert.ok(url.startsWith('https://synthetic.example.invalid/'));
 const headers=new Headers(options.headers);calls.push({url,auth:headers.get('authorization')});
 if(url.endsWith('/auth/v1/user')){
  assert.equal(headers.get('authorization'),'Bearer synthetic-user');
  return mode==='invalid-user'?json({},401):json({id:recipient});
 }
 if(url.endsWith('/rpc/ksol_result_pdf_manifest')){
  assert.equal(headers.get('authorization'),'Bearer synthetic-user');
  assert.deepEqual(JSON.parse(options.body),{p_attempt_id:attempt,p_expected_version:1});
  const nth=calls.filter(c=>c.url.endsWith('/rpc/ksol_result_pdf_manifest')).length;
  return json(mode==='unreleased'||(mode==='revoked'&&nth===2)?null:mode==='wrong-path'?'different/v1/'+digest+'.pdf':key);
 }
 if(url.endsWith('/rpc/ksol_take_result_download_slot')){
  assert.equal(headers.get('authorization'),'Bearer synthetic-user');
  assert.deepEqual(JSON.parse(options.body),{p_attempt_id:attempt,p_expected_version:1});
  return mode==='slot-error'?json({},503):json(mode!=='rate-limited');
 }
 if(url.includes('/storage/v1/object/authenticated/result-cards-private/')){
  assert.equal(headers.get('authorization'),'Bearer synthetic-service');
  assert.ok(url.endsWith(key));
  return new Response(mode==='corrupt'?Buffer.from('%PDF-1.4 wrong bytes'):bytes,{headers:{'content-type':mode==='wrong-mime'?'text/plain':'application/pdf'}});
 }
 throw Error('Unexpected network call');
};
await import('../../docs/results/ksol-result-pdf-download-20261127-CANDIDATE-DO-NOT-DEPLOY.ts');
assert.equal(typeof handler,'function');
function request({auth=true,body={attemptId:attempt,expectedVersion:1},requestOrigin=origin,method='POST'}={}){
 calls=[];
 return handler(new Request('https://synthetic.example.invalid/functions/v1/download',{method,headers:{'content-type':'application/json',origin:requestOrigin,...(auth?{authorization:'Bearer synthetic-user'}:{})},...(method==='POST'?{body:JSON.stringify(body)}:{})}));
}
enabled=false;assert.equal((await request()).status,423);assert.equal(calls.length,0);enabled=true;
assert.equal((await request({requestOrigin:'https://untrusted.example.invalid'})).status,403);assert.equal(calls.length,0);
assert.equal((await request({auth:false})).status,401);assert.equal(calls.length,0);
assert.equal((await request({body:{attemptId:attempt,expectedVersion:0}})).status,400);assert.equal(calls.length,0);
for(const [scenario,status,expectedCalls] of [['invalid-user',401,1],['unreleased',404,2],['wrong-path',404,2],['slot-error',503,3],['rate-limited',429,3],['wrong-mime',503,4],['corrupt',503,4],['revoked',404,5],['success',200,5]]){
 mode=scenario;const response=await request();assert.equal(response.status,status,scenario);assert.equal(calls.length,expectedCalls,scenario);
 if(scenario==='success'){
  assert.equal(response.headers.get('content-type'),'application/pdf');
  assert.match(response.headers.get('cache-control'),/no-store/);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
 }else{assert.equal(response.headers.get('content-type'),'application/json');}
}
console.log('PRIVATE_PDF_DOWNLOAD_SYNTHETIC_CONTRACT=VERIFIED');
console.log('HOSTED_REAL_JWT_DOWNLOAD=NOT_VERIFIED');
console.log('OFFICIAL_RELEASE=NOT_AUTHORIZED');
