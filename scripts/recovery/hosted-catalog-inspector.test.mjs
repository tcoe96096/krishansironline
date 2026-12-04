import test from 'node:test';
import assert from 'node:assert/strict';
import {RECOVERY_REF} from './hosted-target-preflight.mjs';
import {createHostedCatalogInspector} from './hosted-catalog-inspector.mjs';
const env={PATH:'/bin',KSOL_RESTORE_TARGET_PROJECT_REF:RECOVERY_REF,KSOL_RESTORE_CONFIRM_PROJECT_REF:RECOVERY_REF,
 KSOL_RESTORE_TARGET_HOST:'db.'+RECOVERY_REF+'.supabase.co',KSOL_RESTORE_TARGET_USER:'postgres',
 KSOL_RESTORE_TARGET_DB:'postgres',KSOL_RESTORE_TARGET_PORT:'5432',KSOL_RECOVERY_DB_PASSWORD:'synthetic',
 KSOL_RECOVERY_CA_FILE:'/fixture/ca',RCLONE_CONFIG:'never passed'};
const state={quarantineVerified:true,privateBucket:true,objectAbsent:true};
test('catalog inspection uses read-only SQL, pinned target and isolated env',async()=>{
 const inspect=createHostedCatalogInspector({env,execute:(cmd,args,opts)=>{
  assert.equal(cmd,'psql');assert.ok(args.includes(env.KSOL_RESTORE_TARGET_HOST));
  assert.equal(opts.env.RCLONE_CONFIG,undefined);assert.equal(opts.env.PGSSLMODE,'verify-full');
  assert.match(opts.input,/BEGIN READ ONLY/);assert.match(opts.input,/ROLLBACK/);
  assert.ok(!opts.input.includes("quote'key"));assert.ok(opts.input.includes(Buffer.from("quote'key").toString('hex')));
  return {status:0,stdout:JSON.stringify(state)};
 }});
 assert.deepEqual(await inspect('fixture',"quote'key"),{projectRef:RECOVERY_REF,...state});
});
test('foreign project or missing TLS/password rejected',()=>{
 for(const override of [{KSOL_RESTORE_TARGET_PROJECT_REF:'other'},{KSOL_RECOVERY_CA_FILE:''},{KSOL_RECOVERY_DB_PASSWORD:''}])
  assert.throws(()=>createHostedCatalogInspector({env:{...env,...override}}));
});
test('catalog failures and malformed state rejected',async()=>{
 for(const result of [{status:1,stderr:'private diagnostic'},{status:0,stdout:'{}'},{status:0,stdout:'not json'}]){
  const inspect=createHostedCatalogInspector({env,execute:()=>result});
  await assert.rejects(inspect('fixture','a'));
 }
});
