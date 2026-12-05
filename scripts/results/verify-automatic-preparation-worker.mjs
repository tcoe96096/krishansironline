import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {prepareNextResult} from '../../docs/results/result-automatic-worker-CANDIDATE-DO-NOT-DEPLOY.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const job={attemptId:id(1),claimToken:id(2),requestKey:id(3),try:1};
const snapshot={attemptId:id(1),studentId:id(4),templateVersion:1,examinations:[{attemptId:id(1)}]};
const design={version:1};const bytes=new TextEncoder().encode('%PDF-1.4\nsynthetic\n%%EOF');
const sha256=createHash('sha256').update(bytes).digest('hex');
for(const mode of ['idle','render-fail','invalid-hash','changed','upload-uncertain','corrupt','record-fail','success']){
 const calls=[];let reads=0;
 const backend={
  async claim(){calls.push('claim');return mode==='idle'?null:job;},
  async snapshot(j){assert.deepEqual(j,job);calls.push('snapshot');reads++;return mode==='changed'&&reads===2?{...snapshot,templateVersion:2}:snapshot;},
  async design(){return design;},
  async putImmutable(key,b){calls.push('upload');assert.equal(key,id(1)+'/v1/'+sha256+'.pdf');assert.deepEqual(b,bytes);if(mode==='upload-uncertain')throw Error('synthetic');},
  async read(){calls.push('read');return mode==='corrupt'?new TextEncoder().encode('%PDF-1.4\ncorrupt'):bytes;},
  async record(j,d,s){calls.push('record');assert.deepEqual(j,job);assert.equal(d,sha256);assert.deepEqual(s,snapshot);if(mode==='record-fail')throw Error('synthetic');return 'prepared';},
  async fail(j,safe){calls.push('fail');assert.equal(safe,['render-fail','invalid-hash','changed'].includes(mode));return safe?'queued':'needs_review';}
 };
 const render=async()=>{if(mode==='render-fail')throw Error('synthetic');return {bytes,sha256:mode==='invalid-hash'?'a'.repeat(64):sha256,attemptId:id(1),templateVersion:1};};
 const result=await prepareNextResult(backend,render);
 assert.equal(result.state,mode==='idle'?'idle':mode==='success'?'prepared':['render-fail','invalid-hash','changed'].includes(mode)?'queued':'needs_review',mode);
 if(['idle','render-fail','invalid-hash','changed'].includes(mode))assert.ok(!calls.includes('upload'),mode);
 if(['upload-uncertain','corrupt'].includes(mode))assert.ok(!calls.includes('record'),mode);
}
console.log('AUTOMATIC_RESULT_WORKER_SYNTHETIC_BOUNDARIES=VERIFIED');
console.log('NO_REAL_STORAGE_OR_RELEASE_TESTED');
