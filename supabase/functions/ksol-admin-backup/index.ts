import {createClient} from "npm:@supabase/supabase-js@2.89.0";
const cors={"Access-Control-Allow-Origin":"https://krishansir.online","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply=(status:number,body:object)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const config={
 database:{file:"ksol-production-cloud-encrypted-backup.yml",flag:"KSOL_PRODUCTION_BACKUP_ENABLED",ack:"BACKUP_PRODUCTION_READ_ONLY"},
 storage:{file:"ksol-production-storage-backup.yml",flag:"KSOL_PRODUCTION_STORAGE_BACKUP_ENABLED",ack:"BACKUP_PRODUCTION_STORAGE_READ_ONLY"}
} as const;
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply(405,{error:"POST required"});
 try{
  const auth=req.headers.get("Authorization")||"";
  if(!auth.startsWith("Bearer "))return reply(401,{error:"Login required"});
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await db.auth.getUser(auth.slice(7));
  if(error||!data.user)return reply(401,{error:"Invalid session"});
  const role=await db.from("user_roles").select("role").eq("user_id",data.user.id).eq("role","super_admin").limit(1);
  if(role.error||!role.data?.length)return reply(403,{error:"Super Admin required"});
  const body=await req.json();
  if(body?.kind!=="database"&&body?.kind!=="storage")return reply(400,{error:"Unsupported backup type"});
  if(!["status","dispatch","preflight"].includes(body.action))return reply(400,{error:"Unsupported action"});
  const preflight=body.action==="preflight";
  if(preflight&&body.kind!=="storage")return reply(400,{error:"Preflight is storage-only"});
  const kind=body.kind as keyof typeof config,c=config[kind];
  if(body.action!=="status"&&body.acknowledgment!==(preflight?"PREFLIGHT_PRODUCTION_STORAGE_READ_ONLY":c.ack))return reply(400,{error:"Exact acknowledgment required"});
  const actualStorage=kind==="storage"&&body.action==="dispatch";
  const allowedFields=body.action==="status"?["action","kind"]:["action","kind","acknowledgment",...(kind==="storage"?["incrementalBase"]:[]),...(actualStorage?["egressHeadroomMb"]:[])];
  if(actualStorage&&(typeof body.egressHeadroomMb!=="string"||!/^\d{1,4}$/.test(body.egressHeadroomMb)||Number(body.egressHeadroomMb)<100||Number(body.egressHeadroomMb)>4000))return reply(400,{error:"Enter current official remaining egress headroom (100–4000 MB below internal target)."});
  if(Object.keys(body).some(key=>!allowedFields.includes(key)))return reply(400,{error:"Unexpected request fields"});
  const incrementalBase=body.incrementalBase===undefined?"":body.incrementalBase;
  if(typeof incrementalBase!=="string"||(incrementalBase!==""&&incrementalBase!=="VERIFIED_2026_12_05"&&!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\/$/.test(incrementalBase)))return reply(400,{error:"Invalid prior archive selection"});

  const token=Deno.env.get("KSOL_ADMIN_BACKUP_TOKEN")||Deno.env.get("KSOL_CURRENT_AFFAIRS_DISPATCH_TOKEN")||Deno.env.get("STUDY_PPT_GITHUB_DISPATCH_TOKEN");
  if(!token)return reply(503,{error:"Server workflow token unavailable"});
  const base="https://api.github.com/repos/tcoe96096/krishansironline/actions";
  const headers={Authorization:"Bearer "+token,Accept:"application/vnd.github+json","Content-Type":"application/json","X-GitHub-Api-Version":"2022-11-28"};
  const call=(path:string,method="GET",payload?:object)=>fetch(base+path,{method,headers,body:payload?JSON.stringify(payload):undefined,signal:AbortSignal.timeout(12000)});
  const flag=await call("/variables/"+c.flag);
  if(!flag.ok)return reply(503,{error:"Cannot verify backup opt-in (HTTP "+flag.status+"). No request submitted."});
  const enabled=(await flag.json()).value==="true";
  const workflow=await call("/workflows/"+c.file);
  if(!workflow.ok)return reply(503,{error:"Workflow status unavailable"});
  const active=(await workflow.json()).state==="active";
  let running=false;
  for(const item of Object.values(config)){
   const res=await call("/workflows/"+item.file+"/runs?branch=main&per_page=20");
   if(!res.ok)return reply(503,{error:"Cannot verify existing backup runs"});
   const value=await res.json();
   if(!Array.isArray(value.workflow_runs))return reply(503,{error:"Invalid workflow response"});
   if(value.workflow_runs.some((x:any)=>x.status!=="completed"))running=true;
  }
  const status={enabled,active,running,ready:enabled&&active&&!running};
  if(body.action==="status")return reply(200,status);
  if(!status.ready)return reply(409,{error:"Backup disabled, workflow inactive, or another backup is queued/running. No request submitted."});
  console.info(preflight?"Storage preflight requested":"Manual encrypted backup requested",kind,data.user.id);
  const res=await call("/workflows/"+c.file+"/dispatches","POST",{ref:"main",inputs:{acknowledgment:c.ack,...(kind==="storage"&&incrementalBase?{incremental_base:incrementalBase}:{}),...(preflight?{preflight_only:"true"}:{}),...(actualStorage?{egress_headroom_mb:body.egressHeadroomMb}:{})}});
  if(!res.ok){console.warn("Manual backup dispatch rejected",kind,res.status);return reply(502,{error:"GitHub rejected dispatch (HTTP "+res.status+"). Actions write permission required."});}
  console.info(preflight?"Storage preflight accepted":"Manual backup dispatch accepted",kind,data.user.id);
  return reply(200,{accepted:true,kind,preflight,message:preflight?"Read-only preflight requested. Check run history for estimates; no backup requested.":"Request accepted by GitHub. Inspect run history for actual backup outcome."});
 }catch{ return reply(500,{error:"Backup request not confirmed. Inspect workflow history before retrying."});}
});