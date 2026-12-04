import test from 'node:test';
import assert from 'node:assert/strict';
import {selectPolicyTriggerEntries,restoreQuarantinedPoliciesAndTriggers} from './hosted-policy-trigger-restore.mjs';
test('selects app policies and triggers only',()=>{
 const p=selectPolicyTriggerEntries('1; 3256 1 POLICY public tests Students read tests postgres\n2; 2620 2 TRIGGER private records audit_record postgres\n3; 2620 3 TRIGGER auth users handle_new_user postgres\n4; 3256 4 POLICY storage objects Read files postgres\n5; 0 0 EVENT TRIGGER - auto_rls postgres\n6; 0 0 ACL public TABLE tests postgres\n');
 assert.equal(p.policies,1);assert.equal(p.triggers,1);assert.ok(!p.list.includes('auth users'));assert.ok(!p.list.includes('storage objects'));assert.ok(!p.list.includes('EVENT TRIGGER'));
});
test('rejects duplicate entries and absent definitions',()=>{
 assert.throws(()=>selectPolicyTriggerEntries('1; 3256 1 POLICY public tests Read postgres\n2; 3256 1 POLICY public tests Read postgres\n'));
 assert.throws(()=>selectPolicyTriggerEntries('1; 2620 1 TRIGGER auth users new_user postgres\n'));
});
test('rejects production before any subprocess',()=>{
 let called=false;assert.throws(()=>restoreQuarantinedPoliciesAndTriggers({bytes:Buffer.from('PGDMP'),env:{KSOL_RESTORE_TARGET_PROJECT_REF:'vsqwlkqqsxcehvdsdbna'},execute:()=>{called=true}}));assert.equal(called,false);
});
