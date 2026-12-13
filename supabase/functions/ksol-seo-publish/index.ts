import {createClient} from "npm:@supabase/supabase-js@2.89.0";
import {validateMetadata,updateHomepageMetadata} from "./metadata.ts";
const cors={"Access-Control-Allow-Origin":"https://krishansir.online","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply=(status:number,body:object)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const endpoint="https://api.github.com/repos/tcoe96096/krishansironline/contents/index.html";
const encode=(s:string)=>{const bytes=new TextEncoder().encode(s);let b="";for(let i=0;i<bytes.length;i+=8192)b+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(b)};
const decode=(s:string)=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,"")),c=>c.charCodeAt(0)));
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
 const raw=await req.text();if(raw.length>8192)return reply(413,{error:"Request too large"});
 let body;try{body=JSON.parse(raw)}catch{return reply(400,{error:"Invalid JSON"})}
 if(!["preview","publish","history"].includes(body?.action))return reply(400,{error:"Invalid action"});

 const token=Deno.env.get("KSOL_SEO_PUBLISH_TOKEN");
 if(!token)return reply(503,{error:"Dedicated SEO publishing credential not configured"});
 const headers={Authorization:"Bearer "+token,Accept:"application/vnd.github+json","Content-Type":"application/json","X-GitHub-Api-Version":"2022-11-28"};
 if(body.action==="history"){
 const history=await fetch("https://api.github.com/repos/tcoe96096/krishansironline/commits?sha=main&path=index.html&per_page=100",{headers,signal:AbortSignal.timeout(12000)});
 if(!history.ok)return reply(502,{error:"Cannot read metadata history"});
 const entries=await history.json();if(!Array.isArray(entries))return reply(502,{error:"Unexpected history response"});
 return reply(200,{versions:entries.filter(x=>x.commit?.message==="Publish approved homepage SEO metadata").map(x=>({sha:x.sha,date:x.commit?.committer?.date,message:x.commit?.message}))});
 }
 let proposed;try{proposed=validateMetadata(body.metadata)}catch{return reply(400,{error:"Invalid metadata"})}
 const read=await fetch(endpoint+"?ref=main",{headers,signal:AbortSignal.timeout(12000)});
 if(!read.ok)return reply(502,{error:"Cannot read production metadata"});
 const file=await read.json();if(typeof file.sha!=="string"||file.encoding!=="base64"||typeof file.content!=="string")return reply(502,{error:"Unexpected source format"});
 const source=decode(file.content);
 let updated;try{updated=updateHomepageMetadata(source,proposed)}catch{return reply(409,{error:"Unexpected metadata structure; manual review required"})}
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(updated))),b=>b.toString(16).padStart(2,"0")).join("");
 if(body.action==="preview")return reply(200,{sha:file.sha,digest,proposed,unchanged:source===updated});
 if(body.acknowledgment!=="PUBLISH_HOMEPAGE_SEO"||body.sha!==file.sha||body.digest!==digest)return reply(409,{error:"Preview again and explicitly confirm publication"});
 if(source===updated)return reply(200,{unchanged:true});
 const saved=await fetch(endpoint,{method:"PUT",headers,body:JSON.stringify({branch:"main",sha:file.sha,message:"Publish approved homepage SEO metadata",content:encode(updated)}),signal:AbortSignal.timeout(15000)});
 if(!saved.ok)return reply(saved.status===409?409:502,{error:"Publication rejected; preview again"});
 const out=await saved.json();if(!out.commit?.sha)return reply(502,{error:"Commit not confirmed; inspect current source"});
 console.info("SEO metadata committed",data.user.id,out.commit.sha);
 return reply(200,{commit:out.commit.sha,message:"Committed to main; live deployment verification required"});
 }catch{return reply(500,{error:"SEO operation not confirmed; preview before retrying"})}
});
