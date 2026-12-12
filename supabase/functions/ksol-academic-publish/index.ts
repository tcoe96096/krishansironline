import {createClient} from "npm:@supabase/supabase-js@2.89.0";
const cors={"Access-Control-Allow-Origin":"https://krishansir.online","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply=(status:number,body:object)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const levels=["6","7","8","9","10","11","12"];
const path="src/data/academicCatalogueOverrides.json";
const encode=(s:string)=>{const bytes=new TextEncoder().encode(s);let b="";for(let i=0;i<bytes.length;i+=8192)b+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(b)};
const decode=(s:string)=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,"")),c=>c.charCodeAt(0)));
class SafeError extends Error{constructor(public status:number,message:string){super(message)}}
const clean=(v:unknown,max:number)=>{if(typeof v!=="string"||!v.trim()||v.length>max||/[<>]/.test(v))throw new SafeError(400,"Invalid public display text. Review the approved snapshot.");return v.trim()};
const pair=(en:unknown,hi:unknown,max:number)=>({en:clean(en,max),hi:clean(hi,max)});
function candidate(snapshot:any){
 if(!Array.isArray(snapshot?.classes)||!Array.isArray(snapshot?.subjects)||snapshot.classes.length!==levels.length)throw new SafeError(400,"Publication requires exactly the existing seven school classes. No class addition or removal is allowed.");
 const out:Record<string,unknown>={};
 for(const level of levels){
  const matching=snapshot.classes.filter((c:any)=>c?.level===level);
  if(matching.length!==1||!["active","coming-soon"].includes(matching[0].status))throw new SafeError(400,"Class "+level+" must be present once and not archived or draft.");
  const c=matching[0];const subjects=snapshot.subjects.filter((s:any)=>s?.classLevel===level&&s.status==="active").map((s:any)=>pair(s.titleEn,s.titleHi,200));
  if(!subjects.length||subjects.length>30||new Set(subjects.map((s:any)=>s.en.toLowerCase())).size!==subjects.length||new Set(subjects.map((s:any)=>s.hi)).size!==subjects.length)throw new SafeError(400,"Class "+level+" requires 1–30 distinct active bilingual subject labels.");
  out[level]={title:pair(c.titleEn,c.titleHi,200),badge:pair(c.badgeEn,c.badgeHi,100),description:pair(c.descriptionEn,c.descriptionHi,1500),subjects};
 }
 return out;
}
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
  const raw=await req.text();if(raw.length>8000)return reply(413,{error:"Request too large"});
  const body=JSON.parse(raw);
  if(!["preview","publish"].includes(body?.action)||typeof body.requestId!=="string"||!/^[-a-f0-9]{36}$/i.test(body.requestId))return reply(400,{error:"Select an approved review request"});
  const result=await db.from("academic_review_requests").select("snapshot,status").eq("id",body.requestId).eq("status","approved").maybeSingle();
  if(result.error||!result.data)return reply(409,{error:"Approved review snapshot unavailable"});
  const proposed=candidate(result.data.snapshot);
  const token=Deno.env.get("KSOL_ACADEMIC_PUBLISH_TOKEN")||Deno.env.get("KSOL_CURRENT_AFFAIRS_ADMIN_TOKEN")||Deno.env.get("KSOL_CURRENT_AFFAIRS_DISPATCH_TOKEN")||Deno.env.get("STUDY_PPT_GITHUB_DISPATCH_TOKEN");
  if(!token)return reply(503,{error:"Server GitHub token unavailable"});
  const endpoint="https://api.github.com/repos/tcoe96096/krishansironline/contents/"+path;
  const headers={Authorization:"Bearer "+token,Accept:"application/vnd.github+json","Content-Type":"application/json","X-GitHub-Api-Version":"2022-11-28"};
  const read=await fetch(endpoint+"?ref=main",{headers,signal:AbortSignal.timeout(12000)});
  if(!read.ok)return reply(502,{error:"Cannot read current production catalogue overlay (HTTP "+read.status+")"});
  const file=await read.json();if(typeof file.sha!=="string"||file.encoding!=="base64")return reply(502,{error:"Unexpected catalogue source format"});
  const existing=JSON.parse(decode(file.content));if(!existing||typeof existing!=="object"||Array.isArray(existing)||Object.keys(existing).some(k=>!levels.includes(k)))return reply(409,{error:"Unexpected current catalogue format; review required"});
  if(body.action==="preview")return reply(200,{sha:file.sha,proposed,existing});
  if(body.acknowledgment!=="PUBLISH_CLASS_DISPLAY_ONLY"||body.sha!==file.sha)return reply(409,{error:"Acknowledgment or current source version missing. Preview again."});
  if(JSON.stringify(existing)===JSON.stringify(proposed))return reply(200,{unchanged:true,message:"Class display already matches the approved source. No commit made."});
  const saved=await fetch(endpoint,{method:"PUT",headers,body:JSON.stringify({branch:"main",sha:file.sha,message:"Publish approved academic class display metadata",content:encode(JSON.stringify(proposed,null,2)+"\n")}),signal:AbortSignal.timeout(15000)});
  if(!saved.ok)return reply(saved.status===409?409:502,{error:"Publication commit rejected (HTTP "+saved.status+"). Check Contents write permission."});
  const out=await saved.json();if(!out.commit?.sha||!out.content?.sha)return reply(502,{error:"Commit response incomplete; preview current source before retrying"});
  console.info("Academic class display committed",data.user.id,body.requestId,out.commit.sha);
  return reply(200,{commit:out.commit.sha,sha:out.content.sha,message:"Class display committed to main. Production deployment must still be verified."});
 }catch(e){if(e instanceof SafeError)return reply(e.status,{error:e.message});return reply(500,{error:"Catalogue request not confirmed. Preview source before retrying."})}
});