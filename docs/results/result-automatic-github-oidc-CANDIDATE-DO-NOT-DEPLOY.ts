// Signed scheduler identity. Rehearsal allows push solely for auth-only endpoint.
import {createRemoteJWKSet,jwtVerify} from 'npm:jose@6.1.0';
const ISSUER='https://token.actions.githubusercontent.com';
const AUDIENCE='https://vsqwlkqqsxcehvdsdbna.supabase.co/functions/v1/ksol-result-auto-worker';
const REPO='tcoe96096/krishansironline';
const WORKFLOW=REPO+'/.github/workflows/ksol-automatic-result-worker.yml@refs/heads/main';
const keys=createRemoteJWKSet(new URL(ISSUER+'/.well-known/jwks'),{timeoutDuration:10000});
export async function verifyScheduledWorker(token:string,rehearsal=false){
 if(typeof token!=='string'||token.length>16384||token.split('.').length!==3)return {ok:false,reason:'token_missing_or_malformed'};
 try{
  const {payload}=await jwtVerify(token,keys,{issuer:ISSUER,audience:AUDIENCE,algorithms:['RS256'],maxTokenAge:'5m',clockTolerance:5});
  const checks={
   subject:payload.sub==='repo:tcoe96096@349922709/krishansironline@1441522191:ref:refs/heads/main',
   immutableRepositoryId:String(payload.repository_id)==='1441522191',
   immutableOwnerId:String(payload.repository_owner_id)==='349922709',
   repository:payload.repository===REPO,
   ref:payload.ref==='refs/heads/main',
   workflow:payload.workflow_ref===WORKFLOW,
   event:(rehearsal?['push','schedule','workflow_dispatch']:['schedule','workflow_dispatch']).includes(String(payload.event_name)),
   runner:payload.runner_environment==='github-hosted',
   runId:typeof payload.run_id==='string'&&/^\d{1,24}$/.test(payload.run_id),
   runAttempt:typeof payload.run_attempt==='string'&&/^\d{1,8}$/.test(payload.run_attempt)
  };
  const failed=Object.entries(checks).filter(([,v])=>!v).map(([k])=>k);
  return failed.length?{ok:false,reason:'claim_'+failed.join('_')}:{ok:true,reason:'verified',runId:payload.run_id,runAttempt:payload.run_attempt,event:payload.event_name};
 }catch(e){
  const code=typeof e?.code==='string'&&/^ERR_[A-Z0-9_]+$/.test(e.code)?e.code:'verification_error';
  return {ok:false,reason:code};
 }
}
// Only boolean decisions and predefined error codes may be logged. Never token or claims.
