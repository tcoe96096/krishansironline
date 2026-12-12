// Candidate entrypoint. Deploy only after the private tables, consent workflow,
 // version-bound renderer and end-to-end tests are ready. Requires verify_jwt=false
 // for this specific endpoint; the random report token is its access credential.
import {verifyRequest} from './result-public-qr-handler-20261212-CANDIDATE-DO-NOT-DEPLOY.mjs';
const expectedOrigin='https://krishansir.online';
async function readBounded(req:Request):Promise<string>{
 const length=req.headers.get('content-length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>512))throw Error('Size');
 if(!req.body)throw Error('Missing body');
 const reader=req.body.getReader();
 const chunks:Uint8Array[]=[];let size=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;if(size>512){await reader.cancel();throw Error('Size');}
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let pos=0;
 for(const chunk of chunks){bytes.set(chunk,pos);pos+=chunk.byteLength;}
 return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
async function rpc(name:string,args:Record<string,unknown>){
 const url=Deno.env.get('SUPABASE_URL');
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!url||url.replace(/\/+$/,'')!=='https://vsqwlkqqsxcehvdsdbna.supabase.co'||!key)throw Error('Configuration');
 const response=await fetch(new URL('/rest/v1/rpc/'+name,url),{
  method:'POST',redirect:'error',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
  body:JSON.stringify(args),signal:AbortSignal.timeout(5000)
 });
 if(!response.ok)throw Error('RPC failed');
 return await response.json();
}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get('origin')??'';
 // Public lookup enabled; database still requires exact released version and verified permission.
 const enabled=true;
 let body='';
 if(origin===expectedOrigin&&req.method==='POST'&&enabled){
  try{
   if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')throw Error('Type');
   body=await readBounded(req);
  }catch{body='';}
 }
 const result=await verifyRequest({origin,method:req.method,body},{
  enabled,
  allow:()=>rpc('ksol_result_public_allow_server',{}),
  digest:async(token:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join(''),
  lookup:(hash:string,pdf:string|null)=>rpc('ksol_result_public_lookup_server',{p_token_sha256:hash,p_pdf_sha256:pdf})
 });
 return new Response(result.status===204?null:JSON.stringify(result.body),{status:result.status,headers:result.headers});
});
