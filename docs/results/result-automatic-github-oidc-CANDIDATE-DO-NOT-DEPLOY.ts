// Review-only GitHub Actions scheduler authentication. No shared worker password.
import {createRemoteJWKSet,jwtVerify} from 'npm:jose@6.1.0';
const ISSUER='https://token.actions.githubusercontent.com';
const AUDIENCE='https://vsqwlkqqsxcehvdsdbna.supabase.co/functions/v1/ksol-result-auto-worker';
const REPO='tcoe96096/krishansironline';
const WORKFLOW=REPO+'/.github/workflows/ksol-automatic-result-worker.yml@refs/heads/main';
const keys=createRemoteJWKSet(new URL(ISSUER+'/.well-known/jwks'),{timeoutDuration:10000});
export async function verifyScheduledWorker(token:string){
 if(typeof token!=='string'||token.length>16384||token.split('.').length!==3)return false;
 try{
  const {payload}=await jwtVerify(token,keys,{issuer:ISSUER,audience:AUDIENCE,algorithms:['RS256'],maxTokenAge:'5m',clockTolerance:5});
  return payload.sub==='repo:'+REPO+':ref:refs/heads/main'
    && payload.repository===REPO && payload.ref==='refs/heads/main'
    && payload.workflow_ref===WORKFLOW
    && ['schedule','workflow_dispatch'].includes(String(payload.event_name))
    && payload.runner_environment==='github-hosted'
    && typeof payload.run_id==='string' && /^\d+$/.test(payload.run_id);
 }catch{return false;}
}
// An active database gate is still required; only the server can enqueue/claim.
// Never accept actor identity, attempt id or scores from the scheduler.
