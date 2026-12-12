// First-party verification page. No session, third-party scripts or PDF upload.
const endpoint='https://vsqwlkqqsxcehvdsdbna.supabase.co/functions/v1/ksol-result-public-verify';
const token=location.hash.slice(1);
const validToken=/^[a-f0-9]{64}$/.test(token);
const $=id=>document.getElementById(id);
const status=(message,kind='neutral')=>{$('status').textContent=message;$('status').dataset.kind=kind;};
const setBusy=busy=>{$('retry').disabled=busy;$('verify-pdf').disabled=busy;};
const validText=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const validRow=r=>r&&validText(r.title,300)&&validText(r.submittedAt,40)&&Number.isFinite(Date.parse(r.submittedAt))&&Number.isFinite(r.score)&&Number.isFinite(r.totalMarks)&&r.totalMarks>0&&r.score>=0&&r.score<=r.totalMarks&&Number.isFinite(r.percentage)&&Math.abs(r.percentage-Number((100*r.score/r.totalMarks).toFixed(1)))<0.001;
function clearResult(){
 $('record').hidden=true;$('student').textContent='';$('reference').textContent='';$('exams').replaceChildren();$('pdf-status').textContent='';$('pdf-status').dataset.kind='neutral';
}
let busy=false;
async function lookup(pdfSha256){
 if(!validToken||busy)return;
 busy=true;setBusy(true);clearResult();status('Checking issued record… / जारी रिकॉर्ड की जांच…');
 try{
  const request={token};
  if(pdfSha256)request.pdfSha256=pdfSha256;
  const response=await fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(12000)});
  if(response.status===404){status('Result not available or sharing is disabled. / परिणाम उपलब्ध नहीं है या साझाकरण बंद है।');return;}
  if(!response.ok)throw Error('Unavailable');
  const record=await response.json();
  if(record?.status!=='verified'||!validText(record.studentName,300)||!/^\d{20}$/.test(record.reportReference)||!Array.isArray(record.examinations)||record.examinations.length<1||record.examinations.length>5||!record.examinations.every(validRow)||(pdfSha256&&typeof record.pdfMatches!=='boolean'))throw Error('Invalid server response');
  $('student').textContent=record.studentName;$('reference').textContent=record.reportReference;
  for(const exam of record.examinations){
   const tr=document.createElement('tr');
   for(const value of [exam.title,new Date(exam.submittedAt).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'}),String(exam.score)+' / '+String(exam.totalMarks),String(exam.percentage)+'%']){
    const td=document.createElement('td');td.textContent=value;tr.append(td);
   }
   $('exams').append(tr);
  }
  $('record').hidden=false;status('Issued record verified / जारी रिकॉर्ड सत्यापित','success');
  if(pdfSha256){$('pdf-status').textContent=record.pdfMatches?'Exact PDF fingerprint matches. / मूल PDF से मेल खाती है।':'PDF fingerprint does not match. / PDF मूल दस्तावेज से मेल नहीं खाती।';$('pdf-status').dataset.kind=record.pdfMatches?'success':'error';}
 }catch{status('Verification service unavailable. No authenticity claim can be made. / सत्यापन सेवा उपलब्ध नहीं है।','error');}
 finally{busy=false;setBusy(false);}
}
$('retry').addEventListener('click',()=>void lookup());
$('verify-pdf').addEventListener('click',async()=>{
 if(busy||$('record').hidden)return;
 const file=$('pdf').files?.[0];
 if(!file||file.size<8||file.size>10*1024*1024){$('pdf-status').textContent='Select a PDF up to 10 MB.';return;}
 busy=true;setBusy(true);
 let sha;
 try{
  if(await file.slice(0,5).text()!=='%PDF-')throw Error('Not PDF');
  sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
 }catch{$('pdf-status').textContent='Could not read the selected PDF.';}
 finally{$('pdf').value='';busy=false;setBusy(false);}
 if(sha)await lookup(sha);
});
if(validToken)void lookup();else{status('Scan the QR on an eligible issued report card. / जारी रिपोर्ट कार्ड का QR स्कैन करें।');$('retry').hidden=true;}
