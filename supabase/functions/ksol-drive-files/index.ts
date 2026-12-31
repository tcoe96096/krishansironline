import { createClient } from 'npm:@supabase/supabase-js@2.89.0';
import { service, transferBudget, transferOne, fetchSource, readPart, CHUNK } from './worker.mjs';

const origin='https://krishansir.online';
const common={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
 'Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
const reply=(status:number,data:unknown)=>Response.json(data,{status,headers:common});
const env=(key:string)=>Deno.env.get(key)||'';
const opts={auth:{persistSession:false,autoRefreshToken:false}};
Deno.serve(async req=>{
 try {
  if(req.headers.has('origin') && req.headers.get('origin')!==origin)return reply(403,{error:'DENIED'});
  if(req.method==='OPTIONS') return new Response(null,{status:204,headers:common});
  if(req.method!=='POST'|| !req.headers.get('content-type')?.startsWith('application/json'))return reply(400,{error:'JSON_REQUIRED'});
  const auth=req.headers.get('authorization')||'';
  if(!auth.startsWith('Bearer '))return reply(401,{error:'LOGIN'});
  const url=env('SUPABASE_URL'),key=env('SUPABASE_SERVICE_ROLE_KEY');
  const client=createClient(url,env('SUPABASE_ANON_KEY'),{...opts,global:{headers:{Authorization:auth}}});
  const {data,error}=await client.auth.getUser(auth.slice(7));
  if(error||!data.user)return reply(401,{error:'LOGIN'});
  const raw=await req.text();
  if(raw.length>2200)return reply(413,{error:'TOO_LARGE'});
  const body=JSON.parse(raw);
  const read=body?.action==='read';
  if(!read){
   const role=await client.from('user_roles').select('role').eq('user_id',data.user.id).eq('role','super_admin').limit(1);
   if(role.error||!role.data?.length)return reply(403,{error:'DENIED'});
  }
  const admin=createClient(url,key,opts);
  const config=env('KSOL_FILES_DRIVE_JSON');
  const enabled=env('KSOL_FILES_TRANSFER')==='enabled';
  const serving=env('KSOL_FILES_READ')==='enabled';
  const store=config?service(config,enabled):null;
  const call=async(action:string,payload:object={})=>{
   const r=await admin.rpc('ksol_drive_files_v1',{p_action:action,p_binding:store?.binding??null,p_payload:payload});
   if(r.error)throw Error(r.error.message);
   return r.data;
  };
  if(read) {
   if(!store||!serving)return reply(409,{error:'DRIVE_OFF'});
   const {bucket,path,index}=body;
   if(typeof bucket!=='string'||typeof path!=='string'||path.length>1024||bucket==='result-cards-private')return reply(403,{error:'DENIED'});
   const lookup=async()=>{
    const r=await client.rpc('ksol_drive_readable_v1',{p_bucket:bucket,p_path:path});
    if(r.error||!r.data)throw Error('DENIED');
    return {...r.data,bucket,path};
   };
   const {bytes,version,size}=await readPart(lookup,call,store,index);
   return new Response(new Uint8Array(bytes),{headers:{...common,'Content-Type':'application/octet-stream',
     'Access-Control-Expose-Headers':'X-KSOL-Version, X-KSOL-Size','X-KSOL-Version':String(version),'X-KSOL-Size':String(size)}});
  }
  if(body.action==='status'){
   const inventory=await call('status');
   let budget=false;
   try{transferBudget(env('KSOL_FILES_BUDGET'));budget=true;}catch{/* report paused */}
   return reply(200,{inventory,configured:!!store,enabled,serving,budget});
  }
  if(!store)return reply(409,{error:'FILES_SETUP_REQUIRED'});
  if(body.action==='preflight'){
    const inventory=await call('status');
    const check=await store.preflight(Math.min(CHUNK,Math.max(1,Number(inventory.remainingBytes))));
    return reply(200,{...check,inventory});
  }
  if(body.action==='copy-next' && enabled && body.confirm==='COPY_VERIFIED_PRIVATE_PART'){
   const result=await transferOne(call,store,(j:Record<string,unknown>)=>fetchSource(url,key,j),transferBudget(env('KSOL_FILES_BUDGET')));
   return reply(200,result);
  }
  return reply(400,{error:'ACTION_DISABLED'});
 }catch(e){
  const message=e instanceof Error?e.message:'';
  const safe=['FILES_SETUP_REQUIRED','FILES_LOGIN_REQUIRED','TWO_DISTINCT_ACCOUNTS_REQUIRED','DRIVE_BUSY','DRIVE_BUDGET',
    'WRONG_GOOGLE_ACCOUNT','PRIVATE_ITEM_REQUIRED','LOW_DRIVE_SPACE','QUOTA_UNKNOWN','QUOTA_SETUP_REQUIRED','NO_COPY',
    'DENIED','DRIVE_BINDING_CHANGED','SOURCE_RANGE','DRIVE_STALE','VERIFY_FAILED'];
  return reply(message==='DENIED'?403:409,{error:safe.includes(message)?message:'DRIVE_UNAVAILABLE'});
 }
});
