import test from 'node:test';
import assert from 'node:assert/strict';
import {selectApplicationEntries,restoreQuarantinedApplication} from './hosted-application-restore.mjs';
const toc=['1; 0 1 SCHEMA - private postgres','2; 0 2 TABLE public tests postgres','3; 0 3 TABLE private audit postgres','4; 0 4 TABLE DATA public tests postgres','5; 0 5 TABLE DATA private audit postgres','6; 0 6 TABLE DATA auth users postgres','7; 0 7 FUNCTION public send() postgres','8; 0 8 ACL public TABLE tests postgres','9; 0 9 FK CONSTRAINT public tests fk postgres'].join('\n');
test('only application table definitions and data; excludes managed rows, grants and executable objects',()=>{
 const result=selectApplicationEntries(toc);assert.deepEqual(result.tables,['private.audit','public.tests']);assert.equal(result.list.trim().split('\n').length,5);
 for(const s of ['auth users','FUNCTION','ACL','FK CONSTRAINT'])assert.ok(!result.list.includes(s));
});
test('missing data or duplicate definitions fail closed',()=>{
 assert.throws(()=>selectApplicationEntries(toc.replace('4; 0 4 TABLE DATA public tests postgres','')));
 assert.throws(()=>selectApplicationEntries(toc+'\n10; 0 2 TABLE public tests postgres'));
});
test('wrong destination or unapproved capacity never starts subprocess',()=>{
 let called=false;assert.throws(()=>restoreQuarantinedApplication({bytes:Buffer.from('PGDMPfixture'),toc,env:{KSOL_RESTORE_TARGET_PROJECT_REF:'vsqwlkqqsxcehvdsdbna'},execute:()=>{called=true}}));assert.equal(called,false);
});
test('valid recovery target uses one guarded transaction and isolated subprocess credentials',()=>{
 const env={PATH:'/bin',KSOL_RESTORE_TARGET_PROJECT_REF:'qcsvtsiarufmlnqkzddp',KSOL_RESTORE_CONFIRM_PROJECT_REF:'qcsvtsiarufmlnqkzddp',KSOL_RESTORE_TARGET_HOST:'aws-0-ap-south-1.pooler.supabase.com',KSOL_RESTORE_TARGET_PORT:'5432',KSOL_RESTORE_TARGET_USER:'postgres.qcsvtsiarufmlnqkzddp',KSOL_RESTORE_TARGET_DB:'postgres',KSOL_RECOVERY_DB_PASSWORD:'fixture',KSOL_RECOVERY_CA_FILE:'/tmp/fixture-ca',KSOL_HOSTED_APPLICATION_RESTORE_ACK:'RESTORE_QUARANTINED_APPLICATION_TABLES_ONLY',KSOL_HOSTED_FREE_CAPACITY_CONFIRMED:'true',RCLONE_CONFIG:'private'};
 let calls=0;const result=restoreQuarantinedApplication({bytes:Buffer.from('PGDMPfixture'),toc,env,execute:(cmd,args,opts)=>{
 calls++;assert.equal(opts.env.RCLONE_CONFIG,undefined);
 if(cmd==='pg_restore'){assert.equal(opts.env.PGPASSWORD,undefined);assert.ok(args.includes('--no-acl'));return {status:0,stdout:Buffer.from('SELECT 1;')}}
 assert.equal(cmd,'psql');assert.ok(args.includes('--single-transaction'));assert.ok(args.includes('postgres.qcsvtsiarufmlnqkzddp'));assert.equal(opts.env.PGSSLMODE,'verify-full');
 const sql=opts.input.toString();assert.ok(sql.includes('REVOKE ALL ON SCHEMA public'));assert.ok(sql.includes('ENABLE ROW LEVEL SECURITY'));assert.ok(sql.includes('pg_advisory_xact_lock'));return {status:0};
 }});
 assert.equal(calls,2);assert.equal(result.tables,2);assert.equal(result.releaseGate,'NO_GO');
});
