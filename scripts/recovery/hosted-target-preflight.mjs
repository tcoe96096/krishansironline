#!/usr/bin/env node
// Read-only cloud destination preflight. No data restore, no production connection.
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateRestoreTarget} from './validate-isolated-restore-target.mjs';
export const RECOVERY_REF='qcsvtsiarufmlnqkzddp';
export function recoveryTarget(env){
 const target={projectRef:env.KSOL_RESTORE_TARGET_PROJECT_REF,confirmProjectRef:env.KSOL_RESTORE_CONFIRM_PROJECT_REF,
 host:env.KSOL_RESTORE_TARGET_HOST,user:env.KSOL_RESTORE_TARGET_USER,database:env.KSOL_RESTORE_TARGET_DB,port:env.KSOL_RESTORE_TARGET_PORT};
 if(target.projectRef!==RECOVERY_REF||target.confirmProjectRef!==RECOVERY_REF||target.database!=='postgres'||String(target.port)!=='5432')return null;
 if(validateRestoreTarget(target).ok)return target;
 // Session-mode pooler for IPv4-only hosted CI. The project-bound username
 // selects the exact recovery project; transaction mode and arbitrary hosts are rejected.
 return /^aws-\d+-ap-south-1\.pooler\.supabase\.com$/.test(target.host||'')&&target.user==='postgres.'+RECOVERY_REF?target:null;
}
export function cleanCatalog(value){
 return value?.major===17&&['auth_users','buckets','objects','public_tables','outbound_extensions'].every(k=>value[k]===0);
}
// Read-only catalog signatures from the 1 December production compatibility audit.
// This is a baseline, not proof that the selected archived schema is identical.
export function managedCatalogMatches(value){
 return value?.auth_columns===275&&value?.storage_columns===91&&
 value?.auth_signature==='40acad0d886f68a09d268bd674b43dbf'&&
 value?.storage_signature==='ff346f06e5b967a2064d755fc2377399';
}
export function quarantineVerified(value){
 return value?.quarantine_policies===2&&value?.storage_rls_tables===2;
}
const sql=`with managed as (
 select table_schema,count(*) as columns,
 md5(string_agg(concat_ws('|',table_name,column_name,ordinal_position::text,data_type,udt_schema,udt_name,is_nullable),chr(10) order by table_name,ordinal_position)) as signature
 from information_schema.columns where table_schema in ('auth','storage') group by table_schema
 ) select json_build_object('major',current_setting('server_version_num')::integer/10000,
 'auth_columns',(select columns from managed where table_schema='auth'),
 'storage_columns',(select columns from managed where table_schema='storage'),
 'auth_signature',(select signature from managed where table_schema='auth'),
 'storage_signature',(select signature from managed where table_schema='storage'),
 'auth_users',(select count(*) from auth.users),
 'buckets',(select count(*) from storage.buckets),
 'objects',(select count(*) from storage.objects),
 'public_tables',(select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'),
 'outbound_extensions',(select count(*) from pg_extension where extname in ('pg_cron','pg_net','wrappers')),
 'storage_rls_tables',(select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='storage' and c.relname in ('objects','buckets') and c.relrowsecurity),
 'quarantine_policies',(select count(*) from pg_policies where schemaname='storage' and ((tablename='objects' and policyname='ksol_recovery_quarantine_objects') or (tablename='buckets' and policyname='ksol_recovery_quarantine_buckets')) and permissive='RESTRICTIVE' and cmd='ALL' and roles @> array['anon','authenticated']::name[] and qual='false' and with_check='false'));`;
function failureKind(r){
 const e=String(r.stderr||'');
 if(r.error?.code==='ENOENT')return 'PSQL_NOT_INSTALLED';
 if(r.error?.code==='ETIMEDOUT'||/timeout|timed out/i.test(e))return 'TIMEOUT';
 if(/certificate|SSL error|TLS/i.test(e))return 'TLS_CERTIFICATE';
 if(/password authentication failed|authentication failed|invalid password|sasl/i.test(e))return 'DATABASE_AUTH';
 if(/tenant or user not found|tenant not found/i.test(e))return 'POOLER_PROJECT_ROUTING';
 if(/startup parameter|unsupported.*options/i.test(e))return 'POOLER_STARTUP_OPTIONS';
 if(/could not translate host|name or service not known/i.test(e))return 'DNS';
 if(/connection refused|network is unreachable|no route to host/i.test(e))return 'NETWORK';
 if(/permission denied/i.test(e))return 'CATALOG_PERMISSION';
 return 'DATABASE_CONNECTION_OR_QUERY';
}
function run(){
 const t=recoveryTarget(process.env);
 if(!t||!process.env.KSOL_RECOVERY_DB_PASSWORD){console.error('RECOVERY_PREFLIGHT_PHASE=TARGET_IDENTITY_OR_CREDENTIAL');throw Error('Invalid target');}
 console.log('RECOVERY_PREFLIGHT_PHASE=TARGET_IDENTITY_OK');
 const r=spawnSync('psql',['--no-password','--no-psqlrc','--quiet','--tuples-only','--no-align','--host',t.host,'--port','5432','--username',t.user,'--dbname','postgres','--set','ON_ERROR_STOP=1','--command','BEGIN READ ONLY; '+sql+' ROLLBACK;'],{env:{PATH:process.env.PATH,PGPASSWORD:process.env.KSOL_RECOVERY_DB_PASSWORD,PGSSLMODE:'verify-full',PGSSLROOTCERT:process.env.KSOL_RECOVERY_CA_FILE||'/etc/ssl/certs/ca-certificates.crt',PGCONNECT_TIMEOUT:'15'},encoding:'utf8',timeout:30000,maxBuffer:65536});
 if(r.error||r.status!==0){console.error('RECOVERY_PREFLIGHT_PHASE='+failureKind(r));throw Error('Database preflight failed');}
 let catalog;try{catalog=JSON.parse(r.stdout.trim())}catch{console.error('RECOVERY_PREFLIGHT_PHASE=CATALOG_RESPONSE_INVALID');throw Error('Catalog response invalid');}
 if(!cleanCatalog(catalog)){console.error('RECOVERY_PREFLIGHT_PHASE=TARGET_NOT_EMPTY_OR_INCOMPATIBLE');throw Error('Catalog rejected');}
 if(!managedCatalogMatches(catalog)){console.error('RECOVERY_PREFLIGHT_PHASE=MANAGED_CATALOG_BASELINE_MISMATCH');throw Error('Managed schema compatibility requires review');}
 if(!quarantineVerified(catalog)){console.error('RECOVERY_PREFLIGHT_PHASE=STORAGE_QUARANTINE_MISSING');throw Error('Storage quarantine required');}
 console.log('HOSTED_STORAGE_QUARANTINE=VERIFIED');
 console.log('HOSTED_MANAGED_CATALOG_BASELINE=VERIFIED');
 console.log('HOSTED_RECOVERY_TARGET_EMPTY=VERIFIED');
 console.log('FULL_SUPABASE_RESTORE=NOT_VERIFIED');
 console.log('RELEASE_GATE=NO_GO');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))try{run()}catch{console.error('HOSTED_RECOVERY_PREFLIGHT_NOT_VERIFIED');process.exitCode=2}
