import React, { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { getMyTestAttempts, type TestAttempt, type PublishedTest } from '../services/testService';
import { requireSupabase } from '../lib/supabase';
import { GraduationCap, ShieldCheck, Clock, RefreshCw, Award } from 'lucide-react';
import { isResumableAttempt } from '../services/testAttemptStatus';
import { publicHref } from '../data/publicInfo';
import { StudentResultPdfDownload } from './StudentResultPdfDownload';
import { PrivateQrReport } from './PrivateQrReport';
import { FixedArtworkResultCard } from './FixedArtworkResultCard';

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
  const primaryKeys = profile?.learner_type==='competitive' ? [profile.target_exam,...(profile.additional_target_exams||[])].filter(Boolean).map(x=>'exam:'+String(x).trim().toLowerCase()) : (!profile?.learner_type||profile.learner_type==='school')&&profile?.class_level ? ['class:'+profile.class_level] : [];
  const groups = new Map<string,{label:string;rows:TestAttempt[]}>();
  for(const a of visibleAttempts){const cat=categoryFor(a.test_id);const existing=groups.get(cat.key);if(existing)existing.rows.push(a);else groups.set(cat.key,{label:cat.label,rows:[a]});}
  const orderedGroups=Array.from(groups.entries()).sort(([a],[b])=>Number(primaryKeys.includes(b))-Number(primaryKeys.includes(a)));
  const formatDate = (value: string | null) => value
    ? new Date(value).toLocaleString(isEnglish ? 'en-IN' : 'hi-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : (isEnglish ? 'Not submitted' : 'जमा नहीं हुआ');

  const qrToken=/^#report-([a-f0-9]{64})$/.exec(window.location.hash)?.[1];
  if(qrToken)return <PrivateQrReport token={qrToken}/>;
  return (
    <section id="results" className="py-14 bg-white border-b border-slate-200/80">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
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
          <div className="max-w-3xl mx-auto">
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
            {!loading && !error && profile?.user_id===user.id && !catalogueFailed && orderedGroups.map(([key,group])=> <section key={key} className="mb-5 space-y-2"><h3 className="text-sm font-bold text-purple-900">{primaryKeys.includes(key)?(isEnglish?'My category':'मेरी श्रेणी'):(isEnglish?'Other category':'अन्य श्रेणी')} · {group.label}</h3><FixedArtworkResultCard key={user.id+':'+key} studentId={user.id} profile={profile} email={user.email} phone={user.phone} attempts={group.rows} testTitle={testTitle} resultCategory={group.label}/></section>)}
            {loading ? (
              <p role="status" className="sr-only">{isEnglish ? 'Loading your results…' : 'आपके परिणाम लोड हो रहे हैं…'}</p>
            ) : error ? null : visibleAttempts.length === 0 ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 text-center">
                <Clock className="w-7 h-7 text-amber-700 mx-auto mb-2" />
                <p className="font-semibold text-slate-900">{isEnglish ? 'No test attempts yet' : 'अभी कोई टेस्ट प्रयास उपलब्ध नहीं है'}</p>
                <p className="mt-1 text-sm text-slate-600">{isEnglish ? 'Your submitted tests and scores will appear here.' : 'टेस्ट जमा करने के बाद आपका परिणाम यहाँ दिखाई देगा।'}</p>
              </div>
            ) : (
              <div className="space-y-3">
                <h3 className="pt-3 text-sm font-semibold text-slate-700">{isEnglish?'Attempt history':'परीक्षा प्रयास इतिहास'}</h3>
                {visibleAttempts.map((attempt) => {
                  const submitted = attempt.status === 'submitted';
                  const inProgress = isResumableAttempt(attempt);
                  return (
                    <article key={attempt.id} className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-bold text-slate-900">{testTitle(attempt.test_id)}</h3>
                          <p className="mt-1 text-xs text-slate-500">
                            {categoryFor(attempt.test_id).label} · {isEnglish ? 'Attempt' : 'प्रयास'} {attempt.attempt_number} · {formatDate(attempt.submitted_at || attempt.started_at)}
                          </p>
                        </div>
                        <span className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-bold ${submitted ? 'bg-emerald-50 text-emerald-800' : inProgress ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600'}`}>
                          {submitted ? (isEnglish ? 'Submitted' : 'जमा किया गया') : inProgress ? (isEnglish ? 'In progress' : 'जारी') : (isEnglish ? 'Expired' : 'समय समाप्त')}
                        </span>
                      </div>
                      {submitted ? (
                        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center">
                          <div><Award className="mx-auto mb-1 h-4 w-4 text-sky-800" /><strong className="block text-lg text-slate-900">{attempt.score ?? '—'}/{attempt.total_marks ?? '—'}</strong><span className="text-[11px] text-slate-500">{isEnglish ? 'Score' : 'अंक'}</span></div>
                          <div><strong className="block text-lg text-slate-900">{attempt.percentage===null?'—':Number(attempt.percentage).toFixed(1)+'%'}</strong><span className="text-[11px] text-slate-500">{isEnglish ? 'Percentage' : 'प्रतिशत'}</span></div>
                          <div><strong className="block text-lg text-slate-900">{attempt.correct_count ?? '—'}</strong><span className="text-[11px] text-slate-500">{isEnglish ? 'Correct' : 'सही उत्तर'}</span></div>
                        </div>
                      ) : (
                        <p className="mt-3 text-xs text-slate-600">
                          {inProgress
                            ? (isEnglish ? 'Return to the test page to continue this attempt.' : 'इस प्रयास को जारी रखने के लिए टेस्ट पेज पर जाएँ।')
                            : (isEnglish ? 'The allowed time for this attempt has ended.' : 'इस प्रयास का निर्धारित समय समाप्त हो गया है।')}
                        </p>
                      )}
                      <StudentResultPdfDownload attemptId={attempt.id} studentId={attempt.student_id} submitted={submitted}/>
                    </article>
                  );
                })}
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
