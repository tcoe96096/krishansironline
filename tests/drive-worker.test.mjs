import test from 'node:test';
import assert from 'node:assert/strict';
import {CHUNK, readPart, transferOne, transferBudget, fetchSource, service} from '../supabase/functions/ksol-drive-files/worker.mjs';

test('unknown and stale egress stop even when a copy is enabled',()=>{
  const now=Date.parse('2026-12-20T15:00Z');
  const budget={window:'2026-12-04',ends:'2027-01-04',checkedAt:'2026-12-20T14:00Z',limitBytes:3000000};
  assert.equal(transferBudget(JSON.stringify(budget),now).budget,3000000);
  for(const delta of [{limitBytes:0},{limitBytes:4000000001},{checkedAt:'2026-12-17'},{ends:'2026-12-19'},{checkedAt:'2026-12-21'}])
    assert.throws(()=>transferBudget(JSON.stringify({...budget,...delta}),now),/DRIVE_BUDGET/);
  assert.throws(()=>service('',false),/SETUP/);
});
const job={objectId:'0123',start:4,total:7,bytes:3,lease:'lease',path:'folder/name.bin',bucket:'ksol-ppt-originals'};
const sample=Buffer.from('abc');
test('storage requests exactly the desired byte range',async t=>{
  t.mock.method(globalThis,'fetch',async (url,o)=>{
    assert.equal(o.headers.Range,'bytes=4-6');
    return new Response(sample,{status:206,headers:{'content-range':'bytes 4-6/7'}});
  });
  assert.deepEqual(await fetchSource('https://mock.invalid','fake',job),sample);
  await assert.rejects(fetchSource('https://mock.invalid','fake',{...job,path:'../x'}),/UNSAFE_PATH/);
});
test('unbounded or incorrect range cannot become a verified part',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('abcdefg'));
  await assert.rejects(fetchSource('https://mock.invalid','fake',job),/SOURCE_RANGE/);
});
test('Drive is checked before any source read',async ()=>{
  let db=false,read=false;
  await assert.rejects(transferOne(async()=>{db=true},{preflight:async()=>{throw Error('WRONG_ACCOUNT')}},async()=>{read=true},{}),/WRONG_ACCOUNT/);
  assert.ok(!db&&!read);
});
test('completed copy has no public Drive identifiers in its response',async ()=>{
  const actions=[];
  const call=async (action,payload)=>{actions.push(action); if(action==='claim')return job;assert.equal(payload.fileId,'hidden')};
  const outcome=await transferOne(call,{preflight:async()=>{},put:async()=>({fileId:'hidden'})},async()=>sample,{});
  assert.deepEqual(outcome,{copied:true});assert.deepEqual(actions,['claim','finish']);
});
test('ambiguous writes are held for review',async ()=>{
 const actions=[];
 const call=async action=>{actions.push(action);return job};
 await assert.rejects(transferOne(call,{preflight:async()=>{},put:async()=>{throw Error('network')}},async()=>sample,{}));
 assert.deepEqual(actions,['claim','review']);
});
test('completed work does not fetch another object',async ()=>{
 assert.deepEqual(await transferOne(async()=>null,{preflight:async()=>{}},async()=>assert.fail(),{}),{copied:false});
});
const before={id:'id',version:'v1',bytes:CHUNK+3};
const receipt=async()=>[{index:0},{index:1}];
test('unverified and forbidden files are never retrieved',async ()=>{
 const store={get:async()=>assert.fail()};
 await assert.rejects(readPart(async()=>null,receipt,store,1),/DENIED/);
 await assert.rejects(readPart(async()=>before,async()=>null,store,1),/NO_COPY/);
});
test('authorization is checked again after the read',async ()=>{
 let count=0;
 await assert.rejects(readPart(async()=>++count===1?before:null,receipt,{get:async()=>sample},1),/DENIED/);
 const result=await readPart(async()=>before,receipt,{get:async()=>sample},1);
 assert.deepEqual(result.bytes,sample);
});
