// Candidate only; no deployment or public access until verified consent and renderer binding exist.
export async function verifyRequest({origin,method,body},deps){
 const headers={'Cache-Control':'no-store, private','Pragma':'no-cache','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Origin'};
 const reply=(status,value)=>({status,headers,body:value});
 if(origin!=='https://krishansir.online')return reply(403,{error:'Unavailable'});
 headers['Access-Control-Allow-Origin']=origin;
 headers['Access-Control-Allow-Methods']='POST, OPTIONS';
 headers['Access-Control-Allow-Headers']='content-type';
 if(method==='OPTIONS')return reply(204,null);
 if(method!=='POST')return reply(405,{error:'Unavailable'});
 if(deps.enabled!==true)return reply(503,{error:'Unavailable'});
 if(typeof body!=='string'||body.length>512)return reply(400,{error:'Invalid request'});
 let data;try{data=JSON.parse(body);}catch{return reply(400,{error:'Invalid request'});}
 const h=/^[a-f0-9]{64}$/;
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>k!=='token')||typeof data.token!=='string'||!h.test(data.token))return reply(400,{error:'Invalid request'});
 try{
  if(await deps.allow()!==true)return reply(429,{error:'Unavailable'});
  const tokenHash=await deps.digest(data.token);
  if(typeof tokenHash!=='string'||!h.test(tokenHash))throw Error('Invalid digest');
  const record=await deps.lookup(tokenHash,null);
  if(record===null)return reply(404,{error:'Unavailable'});
  if(record?.status==='issued')return reply(200,{status:'issued'});
  const str=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n;
  if(record?.status!=='verified'||!str(record.studentName,300)||typeof record.reportReference!=='string'||!/^\d{20}$/.test(record.reportReference)||!Array.isArray(record.examinations)||record.examinations.length<1||record.examinations.length>5||record.pdfMatches!==null)throw Error('Invalid record');
  const examinations=record.examinations.map(row=>{
   if(!str(row?.title,300)||!str(row.submittedAt,40)||!Number.isFinite(Date.parse(row.submittedAt))||!Number.isFinite(row.score)||!Number.isFinite(row.totalMarks)||row.totalMarks<=0||row.score<0||row.score>row.totalMarks||!Number.isFinite(row.percentage)||Math.abs(row.percentage-Number((100*row.score/row.totalMarks).toFixed(1)))>0.001)throw Error('Invalid row');
   return {title:row.title,score:row.score,totalMarks:row.totalMarks,percentage:row.percentage};
  });
  // Existing verified sharing permission remains mandatory. Minimize public identity.
  const parts=Array.from(new Intl.Segmenter('hi',{granularity:'grapheme'}).segment(record.studentName.trim()),x=>x.segment);
  const maskedName=(parts.length>2?parts.slice(0,2).join(''):'')+'••••';
  return reply(200,{status:'verified',studentName:maskedName,examinations});
 }catch{return reply(503,{error:'Unavailable'});}
}
