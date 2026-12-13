import webpush from 'npm:web-push@3.6.7';

const response=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
const allowedHosts=new Set(['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com']);
const env=(name:string)=>Deno.env.get(name)||'';
type Device={owner_id:string;endpoint:string;p256dh:string;auth_key:string};
function allowedEndpoint(endpoint:string){
 try{
  const u=new URL(endpoint);
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&allowedHosts.has(u.hostname);
 }catch{return false;}
}
async function tokenMatches(actual:string,expected:string){
 if(!actual||expected.length<32||actual.length>256)return false;
 const encode=new TextEncoder();
 const a=new Uint8Array(await crypto.subtle.digest('SHA-256',encode.encode(actual)));
 const b=new Uint8Array(await crypto.subtle.digest('SHA-256',encode.encode(expected)));
 let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
 return diff===0;
}
Deno.serve(async req=>{
 if(req.method!=='POST')return response({error:'method_not_allowed'},405);
 if(!await tokenMatches(req.headers.get('x-ksol-push-token')||'',env('KSOL_ADMIN_PUSH_CRON_TOKEN')))return response({error:'unauthorized'},401);
 if(env('KSOL_ADMIN_PUSH_ENABLED')!=='true')return response({enabled:false});
 const url=env('SUPABASE_URL').replace(/\/+$/,'');
 const service=env('SUPABASE_SERVICE_ROLE_KEY');
 const publicKey=env('KSOL_ADMIN_PUSH_PUBLIC_KEY'),privateKey=env('KSOL_ADMIN_PUSH_PRIVATE_KEY');
 if(url!=='https://vsqwlkqqsxcehvdsdbna.supabase.co'||!service||!/^[A-Za-z0-9_-]{87}$/.test(publicKey)||!/^[A-Za-z0-9_-]{43}$/.test(privateKey))return response({error:'configuration_incomplete'},503);
 try{webpush.setVapidDetails('https://krishansir.online/',publicKey,privateKey)}catch{return response({error:'invalid_push_configuration'},503)}
 const headers={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
 try{
  const claim=await fetch(url+'/rest/v1/rpc/ksol_claim_admin_push_devices',{method:'POST',headers,body:'{}',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!claim.ok)return response({error:'claim_failed'},503);
  const devices=await claim.json() as Device[];
  if(!Array.isArray(devices)||devices.length>20)return response({error:'invalid_claim'},503);
  const outcomes=await Promise.all(devices.map(async device=>{
   if(!allowedEndpoint(device.endpoint))return 'rejected';
   try{
    const details=webpush.generateRequestDetails({endpoint:device.endpoint,keys:{p256dh:device.p256dh,auth:device.auth_key}},JSON.stringify({type:'ksol-admin-otp-health-v1'}),{TTL:900,urgency:'normal',topic:'ksol-otp-health',contentEncoding:'aes128gcm'});
    if(details.endpoint!==device.endpoint||!allowedEndpoint(details.endpoint))return 'rejected';
    const sent=await fetch(details.endpoint,{method:'POST',headers:details.headers,body:details.body,redirect:'error',signal:AbortSignal.timeout(10000)});
    if(sent.ok)return 'accepted';
    if(sent.status===404||sent.status===410){
     const remove=new URL(url+'/rest/v1/ksol_admin_push_devices');
     remove.searchParams.set('owner_id','eq.'+device.owner_id);
     remove.searchParams.set('endpoint','eq.'+device.endpoint);
     const deleted=await fetch(remove,{method:'DELETE',headers,redirect:'error',signal:AbortSignal.timeout(5000)});
     return deleted.ok?'expired':'failed';
    }
    return 'failed';
   }catch{return 'failed'}
  }));
  const count=(label:string)=>outcomes.filter(x=>x===label).length;
  const summary={claimed:devices.length,accepted:count('accepted'),expired:count('expired'),failed:count('failed'),rejected:count('rejected')};
  console.info('Admin OTP push summary',JSON.stringify(summary));
  return response(summary);
 }catch{return response({error:'push_worker_unavailable'},503)}
});
