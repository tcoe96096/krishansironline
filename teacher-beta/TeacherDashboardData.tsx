import React,{useCallback,useEffect,useState} from 'react';
import {teacherCall} from '../src/services/teacherManagement';
import {teacherDashboardSummary,type TeacherDashboardSummary} from '../src/lib/teacherDashboardModel';
import {TeacherPrivatePhotoV2} from '../src/components/TeacherPrivatePhotoV2';
import {teacherPhotoUiEnabled} from '../src/lib/teacherBetaFlags';
import {TeacherResumeScanSummary} from '../src/components/TeacherResumeScanSummary';

/** Print a body-level copy, outside the clipped ERP layout. No public links or extra data fetch. */
function printEmployeeCard(){
 const card=document.getElementById('ksol-teacher-employee-card');
 if(!card)return;
 document.getElementById('ksol-employee-print-sheet')?.remove();
 document.getElementById('ksol-employee-print-style')?.remove();
 const sheet=document.createElement('div');sheet.id='ksol-employee-print-sheet';
 const copy=card.cloneNode(true) as HTMLElement;copy.removeAttribute('id');
 copy.querySelectorAll('button,style,[data-no-print]').forEach(node=>node.remove());
 sheet.appendChild(copy);
 const style=document.createElement('style');style.id='ksol-employee-print-style';
 style.textContent=`
 #ksol-employee-print-sheet{display:none}
 @media print{
 @page{size:A4 portrait;margin:12mm}
 html:has(#ksol-employee-print-sheet),body:has(> #ksol-employee-print-sheet){height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important;position:static!important;margin:0!important;padding:0!important;background:white!important;transform:none!important}
 body:has(> #ksol-employee-print-sheet)>:not(#ksol-employee-print-sheet){display:none!important}
 #ksol-employee-print-sheet{display:block!important;position:static!important;width:100%!important;height:auto!important;overflow:visible!important;padding:0!important;margin:0!important;visibility:visible!important}
 #ksol-employee-print-sheet>section{box-sizing:border-box!important;position:relative!important;width:105mm!important;max-width:100%!important;min-height:0!important;height:auto!important;max-height:none!important;margin:0 auto!important;overflow:visible!important;break-inside:avoid!important;page-break-inside:avoid!important;box-shadow:none!important;border-radius:4mm!important;background:#382064!important;color:white!important;print-color-adjust:exact!important;-webkit-print-color-adjust:exact!important}
 #ksol-employee-print-sheet>section *{visibility:visible!important;print-color-adjust:exact!important;-webkit-print-color-adjust:exact!important}
 #ksol-employee-print-sheet [data-card-decoration]{display:none!important}
 }
 `;
 document.head.appendChild(style);document.body.appendChild(sheet);
 const clean=()=>{sheet.remove();style.remove();window.removeEventListener('afterprint',clean);};
 window.addEventListener('afterprint',clean,{once:true});
 try{window.print();}catch(err){clean();throw err;}
}

/** Own-profile dashboard projection. Browser read-only: no role claims,
 * storage writes, grants, publication or implicit permissions.
 * The server RPC must enforce auth.uid() matching the requested user ID.
 */
