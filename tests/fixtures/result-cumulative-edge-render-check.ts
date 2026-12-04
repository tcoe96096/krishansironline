// @ts-nocheck -- synthetic-only disposable Edge runtime check.
// No approval, real student data, database access or private Storage writes.
const local=Deno.env.get('SUPABASE_URL')||'';
if(!/^http:\/\/(?:kong|supabase_kong_ksol-synthetic-stack):8000\/?$/.test(local))throw Error('Disposable Edge only');
const anon=Deno.env.get('SUPABASE_ANON_KEY')||'';
const id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
const examinations=Array.from({length:5},(_,i)=>({attemptId:id(10+i),testId:'synthetic-'+i,testTitle:{en:'Synthetic Exam '+(i+1)},score:8-i,totalMarks:10,submittedAt:new Date(Date.UTC(2026,0,5-i)).toISOString()}));
const snapshot={attemptId:id(10),studentId:id(2),templateVersion:1,studentName:'नमूना Student',courseLabel:'Class 10',rollNo:'SYN-01',schoolName:'Synthetic School',phone:'0000000000',email:'synthetic@example.invalid',state:'Haryana',district:'Sample District',branding:{leftLogo:null,rightLogo:null,watermark:null,signature:null},examinations,examCount:5,aggregateScore:30,aggregateTotalMarks:50,aggregatePercentage:60};
export function serveSyntheticCumulativeRenderer(renderer){
 Deno.serve(async req=>{
  const headers={'Content-Type':'application/json','Cache-Control':'no-store'};
  const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
  if(req.method!=='POST'||!anon||req.headers.get('authorization')!=='Bearer '+anon)return reply(403,{error:'Fixture denied'});
  try{
   const output=await renderer(snapshot,{version:1});
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',output.bytes)),b=>b.toString(16).padStart(2,'0')).join('');
   if(output.sha256!==hash||output.attemptId!==snapshot.attemptId||output.templateVersion!==1||output.bytes.length<8||output.bytes.length>10485760||new TextDecoder().decode(output.bytes.subarray(0,5))!=='%PDF-')throw Error('Fixture artifact mismatch');
   return reply(200,{synthetic:true,rendered:true,examCount:5});
  }catch{return reply(500,{error:'Synthetic render failed'});}
 });
}
