// First-party verification page. No session, third-party scripts or PDF upload.
const endpoint='https://vsqwlkqqsxcehvdsdbna.supabase.co/functions/v1/ksol-result-public-verify';
const token=location.hash.slice(1);
const validToken=/^[a-f0-9]{64}$/.test(token);
const $=id=>document.getElementById(id);
if(validToken&&$('private-report-link'))$('private-report-link').href='https://krishansir.online/results/#report-'+token;
const status=(message,kind='neutral')=>{$('status').textContent=message;$('status').dataset.kind=kind;};
const setBusy=busy=>{$('retry').disabled=busy;};
const validText=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const validRow=r=>r&&validText(r.title,300)&&Number.isFinite(r.score)&&Number.isFinite(r.totalMarks)&&r.totalMarks>0&&r.score>=0&&r.score<=r.totalMarks&&Number.isFinite(r.percentage)&&Math.abs(r.percentage-Number((100*r.score/r.totalMarks).toFixed(1)))<0.001;
function clearResult(){
 $('record').hidden=true;$('student').textContent='';$('exams').replaceChildren();
}
let busy=false;
async function lookup(){
 if(!validToken||busy)return;
 busy=true;setBusy(true);clearResult();status('Checking issued record… / जारी रिकॉर्ड की जांच…');
 try{
  const request={token};
  const response=await fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(12000)});
  if(response.status===404){status('Result not available or sharing is disabled. / परिणाम उपलब्ध नहीं है या साझाकरण बंद है।');return;}
  if(!response.ok)throw Error('Unavailable');
  const record=await response.json();
  if(record?.status==='issued'){status('Official report issued. Personal results are private. / आधिकारिक रिपोर्ट जारी है। व्यक्तिगत परिणाम गोपनीय हैं।','success');return;}
  const limited=record?.status==='verified_scores';
  if((!limited&&(record?.status!=='verified'||!validText(record.studentName,300)))||!Array.isArray(record.examinations)||record.examinations.length<1||record.examinations.length>5||!record.examinations.every(validRow))throw Error('Invalid server response');
  $('student').parentElement.hidden=limited;
  $('student').textContent=limited?'':record.studentName;
  for(const exam of record.examinations){
   const tr=document.createElement('tr');
   for(const value of [exam.title,String(exam.score)+' / '+String(exam.totalMarks),String(exam.percentage)+'%']){
    const td=document.createElement('td');td.textContent=value;tr.append(td);
   }
   $('exams').append(tr);
  }
  $('record').hidden=false;status('Issued record verified / जारी रिकॉर्ड सत्यापित','success');
 }catch{status('Verification service unavailable. No authenticity claim can be made. / सत्यापन सेवा उपलब्ध नहीं है।','error');}
 finally{busy=false;setBusy(false);}
}
$('retry').addEventListener('click',()=>void lookup());
if(validToken)void lookup();else{status('Scan the QR on an eligible issued report card. / जारी रिपोर्ट कार्ड का QR स्कैन करें।');$('retry').hidden=true;}
