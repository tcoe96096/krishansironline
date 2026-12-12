import { createClient } from "npm:@supabase/supabase-js@2.89.0";
const cors={"Access-Control-Allow-Origin":"https://krishansir.online","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
const reply=(status:number,body:object)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const base="https://api.github.com/repos/tcoe96096/krishansironline";
const workflow="/actions/workflows/current-affairs-rss.yml";
const paths={notes:"src/data/dailyCurrentAffairs.ts",gk:"src/data/generalAwareness.ts"} as const;
const variable="/actions/variables/KSOL_RSS_ENABLED";
class SafeError extends Error {constructor(public status:number,message:string){super(message);}}
const fail=(status:number,message:string):never=>{throw new SafeError(status,message)};
const str=(v:unknown,max=12000):string=>{if(typeof v!=="string"||!v.trim()||v.length>max)fail(400,"Required text is empty or too long");return (v as string).trim();};
const pair=(v:any)=>({en:str(v?.en),hi:str(v?.hi)});
const date=(v:unknown)=>{const s=str(v,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)fail(400,"Invalid date");return s;};
const url=(v:unknown)=>{const s=str(v,2000);let u:URL;try{u=new URL(s)}catch{fail(400,"Invalid source URL")}if(u!.protocol!=="https:"||u!.username||u!.password)fail(400,"HTTPS source URL required");return s;};
const encode=(s:string)=>{const bytes=new TextEncoder().encode(s);let b="";for(let i=0;i<bytes.length;i+=8192)b+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(b);};
const decode=(s:string)=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,"")),c=>c.charCodeAt(0)));
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
 try {
  const auth=req.headers.get("Authorization")||"";
  if(!auth.startsWith("Bearer "))return reply(401,{error:"Login required"});
  const client=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:user,error:authError}=await client.auth.getUser(auth.slice(7));
  if(authError||!user.user)return reply(401,{error:"Invalid session"});
  const role=await client.from("user_roles").select("role").eq("user_id",user.user.id).eq("role","super_admin").limit(1);
  if(role.error||!role.data?.length)return reply(403,{error:"Super Admin only"});
  const raw=await req.text();if(raw.length>300000)return reply(413,{error:"Request too large"});
  const body=JSON.parse(raw);
  const token=Deno.env.get("KSOL_CURRENT_AFFAIRS_ADMIN_TOKEN")||Deno.env.get("KSOL_CURRENT_AFFAIRS_DISPATCH_TOKEN")||Deno.env.get("STUDY_PPT_GITHUB_DISPATCH_TOKEN");
  if(!token)return reply(503,{error:"Server GitHub token not configured"});
  const headers={Authorization:"Bearer "+token,Accept:"application/vnd.github+json","Content-Type":"application/json","X-GitHub-Api-Version":"2022-11-28"};
  const call=(path:string,method="GET",payload?:object)=>fetch(base+path,{method,headers,body:payload?JSON.stringify(payload):undefined,signal:AbortSignal.timeout(12000)});
  const json=async(path:string)=>{const res=await call(path);if(!res.ok)fail(502,"GitHub read rejected (HTTP "+res.status+"). Check token permissions.");return res.json();};
  const getSetting=async()=>{const v=await call(variable);if(v.ok){const data=await v.json();return {enabled:data.value!=="false",exists:true,updatedAt:data.updated_at||null};}if(v.status===404){const list=await json("/actions/variables?per_page=1");if(!Array.isArray(list.variables))fail(502,"Variable read unavailable");return {enabled:true,exists:false,updatedAt:null};}return fail(502,"Cannot read collector setting (HTTP "+v.status+")");};
  const readFile=async(kind:"notes"|"gk")=>{const data=await json("/contents/"+paths[kind]+"?ref=main");if(data.encoding!=="base64"||typeof data.sha!=="string")fail(502,"Unexpected content file");const source=decode(data.content);const start=source.indexOf(" = [")+3,end=source.lastIndexOf("];")+1;if(start<3||end<=start||source.slice(end).trim()!==";")fail(409,"Source format changed; manual review required");const rows=JSON.parse(source.slice(start,end));if(!Array.isArray(rows))fail(409,"Source data invalid");return {source,start,end,rows,sha:data.sha};};
  if(body.action==="settings")return reply(200,await getSetting());
  if(body.action==="set_enabled"){
   if(typeof body.enabled!=="boolean"||typeof body.expected!=="boolean")return reply(400,{error:"Invalid setting"});
   const old=await getSetting();if(old.enabled!==body.expected)return reply(409,{error:"Setting changed. Refresh before applying."});
   if(old.enabled===body.enabled)return reply(200,old);
   const result=await call(old.exists?variable:"/actions/variables",old.exists?"PATCH":"POST",{name:"KSOL_RSS_ENABLED",value:String(body.enabled)});
   if(!result.ok)return reply(502,{error:"GitHub variable update rejected (HTTP "+result.status+"). Variables write permission required."});
   const verified=await getSetting();if(verified.enabled!==body.enabled)return reply(409,{error:"Setting read-back differs; refresh"});
   console.info("Current affairs setting changed",user.user.id,body.enabled);return reply(200,verified);
  }
  if(body.action==="run_details"){
   if(!Number.isSafeInteger(body.runId)||body.runId<1)return reply(400,{error:"Invalid run"});
   const run=await json("/actions/runs/"+body.runId);if(run.head_branch!=="main"||!String(run.path).startsWith(".github/workflows/current-affairs-rss.yml"))return reply(403,{error:"Not a current affairs production run"});
   const jobs=await json("/actions/runs/"+body.runId+"/jobs?per_page=100");
   return reply(200,{runId:run.id,status:run.status,conclusion:run.conclusion,jobs:(jobs.jobs||[]).map((j:any)=>({name:j.name,status:j.status,conclusion:j.conclusion,steps:(j.steps||[]).map((s:any)=>({name:s.name,status:s.status,conclusion:s.conclusion}))}))});
  }
  if(body.kind!=="notes"&&body.kind!=="gk")return reply(400,{error:"Unsupported action or content type"});
  const kind=body.kind as "notes"|"gk";
  if(body.action==="list"){const f=await readFile(kind);return reply(200,{rows:f.rows,sha:f.sha});}
  if(body.action==="audit"){const list=await json("/commits?sha=main&path="+encodeURIComponent(paths[kind])+"&per_page=15");return reply(200,{commits:list.map((x:any)=>({sha:x.sha,message:String(x.commit?.message||"").slice(0,250),at:x.commit?.committer?.date}))});}
  if(body.action!=="publish")return reply(400,{error:"Unsupported action"});
  const f=await readFile(kind);if(body.sha!==f.sha)return reply(409,{error:"Content changed. Refresh and review your draft before publishing."});
  const incoming=Array.isArray(body.records)?body.records:[body.record];if(!incoming.length||incoming.length>50)return reply(400,{error:"One to 50 records required"});
  const categories=new Set(f.rows.map((x:any)=>x.category));const other=await readFile(kind==="notes"?"gk":"notes");for(const row of other.rows)categories.add(row.category);
  const ids=new Set<string>();const changed:any[]=[];
  for(const x of incoming){const id=str(x?.id,100);if(!/^[A-Za-z0-9_-]+$/.test(id)||ids.has(id))fail(400,"Invalid or duplicate record ID");ids.add(id);
   const category=str(x.category,100);if(!categories.has(category))fail(400,"Select an existing category");
   const common={id,category,source:str(x.source,300),sourceUrl:url(x.sourceUrl)};
   let row:any;
   if(kind==="notes"){row={...common,date:date(x.date),title:pair(x.title),summary:pair(x.summary),relevance:pair(x.relevance)};if(x.eventDate)row.eventDate=date(x.eventDate);}
   else {if(!Array.isArray(x.options)||x.options.length!==4||!Number.isInteger(x.correct)||x.correct<0||x.correct>3||!Array.isArray(x.exams)||x.exams.length>30)fail(400,"Four bilingual options, correct answer and valid exam list required");const options=x.options.map(pair);if(new Set(options.map((o:any)=>o.en.toLowerCase())).size!==4||new Set(options.map((o:any)=>o.hi)).size!==4)fail(400,"Options must be distinct");row={...common,question:pair(x.question),options,correct:x.correct,explanation:pair(x.explanation),exams:x.exams.map((v:unknown)=>str(v,80))};}
   const index=f.rows.findIndex((v:any)=>v.id===id);if(index<0)f.rows.push(row);else f.rows[index]={...f.rows[index],...row};changed.push(row);
  }
  const source=f.source.slice(0,f.start)+JSON.stringify(f.rows,null,2)+f.source.slice(f.end);
  const result=await call("/contents/"+paths[kind],"PUT",{message:"Admin reviewed "+kind+" update ("+changed.length+" records; actor "+user.user.id+")",content:encode(source),sha:f.sha,branch:"main"});
  if(!result.ok)return reply(result.status===409?409:502,{error:"GitHub content update rejected (HTTP "+result.status+"). Check Contents write permission or branch protection."});
  const saved=await result.json();console.info("Current affairs reviewed content committed",user.user.id,kind,changed.length,saved.commit?.sha);
  return reply(200,{commit:saved.commit?.sha,sha:saved.content?.sha,records:changed.length});
 }catch(e){if(e instanceof SafeError)return reply(e.status,{error:e.message});return reply(500,{error:"Control request failed; no success confirmed. Refresh before retrying."});}
});