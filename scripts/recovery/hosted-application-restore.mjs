// Quarantined application-table restore ONLY. Never restore managed schemas,
// identities, functions, triggers, policies, ACLs, jobs, or foreign keys here.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {recoveryTarget} from './hosted-target-preflight.mjs';
const identifier='[a-z_][a-z0-9_]*';
const simple=new RegExp('^(TABLE DATA|TABLE|SEQUENCE SET|SEQUENCE|DEFAULT) (public|private) ('+identifier+')(?: ('+identifier+'))? ('+identifier+')$');
const sequenceOwned=new RegExp('^SEQUENCE OWNED BY (public|private) ('+identifier+') ('+identifier+')$');
function fail(phase){throw Error('HOSTED_APPLICATION_RESTORE_PHASE='+phase)}
export function selectApplicationEntries(toc){
 if(typeof toc!=='string'||Buffer.byteLength(toc)>16*1024*1024)fail('TOC_INVALID');
 const ids=new Set(),defs=new Set(),data=new Set(),selected=[];
 let privateSchema=false;
 for(const line of toc.split(/\r?\n/)){
  if(!line.trim()||line.startsWith(';'))continue;
  const m=/^\s*(\d+);\s+\d+\s+\d+\s+(.+)$/.exec(line);
  if(!m||ids.has(m[1]))fail('TOC_INVALID');ids.add(m[1]);
  const desc=m[2];
  if(/^SCHEMA - private [a-z_][a-z0-9_]*$/.test(desc)){if(privateSchema)fail('TOC_INVALID');privateSchema=true;selected.push(line);continue;}
  const s=simple.exec(desc),o=sequenceOwned.exec(desc);
  if(!s&&!o)continue;
  if(s&&s[1]!=='DEFAULT'&&s[4])fail('TOC_INVALID');
  if(s&&s[1]==='DEFAULT'&&!s[4])fail('TOC_INVALID');
  if(s&&(s[1]==='TABLE'||s[1]==='TABLE DATA')){
   const name=s[2]+'.'+s[3],set=s[1]==='TABLE'?defs:data;
   if(set.has(name))fail('TOC_INVALID');set.add(name);
  }
  selected.push(line);
 }
 if(!privateSchema||!defs.size||defs.size!==data.size||[...defs].some(n=>!data.has(n)))fail('TABLE_DATA_INCOMPLETE');
 return {list:selected.join('\n')+'\n',tables:[...defs].sort()};
}
const pre=`SELECT pg_advisory_xact_lock(817562901);
DO $guard$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='private')
 OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S','f'))
 OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public')
 OR EXISTS(SELECT 1 FROM auth.users)
 OR EXISTS(SELECT 1 FROM storage.buckets)
 OR EXISTS(SELECT 1 FROM storage.objects)
 OR EXISTS(SELECT 1 FROM pg_extension WHERE extname IN ('pg_cron','pg_net','wrappers','http'))
 OR pg_database_size(current_database())>64*1024*1024
 THEN RAISE EXCEPTION 'Recovery target rejected'; END IF;
END $guard$;
REVOKE ALL ON SCHEMA public FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated, service_role;
`;
function post(tables){
 const expected=tables.map(n=>"'"+n+"'").join(',');
 return `
REVOKE ALL ON SCHEMA public,private FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA public,private FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public,private FROM PUBLIC, anon, authenticated, service_role;
`+tables.map(n=>'ALTER TABLE '+n.split('.').map(s=>'"'+s+'"').join('.')+' ENABLE ROW LEVEL SECURITY;').join('\n')+`
DO $verify$ BEGIN
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname IN ('public','private') AND c.relkind='r') <> ${tables.length}
 OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname IN ('public','private') AND c.relkind='r'
 AND (NOT c.relrowsecurity OR (n.nspname||'.'||c.relname) NOT IN (${expected})
 OR has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE')
 OR has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE')))
 OR EXISTS(SELECT 1 FROM pg_namespace n WHERE n.nspname IN ('public','private') AND
 (has_schema_privilege('anon',n.oid,'USAGE') OR has_schema_privilege('authenticated',n.oid,'USAGE') OR has_schema_privilege('service_role',n.oid,'USAGE')))
 OR pg_database_size(current_database())>256*1024*1024
 THEN RAISE EXCEPTION 'Quarantine or capacity verification failed'; END IF;
END $verify$;
`;
}
export function restoreQuarantinedApplication({bytes,toc,env=process.env,execute=spawnSync}){
 const target=recoveryTarget(env);
 if(!target||!env.KSOL_RECOVERY_DB_PASSWORD||!env.KSOL_RECOVERY_CA_FILE||
 env.KSOL_HOSTED_APPLICATION_RESTORE_ACK!=='RESTORE_QUARANTINED_APPLICATION_TABLES_ONLY'||
 env.KSOL_HOSTED_FREE_CAPACITY_CONFIRMED!=='true')fail('TARGET_OR_APPROVAL');
 if(!Buffer.isBuffer(bytes)||bytes.length>32*1024*1024||bytes.subarray(0,5).toString('ascii')!=='PGDMP')fail('ARCHIVE_INVALID');
 const plan=selectApplicationEntries(toc);
 if(env.KSOL_HOSTED_EXPECTED_TABLES&&String(plan.tables.length)!==env.KSOL_HOSTED_EXPECTED_TABLES)fail('ARCHIVE_TABLE_COUNT_MISMATCH');
 // No archive bytes or SQL are written to files. Only non-data TOC metadata
 // is stored in a short-lived private directory; never upload it as artifact.
 const dir=mkdtempSync(join(env.RUNNER_TEMP||'/tmp','ksol-toc-'));
 let sql,input;
 try{
  const list=join(dir,'selected.list');writeFileSync(list,plan.list,{mode:0o600});
  const p=execute('pg_restore',['--use-list='+list,'--no-owner','--no-acl','--no-comments','--no-security-labels','--no-publications','--no-subscriptions','--no-tablespaces','--file=-'],{
   env:{PATH:env.PATH},input:bytes,timeout:120000,maxBuffer:64*1024*1024,stdio:['pipe','pipe','pipe']});
  sql=p.stdout;
  if((p.error&&p.error.code!=='EPIPE')||p.status!==0||!Buffer.isBuffer(sql)||!sql.length)fail('GENERATE_SQL');
  input=Buffer.concat([Buffer.from(pre),sql,Buffer.from('\n'+post(plan.tables))]);
  const r=execute('psql',['--no-password','--no-psqlrc','--quiet','--single-transaction','--set','ON_ERROR_STOP=1','--host',target.host,'--port','5432','--username',target.user,'--dbname','postgres','--file=-'],{
   env:{PATH:env.PATH,PGPASSWORD:env.KSOL_RECOVERY_DB_PASSWORD,PGSSLMODE:'verify-full',PGSSLROOTCERT:env.KSOL_RECOVERY_CA_FILE,PGCONNECT_TIMEOUT:'15'},input,timeout:180000,maxBuffer:1024*1024,stdio:['pipe','ignore','pipe']});
  if(r.error||r.status!==0){
   const diagnostic=String(r.stderr||'');
   const phase=/permission denied|must be owner/i.test(diagnostic)?'PERMISSION':/already exists/i.test(diagnostic)?'EXISTING_OBJECT':/does not exist|undefined/i.test(diagnostic)?'DEPENDENCY':/syntax error/i.test(diagnostic)?'SQL_COMPATIBILITY':/quarantine or capacity/i.test(diagnostic)?'QUARANTINE_OR_CAPACITY':/recovery target rejected/i.test(diagnostic)?'TARGET_REJECTED':'TRANSACTION_NOT_CONFIRMED';
   fail(phase);
  }
  return {tables:plan.tables.length,scope:'QUARANTINED_APPLICATION_TABLES_ONLY',fullSupabaseRestore:'NOT_VERIFIED',releaseGate:'NO_GO'};
 }finally{if(Buffer.isBuffer(sql))sql.fill(0);if(Buffer.isBuffer(input))input.fill(0);rmSync(dir,{recursive:true,force:true});}
}
