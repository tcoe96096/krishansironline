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
const sql=`select json_build_object('major',current_setting('server_version_num')::integer/10000,
 'auth_users',(select count(*) from auth.users),
 'buckets',(select count(*) from storage.buckets),
 'objects',(select count(*) from storage.objects),
 'public_tables',(select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'),
 'outbound_extensions',(select count(*) from pg_extension where extname in ('pg_cron','pg_net','wrappers')));`;
function run(){
 const t=recoveryTarget(process.env);
 if(!t||!process.env.KSOL_RECOVERY_DB_PASSWORD)throw Error('Recovery-only target identity and credential required');
 const r=spawnSync('psql',['--no-password','--no-psqlrc','--tuples-only','--no-align','--host',t.host,'--port','5432','--username',t.user,'--dbname','postgres','--set','ON_ERROR_STOP=1','--command',sql],{env:{PATH:process.env.PATH,PGPASSWORD:process.env.KSOL_RECOVERY_DB_PASSWORD,PGSSLMODE:'verify-full',PGSSLROOTCERT:'/etc/ssl/certs/ca-certificates.crt',PGCONNECT_TIMEOUT:'15',PGOPTIONS:'-c default_transaction_read_only=on'},encoding:'utf8',timeout:30000,maxBuffer:65536});
 if(r.error||r.status!==0||!cleanCatalog(JSON.parse(r.stdout.trim())))throw Error('Fresh isolated cloud target not verified');
 console.log('HOSTED_RECOVERY_TARGET_EMPTY=VERIFIED');
 console.log('FULL_SUPABASE_RESTORE=NOT_VERIFIED');
 console.log('RELEASE_GATE=NO_GO');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))try{run()}catch{console.error('HOSTED_RECOVERY_PREFLIGHT_NOT_VERIFIED');process.exitCode=2}
