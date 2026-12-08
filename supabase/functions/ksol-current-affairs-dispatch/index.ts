import { createClient } from "npm:@supabase/supabase-js@2.89.0";
const cors={"Access-Control-Allow-Origin":"https://krishansir.online","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply=(status:number,body:object)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const base="https://api.github.com/repos/tcoe96096/krishansironline/actions/workflows/current-affairs-rss.yml";
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
 try{
  const auth=req.headers.get("Authorization")||"";
  if(!auth.startsWith("Bearer "))return reply(401,{error:"Login required"});
  const client=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:user,error:authError}=await client.auth.getUser(auth.slice(7));
  if(authError||!user.user)return reply(401,{error:"Invalid session"});
  const {data:allowed,error:roleError}=await client.rpc("ksol_presentation_admin");
  if(roleError||allowed!==true)return reply(403,{error:"Admin only"});
  const body=await req.json();
  if(body?.action!=="dispatch")return reply(400,{error:"Unsupported action"});
  const token=Deno.env.get("KSOL_CURRENT_AFFAIRS_DISPATCH_TOKEN")||Deno.env.get("STUDY_PPT_GITHUB_DISPATCH_TOKEN");
  if(!token)return reply(503,{error:"Server workflow token not configured"});
  const headers={Authorization:"Bearer "+token,Accept:"application/vnd.github+json","Content-Type":"application/json","X-GitHub-Api-Version":"2022-11-28"};
  const recent=await fetch(base+"/runs?branch=main&per_page=10",{headers,signal:AbortSignal.timeout(12000)});
  if(!recent.ok)return reply(502,{error:"Cannot check existing workflow runs"});
  const payload=await recent.json();
  if(!Array.isArray(payload.workflow_runs))return reply(502,{error:"Invalid workflow response"});
  if(payload.workflow_runs.some((run:{status:string})=>run.status!=="completed"))return reply(200,{dispatched:false,reason:"A run is already queued or running"});
  const result=await fetch(base+"/dispatches",{method:"POST",headers,body:JSON.stringify({ref:"main"}),signal:AbortSignal.timeout(12000)});
  if(!result.ok)return reply(502,{error:"GitHub rejected the workflow request",githubStatus:result.status});
  console.info("Current affairs dispatch requested by authenticated admin",user.user.id);
  return reply(200,{dispatched:true});
 }catch{return reply(500,{error:"Workflow control unavailable"});}
});
