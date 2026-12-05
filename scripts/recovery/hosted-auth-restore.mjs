// Restore account identity records only from the verified archive. Never log rows.
import {spawnSync} from 'node:child_process';
import {recoveryTarget} from './hosted-target-preflight.mjs';
const columns={
 users:'instance_id id aud role email encrypted_password email_confirmed_at invited_at confirmation_token confirmation_sent_at recovery_token recovery_sent_at email_change_token_new email_change email_change_sent_at last_sign_in_at raw_app_meta_data raw_user_meta_data is_super_admin created_at updated_at phone phone_confirmed_at phone_change phone_change_token phone_change_sent_at email_change_token_current email_change_confirm_status banned_until reauthentication_token reauthentication_sent_at is_sso_user deleted_at is_anonymous',
 identities:'provider_id user_id identity_data provider last_sign_in_at created_at updated_at id'
};
function fail(phase){throw Error('HOSTED_AUTH_RESTORE_PHASE='+phase)}
// Extract only a single COPY data block; discard all archive-generated SQL and
// psql commands. Require the complete known column set; no executable TOC entries.
export function extractAuthCopy(sql,table){
 if(!Buffer.isBuffer(sql)||!Object.hasOwn(columns,table)||sql.length>32*1024*1024)fail('COPY_INVALID');
 const prefix=Buffer.from('COPY auth.'+table+' (');
 const start=sql.indexOf(prefix);
 if(start<0||(start>0&&sql[start-1]!==10)||sql.indexOf(prefix,start+prefix.length)>=0)fail('COPY_MISSING');
 const end=sql.indexOf(10,start);
 if(end<0||end-start>4096)fail('COPY_HEADER');
 const header=sql.subarray(start,end).toString('ascii');
 const m=/^COPY auth\.(users|identities) \(([a-z_, ]+)\) FROM stdin;$/.exec(header);
 if(!m||m[1]!==table)fail('COPY_HEADER');
 const names=m[2].split(',').map(x=>x.trim());
 const expected=columns[table].split(' ');
 if(names.length!==expected.length||new Set(names).size!==names.length||expected.some(c=>!names.includes(c)))fail('COLUMN_MISMATCH');
 const stop=sql.indexOf(Buffer.from('\n\\.\n'),end);
 if(stop<0)fail('COPY_TERMINATOR');
 return Buffer.concat([Buffer.from('COPY pg_temp.ksol_auth_'+table+' ('+names.join(', ')+') FROM stdin;\n'),sql.subarray(end+1,stop+4)]);
}
const pre=String.raw`
SELECT pg_advisory_xact_lock(817562901);
SET LOCAL lock_timeout='5s';
DO $guard$ BEGIN
 IF (SELECT count(*) FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname IN ('public','private') AND t.relkind='r' AND t.relrowsecurity)<>55
 OR (SELECT count(*) FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname IN ('public','private') AND c.contype='f' AND c.convalidated)<>53
 OR EXISTS(SELECT 1 FROM pg_namespace n WHERE n.nspname IN ('public','private') AND (has_schema_privilege('anon',n.oid,'USAGE') OR has_schema_privilege('authenticated',n.oid,'USAGE') OR has_schema_privilege('service_role',n.oid,'USAGE')))
 OR (SELECT count(*) FROM auth.users) NOT IN (16,17)
 OR (SELECT count(*) FROM auth.identities) NOT IN (16,18)
 OR EXISTS(SELECT 1 FROM auth.users WHERE banned_until IS NULL OR banned_until<=now() OR coalesce(encrypted_password,'')<>'' OR coalesce(confirmation_token,'')<>'' OR coalesce(recovery_token,'')<>'' OR coalesce(reauthentication_token,'')<>'')
 OR EXISTS(SELECT 1 FROM auth.sessions) OR EXISTS(SELECT 1 FROM auth.refresh_tokens)
 OR EXISTS(SELECT 1 FROM auth.one_time_tokens)
 OR EXISTS(SELECT 1 FROM pg_trigger t WHERE t.tgrelid IN ('auth.users'::regclass,'auth.identities'::regclass) AND NOT t.tgisinternal)
 OR EXISTS(SELECT 1 FROM pg_extension WHERE extname IN ('pg_cron','pg_net','wrappers','http'))
 OR pg_database_size(current_database())>256*1024*1024
 THEN RAISE EXCEPTION 'Recovery auth baseline rejected'; END IF;
END $guard$;
CREATE TEMP TABLE ksol_auth_users (LIKE auth.users INCLUDING GENERATED) ON COMMIT DROP;
CREATE TEMP TABLE ksol_auth_identities (LIKE auth.identities INCLUDING GENERATED) ON COMMIT DROP;
`;
const post=String.raw`
DO $source$ BEGIN
 IF (SELECT count(*) FROM pg_temp.ksol_auth_users)<>17
 OR (SELECT count(*) FROM pg_temp.ksol_auth_identities)<>18
 OR EXISTS(SELECT 1 FROM pg_temp.ksol_auth_users WHERE role IS DISTINCT FROM 'authenticated' OR is_super_admin IS TRUE OR (instance_id IS NOT NULL AND instance_id<>'00000000-0000-0000-0000-000000000000'::uuid))
 OR EXISTS(SELECT 1 FROM pg_temp.ksol_auth_identities i LEFT JOIN pg_temp.ksol_auth_users u ON u.id=i.user_id WHERE u.id IS NULL OR i.provider NOT IN ('email','google'))
 OR EXISTS(SELECT 1 FROM auth.users u LEFT JOIN pg_temp.ksol_auth_users a ON a.id=u.id WHERE a.id IS NULL OR a.email IS DISTINCT FROM u.email OR a.phone IS DISTINCT FROM u.phone OR a.role IS DISTINCT FROM u.role)
 OR EXISTS(SELECT 1 FROM auth.identities i LEFT JOIN pg_temp.ksol_auth_identities a ON a.id=i.id WHERE a.id IS NULL OR a.user_id IS DISTINCT FROM i.user_id OR a.provider IS DISTINCT FROM i.provider OR a.provider_id IS DISTINCT FROM i.provider_id)
 THEN RAISE EXCEPTION 'Auth archive baseline rejected'; END IF;
END $source$;
-- Preserve account UUIDs and provider identities; intentionally do not activate
-- passwords, old sessions, verification/reset tokens, or existing MFA factors.
INSERT INTO auth.users (instance_id,id,aud,role,email,email_confirmed_at,invited_at,
 confirmation_token,recovery_token,email_change_token_new,email_change,
 last_sign_in_at,raw_app_meta_data,raw_user_meta_data,is_super_admin,created_at,updated_at,
 phone,phone_confirmed_at,phone_change,phone_change_token,email_change_token_current,
 email_change_confirm_status,banned_until,reauthentication_token,is_sso_user,deleted_at,is_anonymous)
SELECT instance_id,id,aud,role,email,email_confirmed_at,invited_at,
 '','','','',last_sign_in_at,
 jsonb_strip_nulls(jsonb_build_object('provider',raw_app_meta_data->'provider','providers',raw_app_meta_data->'providers')),
 '{}'::jsonb,false,created_at,updated_at,phone,phone_confirmed_at,'','','',0,
 '2099-12-31 00:00:00+00'::timestamptz,'',is_sso_user,deleted_at,is_anonymous
FROM pg_temp.ksol_auth_users a WHERE NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=a.id);
INSERT INTO auth.identities (provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at,id)
SELECT provider_id,user_id,
 jsonb_strip_nulls(jsonb_build_object('sub',identity_data->'sub','email',identity_data->'email','email_verified',identity_data->'email_verified','phone_verified',identity_data->'phone_verified','provider_id',identity_data->'provider_id','iss',identity_data->'iss')),
 provider,last_sign_in_at,created_at,updated_at,id FROM pg_temp.ksol_auth_identities a WHERE NOT EXISTS(SELECT 1 FROM auth.identities i WHERE i.id=a.id);
DO $verify$ BEGIN
 IF (SELECT count(*) FROM auth.users)<>17 OR (SELECT count(*) FROM auth.identities)<>18
 OR EXISTS(SELECT 1 FROM auth.users WHERE banned_until IS NULL OR banned_until<=now() OR coalesce(encrypted_password,'')<>'' OR coalesce(confirmation_token,'')<>'' OR coalesce(recovery_token,'')<>'' OR coalesce(reauthentication_token,'')<>'')
 OR EXISTS(SELECT 1 FROM auth.sessions) OR EXISTS(SELECT 1 FROM auth.refresh_tokens) OR EXISTS(SELECT 1 FROM auth.one_time_tokens)
 THEN RAISE EXCEPTION 'Auth quarantine verification failed'; END IF;
END $verify$;
`;
export function restoreQuarantinedAuth({bytes,env=process.env,execute=spawnSync}){
 const t=recoveryTarget(env);
 if(!t||!env.KSOL_RECOVERY_DB_PASSWORD||!env.KSOL_RECOVERY_CA_FILE||env.KSOL_HOSTED_AUTH_RESTORE_ACK!=='RESTORE_NEW_DISABLED_AUTH_ACCOUNTS_ONLY')fail('TARGET_OR_APPROVAL');
 if(!Buffer.isBuffer(bytes)||bytes.length>32*1024*1024||bytes.subarray(0,5).toString('ascii')!=='PGDMP')fail('ARCHIVE_INVALID');
 const parts=[];let input;
 try{
  for(const table of ['users','identities']){
   const r=execute('pg_restore',['--data-only','--schema=auth','--table='+table,'--no-owner','--no-acl','--file=-'],{env:{PATH:env.PATH},input:bytes,timeout:120000,maxBuffer:32*1024*1024,stdio:['pipe','pipe','pipe']});
   try{if((r.error&&r.error.code!=='EPIPE')||r.status!==0||!Buffer.isBuffer(r.stdout))fail('ARCHIVE_EXTRACT');parts.push(extractAuthCopy(r.stdout,table));}finally{if(Buffer.isBuffer(r.stdout))r.stdout.fill(0);}
  }
  input=Buffer.concat([Buffer.from(pre),...parts,Buffer.from('\n'+post)]);
  const r=execute('psql',['--no-password','--no-psqlrc','--quiet','--single-transaction','--set','ON_ERROR_STOP=1','--host',t.host,'--port','5432','--username',t.user,'--dbname','postgres','--file=-'],{env:{PATH:env.PATH,PGPASSWORD:env.KSOL_RECOVERY_DB_PASSWORD,PGSSLMODE:'verify-full',PGSSLROOTCERT:env.KSOL_RECOVERY_CA_FILE,PGCONNECT_TIMEOUT:'15'},input,timeout:120000,maxBuffer:1024*1024,stdio:['pipe','ignore','pipe']});
  if(r.error||r.status!==0){const msg=String(r.stderr||'');fail(/baseline rejected/i.test(msg)?'BASELINE':/permission denied/i.test(msg)?'PERMISSION':/does not exist/i.test(msg)?'DEPENDENCY':'TRANSACTION_NOT_CONFIRMED');}
  return {scope:'QUARANTINED_AUTH_ACCOUNTS_ONLY',users:17,identities:18,releaseGate:'NO_GO'};
 }finally{parts.forEach(b=>b.fill(0));if(Buffer.isBuffer(input))input.fill(0);}
}
