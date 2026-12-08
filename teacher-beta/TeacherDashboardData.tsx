import React,{useCallback,useEffect,useState} from 'react';
import {teacherCall} from '../src/services/teacherManagement';
import {teacherDashboardSummary,type TeacherDashboardSummary} from '../src/lib/teacherDashboardModel';
import {TeacherPrivatePhotoV2} from '../src/components/TeacherPrivatePhotoV2';
import {teacherPhotoUiEnabled} from '../src/lib/teacherBetaFlags';
import {TeacherResumeScanSummary} from '../src/components/TeacherResumeScanSummary';

/** Own-profile dashboard projection. Browser read-only: no role claims,
 * storage writes, grants, publication or implicit permissions.
 * The server RPC must enforce auth.uid() matching the requested user ID.
 */
export function TeacherDashboardData({userId,siteLogo,view='all'}:{userId:string;siteLogo?:string|null;view?:'all'|'profile'|'id'}) {
  const [summary,setSummary]=useState<TeacherDashboardSummary|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [reload,setReload]=useState(0);
  const retry=useCallback(()=>setReload(i=>i+1),[]);
  useEffect(()=>{
    let current=true;
    setSummary(null);setError('');setLoading(true);
    void teacherCall<unknown>('teacher_v2_snapshot',{p_user_id:userId})
      .then(response=>{
        if(current)setSummary(teacherDashboardSummary(response,userId));
      })
      .catch(()=>{
        if(current)setError('Unable to verify your teacher profile. Please retry.');
      })
      .finally(()=>{if(current)setLoading(false);});
    return ()=>{current=false;};
  },[userId,reload]);
  return <section aria-label="Teacher verified profile details" className="rounded-2xl border border-white/80 bg-white/80 p-4 shadow-sm backdrop-blur-md sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="text-lg font-extrabold text-indigo-950">{view==='id'?'Digital Employee ID':view==='profile'?'My Verified Profile':'My Verified Profile & Teaching Assignments'}</h3>
      <button type="button" onClick={retry} disabled={loading}
        className="rounded-xl border border-indigo-100 bg-white/80 px-4 py-2 text-xs font-bold text-indigo-900 disabled:cursor-not-allowed disabled:opacity-60">Refresh Profile</button>
    </div>
    {loading&&<p role="status" className="mt-4 text-sm text-slate-600">Checking your teacher record…</p>}
    {!loading&&error&&<p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{error} No teacher assignments are being displayed.</p>}
    {!loading&&summary&&!error&&<div className="mt-4 space-y-4">
      {view!=='id'&&<div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/90 to-violet-50/70 p-3">
          <p className="text-xs font-bold text-slate-500">Registration / Verification Status</p>
          <p role="status" className="mt-1 text-sm font-bold text-slate-900">{summary.statusLabel}</p>
        </div>
        <div className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/90 to-violet-50/70 p-3">
          <p className="text-xs font-bold text-slate-500">Employee ID</p>
          <p className="mt-1 break-all text-sm font-bold text-slate-900">{summary.employeeId||'Not issued'}</p>
        </div>
      </div>}
      {view!=='profile'&&summary.employeeId&&summary.status==='approved'&&<section id="ksol-teacher-employee-card" aria-label="Digital Employee ID" className="relative overflow-hidden rounded-2xl border border-indigo-200 bg-gradient-to-br from-[#343d75] via-[#6366b5] to-[#4338ca] p-4 text-white shadow-md"><div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full border-[24px] border-white/10"/><div className="relative flex items-center justify-between gap-2">{siteLogo&&<img key={siteLogo} src={siteLogo} alt="KSOL logo" className="h-12 w-12 shrink-0 rounded-full bg-white object-contain p-1" onError={event=>{event.currentTarget.style.display="none";}}/>}<div className="min-w-0 flex-1"><p className="text-xs font-bold tracking-wide text-indigo-100">KRISHAN SIR ONLINE LEARNING</p><h4 className="mt-1 text-lg font-extrabold">Digital Employee ID</h4></div><span className="rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">Approved</span></div><div className="relative mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-white/25 bg-white/10 p-3">{teacherPhotoUiEnabled&&<TeacherPrivatePhotoV2 canUpload={false} compact/>}<div className="min-w-0 flex-1"><p className="text-xs text-indigo-100">Teaching faculty</p><p className="break-words text-lg font-bold">{summary.displayName||'Teacher'}</p><p className="mt-3 text-xs text-indigo-100">Employee number</p><p className="break-all font-mono text-base font-bold tracking-wide">{summary.employeeId}</p></div></div><p className="relative mt-3 text-xs text-indigo-100">Issued by KSOL · Access subject to current approved assignments</p><button type="button" className="relative mt-3 rounded-lg bg-white px-3 py-2 text-xs font-bold text-indigo-950 print:hidden" onClick={()=>window.print()}>Print / Save as PDF</button><style>{`@media print { body:has(#ksol-teacher-employee-card) * { visibility:hidden; } body:has(#ksol-teacher-employee-card) #ksol-teacher-employee-card, body:has(#ksol-teacher-employee-card) #ksol-teacher-employee-card * { visibility:visible; } body:has(#ksol-teacher-employee-card) #ksol-teacher-employee-card { position:absolute; left:0; top:0; width:100%; max-width:540px; print-color-adjust:exact; -webkit-print-color-adjust:exact; } }`}</style></section>}
      {view==='id'&&(!summary.employeeId||summary.status!=='approved')&&<p role="status">No active employee card is available.</p>}
      {view!=='id'&&<><section aria-label="My verified account details" className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-3">
        <h4 className="text-sm font-bold text-slate-900">My Registration Details</h4>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2">
          <div><dt className="text-xs font-semibold text-slate-500">Full name</dt><dd className="break-words text-sm text-slate-900">{summary.displayName||'Not provided'}</dd></div>
          <div><dt className="text-xs font-semibold text-slate-500">Contact email</dt><dd className="break-all text-sm text-slate-900">{summary.contactEmail||'Not provided'}</dd></div>
          <div><dt className="text-xs font-semibold text-slate-500">Phone</dt><dd className="text-sm text-slate-900">{summary.phone||'Not provided'}</dd></div>
          <div><dt className="text-xs font-semibold text-slate-500">Experience</dt><dd className="text-sm text-slate-900">{summary.experienceYears===null?'Not provided':summary.experienceYears+' years'}</dd></div>
        </dl>
      </section>
      <section aria-label="My qualifications" className="space-y-2">
        <h4 className="text-sm font-bold text-slate-900">Qualifications</h4>
        {summary.qualifications.length===0?<p className="text-sm text-slate-600">No qualifications saved.</p>:
          <ul className="space-y-2">{summary.qualifications.map((q,i)=><li key={i} className="rounded-xl border border-indigo-100 bg-white/80 p-3 text-sm text-slate-800">{q.title} · {q.institution} · {q.year}</li>)}</ul>}
      </section>
      <section aria-label="My resume records" className="space-y-2">
        <h4 className="text-sm font-bold text-slate-900">Resume Records</h4>
        {summary.resumeRecords.length===0?<p className="text-sm text-slate-600">No resume on record.</p>:
          <ul className="space-y-2">{summary.resumeRecords.map(r=><li key={r.id} className="rounded-xl border border-slate-200 p-3 text-sm text-slate-800"><span className="break-all">{r.filename}</span><span className="ml-2 text-xs text-slate-600">Verification: {r.status}</span></li>)}</ul>}
        {summary.resumeRecords.length>0&&<TeacherResumeScanSummary teacherUserId={userId}/>}
        <p className="text-xs text-slate-500">Document details are read-only. Private files cannot be opened or uploaded from this dashboard.</p>
      </section>
      </>}
      {view==='all'&&<div>
        <h4 className="text-sm font-bold text-slate-900">Approved Class / Subject Assignments</h4>
        {summary.approvedScopes.length===0?
          <p role="status" className="mt-2 text-sm text-slate-600">No active approved assignments.</p>:
          <ul aria-label="Approved teacher work assignments" className="mt-3 grid gap-3 sm:grid-cols-2">{summary.approvedScopes.map(scope=>
            <li key={scope.id} className="rounded-xl border border-indigo-100 bg-gradient-to-br from-white to-indigo-50 px-3 py-3">
              <p className="text-sm font-bold text-indigo-950">{scope.label}</p>
              <p className="mt-1 text-xs font-semibold text-indigo-700">Approved work: {scope.workLabel}</p>
            </li>)}
          </ul>
        }
        <p className="mt-2 text-xs text-slate-500">Requested classes are not permissions. Only server-confirmed, active assignments for an approved teacher appear here. Study and Result editing remain gated by separate permissions.</p>
      </div>}
    </div>}
  </section>;
}
