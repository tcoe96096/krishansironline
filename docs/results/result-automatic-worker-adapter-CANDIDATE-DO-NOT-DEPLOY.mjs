// Review only: private server-only REST adapter. No direct database writes.
const KEY=/^[0-9a-f-]{36}\/v1\/[0-9a-f]{64}\.pdf$/;
const LIMIT=10485760;
async function bounded(res,max){
 if(!res.body)throw Error('Missing body');
 const reader=res.body.getReader();const chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw Error('Response too large');}chunks.push(value);}}
 finally{reader.releaseLock();}
 const out=new Uint8Array(size);let offset=0;for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.length;}return out;
}
export function createAutomaticPreparationBackend({enabled,supabaseUrl,serviceKey,fetcher=fetch}){
 if(enabled!==true||!serviceKey)throw Error('Worker disabled');
 const url=new URL(supabaseUrl);
 if(url.protocol!=='https:'||! /^[a-z0-9]+\.supabase\.co$/.test(url.hostname)||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash)throw Error('Invalid worker backend');
 const headers={apikey:serviceKey,Authorization:'Bearer '+serviceKey};
 const request=(path,init)=>fetcher(url.origin+path,{...init,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
 async function json(path,body,max=65536){
  const res=await request(path,{method:body===undefined?'GET':'POST',headers:{...headers,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(!res.ok)throw Error('Private worker operation failed');
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await bounded(res,max)));
 }
 const rpc=(name,body,max)=>json('/rest/v1/rpc/'+name,body,max);
 const objectPath=key=>{if(!KEY.test(key))throw Error('Invalid artifact path');return key.split('/').map(encodeURIComponent).join('/');};
 const lease=j=>({p_attempt_id:j.attemptId,p_claim_token:j.claimToken});
 return {
  claim:()=>rpc('ksol_claim_result_preparation',{}),
  snapshot:j=>rpc('ksol_worker_result_snapshot',lease(j),600000),
  async design(snapshot){
   if(!Number.isSafeInteger(snapshot?.templateVersion)||snapshot.templateVersion<1)throw Error('Published design unavailable');
   return {version:snapshot.templateVersion};
  },
  async putImmutable(key,bytes){
   if(!(bytes instanceof Uint8Array)||bytes.length<8||bytes.length>LIMIT)throw Error('Invalid PDF bytes');
   const r=await request('/storage/v1/object/result-cards-private/'+objectPath(key),{method:'POST',headers:{...headers,'Content-Type':'application/pdf','x-upsert':'false'},body:bytes});
   if(!r.ok)throw Error('Immutable write uncertain');
   await r.body?.cancel();
  },
  async read(key,max){
   if(!Number.isInteger(max)||max<8||max>LIMIT)throw Error('Invalid read limit');
   const r=await request('/storage/v1/object/authenticated/result-cards-private/'+objectPath(key),{method:'GET',headers});
   if(!r.ok||r.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/pdf')throw Error('Private PDF unavailable');
   return bounded(r,max);
  },
  record:(j,digest,snapshot)=>rpc('ksol_record_prepared_result',{...lease(j),p_sha256:digest,p_snapshot:snapshot}),
  // Opt-in QR worker only; ordinary preparation continues through record().
  recordWithQr:(j,digest,snapshot,tokenHash)=>{
   if(!/^[a-f0-9]{64}$/.test(digest)||!/^[a-f0-9]{64}$/.test(tokenHash))throw Error('Invalid verification binding');
   return rpc('ksol_record_prepared_result_with_qr',{...lease(j),p_sha256:digest,p_snapshot:snapshot,p_token_sha256:tokenHash});
  },
  fail:(j,safe)=>rpc('ksol_fail_result_preparation',{...lease(j),p_safe_before_upload:safe===true}),
 };
}
// Only the worker's server role uses these operations. No browser call or release RPC.
