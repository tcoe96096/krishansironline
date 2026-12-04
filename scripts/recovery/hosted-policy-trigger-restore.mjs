// Restore application policies and disabled application triggers from the matching snapshot.
// Excludes managed auth/storage, event triggers, ACLs, extensions and jobs.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {recoveryTarget} from './hosted-target-preflight.mjs';
function fail(s){throw Error('HOSTED_POLICY_TRIGGER_RESTORE_PHASE='+s)}
export function selectPolicyTriggerEntries(toc){
 if(typeof toc!=='string'||Buffer.byteLength(toc)>16*1024*1024)fail('TOC_INVALID');
 const ids=new Set(),names=new Set(),selected=[];
 let policies=0,triggers=0;
 for(const line of toc.split(/\r?\n/)){
  if(!line.trim()||line.startsWith(';'))continue;
  const m=/^\s*(\d+);\s+\d+\s+\d+\s+(.+)$/.exec(line);
  if(!m||ids.has(m[1]))fail('TOC_INVALID');ids.add(m[1]);
  if(!/^(POLICY|TRIGGER) (public|private) /.test(m[2]))continue;
  // pg_restore TOC emits table name, possibly space-containing policy name, owner.
  const d=/^(POLICY|TRIGGER) (public|private) ([a-z_][a-z0-9_]*) ([A-Za-z0-9_ ."-]+) ([a-z_][a-z0-9_]*)$/.exec(m[2]);
  if(!d||names.has(d.slice(1,5).join('|')))fail('ENTRY_INVALID');
  names.add(d.slice(1,5).join('|'));selected.push(line);
  if(d[1]==='POLICY')policies++;else triggers++;
 }
 if(!policies||!triggers||policies>500||triggers>100)fail('INVENTORY_INVALID');
 return {list:selected.join('\n')+'\n',policies,triggers};
}
const guard=String.raw`
SELECT pg_advisory_xact_lock(817562901);
SET LOCAL lock_timeout='5s';
DO $guard$ BEGIN
 IF (SELECT count(*) FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname IN ('public','private') AND t.relkind='r' AND t.relrowsecurity)<>53
 OR (SELECT md5(string_agg(concat_ws('|',n.nspname,t.relname,a.attname,a.attnum,format_type(a.atttypid,a.atttypmod),a.attnotnull),chr(10) order by n.nspname,t.relname,a.attnum)) FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace JOIN pg_attribute a ON a.attrelid=t.oid WHERE n.nspname IN ('public','private') AND t.relkind='r' AND a.attnum>0 AND NOT a.attisdropped) IS DISTINCT FROM '14994d770441a88b39cc29425303a050'
 OR (SELECT count(*) FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname IN ('public','private') AND c.contype='f' AND c.convalidated)<>51
 OR (SELECT count(*) FROM auth.users)<>16
 OR (SELECT count(*) FROM auth.users WHERE banned_until>now())<>16
 OR EXISTS(SELECT 1 FROM auth.sessions)
 OR (SELECT count(*) FROM storage.objects)<>82
 OR (SELECT count(*) FROM storage.buckets WHERE NOT public)<>6
 OR (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','private') AND p.prokind='f')<>110
 OR EXISTS(SELECT 1 FROM pg_policies WHERE schemaname IN ('public','private'))
 OR EXISTS(SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','private') AND NOT t.tgisinternal)
 OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','private') AND (has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE') OR has_function_privilege('service_role',p.oid,'EXECUTE')))
 OR EXISTS(SELECT 1 FROM pg_namespace n WHERE n.nspname IN ('public','private') AND (has_schema_privilege('anon',n.oid,'USAGE') OR has_schema_privilege('authenticated',n.oid,'USAGE') OR has_schema_privilege('service_role',n.oid,'USAGE')))
 OR EXISTS(SELECT 1 FROM pg_extension WHERE extname IN ('pg_cron','pg_net','wrappers','http'))
 THEN RAISE EXCEPTION 'Recovery function baseline rejected'; END IF;
END $guard$;
SET LOCAL check_function_bodies=false;
`;
function post(plan){return `
-- Disable each application trigger before commit; never disable internal FK triggers.
DO $disable$ DECLARE t record; BEGIN
 FOR t IN SELECT n.nspname,c.relname,g.tgname FROM pg_trigger g JOIN pg_class c ON c.oid=g.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','private') AND NOT g.tgisinternal LOOP
 EXECUTE format('ALTER TABLE %I.%I DISABLE TRIGGER %I',t.nspname,t.relname,t.tgname);
 END LOOP;
END $disable$;
REVOKE ALL ON SCHEMA public,private FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public,private FROM PUBLIC, anon, authenticated, service_role;
DO $verify$ BEGIN
 IF (SELECT count(*) FROM pg_policies WHERE schemaname IN ('public','private'))<>${plan.policies}
 OR (SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','private') AND NOT t.tgisinternal AND t.tgenabled='D')<>${plan.triggers}
 OR EXISTS(SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','private') AND NOT t.tgisinternal AND t.tgenabled<>'D')
 OR (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','private') AND c.relkind='r' AND c.relrowsecurity)<>53
 OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','private') AND (has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE') OR has_function_privilege('service_role',p.oid,'EXECUTE')))
 OR EXISTS(SELECT 1 FROM pg_namespace n WHERE n.nspname IN ('public','private') AND (has_schema_privilege('anon',n.oid,'USAGE') OR has_schema_privilege('authenticated',n.oid,'USAGE') OR has_schema_privilege('service_role',n.oid,'USAGE')))
 OR EXISTS(SELECT 1 FROM pg_event_trigger t JOIN pg_proc p ON p.oid=t.evtfoid JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','private') AND t.evtenabled<>'D')
 OR EXISTS(SELECT 1 FROM auth.sessions)
 THEN RAISE EXCEPTION 'Policy trigger quarantine verification failed'; END IF;
END $verify$;
`;}
export function restoreQuarantinedPoliciesAndTriggers({bytes,toc,env=process.env,execute=spawnSync}){
 const target=recoveryTarget(env);
 if(!target||!env.KSOL_RECOVERY_DB_PASSWORD||!env.KSOL_RECOVERY_CA_FILE||env.KSOL_HOSTED_POLICY_TRIGGER_RESTORE_ACK!=='RESTORE_QUARANTINED_POLICIES_AND_DISABLED_TRIGGERS')fail('TARGET_OR_APPROVAL');
 if(!Buffer.isBuffer(bytes)||bytes.length>32*1024*1024||bytes.subarray(0,5).toString('ascii')!=='PGDMP')fail('ARCHIVE_INVALID');
 const plan=selectPolicyTriggerEntries(toc);
 const dir=mkdtempSync(join(env.RUNNER_TEMP||'/tmp','ksol-policy-trigger-'));
 let sql,input;
 try{
  const list=join(dir,'selected.list');writeFileSync(list,plan.list,{mode:0o600});
  const p=execute('pg_restore',['--use-list='+list,'--no-owner','--no-acl','--no-comments','--no-security-labels','--no-publications','--no-subscriptions','--no-tablespaces','--file=-'],{env:{PATH:env.PATH},input:bytes,timeout:120000,maxBuffer:16*1024*1024,stdio:['pipe','pipe','pipe']});
  sql=p.stdout;
  if((p.error&&p.error.code!=='EPIPE')||p.status!==0||!Buffer.isBuffer(sql)||!sql.length)fail('GENERATE_SQL');
  input=Buffer.concat([Buffer.from(guard),sql,Buffer.from('\n'+post(plan))]);
  const r=execute('psql',['--no-password','--no-psqlrc','--quiet','--single-transaction','--set','ON_ERROR_STOP=1','--host',target.host,'--port','5432','--username',target.user,'--dbname','postgres','--file=-'],{env:{PATH:env.PATH,PGPASSWORD:env.KSOL_RECOVERY_DB_PASSWORD,PGSSLMODE:'verify-full',PGSSLROOTCERT:env.KSOL_RECOVERY_CA_FILE,PGCONNECT_TIMEOUT:'15'},input,timeout:180000,maxBuffer:1024*1024,stdio:['pipe','ignore','pipe']});
  if(r.error||r.status!==0){const e=String(r.stderr||'');fail(/baseline rejected/i.test(e)?'BASELINE':/quarantine verification/i.test(e)?'QUARANTINE':/permission denied|must be owner/i.test(e)?'PERMISSION':/does not exist|undefined/i.test(e)?'DEPENDENCY':/syntax error/i.test(e)?'SQL_COMPATIBILITY':'TRANSACTION_NOT_CONFIRMED');}
  return {scope:'QUARANTINED_POLICIES_DISABLED_TRIGGERS',policies:plan.policies,triggers:plan.triggers,releaseGate:'NO_GO'};
 }finally{if(Buffer.isBuffer(sql))sql.fill(0);if(Buffer.isBuffer(input))input.fill(0);rmSync(dir,{recursive:true,force:true});}
}
