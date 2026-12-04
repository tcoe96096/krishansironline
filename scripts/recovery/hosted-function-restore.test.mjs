import test from 'node:test';
import assert from 'node:assert/strict';
import {selectFunctionEntries,restoreQuarantinedFunctions} from './hosted-function-restore.mjs';
test('selects only application functions, excludes managed functions, triggers, grants and policies',()=>{
 const p=selectFunctionEntries('1; 1255 9 FUNCTION public foo(uuid, text) postgres\n2; 1255 10 FUNCTION private bar() postgres\n3; 0 0 TRIGGER public foo trigger postgres\n4; 0 0 ACL public FUNCTION foo(uuid, text) postgres\n5; 1255 20 FUNCTION auth x() postgres\n6; 0 0 EVENT TRIGGER - x postgres\n');
 assert.equal(p.count,2);assert.ok(!p.list.includes('TRIGGER'));assert.ok(!p.list.includes('auth x'));
});
test('fails closed on duplicate or missing definitions',()=>{
 assert.throws(()=>selectFunctionEntries('1; 1255 9 FUNCTION public foo() postgres\n2; 1255 9 FUNCTION public foo() postgres\n'));
 assert.throws(()=>selectFunctionEntries('1; 0 0 TRIGGER public x y postgres\n'));
});
test('refuses production before subprocess',()=>{
 let called=false;assert.throws(()=>restoreQuarantinedFunctions({bytes:Buffer.from('PGDMP'),env:{KSOL_RESTORE_TARGET_PROJECT_REF:'vsqwlkqqsxcehvdsdbna'},execute:()=>{called=true}}));assert.equal(called,false);
});
