// Restore only function definitions from the verified, matching database snapshot.
// No triggers, event triggers, ACLs, policies, extensions, jobs or function calls.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {recoveryTarget} from './hosted-target-preflight.mjs';
function fail(s){throw Error('HOSTED_FUNCTION_RESTORE_PHASE='+s)}
export function selectFunctionEntries(toc){
 if(typeof toc!=='string'||Buffer.byteLength(toc)>16*1024*1024)fail('TOC_INVALID');
 const ids=new Set(),names=new Set(),selected=[];
 for(const line of toc.split(/\r?\n/)){
  if(!line.trim()||line.startsWith(';'))continue;
  const m=/^\s*(\d+);\s+\d+\s+\d+\s+(.+)$/.exec(line);
  if(!m||ids.has(m[1]))fail('TOC_INVALID');ids.add(m[1]);
  if(!/^FUNCTION (public|private) /.test(m[2]))continue;
  const f=/^FUNCTION (public|private) ([a-z_][a-z0-9_]*\([a-zA-Z0-9_., \[\]"]*\)) ([a-z_][a-z0-9_]*)$/.exec(m[2]);
  if(!f||names.has(f[1]+'.'+f[2]))fail('FUNCTION_ENTRY_INVALID');
  names.add(f[1]+'.'+f[2]);selected.push(line);
 }
 if(!selected.length)fail('EMPTY_FUNCTION_INVENTORY');
 return {list:selected.join('\n')+'\n',count:selected.length};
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
 OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','private'))
 OR EXISTS(SELECT 1 FROM pg_namespace n WHERE n.nspname IN ('public','private') AND (has_schema_privilege('anon',n.oid,'USAGE') OR has_schema_privilege('authenticated',n.oid,'USAGE') OR has_schema_privilege('service_role',n.oid,'USAGE')))
 OR EXISTS(SELECT 1 FROM pg_extension WHERE extname IN ('pg_cron','pg_net','wrappers','http'))
 THEN RAISE EXCEPTION 'Recovery function baseline rejected'; END IF;
END $guard$;
SET LOCAL check_function_bodies=false;
`;
function post(count){return `
REVOKE ALL ON SCHEMA public,private FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public,private FROM PUBLIC, anon, authenticated, service_role;
DO $verify$ BEGIN
 IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','private') AND p.prokind='f')<>${count}
 OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','private') AND (has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE') OR has_function_privilege('service_role',p.oid,'EXECUTE')))
 OR EXISTS(SELECT 1 FROM pg_namespace n WHERE n.nspname IN ('public','private') AND (has_schema_privilege('anon',n.oid,'USAGE') OR has_schema_privilege('authenticated',n.oid,'USAGE') OR has_schema_privilege('service_role',n.oid,'USAGE')))
 OR EXISTS(SELECT 1 FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','private') AND NOT t.tgisinternal)
 OR EXISTS(SELECT 1 FROM pg_event_trigger t JOIN pg_proc p ON p.oid=t.evtfoid JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','private') AND t.evtenabled<>'D')
 OR pg_database_size(current_database())>256*1024*1024
 THEN RAISE EXCEPTION 'Function quarantine verification failed'; END IF;
END $verify$;
`;}
export function restoreQuarantinedFunctions({bytes,toc,env=process.env,execute=spawnSync}){
 const target=recoveryTarget(env);
 if(!target||!env.KSOL_RECOVERY_DB_PASSWORD||!env.KSOL_RECOVERY_CA_FILE||env.KSOL_HOSTED_FUNCTION_RESTORE_ACK!=='RESTORE_QUARANTINED_FUNCTION_DEFINITIONS_ONLY')fail('TARGET_OR_APPROVAL');
 if(!Buffer.isBuffer(bytes)||bytes.length>32*1024*1024||bytes.subarray(0,5).toString('ascii')!=='PGDMP')fail('ARCHIVE_INVALID');
 const plan=selectFunctionEntries(toc);
 if(plan.count!==110)fail('ARCHIVE_FUNCTION_COUNT_MISMATCH');
 const dir=mkdtempSync(join(env.RUNNER_TEMP||'/tmp','ksol-functions-'));
 let sql,input;
 try{
  const list=join(dir,'selected.list');writeFileSync(list,plan.list,{mode:0o600});
  const p=execute('pg_restore',['--use-list='+list,'--no-owner','--no-acl','--no-comments','--no-security-labels','--no-publications','--no-subscriptions','--no-tablespaces','--file=-'],{env:{PATH:env.PATH},input:bytes,timeout:120000,maxBuffer:16*1024*1024,stdio:['pipe','pipe','pipe']});
  sql=p.stdout;
  if((p.error&&p.error.code!=='EPIPE')||p.status!==0||!Buffer.isBuffer(sql)||!sql.length)fail('GENERATE_SQL');
  input=Buffer.concat([Buffer.from(guard),sql,Buffer.from('\n'+post(plan.count))]);
  const r=execute('psql',['--no-password','--no-psqlrc','--quiet','--single-transaction','--set','ON_ERROR_STOP=1','--host',target.host,'--port','5432','--username',target.user,'--dbname','postgres','--file=-'],{env:{PATH:env.PATH,PGPASSWORD:env.KSOL_RECOVERY_DB_PASSWORD,PGSSLMODE:'verify-full',PGSSLROOTCERT:env.KSOL_RECOVERY_CA_FILE,PGCONNECT_TIMEOUT:'15'},input,timeout:180000,maxBuffer:1024*1024,stdio:['pipe','ignore','pipe']});
  if(r.error||r.status!==0){const e=String(r.stderr||'');fail(/baseline rejected/i.test(e)?'BASELINE':/quarantine verification/i.test(e)?'QUARANTINE':/permission denied|must be owner/i.test(e)?'PERMISSION':/does not exist|undefined/i.test(e)?'DEPENDENCY':/syntax error/i.test(e)?'SQL_COMPATIBILITY':'TRANSACTION_NOT_CONFIRMED');}
  return {scope:'QUARANTINED_FUNCTION_DEFINITIONS_ONLY',functions:plan.count,releaseGate:'NO_GO'};
 }finally{if(Buffer.isBuffer(sql))sql.fill(0);if(Buffer.isBuffer(input))input.fill(0);rmSync(dir,{recursive:true,force:true});}
}
