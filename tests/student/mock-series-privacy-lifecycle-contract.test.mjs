// Static privacy and lifecycle guards for Student Mock Test Series.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../../src/components/StudentMockTestSeries.tsx',import.meta.url),'utf8');

test('unmount and reload invalidate outstanding catalogue responses',()=>{
 assert.ok(source.includes('const current=++requestId.current'));
 assert.ok(source.includes('if(current!==requestId.current)return'));
 assert.ok(source.includes('return()=>{requestId.current++;}'));
});
test('only selected programme or legacy class tests contribute to progress and links',()=>{
 assert.ok(source.includes('test&&(catalogueProgramId?test.catalogue_program_id===catalogueProgramId:test.class_level===classLevel)'));
 assert.ok(source.includes('const availableSet=new Set(availableIds)'));
 assert.ok(source.includes("a.status==='submitted'&&availableSet.has(a.test_id)"));
 assert.ok(source.includes('const launchId=activeId||nextId'));
});
test('series view does not expose answers, identity details or privileged writes',()=>{
 for(const forbidden of ['correct_answer','answer_key','service_role','SUPABASE_SERVICE_ROLE','.insert(','.update(','.delete(','.upsert(','auth.admin','localStorage','sessionStorage','document.cookie']){
  assert.equal(source.includes(forbidden),false,'unexpected source token: '+forbidden);
 }
});
