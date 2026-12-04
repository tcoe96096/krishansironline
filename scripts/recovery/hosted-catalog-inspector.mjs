// Read-only catalog adapter for the recovery-only database. No SQL writes.
// Convert object names to hex to avoid SQL literal injection. No private rows/logs.
import {spawnSync} from 'node:child_process';
import {recoveryTarget,RECOVERY_REF} from './hosted-target-preflight.mjs';
const literal=value=>"convert_from(decode('"+Buffer.from(value,'utf8').toString('hex')+"','hex'),'UTF8')";
export function createHostedCatalogInspector({env=process.env,execute=spawnSync}={}){
 const t=recoveryTarget(env);
 if(!t||!env.KSOL_RECOVERY_DB_PASSWORD||!env.KSOL_RECOVERY_CA_FILE)throw Error('Recovery catalog configuration missing');
 const childEnv={PATH:env.PATH,PGPASSWORD:env.KSOL_RECOVERY_DB_PASSWORD,PGSSLMODE:'verify-full',
  PGSSLROOTCERT:env.KSOL_RECOVERY_CA_FILE,PGCONNECT_TIMEOUT:'15'};
 return async function inspectTarget(bucket,key){
  if(typeof bucket!=='string'||typeof key!=='string'||!bucket||!key||
   bucket.length>2048||key.length>2048||bucket.includes('\0')||key.includes('\0'))throw Error('Invalid object identity');
  const b=literal(bucket),k=literal(key);
  const sql=`BEGIN READ ONLY;
  SELECT json_build_object(
  'quarantineVerified',
   (SELECT count(*)=2 FROM pg_policies WHERE schemaname='storage'
    AND ((tablename='objects' AND policyname='ksol_recovery_quarantine_objects')
    OR (tablename='buckets' AND policyname='ksol_recovery_quarantine_buckets'))
    AND permissive='RESTRICTIVE' AND cmd='ALL' AND roles @> array['anon','authenticated']::name[]
    AND qual='false' AND with_check='false')
   AND (SELECT count(*)=2 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='storage' AND c.relname IN ('objects','buckets') AND c.relrowsecurity),
  'privateBucket', EXISTS(SELECT 1 FROM storage.buckets WHERE id=${b} AND public IS FALSE),
  'objectAbsent', NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id=${b} AND name=${k}));
  ROLLBACK;`;
  const result=execute('psql',['--no-password','--no-psqlrc','--quiet','--tuples-only','--no-align',
   '--host',t.host,'--port','5432','--username',t.user,'--dbname','postgres','--set','ON_ERROR_STOP=1'],
   {env:childEnv,input:sql,encoding:'utf8',timeout:30000,maxBuffer:65536});
  if(result.error||result.status!==0)throw Error('Recovery catalog read failed');
  let value;try{value=JSON.parse(result.stdout.trim());}catch{throw Error('Invalid recovery catalog response');}
  if(!value||['quarantineVerified','privateBucket','objectAbsent'].some(key=>typeof value[key]!=='boolean'))throw Error('Invalid recovery catalog response');
  return {projectRef:RECOVERY_REF,quarantineVerified:value.quarantineVerified,privateBucket:value.privateBucket,objectAbsent:value.objectAbsent};
 };
}
