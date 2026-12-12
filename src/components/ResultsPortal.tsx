import { downloadScoreCardImage, type ScoreCardImageFormat } from '../lib/scoreCardImage';
import React, { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { getMyTestAttempts, type TestAttempt, type PublishedTest } from '../services/testService';
import { requireSupabase } from '../lib/supabase';
import { ShieldCheck, Clock, RefreshCw, Download, ChevronRight } from 'lucide-react';
import { isResumableAttempt } from '../services/testAttemptStatus';
import { publicHref } from '../data/publicInfo';
import { getMyReleasedResultCardVersion, getMyResultCardPdfDownload, isResultCardBackendEnabled } from '../services/resultCardBackend';
import { PrivateQrReport } from './PrivateQrReport';
import { FixedArtworkResultCard } from './FixedArtworkResultCard';

const resultTime=(a:TestAttempt)=>Date.parse(a.submitted_at||a.started_at)||0;
const resultOrder=(a:TestAttempt,b:TestAttempt)=>resultTime(b)-resultTime(a)||a.id.localeCompare(b.id);
const scored=(a:TestAttempt)=>a.status==='submitted'&&a.score!==null&&a.total_marks!==null&&Number.isFinite(a.score)&&Number.isFinite(a.total_marks)&&a.total_marks>0&&a.score>=0&&a.score<=a.total_marks;

// A single selected report owns its private Blob URL. Selection/account changes dispose it.
function SelectedResultFrame({attempt,ownerId,en,children}:{attempt:TestAttempt;ownerId:string;en:boolean;children:React.ReactNode}){
  const {user}=useAuth();
  const [retry,setRetry]=useState(0);
  const [state,setState]=useState<'loading'|'pending'|'ready'|'error'|'disabled'>('loading');
  const [pdf,setPdf]=useState<{url:string;version:number}|null>(null);
  const [downloading,setDownloading]=useState(false);
  const [downloadError,setDownloadError]=useState(false);
  const active=React.useRef(false);
  const owner=React.useRef(user?.id);owner.current=user?.id;
  useEffect(()=>{
    let live=true;let url:string|undefined;
    active.current=true;setPdf(null);setDownloadError(false);
    if(!isResultCardBackendEnabled()){setState('disabled');return()=>{live=false;active.current=false;};}
    setState('loading');
    void (async()=>{
      try{
        const version=await getMyReleasedResultCardVersion(attempt.id);
        if(!live||owner.current!==ownerId)return;
        if(version===null){setState('pending');return;}
        const blob=await getMyResultCardPdfDownload(attempt.id,version);
        if(!live||owner.current!==ownerId)return;
        url=URL.createObjectURL(blob);setPdf({url,version});setState('ready');
      }catch{if(live&&owner.current===ownerId)setState('error');}
    })();
    return()=>{live=false;active.current=false;if(url)URL.revokeObjectURL(url);};
  },[attempt.id,ownerId,retry]);
  const download=async(format:'pdf'|ScoreCardImageFormat='pdf')=>{
    if(!pdf||downloading||owner.current!==ownerId)return;
    setDownloading(true);setDownloadError(false);
    try{
      const version=await getMyReleasedResultCardVersion(attempt.id);
      if(version===null||version!==pdf.version)throw Error('Report changed');
      const blob=await getMyResultCardPdfDownload(attempt.id,version);
      if(!active.current||owner.current!==ownerId)return;
      if(format!=='pdf'){await downloadScoreCardImage(blob,format,'KSOL-Report-Card-v'+version,()=>active.current&&owner.current===ownerId);return;}
      const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='KSOL-Report-Card-v'+version+'.pdf';link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch{if(active.current&&owner.current===ownerId)setDownloadError(true);}
    finally{if(active.current&&owner.current===ownerId)setDownloading(false);}
  };
  if(user?.id!==ownerId||attempt.student_id!==ownerId)return null;
  return <div className="min-w-0">
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
      <p role="status" className="text-xs font-semibold text-slate-600">{state==='ready'?(en?'Official released Score Card':'आधिकारिक जारी स्कोर कार्ड'):state==='loading'?(en?'Checking official card…':'आधिकारिक कार्ड की जाँच…'):state==='pending'?(en?'Official PDF not issued yet · provisional preview':'आधिकारिक PDF अभी जारी नहीं · अस्थायी प्रीव्यू'):state==='error'?(en?'Official PDF unavailable · provisional preview':'आधिकारिक PDF उपलब्ध नहीं · अस्थायी प्रीव्यू'):(en?'Provisional preview':'अस्थायी प्रीव्यू')}</p>
      {state!=='disabled'&&<button type="button" disabled={state==='loading'||downloading} onClick={()=>setRetry(n=>n+1)} className="rounded-lg border px-2 py-1 text-xs font-semibold disabled:opacity-50" aria-label={en?'Refresh selected score card':'चयनित स्कोर कार्ड रिफ्रेश करें'}><RefreshCw className="h-4 w-4"/></button>}
    </div>
    {pdf&&state==='ready'?<><iframe title={en?'Selected official Score Card':'चयनित आधिकारिक स्कोर कार्ड'} src={pdf.url} className="aspect-[3/4] min-h-[420px] w-full rounded-lg border bg-slate-50" /><div className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={downloading} onClick={()=>void download()} className="inline-flex items-center gap-2 rounded-lg bg-purple-800 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"><Download className="h-4 w-4"/>{en?'Download official PDF':'आधिकारिक PDF डाउनलोड'}</button>{(['png','jpg'] as const).map(format=><button key={format} type="button" disabled={downloading} onClick={()=>void download(format)} className="rounded-lg border border-purple-300 px-3 py-2 text-xs font-bold text-purple-900 disabled:opacity-50">{en?'Download Ultra HD ':'Ultra HD डाउनलोड '}{format.toUpperCase()}</button>)}<a href={pdf.url} target="_blank" rel="noopener noreferrer" className="rounded-lg border px-3 py-2 text-xs font-bold">{en?'Open full PDF':'पूरा PDF खोलें'}</a></div>{downloadError&&<p role="alert" className="mt-2 text-xs text-rose-700">{en?'Download unavailable. Refresh the card.':'डाउनलोड उपलब्ध नहीं है। कार्ड रिफ्रेश करें।'}</p>}</>:children}
  </div>;
}

/**
 * Student results are private: this view reads only the signed-in user's
 * attempts. Public visitors never receive another student's result records.
 */
export const ResultsPortal: React.FC = () => {
  const { language } = useLanguage();
  const { user, profile } = useAuth();
  const isEnglish = language === 'en';
  const testFilter = new URLSearchParams(window.location.search).get('testId');
  const [attempts, setAttempts] = useState<TestAttempt[]>([]);
  const [selection,setSelection]=useState<{owner:string;filter:string|null;id:string}|null>(null);
  const visibleAttempts = attempts.filter(row=>row.student_id===user?.id && (!testFilter || row.test_id===testFilter));
  const [tests, setTests] = useState<Pick<PublishedTest,'id'|'title'|'audience_type'|'class_level'|'target_exam'>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [catalogueFailed, setCatalogueFailed] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user) {
      setAttempts([]);
      setTests([]);
      setLoading(false);
      setError(false);
      setCatalogueFailed(false);
      return;
    }

    setLoading(true);
    setAttempts([]);
    setTests([]);
    setError(false);
      setCatalogueFailed(false);
    // Private history is authoritative; optional public titles must not block it.
    let refreshing = false;
    const refreshHistory = async () => {
      if (!active || refreshing || document.visibilityState === 'hidden') return;
      refreshing = true;
      try {
        const history = await getMyTestAttempts();
        if (active) {
          setAttempts(history.filter(row=>row.student_id===user.id));
          setError(false);
        }
      } catch {
        if (active) setError(true);
      } finally {
        refreshing = false;
        if (active) setLoading(false);
      }
    };
    void refreshHistory();
    const onReturn = () => { void refreshHistory(); };
    window.addEventListener('focus', onReturn);
    window.addEventListener('pageshow', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    void (async () => {
      try {
        const {data,error:catalogueError} = await requireSupabase().from('tests')
          .select('id,title,audience_type,class_level,target_exam').eq('is_published',true);
        if (catalogueError) throw catalogueError;
        if (active) setTests((data??[]) as Pick<PublishedTest,'id'|'title'|'audience_type'|'class_level'|'target_exam'>[]);
      } catch {
        if (active) setCatalogueFailed(true);
      }
    })();

    return () => {
      active = false;
      window.removeEventListener('focus', onReturn);
      window.removeEventListener('pageshow', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [user?.id]);

  const testTitle = (testId: string) => {
    const test = tests.find((item) => item.id === testId);
    return isEnglish ? (test?.title?.en || test?.title?.hi || 'Test result') : (test?.title?.hi || test?.title?.en || 'टेस्ट परिणाम');
  };

  const categoryFor = (id:string) => { const t=tests.find(x=>x.id===id); return !t ? {key:'unknown:'+id,label:testTitle(id)} : t.audience_type==='competitive' ? {key:'exam:'+(t.target_exam||'Competitive').trim().toLowerCase(),label:t.target_exam||'Competitive'} : {key:'class:'+t.class_level,label:(isEnglish?'Class ':'कक्षा ')+t.class_level}; };
  const orderedAttempts=[...visibleAttempts].sort(resultOrder);
  const completed=orderedAttempts.filter(scored);
  const selected=completed.find(a=>selection?.owner===user?.id&&selection?.filter===testFilter&&selection?.id===a.id)||completed[0];
  const selectedCategory=selected?categoryFor(selected.test_id):null;
  const previewAttempts=selected?attempts.filter(a=>a.student_id===user?.id&&scored(a)&&categoryFor(a.test_id).key===selectedCategory?.key&&resultOrder(a,selected)>=0).sort(resultOrder).slice(0,5):[];
  const unfinished=orderedAttempts.filter(a=>!scored(a));
  const formatDate = (value: string | null) => value
    ? new Date(value).toLocaleString(isEnglish ? 'en-IN' : 'hi-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : (isEnglish ? 'Not submitted' : 'जमा नहीं हुआ');

  const qrToken=/^#report-([a-f0-9]{64})$/.exec(window.location.hash)?.[1];
  if(qrToken)return <PrivateQrReport token={qrToken}/>;
  return (
    <section id="results" className="py-5 sm:py-7 bg-white border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-2 sm:px-4 lg:px-6">
        {testFilter&&<h2 className="mb-2 text-sm font-bold text-[#4c117e]">{isEnglish?'Test Result & Attempt History':'टेस्ट परिणाम एवं प्रयास इतिहास'}</h2>}
        {testFilter && <div className="mb-5 flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-sky-900"><a href={publicHref('online-tests')} className="rounded-lg border border-sky-200 px-3 py-2">{isEnglish?'Back to tests':'टेस्ट पर वापस जाएँ'}</a><a href={publicHref('results')} className="underline">{isEnglish?'View all results':'सभी परिणाम देखें'}</a></div>}
        {!user ? (
          <div className="max-w-2xl mx-auto rounded-2xl border border-sky-200 bg-sky-50/70 p-6 sm:p-8 text-center">
            <ShieldCheck className="w-8 h-8 text-sky-800 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-slate-900 mb-2">
              {isEnglish ? 'Sign in to view your results' : 'अपने परिणाम देखने के लिए लॉगिन करें'}
            </h3>
            <p className="text-sm text-slate-700">
              {isEnglish
                ? 'Use Student Login in the header. Only your own results will be shown here.'
                : 'वेबसाइट के Student Login से लॉगिन करें। यहाँ केवल आपके अपने परिणाम दिखाई देंगे।'}
            </p>
          </div>
        ) : (
          <div className="mx-auto min-w-0">
            <div className="mb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <p className="font-bold text-slate-900">{profile?.student_name || (isEnglish ? 'Student account' : 'विद्यार्थी खाता')}</p>
                {profile && <p className="text-xs text-slate-600">{profile.learner_type==='competitive'?(profile.target_exam||'Competitive Exams'):profile.class_level?(isEnglish?'Class ':'कक्षा ')+profile.class_level:profile.course||profile.learning_interest||'Learner'}</p>}
              </div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800">
                <ShieldCheck className="w-4 h-4" />
                {isEnglish ? 'Private account results' : 'निजी खाते के परिणाम'}
              </div>
            </div>

            {error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{isEnglish?'Results could not be loaded. Please refresh.':'परिणाम लोड नहीं हो सके। कृपया रिफ्रेश करें।'}</p>}
            {!error && !loading && catalogueFailed && visibleAttempts.length>0 && <p role="status" className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{isEnglish?'Test titles are temporarily unavailable. Your saved scores are shown below.':'टेस्ट के शीर्षक अभी उपलब्ध नहीं हैं। आपके सुरक्षित अंक नीचे दिए गए हैं।'}</p>}
            {loading ? (
              <p role="status" className="sr-only">{isEnglish?'Loading your results…':'आपके परिणाम लोड हो रहे हैं…'}</p>
            ) : error ? null : orderedAttempts.length===0 ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 text-center"><Clock className="mx-auto mb-2 h-7 w-7 text-amber-700"/><p className="font-semibold">{isEnglish?'No test attempts yet':'अभी कोई टेस्ट प्रयास उपलब्ध नहीं है'}</p></div>
            ) : (
              <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <section className="min-w-0 rounded-xl border border-purple-200 bg-white p-2 sm:p-3" aria-label={isEnglish?'Score Card':'स्कोर कार्ड'}>
                  <div className="mb-3 rounded-lg bg-gradient-to-r from-purple-950 to-purple-700 px-3 py-2 text-white">
                    <h2 className="text-sm font-extrabold">{isEnglish?'Score Card':'स्कोर कार्ड'}{selected?.id===completed[0]?.id&&selected?' · '+(isEnglish?'Latest result':'नवीनतम परिणाम'):''}</h2>
                    {selected&&<p className="mt-1 text-xs">{testTitle(selected.test_id)} · {formatDate(selected.submitted_at)}</p>}
                  </div>
                  {selected?<SelectedResultFrame key={user.id+':'+selected.id} attempt={selected} ownerId={user.id} en={isEnglish}>
                    {profile?.user_id===user.id&&!catalogueFailed?<FixedArtworkResultCard studentId={user.id} profile={profile} email={user.email} phone={user.phone} attempts={previewAttempts} testTitle={testTitle} resultCategory={selectedCategory?.label}/>:<p className="p-4 text-sm text-slate-600">{isEnglish?'Card preview details unavailable.':'कार्ड प्रीव्यू का विवरण उपलब्ध नहीं है।'}</p>}
                  </SelectedResultFrame>:<p className="p-5 text-sm text-slate-600">{isEnglish?'No completed, scored result yet.':'अभी कोई पूर्ण अंकित परिणाम नहीं है।'}</p>}
                </section>
                <section className="min-w-0 rounded-xl border border-slate-200 bg-white" aria-label={isEnglish?'Result history':'परिणाम सूची'}>
                  <header className="flex items-center justify-between rounded-t-xl bg-gradient-to-r from-orange-800 to-orange-600 px-3 py-2.5 text-white"><h2 className="text-sm font-extrabold">{isEnglish?'Result history':'परिणाम सूची'}</h2><span className="text-xs">{completed.length} {isEnglish?'results':'परिणाम'}</span></header>
                  <div className="divide-y divide-slate-100 lg:max-h-[75vh] lg:overflow-y-auto">
                    {completed.map((a,i)=><button type="button" key={a.id} aria-pressed={selected?.id===a.id} onClick={()=>setSelection({owner:user.id,filter:testFilter,id:a.id})} className={'flex w-full items-center gap-2 border-l-4 px-3 py-3 text-left transition focus-visible:outline focus-visible:outline-purple-700 '+(selected?.id===a.id?'border-purple-700 bg-purple-50':'border-transparent hover:bg-slate-50')}>
                      <div className="min-w-0 flex-1"><p className="text-sm font-bold text-slate-900">{testTitle(a.test_id)} {i===0&&<span className="text-[10px] font-bold text-orange-700">{isEnglish?'LATEST':'नवीनतम'}</span>}</p><p className="mt-1 text-[11px] text-slate-600">{categoryFor(a.test_id).label} · {formatDate(a.submitted_at)} · {isEnglish?'Attempt':'प्रयास'} {a.attempt_number}</p></div>
                      <div className="shrink-0 text-right"><p className="text-sm font-extrabold tabular-nums text-purple-900">{a.score}/{a.total_marks}</p><p className="text-[11px] text-slate-600">{a.percentage===null?'—':Number(a.percentage).toFixed(1)+'%'}</p></div><ChevronRight className="h-4 w-4 shrink-0 text-purple-700"/>
                    </button>)}
                    {unfinished.length>0&&<div className="bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600">{isEnglish?'Other attempts':'अन्य प्रयास'}</div>}
                    {unfinished.map(a=><div key={a.id} className="px-3 py-2"><p className="text-xs font-semibold text-slate-800">{testTitle(a.test_id)}</p><p className="mt-1 text-[11px] text-slate-500">{formatDate(a.submitted_at||a.started_at)} · {a.status==='submitted'?(isEnglish?'Awaiting score':'अंक लंबित'):isResumableAttempt(a)?(isEnglish?'In progress':'जारी'):(isEnglish?'Expired':'समय समाप्त')}</p></div>)}
                  </div>
                </section>
              </div>
            )}
            <button type="button" onClick={() => window.location.reload()} disabled={loading} className="mt-5 inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              <RefreshCw className="h-3.5 w-3.5" /> {isEnglish ? 'Refresh results' : 'परिणाम रिफ्रेश करें'}
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