export function TeacherDashboardData({userId,siteLogo,view='all'}:{userId:string;siteLogo?:string|null;view?:'all'|'profile'|'id'}) {
  const [summary,setSummary]=useState<TeacherDashboardSummary|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [printError,setPrintError]=useState('');
  const [reload,setReload]=useState(0);
  const retry=useCallback(()=>setReload(i=>i+1),[]);
  useEffect(()=>()=>{document.getElementById('ksol-employee-print-sheet')?.remove();document.getElementById('ksol-employee-print-style')?.remove();},[userId,view]);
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
      {view!=='id'&&<><div className="flex flex-wrap items-center gap-4 rounded-2xl bg-gradient-to-br from-[#29154d] to-[#57318e] p-4 text-white sm:p-5">{teacherPhotoUiEnabled&&<TeacherPrivatePhotoV2 canUpload={false} compact/>}<div className="min-w-0 flex-1"><p className="text-xs font-semibold uppercase tracking-wider text-violet-200">KSOL Faculty · My Profile</p><h4 className="mt-1 break-words text-xl font-extrabold sm:text-2xl">{summary.displayName||'Teacher'}</h4><p className="mt-1 text-sm text-violet-100">{summary.statusLabel}</p>{summary.employeeId&&<p className="mt-2 break-all font-mono text-xs text-violet-200">{summary.employeeId}</p>}</div>{summary.status==='approved'&&<span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">Approved faculty</span>}</div><div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/90 to-violet-50/70 p-3">
          <p className="text-xs font-bold text-slate-500">Registration / Verification Status</p>
          <p role="status" className="mt-1 text-sm font-bold text-slate-900">{summary.statusLabel}</p>
        </div>
        <div className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/90 to-violet-50/70 p-3">
          <p className="text-xs font-bold text-slate-500">Employee ID</p>
          <p className="mt-1 break-all text-sm font-bold text-slate-900">{summary.employeeId||'Not issued'}</p>
        </div>
      </div></>}
      {view!=='profile'&&summary.employeeId&&summary.status==='approved'&&<section id="ksol-teacher-employee-card" aria-label="Digital Employee ID" className="relative mx-auto w-full max-w-[440px] overflow-hidden rounded-2xl border border-violet-200 bg-gradient-to-br from-[#29154d] via-[#57318e] to-[#4338ca] p-4 text-white shadow-md"><div data-card-decoration aria-hidden="true" className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full border-[24px] border-white/10"/><div className="relative flex items-center justify-between gap-2">{siteLogo&&<img key={siteLogo} src={siteLogo} alt="KSOL logo" className="h-12 w-12 shrink-0 rounded-full bg-white object-contain p-1" onError={event=>{event.currentTarget.style.display="none";}}/>}<div className="min-w-0 flex-1"><p className="text-xs font-bold tracking-wide text-indigo-100">KRISHAN SIR ONLINE LEARNING</p><h4 className="mt-1 text-lg font-extrabold">Digital Employee ID</h4></div><span className="rounded-full bg-white/20 px-3 py-1 text-xs font-semibold">Approved</span></div><div className="relative mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-white/25 bg-white/10 p-3">{teacherPhotoUiEnabled&&<TeacherPrivatePhotoV2 canUpload={false} compact/>}<div className="min-w-0 flex-1"><p className="text-xs text-indigo-100">Teaching faculty</p><p className="break-words text-lg font-bold">{summary.displayName||'Teacher'}</p><p className="mt-3 text-xs text-indigo-100">Employee number</p><p className="break-all font-mono text-base font-bold tracking-wide">{summary.employeeId}</p></div></div><p className="relative mt-3 text-xs text-indigo-100">Issued by KSOL · Access subject to current approved assignments</p><div data-no-print className="relative mt-4 flex flex-wrap items-center gap-2"><button type="button" className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-indigo-950" onClick={()=>{setPrintError('');try{printEmployeeCard();}catch{setPrintError('Print could not be opened. Please try again.');}}}>Print / Save as PDF</button></div>{printError&&<p data-no-print role="alert" className="mt-2 text-xs text-white">{printError}</p>}</section>}
      {view==='id'&&(!summary.employeeId||summary.status!=='approved')&&<p role="status">No active employee card is available.</p>}
      {view!=='id'&&<><section aria-label="My verified account details" className="rounded-2xl border border-violet-100 bg-white p-4 shadow-sm">
        <h4 className="border-b border-violet-100 pb-2 text-base font-bold text-violet-950">Personal &amp; Contact Details</h4>
        <dl className="mt-3 grid gap-4 sm:grid-cols-2">
          <div><dt className="text-xs font-semibold text-slate-500">Full name</dt><dd className="break-words text-sm text-slate-900">{summary.displayName||'Not provided'}</dd></div>
          <div><dt className="text-xs font-semibold text-slate-500">Contact email</dt><dd className="break-all text-sm text-slate-900">{summary.contactEmail||'Not provided'}</dd></div>
          <div><dt className="text-xs font-semibold text-slate-500">Phone</dt><dd className="text-sm text-slate-900">{summary.phone||'Not provided'}</dd></div>
          <div><dt className="text-xs font-semibold text-slate-500">Experience</dt><dd className="text-sm text-slate-900">{summary.experienceYears===null?'Not provided':summary.experienceYears+' years'}</dd></div>
        </dl>
      </section>
      <section aria-label="My qualifications" className="space-y-3 rounded-2xl border border-violet-100 bg-white p-4 shadow-sm">
        <h4 className="text-sm font-bold text-slate-900">Qualifications</h4>
        {summary.qualifications.length===0?<p className="text-sm text-slate-600">No qualifications saved.</p>:
          <ul className="grid gap-2 sm:grid-cols-2">{summary.qualifications.map((q,i)=><li key={i} className="rounded-xl border border-violet-100 bg-violet-50/60 p-3"><p className="break-words text-sm font-bold text-violet-950">{q.title}</p><p className="mt-1 break-words text-xs text-slate-600">{q.institution}</p><p className="mt-1 text-xs font-semibold text-violet-700">{q.year}</p></li>)}</ul>}
      </section>
      <section aria-label="My resume records" className="space-y-3 rounded-2xl border border-violet-100 bg-white p-4 shadow-sm">
        <h4 className="text-sm font-bold text-slate-900">Resume Records</h4>
        {summary.resumeRecords.length===0?<p className="text-sm text-slate-600">No resume on record.</p>:
          <ul className="space-y-2">{summary.resumeRecords.map(r=><li key={r.id} className="rounded-xl border border-slate-200 p-3 text-sm text-slate-800"><span className="break-all">{r.filename}</span><span className={"ml-2 inline-block rounded-full px-2 py-1 text-xs font-semibold "+(r.status==="verified"?"bg-emerald-50 text-emerald-800":r.status==="rejected"?"bg-rose-50 text-rose-800":"bg-amber-50 text-amber-800")}>Verification: {r.status}</span></li>)}</ul>}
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
