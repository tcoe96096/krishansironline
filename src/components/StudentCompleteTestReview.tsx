import React,{useEffect,useRef,useState} from 'react';
import {Download,FileText,RefreshCw} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {useLanguage} from '../context/LanguageContext';
import {requireSupabase} from '../lib/supabase';
import {getMyTestAttempts,getPublishedTestSummaries,type TestAttempt,type PublishedTestSummary} from '../services/testService';
import {generateCompleteTestPdf,validateCompleteReview} from '../lib/completeTestReviewPdf';

export const StudentCompleteTestReview:React.FC=()=>{
 const {user}=useAuth();return user?<ReviewAccount key={user.id} ownerId={user.id}/>:null;
};
function ReviewAccount({ownerId}:{ownerId:string}){
 const {language}=useLanguage();const en=language==='en';
 const [attempts,setAttempts]=useState<TestAttempt[]>([]);
 const [tests,setTests]=useState<PublishedTestSummary[]>([]);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState<string|null>(null);
 const [error,setError]=useState('');
 const [status,setStatus]=useState('');
 const [progress,setProgress]=useState<{done:number;total:number}|null>(null);
 const [retry,setRetry]=useState(0);
 const active=useRef(false);const running=useRef(false);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 useEffect(()=>{
  let current=true;setLoading(true);setError('');
  void Promise.all([getMyTestAttempts(),getPublishedTestSummaries().catch(()=>[])]).then(([rows,catalogue])=>{
   if(current){setAttempts(rows.filter(a=>a.student_id===ownerId&&a.status==='submitted'&&a.submitted_at&&a.score!=null));setTests(catalogue);}
  }).catch(()=>{if(current)setError(en?'Completed tests could not be loaded.':'पूर्ण टेस्ट लोड नहीं हो सके।');}).finally(()=>{if(current)setLoading(false);});
  return()=>{current=false;};
 },[ownerId,retry,en]);
 async function download(attempt:TestAttempt){
  if(running.current||attempt.student_id!==ownerId||attempt.status!=='submitted')return;
  running.current=true;setBusy(attempt.id);setError('');setStatus('');setProgress(null);
  try{
   const db=requireSupabase();const first=await db.auth.getUser();
   if(first.error||first.data.user?.id!==ownerId)throw Error('Session changed');
   const {data,error:failure}=await db.rpc('ksol_my_complete_test_review',{p_attempt_id:attempt.id});
   if(failure)throw failure;
   const review=validateCompleteReview(data,attempt.id,ownerId);
   if(!active.current)return;
   setProgress({done:0,total:review.questions.length});
   const blob=await generateCompleteTestPdf(review,en?'en':'hi',(done,total)=>{if(active.current)setProgress({done,total});},()=>active.current);
   const final=await db.auth.getUser();
   if(!active.current)return;
   if(final.error||final.data.user?.id!==ownerId)throw Error('Session changed');
   const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='KSOL-Test-Review-'+attempt.id+'.pdf';document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);
   setStatus(en?'PDF generated. Download requested.':'PDF तैयार है। डाउनलोड शुरू किया गया है।');
  }catch(cause){
   if(active.current){const code=(cause as {code?:string})?.code;
    setError(code==='55000'?(en?'Complete all allowed attempts before downloading answers.':'सभी अनुमत प्रयास पूरे करने के बाद उत्तर PDF उपलब्ध होगी।'):code==='22023'?(en?'The original question version or grading record could not be verified. Review PDF is unavailable; your recorded result and official scorecard are unchanged.':'मूल प्रश्नपत्र या मूल्यांकन रिकॉर्ड की पुष्टि नहीं हो सकी। समीक्षा PDF अभी उपलब्ध नहीं है; आपके दर्ज परिणाम और आधिकारिक स्कोरकार्ड में कोई बदलाव नहीं हुआ है।'):(en?'Unable to generate the review PDF. Please sign in again or retry.':'उत्तर PDF तैयार नहीं हो सकी। दोबारा लॉगिन करें या पुनः प्रयास करें।'));
   }
  }finally{running.current=false;if(active.current){setBusy(null);setProgress(null);}}
 }
 const testName=(a:TestAttempt)=>{const t=tests.find(t=>t.id===a.test_id);return t?.title?.[en?'en':'hi']||t?.title?.[en?'hi':'en']||a.test_id;};
 return <section id="complete-test-review" className="space-y-2 border-t border-slate-200 pt-3" aria-label={en?'Complete test review PDF':'सम्पूर्ण टेस्ट समीक्षा PDF'}>
  <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-widest text-indigo-700">COMPLETE TEST REVIEW</p><h4 className="flex items-center gap-2 text-lg font-extrabold text-slate-900"><FileText className="h-5 w-5 text-indigo-700"/>{en?'Test questions, answers & explanations':'सम्पूर्ण प्रश्नपत्र, उत्तर एवं व्याख्या'}</h4><p className="text-xs text-slate-600">{en?'Private A4 review PDF for eligible submitted tests: your answer, correct answer, skipped questions and available explanations.':'पात्र जमा किए गए टेस्ट की निजी A4 समीक्षा PDF: आपका उत्तर, सही उत्तर, छोड़े गए प्रश्न और उपलब्ध व्याख्याएँ।'}</p></div><button type="button" disabled={loading||!!busy} onClick={()=>setRetry(v=>v+1)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold disabled:opacity-50"><RefreshCw className="h-4 w-4"/>{en?'Refresh':'रिफ्रेश'}</button></div>
  {error&&<p role="alert" className="rounded-lg bg-rose-50 p-2 text-xs font-semibold text-rose-800">{error}</p>}
  {progress&&<div className="space-y-1" role="status"><p className="text-xs font-semibold text-indigo-800">{en?'Preparing questions':'प्रश्न तैयार हो रहे हैं'}: {progress.done}/{progress.total}</p><progress className="h-2 w-full accent-indigo-700" max={progress.total} value={progress.done}/></div>}
  {status&&<p role="status" className="rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800">{status}</p>}
  {loading?<p role="status" className="sr-only">{en?'Loading completed tests':'पूर्ण टेस्ट लोड हो रहे हैं'}</p>:attempts.length===0?<p className="border-b border-slate-200 py-4 text-sm text-slate-600">{en?'No submitted tests yet.':'अभी कोई जमा किया गया टेस्ट उपलब्ध नहीं है।'}</p>:<div className="divide-y divide-slate-200">{attempts.map(a=><article key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div className="min-w-0 flex-1"><p className="break-words text-sm font-bold text-slate-900">{testName(a)}</p><p className="text-xs text-slate-600">{new Date(a.submitted_at!).toLocaleString(en?'en-IN':'hi-IN',{timeZone:'Asia/Kolkata'})} · {en?'Attempt':'प्रयास'} {a.attempt_number} · {a.score}/{a.total_marks}</p></div><button type="button" disabled={!!busy} onClick={()=>void download(a)} className="student-action inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-indigo-800 px-3 py-2 text-xs font-bold text-white disabled:opacity-60"><Download className="h-4 w-4"/>{busy===a.id?(en?'Generating…':'तैयार हो रही है…'):(en?'Download PDF':'PDF डाउनलोड')}</button></article>)}</div>}
  <p className="text-xs text-slate-500">{en?'Review is released after all allowed attempts and verification of the original question version. Supplementary explanations and unavailable explanations are clearly labelled. Your official scorecard and recorded marks are unaffected.':'सभी अनुमत प्रयास पूरे होने और मूल प्रश्नपत्र का सत्यापन होने पर समीक्षा उपलब्ध होती है। पूरक एवं अनुपलब्ध व्याख्याओं की स्पष्ट पहचान रहेगी। आधिकारिक स्कोरकार्ड और दर्ज अंक प्रभावित नहीं होंगे।'}</p>
 </section>;
}
