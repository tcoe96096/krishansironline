// Hosted recovery-only synthetic Auth runtime check. No real user sessions, no Storage writes.
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {RECOVERY_REF,recoveryTarget} from './hosted-target-preflight.mjs';
const env=process.env;
const base='https://'+RECOVERY_REF+'.supabase.co';
const target=recoveryTarget(env);
const secret=env.KSOL_RECOVERY_STORAGE_SECRET_KEY||'';
const publishable=env.KSOL_RECOVERY_PUBLISHABLE_KEY||'';
let phase='PREFLIGHT';
function fail(){throw Error('Runtime check failed');}
function catalog(){
 const sql=`BEGIN READ ONLY;
 SELECT json_build_object('users',(SELECT count(*) FROM auth.users),'identities',(SELECT count(*) FROM auth.identities),'disabled',(SELECT count(*) FROM auth.users WHERE banned_until>now() AND coalesce(encrypted_password,'')=''),'sessions',(SELECT count(*) FROM auth.sessions),'refresh',(SELECT count(*) FROM auth.refresh_tokens),'public_buckets',(SELECT count(*) FROM storage.buckets WHERE public),'objects',(SELECT count(*) FROM storage.objects),'quarantine',(SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND permissive='RESTRICTIVE' AND cmd='ALL' AND roles @> array['anon','authenticated']::name[] AND qual='false' AND with_check='false' AND policyname IN ('ksol_recovery_quarantine_objects','ksol_recovery_quarantine_buckets')),'exposed_schemas',(SELECT count(*) FROM pg_namespace n WHERE n.nspname IN ('public','private') AND (has_schema_privilege('anon',n.oid,'USAGE') OR has_schema_privilege('authenticated',n.oid,'USAGE') OR has_schema_privilege('service_role',n.oid,'USAGE'))),'auth_triggers',(SELECT count(*) FROM pg_trigger WHERE tgrelid='auth.users'::regclass AND NOT tgisinternal));
 ROLLBACK;`;
 const r=spawnSync('psql',['--no-password','--no-psqlrc','--quiet','--tuples-only','--no-align','--host',target.host,'--port','5432','--username',target.user,'--dbname','postgres','--set','ON_ERROR_STOP=1'],{env:{PATH:env.PATH,PGPASSWORD:env.KSOL_RECOVERY_DB_PASSWORD,PGSSLMODE:'verify-full',PGSSLROOTCERT:env.KSOL_RECOVERY_CA_FILE,PGCONNECT_TIMEOUT:'15'},input:sql,encoding:'utf8',timeout:30000,maxBuffer:65536});
 if(r.error||r.status!==0)fail();
 return JSON.parse(r.stdout.trim());
}
async function request(path,key,token,method='GET',body){
 return fetch(base+path,{method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000),headers:{apikey:key,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function main(){
 if(!target||env.KSOL_HOSTED_AUTH_RUNTIME_ACK!=='VERIFY_SYNTHETIC_HOSTED_LOGIN_ONLY'||!env.KSOL_RECOVERY_DB_PASSWORD||!env.KSOL_RECOVERY_CA_FILE||!/^sb_secret_[A-Za-z0-9_-]+$/.test(secret)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishable))fail();
 const initial=catalog();
 if(initial.users!==17||initial.identities!==18||initial.disabled!==17||initial.sessions!==0||initial.refresh!==0||initial.public_buckets!==0||initial.objects!==95||initial.quarantine!==2||initial.exposed_schemas!==0||initial.auth_triggers!==0)fail();
 const email='ksol-recovery-runtime-'+randomBytes(16).toString('hex')+'@example.invalid';
 const password=randomBytes(32).toString('hex');
 let id,token;
 try{
  phase='CREATE_SYNTHETIC';
  const created=await request('/auth/v1/admin/users',secret,undefined,'POST',{email,password,email_confirm:true});
  if(!created.ok)fail();
  const account=await created.json();
  if(!uuid.test(account.id)||account.email!==email)fail();
  id=account.id;
  phase='LOGIN';
  const login=await request('/auth/v1/token?grant_type=password',publishable,undefined,'POST',{email,password});
  if(!login.ok)fail();
  const session=await login.json();token=session.access_token;
  if(!token||!session.refresh_token||session.user?.id!==id)fail();
  phase='REFRESH';
  const refreshed=await request('/auth/v1/token?grant_type=refresh_token',publishable,undefined,'POST',{refresh_token:session.refresh_token});
  if(!refreshed.ok)fail();
  const next=await refreshed.json();token=next.access_token;
  if(!token||next.user?.id!==id)fail();
  phase='ACCESS_DENIAL';
  // Never fetch actual rows or object names. Check only API authorization status.
  for(const bearer of [undefined,token]){
   const denied=await request('/rest/v1/profiles?select=id&limit=0',publishable,bearer);
   if(denied.ok||![400,401,403,404,406].includes(denied.status)){await denied.body?.cancel();fail();}
   await denied.body?.cancel();
  }
  phase='INVALID_PASSWORD';
  const wrong=await request('/auth/v1/token?grant_type=password',publishable,undefined,'POST',{email,password:password+'x'});
  if(wrong.ok||wrong.status!==400)fail();
  await wrong.body?.cancel();
  phase='LOGOUT';
  const logout=await request('/auth/v1/logout',publishable,token,'POST');
  if(!logout.ok)fail();await logout.body?.cancel();token=undefined;
 }finally{
  if(id){
   if(token){try{await (await request('/auth/v1/logout',publishable,token,'POST')).body?.cancel();}catch{}}
   const removed=await request('/auth/v1/admin/users/'+id,secret,undefined,'DELETE');
   if(!removed.ok){phase='SYNTHETIC_CLEANUP';fail();}await removed.body?.cancel();
  }
  const final=catalog();
  if(Object.keys(initial).some(k=>initial[k]!==final[k])){phase='CLEANUP_CATALOG';fail();}
 }
 console.log('HOSTED_SYNTHETIC_LOGIN_REFRESH_LOGOUT=VERIFIED');
 console.log('HOSTED_QUARANTINED_APPLICATION_API_DENIAL=VERIFIED');
 console.log('HOSTED_SYNTHETIC_ACCOUNT_CLEANUP=VERIFIED');
 console.log('RESTORED_REAL_ACCOUNT_LOGIN=NOT_VERIFIED');
 console.log('RELEASE_GATE=NO_GO');
}
main().catch(()=>{console.error('HOSTED_AUTH_RUNTIME_PHASE='+phase);process.exitCode=2;});
