// Pure admin bridge handler. Verify the real admin JWT before accessing private PDF.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA=/^[a-f0-9]{64}$/;
const origins=new Set(['https://krishansir.online','https://www.krishansir.online']);
const LIMIT=10485760;
async function bounded(res,max){
 if(!res.body)throw Error('Missing body');
 const r=res.body.getReader();const chunks=[];let n=0;
 try{for(;;){const {done,value}=await r.read();if(done)break;n+=value.length;if(n>max){await r.cancel();throw Error('Too large');}chunks.push(value);}}
 finally{r.releaseLock();}
 const out=new Uint8Array(n);let off=0;for(const c of chunks){out.set(c,off);off+=c.length;}return out;
}
export function createPreparedAdminHandler(config,fetcher=fetch){
 return async req=>{
  const origin=req.headers.get('origin');const h=new Headers({'Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff','Content-Type':'application/json'});
  if(origin&&origins.has(origin)){h.set('Access-Control-Allow-Origin',origin);h.set('Access-Control-Allow-Methods','POST, OPTIONS');h.set('Access-Control-Allow-Headers','authorization,apikey,content-type,x-client-info');}
  const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:h});
  if(origin&&!origins.has(origin))return reply(403,{error:'Origin denied'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:h});
  if(!config.enabled)return reply(423,{error:'Disabled'});
  if(req.method!=='POST')return reply(405,{error:'Method denied'});
  const bearer=req.headers.get('authorization')||'';
  if(!/^Bearer\s+\S+$/i.test(bearer))return reply(401,{error:'Sign in required'});
  let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await bounded(req,2048)));}catch{return reply(400,{error:'Invalid request'});}
  if(!body||!UUID.test(body.attemptId)||!['preview','approve'].includes(body.operation)||Object.keys(body).sort().join(',')!==(body.operation==='approve'?'attemptId,expectedDigest,operation':'attemptId,operation')||(body.operation==='approve'&&!SHA.test(body.expectedDigest)))return reply(400,{error:'Invalid request'});
  try{
   const base=new URL(config.supabaseUrl);
   if(base.protocol!=='https:'||! /^[a-z0-9]+\.supabase\.co$/.test(base.hostname)||base.pathname!=='/'||base.search||base.hash||base.port||base.username||base.password||!config.anonKey||!config.serviceKey)throw Error('Invalid configuration');
   const auth={apikey:config.anonKey,Authorization:bearer},service={apikey:config.serviceKey,Authorization:'Bearer '+config.serviceKey};
   const call=(path,options)=>fetcher(base.origin+path,{...options,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
   async function json(path,headers,body){
    const r=await call(path,{method:body===undefined?'GET':'POST',headers:{...headers,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    if(!r.ok)throw Error('Backend unavailable');return JSON.parse(new TextDecoder().decode(await bounded(r,65536)));
   }
   async function admin(){
    const u=await json('/auth/v1/user',auth);
    if(!UUID.test(u?.id)||await json('/rest/v1/rpc/is_super_admin',auth,{})!==true)throw Error('Denied');
    return u.id;
   }
   const actor=await admin(),attempt=body.attemptId.toLowerCase();
   const manifest=()=>json('/rest/v1/rpc/ksol_admin_prepared_result_manifest',service,{p_actor_id:actor,p_attempt_id:attempt});
   const m=await manifest();
   if(!m||!SHA.test(m.sha256)||!UUID.test(m.requestKey))return reply(404,{error:'Prepared report unavailable'});
   if(body.operation==='approve'&&body.expectedDigest!==m.sha256)return reply(409,{error:'Review the current PDF before approval'});
   const path=attempt+'/v1/'+m.sha256+'.pdf';
   const r=await call('/storage/v1/object/authenticated/result-cards-private/'+path,{method:'GET',headers:service});
   if(!r.ok||r.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/pdf')throw Error('PDF unavailable');
   const pdf=await bounded(r,LIMIT);
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pdf)),x=>x.toString(16).padStart(2,'0')).join('');
   if(pdf.length<8||new TextDecoder().decode(pdf.subarray(0,5))!=='%PDF-'||digest!==m.sha256)throw Error('PDF integrity mismatch');
   if(await admin()!==actor)throw Error('Authorization changed');
   const again=await manifest();if(again?.sha256!==m.sha256||again?.requestKey!==m.requestKey)throw Error('Prepared report changed');
   if(body.operation==='preview'){h.set('Content-Type','application/pdf');return new Response(pdf,{status:200,headers:h});}
   // The new server dispatcher handles both legacy and QR-enabled artifacts atomically.
   // Never fall back to the old RPC if the QR-aware approval fails.
   const approveRpc=config.qrAwareApproval===true?'ksol_admin_approve_prepared_result_dispatch':'ksol_admin_approve_prepared_result';
   const result=await json('/rest/v1/rpc/'+approveRpc,service,{p_actor_id:actor,p_attempt_id:attempt,p_sha256:m.sha256});
   if(result!=='approved')throw Error('Approval unconfirmed');
   return reply(200,{state:'approved',version:1});
  }catch{return reply(409,{error:'Review or approval not confirmed. Refresh status.'});}
 };
}
// Approval is explicit; publication remains separate.
