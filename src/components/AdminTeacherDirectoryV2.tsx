import {teacherBetaEnabled,teacherPhotoUiEnabled,teacherAdvancedEnabled,teacherAnalyticsEnabled} from '../lib/teacherBetaFlags';
import {TeacherReviewPrivatePhoto} from './TeacherReviewPrivatePhoto';
import React,{useEffect,useRef,useState} from 'react';
import {AdminTeacherAssessmentReviewWorkspace} from './TeacherAssessmentReviewWorkspace';
import {AdminTeacherMaterialReviewWorkspace} from './TeacherMaterialReviewWorkspace';
import {useAuth} from '../context/AuthContext';
import {teacherCall,type TeacherSnapshot} from '../services/teacherManagement';
import {TeacherScopeEditor} from './TeacherManagementV2';
import {TEACHER_CLASSES,TEACHER_SUBJECTS,normalizeTeacherAssignments,type TeacherAssignmentInput} from '../lib/teacherManagementValidation';
import {isTeacherSnapshot} from '../lib/teacherSnapshotValidation';
import {isTeacherQueueSummary,type TeacherQueueSummary} from '../lib/teacherQueueSummary';
import {TeacherResumeScanSummary} from './TeacherResumeScanSummary';

export function AdminTeacherDirectoryV2({demoMode=false}:{demoMode?:boolean}){
 const {user}=useAuth();
 const selectedRef=useRef<string|null>(null);
 const decisionInFlight=useRef(false);
 const [statusFilter,setStatusFilter]=useState<'pending'|'draft'|'approved'|'rejected'|'suspended'|'all'>('pending');
 const [rows,setRows]=useState<TeacherSnapshot[]>([]),[ready,setReady]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false),[page,setPage]=useState(0),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[reload,setReload]=useState(0);
 const [capabilities,setCapabilities]=useState<{registration:boolean;advanced:boolean;materials:boolean;analytics:boolean}|null>(null);
 const [queueSummary,setQueueSummary]=useState<TeacherQueueSummary|null>(null),[queueError,setQueueError]=useState(false);
 const [selected,setSelected]=useState<string|null>(null),[reason,setReason]=useState(''),[verificationRef,setVerificationRef]=useState(''),[verifiedRevision,setVerifiedRevision]=useState<number|null>(null),[scopes,setScopes]=useState<TeacherAssignmentInput[]>([]),[audit,setAudit]=useState<{id:string;action:string;reason:string;created_at:string}[]>([]);
 useEffect(()=>{let current=true;setReady(false);setCapabilities(null);setRows([]);setQueueSummary(null);setQueueError(false);setSelected(null);selectedRef.current=null;setReason('');setVerificationRef('');setVerifiedRevision(null);setScopes([]);setAudit([]);setError('');
 if(teacherBetaEnabled&&!demoMode&&user)void(async()=>{try{if(await teacherCall<boolean>('is_super_admin')!==true){if(current)setError('Super Admin authorization required.');return;}const [data,summary,caps]=await Promise.all([teacherCall<unknown>('teacher_v2_directory_filtered',{p_offset:page*25,p_search:query,p_status:statusFilter}),teacherCall<unknown>('teacher_v2_queue_summary').catch(()=>null),teacherCall<unknown>('teacher_v2_beta_capabilities').catch(()=>null)]);if(current){if(!Array.isArray(data)||!data.every(isTeacherSnapshot)){setError('Teacher directory returned an invalid response.');return;}setRows(data);if(caps&&typeof caps==='object'&&['registration','advanced','materials','analytics'].every(k=>typeof (caps as Record<string,unknown>)[k]==='boolean'))setCapabilities(caps as {registration:boolean;advanced:boolean;materials:boolean;analytics:boolean});setQueueSummary(isTeacherQueueSummary(summary)?summary:null);setQueueError(!isTeacherQueueSummary(summary));setReady(true);}}catch{if(current)setError('Teacher v2 directory awaits approved activation or access was denied.');}})();return()=>{current=false;};},[user?.id,demoMode,page,query,reload,statusFilter]);
 const act=async(fn:()=>Promise<unknown>)=>{if(decisionInFlight.current||reason.trim().length<12||reason.trim().length>1000)return;if(!window.confirm('Apply this audited teacher access decision?'))return;decisionInFlight.current=true;setBusy(true);setError('');try{await fn();setReload(n=>n+1);}catch(e){setError(e instanceof Error?e.message:'Decision failed.');}finally{decisionInFlight.current=false;setBusy(false);}};
 const recordVerification=async(teacherId:string,profileRevision:number)=>{
  const reference=verificationRef.trim(),note=reason.trim();
  if(decisionInFlight.current||selectedRef.current!==teacherId||verifiedRevision!==null
    ||reference.length<12||reference.length>240||note.length<12||note.length>1000)return;
  if(!window.confirm('Confirm you inspected independent evidence for this exact teacher application revision. Do not enter identity numbers.'))return;
  decisionInFlight.current=true;setBusy(true);setError('');
  try{
    const recordId=await teacherCall<unknown>('teacher_v2_record_identity_verification',{
      p_teacher_user_id:teacherId,p_profile_revision:profileRevision,
      p_evidence_reference:reference,p_reason:note
    });
    if(typeof recordId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(recordId))
      throw new Error('Server verification record was not confirmed.');
    if(selectedRef.current===teacherId)setVerifiedRevision(profileRevision);
  }catch(e){if(selectedRef.current===teacherId)setError(e instanceof Error?e.message:'Verification denied.');}
  finally{decisionInFlight.current=false;setBusy(false);}
 };
 const allowAdvanced=teacherAdvancedEnabled&&capabilities?.registration===true&&capabilities.advanced===true;
 const allowAnalytics=teacherAnalyticsEnabled&&capabilities?.registration===true&&capabilities.analytics===true;
 const [quickClasses,setQuickClasses]=useState<string[]>([]);
 const [quickSubject,setQuickSubject]=useState('Social Science');
 const [quickWork,setQuickWork]=useState<string[]>([]);
 const workOptions=[{key:'materials.draft',label:'Create Study Material',enabled:capabilities?.materials===true},{key:'materials.review',label:'Review Study Material',enabled:allowAdvanced&&capabilities?.materials===true},{key:'assessment.draft',label:'Create Online Tests',enabled:allowAdvanced},{key:'result.review',label:'Review Results',enabled:allowAnalytics}];
 const addQuickScopes=(items:TeacherAssignmentInput[])=>{try{setScopes(normalizeTeacherAssignments([...scopes,...items]));setError('');}catch(e){setError(e instanceof Error?e.message:'Invalid permissions');}};
 const quickPicker=(p:TeacherSnapshot)=><section className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3" aria-label="Quick task and permission selection">
 <h4 className="font-bold text-indigo-950">Quick Task & Permissions</h4>
 <p className="text-xs text-slate-600">Select classes, subject and tasks. Selection alone does not grant access.</p>
 {p.requested_scopes.length>0&&<div className="flex flex-wrap gap-2">{p.requested_scopes.filter(s=>workOptions.some(w=>w.key===s.workType&&w.enabled)).map((s,i)=><button type="button" key={i} disabled={busy} className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-indigo-900" onClick={()=>addQuickScopes([s])}>+ Class {s.classLevel} · {s.subject} · {workOptions.find(w=>w.key===s.workType)?.label}</button>)}</div>}
 <div className="flex flex-wrap gap-2">{TEACHER_CLASSES.map(level=><button key={level} type="button" disabled={busy} aria-pressed={quickClasses.includes(level)} className={'rounded-lg border px-3 py-2 text-sm font-bold '+(quickClasses.includes(level)?'bg-indigo-700 text-white':'border-indigo-200 bg-white text-indigo-900')} onClick={()=>setQuickClasses(v=>v.includes(level)?v.filter(x=>x!==level):[...v,level])}>{level}</button>)}</div>
 <label className="block text-sm font-semibold">Subject<select disabled={busy} className="mt-1 block w-full rounded-lg border border-indigo-200 bg-white p-2" value={quickSubject} onChange={e=>setQuickSubject(e.target.value)}>{TEACHER_SUBJECTS.map(s=><option key={s}>{s}</option>)}</select></label>
 <div className="grid gap-2 sm:grid-cols-2">{workOptions.map(w=><button type="button" key={w.key} disabled={busy||!w.enabled} data-testid={"teacher-task-toggle-"+w.key} role="switch" aria-checked={quickWork.includes(w.key)&&w.enabled} className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-white px-3 py-2 text-left text-sm font-semibold text-indigo-950 disabled:cursor-not-allowed disabled:opacity-40" onClick={()=>setQuickWork(v=>v.includes(w.key)?v.filter(x=>x!==w.key):[...v,w.key])}><span>{w.label}{!w.enabled&&<span className="block text-xs font-normal text-slate-500">Unavailable</span>}</span><span aria-hidden="true" className={'relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 motion-reduce:transition-none '+(quickWork.includes(w.key)&&w.enabled?'bg-indigo-600':'bg-slate-300')}><span className={'absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 motion-reduce:transition-none '+(quickWork.includes(w.key)&&w.enabled?'translate-x-5':'translate-x-0')}/></span></button>)}</div>
 <button type="button" disabled={busy||!quickClasses.length||!quickWork.some(k=>workOptions.some(w=>w.key===k&&w.enabled))} className="rounded-lg bg-indigo-700 px-4 py-2 font-semibold text-white disabled:opacity-50" onClick={()=>addQuickScopes(quickClasses.flatMap(classLevel=>quickWork.filter(k=>workOptions.some(w=>w.key===k&&w.enabled)).map(workType=>({classLevel,subject:quickSubject,workType}))))} data-testid="teacher-permissions-select">Add selected permissions</button>
 </section>;
 if(!teacherBetaEnabled||!user||demoMode)return null;
 return <section className="my-2 min-w-0 space-y-4 rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/60 via-white to-violet-50/40 p-3 shadow-sm sm:p-4" aria-label="Teacher Directory v2"><header className="rounded-xl bg-gradient-to-r from-indigo-950 to-indigo-700 p-4 text-white"><p className="text-xs font-semibold uppercase tracking-widest text-indigo-200">Super Admin workspace</p><h2 className="mt-1 text-2xl font-bold text-white">Teacher Applications & Directory</h2><p className="mt-1 text-sm text-indigo-100">Review applications, verify identities, and assign approved teaching scopes.</p></header>
 {!ready?<p>{error||'Checking server authorization…'}</p>:<>
 <p className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-950"><strong>Approval workflow:</strong> Open a submitted application, review the profile and photo, record independent identity verification, select authorized class / subject assignments, and approve. Employee ID is issued by the server.</p>
 <section aria-label="Server teacher capability status" className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm"><h3 className="font-bold">Teacher module availability</h3>{!capabilities?<p role="status">Server availability could not be verified. Advanced grants are unavailable.</p>:<ul className="mt-2 grid gap-1 sm:grid-cols-2"><li>Registration: {capabilities.registration?'Enabled':'Disabled'}</li><li>Advanced grants: {allowAdvanced?'Enabled':'Disabled'}</li><li>Study material authoring (server): {capabilities.materials?'Enabled':'Disabled'}</li><li>Result review grants: {allowAnalytics?'Enabled':'Disabled'}</li></ul>}<p className="mt-2 text-xs text-slate-600">Module availability is not individual permission. Exact class, subject and work grants remain required.</p></section>
 {queueSummary&&<section aria-label="Teacher application queue summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-xs font-semibold text-amber-900">Submitted · Awaiting Review</p><p className="mt-2 text-3xl font-extrabold text-amber-950" aria-label="Pending teacher applications">{queueSummary.pending}</p></div>
  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="text-xs font-semibold text-emerald-900">Approved Teachers</p><p className="mt-2 text-3xl font-extrabold text-emerald-950">{queueSummary.approved}</p></div>
  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-semibold text-slate-700">Registration Drafts · Not Submitted</p><p className="mt-2 text-3xl font-extrabold text-slate-900">{queueSummary.drafts}</p></div>
  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-semibold text-slate-700">Rejected / Suspended</p><p className="mt-2 text-3xl font-extrabold text-slate-900">{queueSummary.rejected+queueSummary.suspended}</p></div>
  <p className="sm:col-span-2 xl:col-span-4 text-xs text-slate-500">Total teacher records: {queueSummary.total}. Counts cover all records, not only the current page. Drafts are not submitted applications.</p>
 </section>}
 {queueError&&<p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">Live queue totals are temporarily unavailable. The teacher directory and review controls remain accessible.</p>}
 <form className="flex flex-wrap items-end gap-3 rounded-xl border border-indigo-100 bg-white p-3 shadow-sm" onSubmit={e=>{e.preventDefault();if(decisionInFlight.current)return;setQuery(search.trim());setPage(0);setReload(count=>count+1);}}>
  <label className="min-w-0 w-full sm:w-44 text-sm font-medium">Application status
   <select aria-label="Filter teacher application status" value={statusFilter} disabled={busy} onChange={e=>{setPage(0);setStatusFilter(e.target.value as typeof statusFilter);}} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-3">
    <option value="pending">Pending Review</option>
    <option value="draft">Unsubmitted Drafts</option>
    <option value="approved">Approved</option>
    <option value="rejected">Rejected</option>
    <option value="suspended">Suspended</option>
    <option value="all">All Teachers</option>
   </select>
  </label>
  <label className="min-w-0 flex-1 basis-48 text-sm font-medium">Search name or Employee ID<input maxLength={160} value={search} onChange={e=>setSearch(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 p-3"/></label><button disabled={busy} className="rounded-xl bg-sky-900 px-4 py-3 font-semibold text-white">Search</button><button type="button" className="rounded-xl border px-4 py-3" disabled={busy} onClick={()=>setReload(n=>n+1)}>Refresh</button></form><p className="text-sm text-slate-600" role="status">Showing {rows.length} {statusFilter==='all'?'teacher':'filtered teacher'} records on page {page+1}. Only submitted applications are listed under Pending Review.</p>
 {rows.map(p=><article key={p.user_id} className="min-w-0 space-y-3 rounded-2xl border border-indigo-100 bg-white p-3 shadow-sm sm:p-4"><div className="rounded-xl border border-indigo-100 bg-gradient-to-r from-indigo-50 to-violet-50 p-3"><h3 className="text-xl font-bold text-indigo-950">{p.display_name} <span className="ml-2 inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold uppercase text-sky-900">{p.status}</span></h3><p className="mt-2 break-words text-sm text-slate-700">{p.employee_id||'Employee ID not issued'} · {p.contact_email} · {p.phone}</p><details className="mt-2 text-xs text-slate-500"><summary className="cursor-pointer">Account details · Revision {p.revision}</summary><p className="break-all">{p.user_id}</p></details></div><p>{p.application_reason}</p>{p.decision_reason&&<p>Last review note: {p.decision_reason}</p>}
 <div className="flex flex-wrap gap-2">{p.requested_scopes.map((scope,i)=><span className="rounded-lg bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-900" key={`requested-${i}`}>Requested: Class {scope.classLevel} · {scope.subject} · {scope.workType}</span>)}</div>
 {p.qualifications.map((q,i)=><p key={i}>{q.title} · {q.institution} · {q.year}</p>)}
 <section aria-label={`Resume records for ${p.display_name}`} className="rounded-xl border border-slate-200 bg-white p-3">
  <h4 className="text-sm font-semibold text-slate-800">Submitted Resume Records</h4>
  {p.resumes.length===0?<p className="mt-1 text-sm text-slate-500">No resume on record.</p>:
   <ul className="mt-2 space-y-1">{p.resumes.map(doc=><li key={doc.id} className="break-all text-sm text-slate-700">{doc.original_filename} · <span className="text-xs text-slate-500">Verification: {doc.verification_status}</span></li>)}</ul>}
  {p.resumes.length>0&&<TeacherResumeScanSummary teacherUserId={p.user_id}/>}
  <p className="mt-2 text-xs text-slate-500">Metadata only. Private files are not opened or downloaded by the directory.</p>
 </section>
 <button disabled={busy} className="rounded-xl bg-sky-900 px-4 py-2 font-semibold text-white" onClick={()=>{if(decisionInFlight.current)return;setSelected(p.user_id);selectedRef.current=p.user_id;setReason('');setVerificationRef('');setVerifiedRevision(null);setQuickClasses([]);setQuickWork([]);setQuickSubject('Social Science');setScopes([]); /* Never pre-authorize applicant-requested scopes; reviewer selects each grant. */setAudit([]);
 if(p.status==='pending'&&p.submitted_at)void teacherCall<unknown>('teacher_v2_verification_status',{
   p_teacher_user_id:p.user_id,p_profile_revision:p.revision
 }).then(recorded=>{if(selectedRef.current===p.user_id&&recorded===true)setVerifiedRevision(p.revision);})
 .catch(()=>{if(selectedRef.current===p.user_id)setError('Verification status unavailable. Confirm backend activation before reviewing.');});}} data-testid="teacher-review">{p.status==='pending'&&p.submitted_at?'Review & Approve Teacher':'Review profile and access'}</button>
 {selected===p.user_id&&<div className="space-y-3"><div className="grid min-w-0 gap-3 lg:grid-cols-2"><div className="min-w-0">{teacherPhotoUiEnabled&&<TeacherReviewPrivatePhoto teacherUserId={p.user_id}/>}</div><section className="min-w-0 rounded-xl border border-indigo-100 bg-white p-3"><h4 className="mb-2 font-bold text-indigo-950">Decision & Notes</h4><label className="block text-sm font-semibold">Decision reason (shown to teacher)<textarea maxLength={1000} rows={3} className="mt-1 block w-full rounded-lg border border-indigo-200 p-2" value={reason} onChange={e=>setReason(e.target.value)}/></label></section></div>
 {p.status==='pending'&&p.submitted_at&&<>
 <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
  <label className="block text-sm font-medium">Opaque verification case reference (no ID numbers)
   <input className="mt-1 block w-full rounded border p-2" autoComplete="off" maxLength={240} disabled={busy||verifiedRevision===p.revision} value={verificationRef} onChange={e=>setVerificationRef(e.target.value)} placeholder="Internal case reference, not identity data"/>
  </label>
  <button type="button" disabled={busy||verifiedRevision===p.revision||verificationRef.trim().length<12||reason.trim().length<12} onClick={()=>void recordVerification(p.user_id,p.revision)} className="rounded-xl bg-indigo-700 px-4 py-2 font-semibold text-white disabled:opacity-50" data-testid="teacher-verify-identity">Record independent verification</button>
  {verifiedRevision===p.revision?<p role="status" className="text-sm text-emerald-800">Server verification recorded for revision {p.revision}. Approval is a separate decision.</p>:
  <p className="text-xs text-slate-600">Inspect evidence independently first. A checked box is not proof; the server must record a revision-bound verification before approval.</p>}
 </div>
 {quickPicker(p)}<div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-3"><h4 className="mb-2 font-bold text-indigo-950">Permission Matrix · {scopes.length} selected</h4><TeacherScopeEditor value={scopes} onChange={setScopes} allowAnalytics={allowAnalytics} allowAdvanced={allowAdvanced} compact/></div>
 <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">No class or subject is approved by default. {verifiedRevision!==p.revision?"Identity verification required. ":"Identity verified. "}{reason.trim().length<12?"Enter a decision reason of at least 12 characters. ":"Decision reason ready. "}{scopes.length===0?"Select at least one permission.":scopes.length+" permissions selected."}</p>
 <button disabled={busy||verifiedRevision!==p.revision||scopes.length===0||reason.trim().length<12} onClick={()=>void act(()=>teacherCall('teacher_v2_review',{p_user_id:p.user_id,p_revision:p.revision,p_decision:'approve',p_reason:reason,p_verified:false,p_assignments:scopes}))} className="rounded-xl bg-emerald-700 px-4 py-3 font-bold text-white disabled:opacity-50 disabled:cursor-not-allowed" data-testid="teacher-approve">Approve verified teacher</button>
 <button disabled={busy||reason.trim().length<12} onClick={()=>void act(()=>teacherCall('teacher_v2_review',{p_user_id:p.user_id,p_revision:p.revision,p_decision:'reject',p_reason:reason,p_verified:false,p_assignments:[]}))} className="rounded-xl border border-red-300 bg-white px-4 py-3 font-semibold text-red-800 disabled:opacity-50" data-testid="teacher-reject">Reject application</button></>}
 {p.status==='approved'&&<>{quickPicker(p)}<div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-3"><h4 className="mb-2 font-bold text-indigo-950">Permission Matrix · {scopes.length} selected</h4><TeacherScopeEditor value={scopes} onChange={setScopes} allowAnalytics={allowAnalytics} allowAdvanced={allowAdvanced} compact/></div>{scopes.map((s,i)=><button key={i} disabled={busy||reason.trim().length<12} onClick={()=>void act(()=>teacherCall('teacher_v2_set_assignment',{p_teacher_user_id:p.user_id,p_class_level:s.classLevel,p_subject:s.subject,p_work_type:s.workType,p_action:'grant',p_reason:reason}))}>Assign class {s.classLevel} · {s.subject} · {s.workType}</button>)}<button disabled={busy||reason.trim().length<12} onClick={()=>void act(()=>teacherCall('teacher_v2_suspend',{p_user_id:p.user_id,p_reason:reason}))}>Suspend teacher and revoke access</button></>}
 {p.status==='suspended'&&<button disabled={busy||reason.trim().length<12} onClick={()=>void act(()=>teacherCall('teacher_v2_restore',{p_user_id:p.user_id,p_reason:reason}))}>Restore teacher status without assignments</button>}
 {p.assignments.map(a=><p key={a.id}>{a.class_level} · {a.subject} · {a.work_type} · {a.status} {a.status==='active'&&<button disabled={busy||reason.trim().length<12} onClick={()=>void act(()=>teacherCall('teacher_v2_set_assignment',{p_teacher_user_id:p.user_id,p_class_level:a.class_level,p_subject:a.subject,p_work_type:a.work_type,p_action:'revoke',p_reason:reason}))}>Revoke {a.class_level} · {a.subject} · {a.work_type}</button>}</p>)}
 <button onClick={()=>void teacherCall<typeof audit>('teacher_v2_audit',{p_user_id:p.user_id}).then(data=>{if(selectedRef.current===p.user_id&&Array.isArray(data)&&data.every(a=>a&&typeof a.id==='string'&&typeof a.action==='string'&&typeof a.reason==='string'&&typeof a.created_at==='string'))setAudit(data);else if(selectedRef.current===p.user_id)setError('Audit history returned an invalid response.');}).catch(()=>{if(selectedRef.current===p.user_id)setError('Audit access denied.');})} className="rounded-xl border border-indigo-200 bg-white px-4 py-3 text-sm font-semibold text-indigo-950">Load audit history</button>{audit.map(a=><p key={a.id}>{a.created_at} · {a.action} · {a.reason}</p>)}</div>}</article>)}
 {!rows.length&&<p>No matching teachers.</p>}<button disabled={busy||page===0} onClick={()=>setPage(page-1)} className="mr-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm disabled:opacity-40">Previous page</button><button disabled={busy||rows.length<25} onClick={()=>setPage(page+1)} className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm disabled:opacity-40">Next page</button></>}
 {ready&&error&&<p role="alert">{error}</p>}
 {ready&&<details className="rounded-xl border border-indigo-100 bg-white p-3"><summary className="cursor-pointer font-semibold text-indigo-900">Academic content review — materials and tests</summary> {ready&&teacherAdvancedEnabled&&capabilities?.registration===true&&capabilities.materials===true&&<AdminTeacherMaterialReviewWorkspace key={user.id} userId={user.id}/>}
 {ready&&allowAdvanced&&<AdminTeacherAssessmentReviewWorkspace key={'assessment-'+user.id} userId={user.id}/>}</details>}</section>;
}
