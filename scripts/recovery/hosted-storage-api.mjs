// Review-only destination Storage adapter. No CLI, default credentials or production URL.
// Secret API key stays in closure; never forward it to a redirect or caller-supplied host.
import {RECOVERY_REF} from './hosted-target-preflight.mjs';
const ROOT='https://'+RECOVERY_REF+'.supabase.co/storage/v1/object/';
import {verifiedObjectLimit} from './hosted-storage-transfer.mjs';
function pathPart(value){
 if(typeof value!=='string'||!value||value==='.'||value==='..'||/[\x00-\x1f\x7f\\/%]/.test(value))throw Error('Unsafe Storage path');
 return encodeURIComponent(value);
}
function objectPath(bucket,key){
 if(typeof key!=='string'||key.length>2048)throw Error('Unsafe Storage path');
 return pathPart(bucket)+'/'+key.split('/').map(pathPart).join('/');
}
async function bounded(response,size){
 if(!response.ok||!response.body)throw Error('Storage readback failed');
 const reader=response.body.getReader();let total=0;const chunks=[];
 try{
  while(true){const {done,value}=await reader.read();if(done)break;
   total+=value.length;if(total>size)throw Error('Storage readback size exceeded');
   chunks.push(Buffer.from(value));
  }
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 if(total!==size)throw Error('Storage readback size mismatch');
 return Buffer.concat(chunks,total);
}
export function createHostedStorageApi({projectRef,confirmationRef,secretKey,inspectTarget,request=fetch,maxObjectBytes}){
 const limit=verifiedObjectLimit(maxObjectBytes);
 if(projectRef!==RECOVERY_REF||confirmationRef!==RECOVERY_REF||
    typeof secretKey!=='string'||!/^sb_secret_[A-Za-z0-9_-]{10,}$/.test(secretKey)||
    typeof inspectTarget!=='function')throw Error('Recovery-only API configuration required');
 async function call(url,options){
  try{return await request(url,{...options,headers:{apikey:secretKey,...options.headers},
    redirect:'error',signal:AbortSignal.timeout(180000),cache:'no-store'});}
  catch{throw Error('Recovery Storage request failed');}
 }
 return {
  async upload({bucket,key,bytes,upsert}){
   const path=objectPath(bucket,key);
   if(upsert!==false||!Buffer.isBuffer(bytes)||bytes.length>limit)throw Error('Upload refused');
   const state=await inspectTarget(bucket,key);
   if(state?.projectRef!==RECOVERY_REF||state?.quarantineVerified!==true||
      state?.privateBucket!==true||state?.objectAbsent!==true)throw Error('Destination refused');
   const result=await call(ROOT+path,{method:'POST',headers:{'content-type':'application/octet-stream','x-upsert':'false'},body:bytes});
   if(!result.ok){await result.body?.cancel().catch(()=>{});throw Error('Recovery Storage upload failed');}
   await result.body?.cancel().catch(()=>{});
  },
  async download(bucket,key,size){
   if(!Number.isSafeInteger(size)||size<0||size>limit)throw Error('Readback bound invalid');
   const path=objectPath(bucket,key);
   const state=await inspectTarget(bucket,key);
   if(state?.projectRef!==RECOVERY_REF||state?.quarantineVerified!==true||state?.privateBucket!==true||
      state?.objectAbsent!==false)throw Error('Destination readback refused');
   return bounded(await call(ROOT+'authenticated/'+path,{method:'GET',headers:{}}),size);
  }
 };
}
