// Authenticated, fixed synthetic hosted runtime check. No student reads, Storage writes or approval.
import {createPrivateResultBackend} from './result-generation-supabase-adapter-20261127-CANDIDATE-DO-NOT-DEPLOY.ts';
const allowed=new Set(['https://krishansir.online','https://www.krishansir.online']);
const snapshot={templateVersion:1,studentId:'00000000-0000-0000-0000-000000000002',attemptId:'00000000-0000-0000-0000-000000000010',studentName:'काल्पनिक विद्यार्थी (Synthetic Student)',rollNo:'SYN-01',classLevel:'10',schoolName:'नमूना विद्यालय',testTitle:{hi:'सामाजिक विज्ञान'},subject:'सामाजिक विज्ञान',score:8,totalMarks:10,percentage:80,submittedAt:'2026-01-01T00:00:00Z'};
const design={theme:'modern',version:1,options:{brandTitle:'KRISHAN SIR ONLINE LEARNING',tagline:'शिक्षा और ज्ञान',footerNote:'Synthetic data only',showLogo:true}} as const;
let lastStarted=0;
export function createHostedResultHealth(config:Parameters<typeof createPrivateResultBackend>[0],renderer:(record:typeof snapshot,style:typeof design)=>Promise<{attemptId:string;templateVersion:number;bytes:Uint8Array}> ){
 return async(req:Request)=>{
  const origin=req.headers.get('origin');
  const headers=new Headers({'Cache-Control':'private, no-store','Vary':'Origin','Content-Type':'application/json','X-Content-Type-Options':'nosniff'});
  if(origin&&allowed.has(origin)){headers.set('Access-Control-Allow-Origin',origin);headers.set('Access-Control-Allow-Headers','authorization,apikey,content-type,x-client-info');headers.set('Access-Control-Allow-Methods','POST,OPTIONS');}
  const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
  if(origin&&!allowed.has(origin))return reply(403,{error:'Origin not allowed'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply(405,{error:'Method not allowed'});
  try{await createPrivateResultBackend({...config,enabled:true}).verifySuperAdmin(req.headers.get('authorization')||'');}catch{return reply(403,{error:'Not authorized'});}
  const now=Date.now();
  if(now-lastStarted<15000)return reply(429,{error:'Try again later'});
  lastStarted=now;
  try{
   const result=await renderer(snapshot,design);
   if(result.attemptId!==snapshot.attemptId||result.templateVersion!==1||result.bytes.length<8||result.bytes.length>10485760||new TextDecoder().decode(result.bytes.subarray(0,5))!=='%PDF-')throw Error('Invalid synthetic PDF');
   return reply(200,{status:'HOSTED_SYNTHETIC_PDF_OK',bytes:result.bytes.length});
  }catch{return reply(409,{error:'Hosted PDF check failed'});}
 };
}
