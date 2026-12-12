import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, RefreshCw, Search, ClipboardList, Users, Trophy, Clock3, FileDown, Printer } from 'lucide-react';
import { requireSupabase } from '../lib/supabase';
import type { TestAttempt } from '../services/testService';
import { AdminResultTemplatePanel } from './AdminResultTemplatePanel';
import { isResultTemplateEnabled } from '../services/resultTemplateService';
import { AdminResultCardPanel } from './AdminResultCardPanel';
import { isResultAdminPreparationEnabled } from '../services/resultCardBackend';
import { useAuth } from '../context/AuthContext';
import { escapeResultsCsvCell } from '../lib/resultsCsvSafety';
import { isResumableAttempt } from '../services/testAttemptStatus';

type TestInfo = { audience_type?: 'school'|'competitive'; target_exam?: string|null; id: string; title: { en?: string; hi?: string } | string; class_level: string; subject: string };
type StudentInfo = { learner_type?: string; target_exam?: string|null; user_id: string; student_name: string; roll_no: string; class_level: string; school_name: string };

export const AdminTestResults: React.FC<{ demoMode?: boolean }> = ({ demoMode = false }) => {
  const {user,isAdmin} = useAuth();
  const accountId= !demoMode && isAdmin ? user?.id ?? null : null;
  const [recordsOwner,setRecordsOwner]=useState<string|null>(null);
  const requestId=useRef(0);
  const [storedAttempts, setAttempts] = useState<TestAttempt[]>([]);
  const [storedTests, setTests] = useState<TestInfo[]>([]);
  const [storedStudents, setStudents] = useState<StudentInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshWarning,setRefreshWarning]=useState('');
  const [lastChecked,setLastChecked]=useState('');
  const [query, setQuery] = useState('');
  const [workspace,setWorkspace]=useState<'results'|'design'>(()=>{const v=new URLSearchParams(window.location.search).get('sub');return ["results","design"].includes(v||'')&&(v!=='design'||isResultTemplateEnabled())?v as 'results'|'design':'results';});
  const [status, setStatus] = useState('all');
  const [now,setNow] = useState(Date.now);
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),15000);return()=>window.clearInterval(timer);},[]);
  const displayStatus=(attempt:TestAttempt)=>attempt.status==='in_progress'&&!isResumableAttempt(attempt,now)?'expired':attempt.status;
  const statusLabel=(attempt:TestAttempt)=>{
    if(attempt.status==='submitted') return attempt.submitted_at && Date.parse(attempt.submitted_at)>=Date.parse(attempt.expires_at) ? 'स्वतः जमा' : 'पूर्ण';
    if(attempt.status==='expired') return 'समय समाप्त · परिणाम नहीं';
    return displayStatus(attempt)==='in_progress' ? 'जारी' : 'समय समाप्त · परिणाम लंबित';
  };
  const [testFilter, setTestFilter] = useState('all');
  const authorized=Boolean(accountId && recordsOwner===accountId);
  const attempts=useMemo(()=>authorized?storedAttempts:[],[authorized,storedAttempts]);
  const tests=useMemo(()=>authorized?storedTests:[],[authorized,storedTests]);
  const students=useMemo(()=>authorized?storedStudents:[],[authorized,storedStudents]);
  const [selectedCard,setSelectedCard] = useState<{attemptId:string;ownerId:string}|null>(null);
  const cardEnabled = isResultAdminPreparationEnabled() && authorized;
  useEffect(()=>{setSelectedCard(null);},[user?.id,demoMode]);

  const load = useCallback(async () => {
    const current=++requestId.current;
    if (!accountId) { setRecordsOwner(null); setAttempts([]); setTests([]); setStudents([]); setLoading(false); setError(''); return; }
    setLoading(true); setError('');setRefreshWarning('');
    setRecordsOwner(null); setSelectedCard(null);
    try {
      const client = requireSupabase();
      const attemptResult=await client.from('test_attempts').select('id,student_id,test_id,attempt_number,status,started_at,expires_at,submitted_at,score,total_marks,percentage,correct_count,attempted_count').order('started_at',{ascending:false}).limit(1000);
      if(attemptResult.error)throw attemptResult.error;
      const next=(attemptResult.data??[]) as TestAttempt[];
      const chunk=(ids:string[])=>Array.from({length:Math.ceil(ids.length/100)},(_,i)=>ids.slice(i*100,(i+1)*100));
      const testIds=[...new Set(next.map(a=>a.test_id))],studentIds=[...new Set(next.map(a=>a.student_id))];
      const [testResults,studentResults]=await Promise.all([
        Promise.all(chunk(testIds).map(ids=>client.from('tests').select('id,title,class_level,audience_type,target_exam,subject').in('id',ids))),
        Promise.all(chunk(studentIds).map(ids=>client.from('student_profiles').select('user_id,student_name,roll_no,class_level,school_name,learner_type,target_exam').in('user_id',ids)))
      ]);
      if(current!==requestId.current)return;
      for(const result of [...testResults,...studentResults])if(result.error)throw result.error;
      setAttempts(next);
      setTests(testResults.flatMap(x=>x.data??[]) as TestInfo[]);
      setStudents(studentResults.flatMap(x=>x.data??[]) as StudentInfo[]);
      setLastChecked(new Date().toLocaleTimeString('en-IN'));setRefreshWarning('');
      setRecordsOwner(accountId);
    } catch (cause) {
      if(current===requestId.current) setError('परिणाम लोड नहीं हो सके। कृपया फिर प्रयास करें।');
    } finally { if(current===requestId.current) setLoading(false); }
  }, [accountId]);

  useEffect(() => { void load(); return ()=>{requestId.current++;}; }, [load]);

  // Refresh attempt records without reloading student profiles or interrupting report preparation.
  useEffect(()=>{
    if(!authorized || !accountId || loading || error) return;
    let disposed=false, busy=false;
    const refresh=async()=>{
      if(disposed || busy || document.visibilityState==='hidden') return;
      busy=true;
      const current=requestId.current;
      try {
        const {data,error:attemptError}=await requireSupabase().from('test_attempts').select('id,student_id,test_id,attempt_number,status,started_at,expires_at,submitted_at,score,total_marks,percentage,correct_count,attempted_count').order('started_at',{ascending:false}).limit(1000);
        if(disposed||current!==requestId.current)return;
        if(attemptError)throw attemptError;
        const next=(data??[]) as TestAttempt[];
        const testIds=[...new Set(next.map(x=>x.test_id))].filter(id=>!storedTests.some(t=>t.id===id));
        const studentIds=[...new Set(next.map(x=>x.student_id))].filter(id=>!storedStudents.some(t=>t.user_id===id));
        const chunk=(ids:string[])=>Array.from({length:Math.ceil(ids.length/100)},(_,i)=>ids.slice(i*100,(i+1)*100));
        const db=requireSupabase();
        const [testResults,studentResults]=await Promise.all([
          Promise.all(chunk(testIds).map(ids=>db.from('tests').select('id,title,class_level,audience_type,target_exam,subject').in('id',ids))),
          Promise.all(chunk(studentIds).map(ids=>db.from('student_profiles').select('user_id,student_name,roll_no,class_level,school_name,learner_type,target_exam').in('user_id',ids)))
        ]);
        if(disposed||current!==requestId.current)return;
        for(const result of [...testResults,...studentResults])if(result.error)throw result.error;
        if(testIds.length)setTests(old=>[...old,...testResults.flatMap(x=>x.data??[]) as TestInfo[]]);
        if(studentIds.length)setStudents(old=>[...old,...studentResults.flatMap(x=>x.data??[]) as StudentInfo[]]);
        setAttempts(next);setLastChecked(new Date().toLocaleTimeString('en-IN'));setRefreshWarning('');
      } catch {if(!disposed)setRefreshWarning('Automatic refresh failed. Showing last confirmed records; use Refresh to retry.');}
      finally { busy=false; }
    };
    const timer=window.setInterval(()=>void refresh(),20000);
    const onFocus=()=>void refresh();
    window.addEventListener('focus',onFocus);
    document.addEventListener('visibilitychange',onFocus);
    return ()=>{disposed=true;window.clearInterval(timer);window.removeEventListener('focus',onFocus);document.removeEventListener('visibilitychange',onFocus);};
  },[authorized,accountId,loading,error,storedTests,storedStudents]);

  const testById = useMemo(() => new Map(tests.map(test => [test.id, test])), [tests]);
  const studentById = useMemo(() => new Map(students.map(student => [student.user_id, student])), [students]);
  const categoryOf = (t?:TestInfo) => !t?'—':t.audience_type==='competitive'?(t.target_exam||'Competitive'):'Class '+t.class_level;
  const [categoryFilter,setCategoryFilter]=useState('all');
  const categories=Array.from(new Set(tests.map(categoryOf))).sort();
  const filtered = useMemo(() => attempts.filter(attempt => {
    const test = testById.get(attempt.test_id);
    const student = studentById.get(attempt.student_id);
    const text = [student?.student_name, student?.roll_no, student?.school_name, student?.target_exam, test?.target_exam, test?.subject, test?.class_level, test?.title && typeof test.title === 'object' ? test.title.hi : test?.title, test?.title && typeof test.title === 'object' ? test.title.en : ''].filter(Boolean).join(' ').toLowerCase();
    return (categoryFilter==='all'||categoryOf(test)===categoryFilter) && (status === 'all' || displayStatus(attempt) === status) && (testFilter === 'all' || attempt.test_id === testFilter) && (!query.trim() || text.includes(query.trim().toLowerCase()));
  }), [attempts, testById, studentById, status, testFilter, query, now, categoryFilter]);

  // UI convenience only: production eligibility RPC rechecks the authoritative latest attempt.
  const latestReportAnchors=useMemo(()=>{
    const latest=new Map<string,TestAttempt>();
    for(const item of attempts){
      if(item.status!=='submitted'||!item.submitted_at||!Number.isFinite(Date.parse(item.submitted_at))||item.total_marks==null||item.total_marks<=0||item.score==null||item.score<0||item.score>item.total_marks||!testById.has(item.test_id))continue;
      const group=item.student_id+':'+categoryOf(testById.get(item.test_id)).trim().toLowerCase();
      const previous=latest.get(group);
      if(!previous||Date.parse(item.submitted_at)>Date.parse(previous.submitted_at!)||(Date.parse(item.submitted_at)===Date.parse(previous.submitted_at!)&&item.id<previous.id))latest.set(group,item);
    }
    return new Set([...latest.values()].map(item=>item.id));
  },[attempts,testById]);
  const completed = filtered.filter(item => item.status === 'submitted');
  const scored=completed.filter(x=>x.percentage!=null&&Number.isFinite(Number(x.percentage)));
  const average = scored.length ? Math.round(scored.reduce((sum,item)=>sum+Number(item.percentage),0)/scored.length)+'%' : '—';
  const titleOf = (test?: TestInfo) => !test ? 'टेस्ट उपलब्ध नहीं' : typeof test.title === 'string' ? test.title : test.title.hi || test.title.en || test.id;

  const exportCsv = () => {
    if(!authorized || loading || error) return;
    const rows = [
      ['Student Name','Roll Number','Test Category','School','Test','Subject','Attempt','Status','Score','Total Marks','Percentage','Started At','Submitted At'],
      ...filtered.map(item => {
        const student = studentById.get(item.student_id);
        const test = testById.get(item.test_id);
        return [student?.student_name,student?.roll_no,categoryOf(test),student?.school_name,titleOf(test),test?.subject,item.attempt_number,displayStatus(item),item.score,item.total_marks,item.percentage,item.started_at,item.submitted_at].map(escapeResultsCsvCell);
      })
    ];
    const csv = '\uFEFF' + rows.map(row => row.join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'krishan-sir-test-results.csv'; link.click();
    URL.revokeObjectURL(url);
  };

  const printReport = () => {
    if(!authorized || loading || error) return;
    const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char] || char));
    const body = filtered.map(item => {
      const student = studentById.get(item.student_id); const test = testById.get(item.test_id);
      return '<tr><td>'+escapeHtml(student?.student_name)+'</td><td>'+escapeHtml(student?.roll_no)+'</td><td>'+escapeHtml(categoryOf(test))+'</td><td>'+escapeHtml(titleOf(test))+'</td><td>'+escapeHtml(item.attempt_number)+'</td><td>'+escapeHtml(displayStatus(item))+'</td><td>'+escapeHtml(item.score)+' / '+escapeHtml(item.total_marks)+'</td><td>'+escapeHtml(item.percentage)+'%</td><td>'+escapeHtml(item.started_at ? new Date(item.started_at).toLocaleString('en-IN') : '')+'</td></tr>';
    }).join('');
    const popup = window.open('', '_blank', 'width=1100,height=800');
    if (!popup) { setError('Print window blocked. कृपया browser में pop-ups allow करें।'); return; }
    popup.opener = null;
    popup.document.write('<!doctype html><html><head><title>Krishan Sir - Test Results Report</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#172033}h1{font-size:22px}p{color:#475569;font-size:12px}table{width:100%;border-collapse:collapse;font-size:11px;margin-top:20px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#eef2ff}@media print{button{display:none}}</style></head><body><h1>Krishan Sir — Test Results Report</h1><p>Generated: '+escapeHtml(new Date().toLocaleString('en-IN'))+' · Records: '+filtered.length+'</p><table><thead><tr><th>Student</th><th>Roll</th><th>Test Category</th><th>Test</th><th>Attempt</th><th>Status</th><th>Score</th><th>%</th><th>Started</th></tr></thead><tbody>'+body+'</tbody></table><p>Use the browser print dialog and choose “Save as PDF”.</p><script>window.onload=()=>window.print()<\/script></body></html>');
    popup.document.close();
  };

  const selectedAttempt = cardEnabled && selectedCard?.ownerId===user?.id ? attempts.find(item=>item.id===selectedCard?.attemptId && item.status==='submitted') : undefined;
  const selectedStudent = selectedAttempt ? studentById.get(selectedAttempt.student_id) : undefined;
  const selectedTest = selectedAttempt ? testById.get(selectedAttempt.test_id) : undefined;

  if (demoMode) return <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">Demo mode में live विद्यार्थी परिणाम नहीं दिखाए जाते।</section>;

  if (!accountId) return <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">परिणाम देखने के लिए अधिकृत Admin Login आवश्यक है।</section>;

  return <section className="space-y-2">
    <nav aria-label="Results workspace" className="flex border-b border-blue-200 bg-white">{([{id:"results",label:"Results Management"},{id:"design",label:"Card Design Studio"}] as const).filter(x=>x.id==="results"||isResultTemplateEnabled()).map(x=><button key={x.id} type="button" aria-pressed={workspace===x.id} onClick={()=>{setWorkspace(x.id);if(x.id==="design")setSelectedCard(null);}} className={"border-b-2 px-4 py-2 text-xs font-bold "+(workspace===x.id?"border-blue-600 text-blue-800":"border-transparent text-slate-600 hover:bg-blue-50")}>{x.label}</button>)}</nav>
    {workspace==="design"&&isResultTemplateEnabled() ? <AdminResultTemplatePanel/> : <>
    <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-sky-700">Assessment · Admin only</p><h2 className="mt-1 text-2xl font-extrabold text-slate-900">Results & Reports</h2><p className="mt-1 text-sm text-slate-500">विद्यार्थियों के टेस्ट प्रयास, स्कोर और परिणामों की सुरक्षित रिपोर्ट।</p></div><div className="flex gap-2"><button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50"><RefreshCw className="h-4 w-4"/>{loading ? 'लोड…' : 'Refresh'}</button><button type="button" onClick={exportCsv} disabled={!authorized || loading || Boolean(error) || !filtered.length} className="inline-flex items-center gap-2 rounded-xl bg-[#082d65] px-3 py-2 text-xs font-bold text-white disabled:opacity-40"><Download className="h-4 w-4"/>Export CSV</button><button type="button" onClick={printReport} disabled={!authorized || loading || Boolean(error) || !filtered.length} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-40"><Printer className="h-4 w-4"/>Print / Save PDF</button></div></div>
    {refreshWarning&&<p role="status" className="border-l-2 border-amber-500 bg-amber-50 p-2 text-xs text-amber-900">{refreshWarning}</p>}{lastChecked&&authorized&&<p className="text-[10px] text-slate-600">Last confirmed refresh: {lastChecked}</p>}
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    <div className="admin-metrics grid grid-cols-2 divide-x divide-white/20 xl:grid-cols-4">
      {[{label:'कुल प्रयास',value:filtered.length,icon:ClipboardList},{label:'पूर्ण परिणाम',value:completed.length,icon:Trophy},{label:'जारी प्रयास',value:filtered.filter(x=>displayStatus(x)==='in_progress').length,icon:Clock3},{label:'औसत स्कोर',value:average,icon:Users}].map(card=>{const Icon=card.icon;return <div key={card.label} className="px-3 py-2"><div className="flex items-center justify-between"><span className="text-xs font-semibold text-blue-100">{card.label}</span><Icon className="h-4 w-4 text-blue-200"/></div><p className="mt-1 text-2xl font-extrabold text-white">{loading?'…':error||!authorized?'—':card.value}</p></div>;})}
    </div>
    <div className="grid gap-1 bg-blue-100/70 p-1.5 md:grid-cols-2 xl:grid-cols-[minmax(180px,1fr)_140px_170px_200px]">
      <label className="relative block"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="विद्यार्थी, रोल नंबर, स्कूल या टेस्ट खोजें" className="w-full rounded border border-blue-200 bg-white py-1.5 pl-9 pr-2 text-xs outline-none focus:border-sky-400"/></label>
      <select value={status} onChange={event=>setStatus(event.target.value)} className="min-w-0 rounded border border-blue-200 bg-white px-2 py-1.5 text-xs"><option value="all">सभी स्थितियाँ</option><option value="submitted">पूर्ण</option><option value="in_progress">जारी</option><option value="expired">समय समाप्त</option></select>
      <select aria-label="Test category" value={categoryFilter} onChange={event=>setCategoryFilter(event.target.value)} className="min-w-0 rounded border border-blue-200 bg-white px-2 py-1.5 text-xs"><option value="all">सभी श्रेणियाँ</option>{categories.map(category=><option key={category} value={category}>{category}</option>)}</select>
      <select value={testFilter} onChange={event=>setTestFilter(event.target.value)} className="min-w-0 rounded border border-blue-200 bg-white px-2 py-1.5 text-xs"><option value="all">सभी टेस्ट</option>{tests.map(test=><option key={test.id} value={test.id}>{titleOf(test)}</option>)}</select>
    </div>
    <div className="grid min-w-0 items-start gap-2 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
    <div className="min-w-0 overflow-hidden border border-blue-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 px-2 py-1.5"><div><h3 className="text-sm font-extrabold text-slate-900">Test Attempt Records</h3><p className="text-xs text-slate-500">अधिकतम नवीनतम 1,000 प्रयास · परिणाम स्वतः रिफ्रेश होते हैं · समय समाप्त होना रिजल्ट बनने की पुष्टि नहीं है</p></div><span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-800">{filtered.length} रिकॉर्ड</span></div>
      {loading ? <p className="p-8 text-center text-sm text-slate-500">परिणाम लोड हो रहे हैं…</p> : error ? <p className="p-3 text-xs text-rose-700">Records unavailable. Refresh to retry.</p> : filtered.length === 0 ? <div className="p-9 text-center"><ClipboardList className="mx-auto h-8 w-8 text-slate-300"/><p className="mt-3 text-sm font-bold text-slate-700">अभी कोई परिणाम रिकॉर्ड उपलब्ध नहीं है</p><p className="mt-1 text-xs text-slate-500">टेस्ट प्रयास जमा होने के बाद रिपोर्ट यहाँ दिखाई देगी।</p></div> :
      <div className="max-h-[65vh] overflow-auto"><table className="w-full min-w-[590px] text-left text-xs"><thead className="sticky top-0 z-10 bg-[#173e70] text-white"><tr>{['विद्यार्थी','टेस्ट','प्रयास','स्थिति','स्कोर','तिथि'].map(label=><th key={label} className="px-2 py-1.5 font-bold">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{filtered.map(item=>{const student=studentById.get(item.student_id);const test=testById.get(item.test_id);return <tr key={item.id} className="hover:bg-slate-50/70"><td className="px-2 py-1.5"><p className="font-bold text-slate-800">{student?.student_name || 'विद्यार्थी विवरण उपलब्ध नहीं'}</p><p className="mt-1 text-[10px] text-slate-500">{student?.learner_type==='competitive'?'परीक्षा: '+(student.target_exam||'—'):'रोल: '+(student?.roll_no||'—')+' · कक्षा '+(student?.class_level||'—')}</p></td><td className="px-2 py-1.5"><p className="font-semibold text-slate-800">{titleOf(test)}</p><p className="mt-1 text-[10px] text-slate-500">{categoryOf(test)} · {test?.subject || '—'}</p>{cardEnabled && user && item.status==='submitted' && student?.student_name?.trim() && test && latestReportAnchors.has(item.id) && <button type="button" onClick={()=>setSelectedCard({attemptId:item.id,ownerId:user.id})} className="mt-1 rounded border border-sky-200 px-2 py-0.5 font-semibold text-sky-900">View Report Card</button>}</td><td className="px-2 py-1.5">{item.attempt_number}</td><td className="px-2 py-1.5"><span className={'rounded-full px-2.5 py-1 text-[10px] font-bold '+(item.status==='submitted'?'bg-emerald-50 text-emerald-700':displayStatus(item)==='in_progress'?'bg-amber-50 text-amber-700':'bg-slate-100 text-slate-600')}>{statusLabel(item)}</span></td><td className="px-2 py-1.5 font-extrabold text-slate-800">{item.status==='submitted'?<>{item.score ?? '—'}/{item.total_marks ?? '—'}<span className="ml-1 text-[10px] font-medium text-slate-500">{item.percentage==null?'—':`(${item.percentage}%)`}</span></>:'—'}</td><td className="px-2 py-1.5 text-slate-600">{new Date(item.started_at).toLocaleString('hi-IN',{dateStyle:'medium',timeStyle:'short'})}</td></tr>;})}</tbody></table></div>}
    </div>
    <div className="min-w-0 border border-blue-200 bg-white">
    {selectedAttempt && selectedStudent && selectedTest && !loading && !error && <AdminResultCardPanel target={{attemptId:selectedAttempt.id,studentName:selectedStudent.student_name,rollNo:selectedStudent.roll_no||'',classLevel:categoryOf(selectedTest),testTitle:titleOf(selectedTest),submitted:true}} onClose={()=>setSelectedCard(null)}/>}
    {!(selectedAttempt && selectedStudent && selectedTest && !loading && !error) && <div className="p-4 text-sm text-slate-600"><h3 className="mb-2 border-b border-blue-100 pb-2 font-bold text-blue-900">Official Score Card</h3>Select an eligible result to view its report.</div>}
    </div></div>
    </>}
  </section>;
};
