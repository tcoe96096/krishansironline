import test from 'node:test';
import assert from 'node:assert/strict';
import {workCsv,workReport} from '../src/lib/teacherWorkReport';
test('report counts all reviews including older submissions and omits personal fields',()=>{
 const tests=workReport('tests',4,101,8,15);
 assert.equal(workCsv([tests,workReport('materials',0,0,0,0)]),'Work,Drafts,Submitted,Pending,Approved,Returned\r\nTests,4,124,15,101,8\r\nStudy materials,0,0,0,0,0');
});
test('reject unavailable or malformed totals instead of reporting zero',()=>{
 for(const n of [-1,NaN,Infinity,0.1])assert.throws(()=>workReport('materials',0,0,n,0));
});
