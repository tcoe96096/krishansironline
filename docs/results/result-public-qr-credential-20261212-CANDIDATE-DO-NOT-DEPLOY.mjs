// Candidate only. Integrate with official PDF generation and the verified consent
// workflow before deployment. Never import into the browser bundle.
const HEX64=/^[a-f0-9]{64}$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
export async function digestVerificationToken(token,webCrypto=globalThis.crypto){
 if(typeof token!=='string'||!HEX64.test(token))throw Error('Invalid token');
 return hex(new Uint8Array(await webCrypto.subtle.digest('SHA-256',new TextEncoder().encode(token))));
}
export async function createVerificationCredential(webCrypto=globalThis.crypto){
 const token=hex(webCrypto.getRandomValues(new Uint8Array(32)));
 return {token,tokenSha256:await digestVerificationToken(token,webCrypto),
  verificationUrl:'https://krishansir.online/verify-result/#'+token};
}
function cleanText(value,max){
 if(typeof value!=='string'||!value.trim()||value.length>max||/[\x00-\x1f\x7f]/u.test(value))throw Error('Invalid display field');
 return value.trim();
}
export function projectIssuedSnapshot(snapshot){
 const rows=snapshot?.examinations;
 if(!UUID.test(snapshot?.attemptId??'')||!Array.isArray(rows)||rows.length<1||rows.length>5||
  rows[0]?.attemptId!==snapshot.attemptId||new Set(rows.map(r=>r.attemptId)).size!==rows.length)
  throw Error('Invalid issued snapshot');
 const examinations=rows.map(r=>{
  if(!UUID.test(r.attemptId??'')||!Number.isFinite(r.score)||!Number.isFinite(r.totalMarks)||
   r.totalMarks<=0||r.score<0||r.score>r.totalMarks||typeof r.submittedAt!=='string'||
   !Number.isFinite(Date.parse(r.submittedAt)))throw Error('Invalid examination');
  return {title:cleanText(r.testTitle?.hi||r.testTitle?.en,300),submittedAt:new Date(r.submittedAt).toISOString(),
   score:r.score,totalMarks:r.totalMarks,percentage:Number((100*r.score/r.totalMarks).toFixed(1))};
 });
 const prefix=snapshot.attemptId.replace(/-/g,'').slice(0,16);
 const reportReference=parseInt(prefix.slice(0,8),16).toString().padStart(10,'0')+
  parseInt(prefix.slice(8),16).toString().padStart(10,'0');
 return {studentName:cleanText(snapshot.studentName,300),examinations,reportReference};
}
