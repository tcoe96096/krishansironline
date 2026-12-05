// Insert-only application recovery from the independently verified 5 December archive.
// Never execute archive DDL, delete rows, overwrite records, enable triggers or expose data.
import {spawnSync} from 'node:child_process';
import {recoveryTarget} from './hosted-target-preflight.mjs';
const targets=[
 ['public','profiles',17,['id']],
 ['public','student_profiles',16,['user_id']],
 ['public','tests',10,['id']],
 ['public','test_answer_keys',10,['test_id']],
 ['public','test_attempts',28,['id']],
 ['public','ksol_presentations',5,['id']],
 ['public','student_daily_activity',11,['id']],
 ['public','student_learning_progress',1,['id']],
 ['public','student_mistake_notebook',138,['id']],
 ['public','student_notifications',15,['id']],
 ['private','ksol_registration_contacts',1,['student_id']],
 ['private','ksol_whatsapp_contacts',1,['student_id']],
 ['private','ksol_result_release',2,['attempt_id']],
 ['private','ksol_result_audit',2,['id']],
 ['private','ksol_result_request',2,['actor_id','operation','request_key']]
];
const ident=/^[a-z_][a-z0-9_]*$/;
function fail(phase){throw Error('HOSTED_APPLICATION_INCREMENTAL_PHASE='+phase);}
function q(s){if(!ident.test(s))fail('IDENTIFIER');return '"'+s+'"';}
export function extractApplicationCopy(sql,schema,table,temp){
 if(!Buffer.isBuffer(sql)||sql.length>32*1024*1024||![schema,table,temp].every(x=>ident.test(x)))fail('COPY_INVALID');
 const prefix=Buffer.from('COPY '+schema+'.'+table+' (');
 const start=sql.indexOf(prefix),end=sql.indexOf(10,start);
 if(start<0||(start>0&&sql[start-1]!==10)||end<0||end-start>8192||sql.indexOf(prefix,start+prefix.length)>=0)fail('COPY_HEADER');
 const header=sql.subarray(start,end).toString('utf8');
 const tail=header.slice(prefix.length);
 if(!/^[a-z_][a-z0-9_, ]*\) FROM stdin;$/.test(tail))fail('COPY_HEADER');
 const cols=tail.slice(0,-') FROM stdin;'.length).split(',').map(x=>x.trim());
 if(new Set(cols).size!==cols.length||!cols.every(x=>ident.test(x)))fail('COPY_COLUMNS');
 const stop=sql.indexOf(Buffer.from('\n\\.\n'),end);
 if(stop<0)fail('COPY_TERMINATOR');
 return {cols,copy:Buffer.concat([Buffer.from('COPY pg_temp.'+q(temp)+' ('+cols.map(q).join(',')+') FROM stdin;\n'),sql.subarray(end+1,stop+4)])};
}
const guard=String.raw`
SELECT pg_advisory_xact_lock(817562901);
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';
DO $g$ BEGIN
 IF (SELECT count(*) FROM auth.users)<>17
 OR (SELECT count(*) FROM auth.identities)<>18
 OR EXISTS(SELECT 1 FROM auth.users WHERE banned_until IS NULL OR banned_until<=now() OR coalesce(encrypted_password,'')<>'')
 OR EXISTS(SELECT 1 FROM auth.sessions)
 OR (SELECT count(*) FROM storage.objects)<>95
 OR EXISTS(SELECT 1 FROM storage.buckets WHERE public)
 OR (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND policyname IN ('ksol_recovery_quarantine_objects','ksol_recovery_quarantine_buckets') AND permissive='RESTRICTIVE' AND qual='false' AND with_check='false')<>2
 OR EXISTS(SELECT 1 FROM pg_namespace n WHERE n.nspname IN ('public','private') AND (has_schema_privilege('anon',n.oid,'USAGE') OR has_schema_privilege('authenticated',n.oid,'USAGE') OR has_schema_privilege('service_role',n.oid,'USAGE')))
 OR EXISTS(SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','private') AND NOT t.tgisinternal AND t.tgenabled<>'D')
 OR pg_database_size(current_database())>256*1024*1024
 THEN RAISE EXCEPTION 'Recovery baseline rejected'; END IF;
END $g$;
`;
export function restoreIncrementalApplication({bytes,env=process.env,execute=spawnSync}){
 const target=recoveryTarget(env);
 if(!target||!env.KSOL_RECOVERY_DB_PASSWORD||!env.KSOL_RECOVERY_CA_FILE||env.KSOL_HOSTED_APPLICATION_RESTORE_ACK!=='RESTORE_NEW_QUARANTINED_APPLICATION_ROWS_ONLY'||env.KSOL_HOSTED_FREE_CAPACITY_CONFIRMED!=='true')fail('TARGET_OR_APPROVAL');
 if(!Buffer.isBuffer(bytes)||bytes.length>32*1024*1024||bytes.subarray(0,5).toString('ascii')!=='PGDMP')fail('ARCHIVE_INVALID');
 const parts=[Buffer.from(guard)];let input;
 try{
 for(const [schema,table,count,pk] of targets){
  const dest=q(schema)+'.'+q(table),tmp='ksol_stage_'+table,stage='pg_temp.'+q(tmp);
  const r=execute('pg_restore',['--data-only','--schema='+schema,'--table='+table,'--no-owner','--no-acl','--file=-'],{env:{PATH:env.PATH},input:bytes,timeout:120000,maxBuffer:32*1024*1024,stdio:['pipe','pipe','pipe']});
  let extracted;
  try{if((r.error&&r.error.code!=='EPIPE')||r.status!==0||!Buffer.isBuffer(r.stdout))fail('ARCHIVE_EXTRACT');extracted=extractApplicationCopy(r.stdout,schema,table,tmp);}finally{if(Buffer.isBuffer(r.stdout))r.stdout.fill(0);}
  const cols=extracted.cols,keys=pk.map(q),list=cols.map(q).join(','),join=keys.map(k=>'a.'+k+'=d.'+k).join(' AND ');
  if(!pk.every(k=>cols.includes(k)))fail('PRIMARY_KEY');
  const colArray='ARRAY['+cols.map(c=>"'"+c+"'").join(',')+']::text[]';
  const pkArray='ARRAY['+pk.map(c=>"'"+c+"'").join(',')+']::text[]';
  parts.push(Buffer.from('DO $s$ BEGIN IF (SELECT array_agg(attname::text ORDER BY attname::text) FROM pg_attribute WHERE attrelid=\''+schema+'.'+table+'\'::regclass AND attnum>0 AND NOT attisdropped) IS DISTINCT FROM (SELECT array_agg(x ORDER BY x) FROM unnest('+colArray+') x) OR (SELECT array_agg(a.attname::text ORDER BY k.ord) FROM pg_index i CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY k(attnum,ord) JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum WHERE i.indrelid=\''+schema+'.'+table+'\'::regclass AND i.indisprimary) IS DISTINCT FROM '+pkArray+' OR EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=\''+schema+'.'+table+'\'::regclass AND attgenerated<>\'\') THEN RAISE EXCEPTION \'Schema mismatch\'; END IF; END $s$;\nCREATE TEMP TABLE '+q(tmp)+' (LIKE '+dest+') ON COMMIT DROP;\n'));
  parts.push(extracted.copy);
  parts.push(Buffer.from('DO $r$ BEGIN IF (SELECT count(*) FROM '+stage+')<>'+count+' OR EXISTS(SELECT 1 FROM '+stage+' GROUP BY '+keys.join(',')+' HAVING count(*)<>1) OR EXISTS(SELECT 1 FROM '+stage+' WHERE '+keys.map(k=>k+' IS NULL').join(' OR ')+') OR EXISTS(SELECT 1 FROM '+dest+' d WHERE NOT EXISTS(SELECT 1 FROM '+stage+' a WHERE '+join+')) THEN RAISE EXCEPTION \'Archive inventory mismatch\'; END IF; END $r$;\nINSERT INTO '+dest+' ('+list+') OVERRIDING SYSTEM VALUE SELECT '+list+' FROM '+stage+' a WHERE NOT EXISTS(SELECT 1 FROM '+dest+' d WHERE '+join+');\nDO $v$ BEGIN IF (SELECT count(*) FROM '+dest+')<>'+count+' THEN RAISE EXCEPTION \'Row count mismatch\'; END IF; END $v$;\n'));
  // Existing changed rows are not overwritten. Return only aggregate mismatch counts.
  parts.push(Buffer.from("SELECT 'RECOVERY_CHANGED_EXISTING_ROWS "+schema+"."+table+"='||count(*) FROM "+stage+" a JOIN "+dest+" d ON "+join+" WHERE to_jsonb(a) IS DISTINCT FROM to_jsonb(d);\n"));
 }
 parts.push(Buffer.from(guard.replace('SELECT pg_advisory_xact_lock(817562901);','')));
 input=Buffer.concat(parts);
 const r=execute('psql',['--no-password','--no-psqlrc','--quiet','--tuples-only','--no-align','--single-transaction','--set','ON_ERROR_STOP=1','--host',target.host,'--port','5432','--username',target.user,'--dbname','postgres','--file=-'],{env:{PATH:env.PATH,PGPASSWORD:env.KSOL_RECOVERY_DB_PASSWORD,PGSSLMODE:'verify-full',PGSSLROOTCERT:env.KSOL_RECOVERY_CA_FILE,PGCONNECT_TIMEOUT:'15'},input,timeout:180000,maxBuffer:1024*1024,encoding:'utf8',stdio:['pipe','pipe','pipe']});
 if(r.error||r.status!==0)fail('TRANSACTION_NOT_CONFIRMED');
 const results=String(r.stdout||'').split(/\r?\n/).filter(x=>/^RECOVERY_CHANGED_EXISTING_ROWS (public|private)\.[a-z_][a-z0-9_]*=\d+$/.test(x));
 if(results.length!==targets.length)fail('READBACK_NOT_CONFIRMED');
 return {scope:'QUARANTINED_APPLICATION_TABLES_ONLY',tables:targets.length,changedRows:results.reduce((sum,x)=>sum+Number(x.split('=').at(-1)),0),releaseGate:'NO_GO'};
 }finally{for(const b of parts)b.fill(0);if(Buffer.isBuffer(input))input.fill(0);}
}
