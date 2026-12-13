import {AdminExamMaster,useTeacherExamMaster} from './TeacherExamMaster';
import {teacherBetaEnabled,teacherPhotoUiEnabled,teacherAdvancedEnabled,teacherAnalyticsEnabled} from '../lib/teacherBetaFlags';
import {TeacherReviewPrivatePhoto} from './TeacherReviewPrivatePhoto';
import React,{useEffect,useRef,useState} from 'react';
import {AdminTeacherAssessmentReviewWorkspace} from './TeacherAssessmentReviewWorkspace';
import {AdminTeacherMaterialReviewWorkspace} from './TeacherMaterialReviewWorkspace';
import {useAuth} from '../context/AuthContext';
import {teacherCall,type TeacherSnapshot} from '../services/teacherManagement';
import {isValidTeacherEmployeeId,TEACHER_CLASSES,teacherScopeLabel,TEACHER_SUBJECTS,normalizeTeacherAssignments,type TeacherAssignmentInput} from '../lib/teacherManagementValidation';
import {isTeacherSnapshot} from '../lib/teacherSnapshotValidation';
import {isTeacherQueueSummary,type TeacherQueueSummary} from '../lib/teacherQueueSummary';
import {TeacherResumeScanSummary} from './TeacherResumeScanSummary';
import {TeacherCleanResumeReview} from './TeacherCleanResumeReview';
import {TeacherResumeScannerControl} from './TeacherResumeScannerControl';
import {TeacherIdBrandControl} from './TeacherIdBrandControl';
import {TeacherIdVerification} from './TeacherIdVerification';
import {TeacherRegistrationEvidence} from './TeacherRegistrationEvidence';
import {TeacherScopeEditor} from './TeacherManagementV2';
import {validateTeacherProfile,validateTeacherQualifications,type TeacherQualificationInput} from '../lib/teacherManagementValidation';


type TeacherAuditEntry={id:string;action:string;reason:string|null;created_at:string};
function TeacherAuditTimeline({teacherId}:{teacherId:string}){
 const [entries,setEntries]=useState<TeacherAuditEntry[]>([]),[status,setStatus]=useState<'idle'|'loading'|'ready'|'error'>('idle'),[search,setSearch]=useState(''),[date,setDate]=useState('');
 const request=useRef(0);
 useEffect(()=>()=>{request.current++;},[]);
 const load=async()=>{
  const token=++request.current;setStatus('loading');setEntries([]);
  try{
   const data=await teacherCall<TeacherAuditEntry[]>('teacher_v2_audit',{p_user_id:teacherId});
   if(token!==request.current)return;
   if(!Array.isArray(data)||!data.every(a=>a&&typeof a.id==='string'&&typeof a.action==='string'&&(a.reason===null||typeof a.reason==='string')&&typeof a.created_at==='string'&&Number.isFinite(Date.parse(a.created_at))))throw new Error('Invalid audit response');
   setEntries(data);setStatus('ready');
  }catch{if(token===request.current)setStatus('error');}
 };
 const day=(value:string)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
 const filtered=entries.filter(a=>(!date||day(a.created_at)===date)&&(!search.trim()||(a.action+' '+(a.reason||'')).toLowerCase().includes(search.trim().toLowerCase())));

 const download=()=>{
  if(status!=='ready'||!filtered.length)return;
  const cell=(value:string)=>'"'+(/^[\s]*[=+@-]|^[\t\r\n]/.test(value)?"'"+value:value).replace(/"/g,'""')+'"';
  const csv=[['Date and time (IST)','Action','Reason'],...filtered.map(a=>[new Date(a.created_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}),a.action,a.reason||''])].map(row=>row.map(cell).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='teacher-audit-'+new Date().toISOString().slice(0,10)+'.csv';document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 return <section className="mt-3 space-y-3 rounded-xl border border-violet-200 bg-white p-4" aria-label="Teacher audit history">
 <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-bold text-violet-950">Teacher Activity Timeline</h4><p className="text-xs text-slate-600">Read-only · Latest 100 events · IST</p></div><button type="button" disabled={status==='loading'} onClick={()=>void load()} className="rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-950 disabled:opacity-50">{status==='idle'?'Load audit history':'Refresh audit history'}</button></div>
 {status==='loading'&&<p role="status">Loading audit history…</p>}{status==='error'&&<p role="alert" className="text-sm text-red-800">Audit history unavailable. Check authorized access or retry.</p>}
 {status==='ready'&&<><div className="grid gap-2 sm:grid-cols-2"><label className="text-xs font-semibold">Search activity<input className="mt-1 block w-full rounded border p-2 text-sm" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Action or reason"/></label><label className="text-xs font-semibold">Date (IST)<input type="date" className="mt-1 block w-full rounded border p-2 text-sm" value={date} onChange={e=>setDate(e.target.value)}/></label></div><p role="status" className="text-xs text-slate-600">{filtered.length} of {entries.length} loaded events</p><button type="button" disabled={!filtered.length} onClick={download} className="rounded-lg bg-violet-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">Download filtered audit (CSV)</button>{!filtered.length&&<p className="text-sm">No matching audit events.</p>}<ol className="space-y-3 border-l-2 border-violet-200 pl-4">{filtered.map(a=><li key={a.id} className="break-words rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-600">{new Date(a.created_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}</p><p className="font-semibold text-violet-950">{a.action}</p><p className="text-sm">{a.reason||'No reason recorded'}</p></li>)}</ol></>}
 </section>;
}

function AdminApplicationEdit({p,busy,allowAdvanced,allowAnalytics,onSave,onCancel}:{p:TeacherSnapshot;busy:boolean;allowAdvanced:boolean;allowAnalytics:boolean;onSave:(profile:Record<string,unknown>,qualifications:TeacherQualificationInput[],scopes:TeacherAssignmentInput[],reason:string,submit:boolean,editReason:string)=>Promise<void>;onCancel:()=>void}){
 const [name,setName]=useState(p.display_name),[email,setEmail]=useState(p.contact_email||''),[phone,setPhone]=useState(p.phone||''),[years,setYears]=useState(p.experience_years===null?'':String(p.experience_years));
 const [reason,setReason]=useState(p.application_reason||''),[editReason,setEditReason]=useState(''),[qualifications,setQualifications]=useState(p.qualifications),[scopes,setScopes]=useState(p.requested_scopes),[error,setError]=useState('');
 const field='mt-1 block w-full rounded-sm border border-blue-200 bg-white p-2 text-sm';
 const save=async(submit:boolean)=>{
  const profile={displayName:name,contactEmail:email,phone,experienceYears:years===''?null:Number(years)};
  if(!validateTeacherProfile(profile)||!validateTeacherQualifications(qualifications)){setError('Check profile and qualification details before saving.');return;}
  let normalized:TeacherAssignmentInput[];
  try{normalized=normalizeTeacherAssignments(scopes);}catch(e){setError(e instanceof Error?e.message:'Invalid requested scopes.');return;}
  if(editReason.trim().length<12||editReason.trim().length>1000||reason.trim().length>1000||(submit&&!normalized.length)){setError('Enter an edit reason (12–1000 characters) and at least one requested scope when submitting.');return;}
  setError('');await onSave(profile,qualifications,normalized,reason,submit,editReason);
 };
 return <form className="space-y-2 border border-blue-200 bg-blue-50/40 p-4" onSubmit={e=>{e.preventDefault();void save(false);}} aria-label="Edit teacher registration">
 <fieldset disabled={busy} className="space-y-2"><legend className="text-lg font-bold text-blue-950">Edit / Complete Teacher Registration</legend><p className="text-sm text-slate-600">Only application details are editable. Saving creates a new revision and requires fresh identity verification before approval. Existing grants cannot be edited here.</p>
 <div className="grid gap-3 sm:grid-cols-2">
 <label>Full name<input className={field} maxLength={160} required value={name} onChange={e=>setName(e.target.value)}/></label>
 <label>Contact email<input className={field} type="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label>
 <label>Phone<input className={field} maxLength={20} value={phone} onChange={e=>setPhone(e.target.value)}/></label>
 <label>Experience (years)<input className={field} type="number" min={0} max={70} value={years} onChange={e=>setYears(e.target.value)}/></label></div>
 <fieldset className="space-y-2 rounded-sm border bg-white p-3"><legend className="font-semibold">Qualifications</legend>{qualifications.map((q,i)=><div className="grid gap-2 sm:grid-cols-4" key={i}>{(['title','institution','year'] as const).map(k=><input key={k} className={field} aria-label={k+' '+(i+1)} type={k==='year'?'number':'text'} value={q[k]} onChange={e=>setQualifications(v=>v.map((x,n)=>n===i?{...x,[k]:k==='year'?Number(e.target.value):e.target.value}:x))}/>)}<button type="button" onClick={()=>setQualifications(v=>v.filter((_,n)=>n!==i))}>Remove</button></div>)}<button type="button" disabled={qualifications.length>=20} className="rounded-sm border px-3 py-2" onClick={()=>setQualifications(v=>[...v,{title:'',institution:'',year:new Date().getFullYear()}])}>Add qualification</button></fieldset>
 <TeacherScopeEditor value={scopes} onChange={setScopes} allowAdvanced={allowAdvanced} allowAnalytics={allowAnalytics} compact/>
 <label className="block">Application reason<textarea className={field} rows={2} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
 <label className="block">Reason for Admin edit (audit record)<textarea className={field} required minLength={12} maxLength={1000} rows={2} value={editReason} onChange={e=>setEditReason(e.target.value)}/></label>
 {error&&<p role="alert" className="text-red-800">{error}</p>}
 <div className="flex flex-wrap gap-2"><button type="submit" className="rounded-lg bg-blue-700 px-3 py-2 font-semibold text-white">Save Draft &amp; Return to Teacher</button><p className="basis-full text-xs text-slate-600">Teacher must personally accept the declaration and submit the updated revision. Admin cannot consent on their behalf.</p><button type="button" className="rounded-sm border px-3 py-2" onClick={onCancel}>Cancel</button></div>
 </fieldset></form>;
}

export function AdminTeacherDirectoryV2({demoMode=false}:{demoMode?:boolean}){
 const {user}=useAuth();
 const examMaster=useTeacherExamMaster(!!user&&!demoMode);
 const selectedRef=useRef<string|null>(null);
 const decisionInFlight=useRef(false);
 const [editing,setEditing]=useState<string|null>(null);
 const [evidenceInspected,setEvidenceInspected]=useState(false);
 const [approvalNotice,setApprovalNotice]=useState('');
 const [statusFilter,setStatusFilter]=useState<'pending'|'draft'|'approved'|'rejected'|'suspended'|'archived'|'terminated'|'dismissed'|'all'>('pending');
 const [rows,setRows]=useState<TeacherSnapshot[]>([]),[ready,setReady]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false),[page,setPage]=useState(0),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[reload,setReload]=useState(0);
 const [capabilities,setCapabilities]=useState<{registration:boolean;advanced:boolean;materials:boolean;analytics:boolean}|null>(null);
 const [queueSummary,setQueueSummary]=useState<TeacherQueueSummary|null>(null),[queueError,setQueueError]=useState(false);
 const [selected,setSelected]=useState<string|null>(null),[reason,setReason]=useState(''),[verificationRef,setVerificationRef]=useState(''),[verifiedRevision,setVerifiedRevision]=useState<number|null>(null),[scopes,setScopes]=useState<TeacherAssignmentInput[]>([]);
 useEffect(()=>{let current=true;setReady(false);setCapabilities(null);setRows([]);setQueueSummary(null);setQueueError(false);setSelected(null);setEditing(null);selectedRef.current=null;setEvidenceInspected(false);setReason('');setVerificationRef('');setVerifiedRevision(null);setScopes([]);setError('');
 if(teacherBetaEnabled&&!demoMode&&user)void(async()=>{try{if(await teacherCall<boolean>('is_super_admin')!==true){if(current)setError('Super Admin authorization required.');return;}const [data,summary,caps]=await Promise.all([teacherCall<unknown>('teacher_v2_directory_filtered',{p_offset:page*25,p_search:query,p_status:statusFilter}),teacherCall<unknown>('teacher_v2_queue_summary').catch(()=>null),teacherCall<unknown>('teacher_v2_beta_capabilities').catch(()=>null)]);if(current){if(!Array.isArray(data)||!data.every(isTeacherSnapshot)){setError('Teacher directory returned an invalid response.');return;}setRows(data);if(caps&&typeof caps==='object'&&['registration','advanced','materials','analytics'].every(k=>typeof (caps as Record<string,unknown>)[k]==='boolean'))setCapabilities(caps as {registration:boolean;advanced:boolean;materials:boolean;analytics:boolean});setQueueSummary(isTeacherQueueSummary(summary)?summary:null);setQueueError(!isTeacherQueueSummary(summary));setReady(true);}}catch{if(current)setError('Teacher v2 directory awaits approved activation or access was denied.');}})();return()=>{current=false;};},[user?.id,demoMode,page,query,reload,statusFilter]);
 const serviceDecision=async(p:TeacherSnapshot,kind:'deleted'|'terminated'|'dismissed'|'restore')=>{
  const note=reason.trim();if(decisionInFlight.current||selectedRef.current!==p.user_id||note.length<12||note.length>1000)return;
  const archive=kind!=='restore';
  const message=kind==='restore'?'Restore the archived record? No access or approval is restored automatically.':kind==='deleted'?'Delete from the active directory (recoverable archive)? All teacher permissions will be revoked.':kind==='terminated'?'Terminate this teacher? All teacher permissions will be revoked and the termination reason recorded.':'Dismiss this teacher? All teacher permissions will be revoked and the dismissal reason recorded.';
  if(!window.confirm(message))return;
  decisionInFlight.current=true;setBusy(true);setError('');setApprovalNotice('');
  try{const ok=await teacherCall<boolean>('teacher_v2_service_decision',{p_user_id:p.user_id,p_revision:p.revision,p_archive:archive,p_reason:note,p_kind:archive?kind:null});if(ok!==true)throw Error('Server decision not confirmed. Refresh before retrying.');setApprovalNotice(kind==='restore'?'Record restored without restoring permissions.':kind==='deleted'?'Application archived; access revoked.':kind==='terminated'?'Termination recorded; access revoked.':'Dismissal recorded; access revoked.');setStatusFilter(kind==='restore'?(p.status==='suspended'?'suspended':'rejected'):kind==='deleted'?'archived':kind);setPage(0);setReload(n=>n+1);}catch(e){setError(e instanceof Error?e.message:'Service decision failed.');}finally{decisionInFlight.current=false;setBusy(false);}
 };
 const act=async(fn:()=>Promise<unknown>)=>{if(decisionInFlight.current||reason.trim().length<12||reason.trim().length>1000)return;if(!window.confirm('Apply this audited teacher access decision?'))return;decisionInFlight.current=true;setBusy(true);setError('');try{await fn();setReload(n=>n+1);}catch(e){setError(e instanceof Error?e.message:'Decision failed.');}finally{decisionInFlight.current=false;setBusy(false);}};
 const recordVerification=async(teacherId:string,profileRevision:number)=>{
  const reference=verificationRef.trim(),note=reason.trim();
  if(decisionInFlight.current||selectedRef.current!==teacherId||verifiedRevision!==null
    ||!evidenceInspected||reference.length<12||reference.length>240||note.length<12||note.length>1000){setError('Confirm the identity evidence, case reference and decision reason before recording verification.');return;}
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
 const saveApplicationEdit=async(p:TeacherSnapshot,profile:Record<string,unknown>,qualifications:TeacherQualificationInput[],requested:TeacherAssignmentInput[],applicationReason:string,submit:boolean,editReason:string)=>{
  if(decisionInFlight.current||editing!==p.user_id||capabilities?.registration!==true)return;
  if(!window.confirm(submit?'Save these changes and submit the new revision for review?':'Save as draft and reopen the application for completion?'))return;
  decisionInFlight.current=true;setBusy(true);setError('');setApprovalNotice('');
  try{
   const revision=await teacherCall<number>('teacher_v2_admin_edit_application',{p_teacher_user_id:p.user_id,p_expected_revision:p.revision,p_profile:profile,p_qualifications:qualifications,p_scopes:requested,p_reason:applicationReason,p_submit:submit,p_edit_reason:editReason});
   if(!Number.isSafeInteger(revision)||revision<=p.revision)throw new Error('Server did not confirm the new revision. Refresh before retrying.');
   setApprovalNotice(submit?'Updated application submitted. Fresh identity verification is required.':'Application saved as draft. Teacher can complete it from their account.');
   setEditing(null);setStatusFilter(submit?'pending':'draft');setPage(0);setReload(n=>n+1);
  }catch(e){setError('Application edit failed: '+(e instanceof Error?e.message:'Server unavailable.'));}
  finally{decisionInFlight.current=false;setBusy(false);}
 };
 const allowAdvanced=teacherAdvancedEnabled&&capabilities?.registration===true&&capabilities.advanced===true;
 const allowAnalytics=teacherAnalyticsEnabled&&capabilities?.registration===true&&capabilities.analytics===true;
 const [quickClasses,setQuickClasses]=useState<string[]>([]);
 const [quickSubject,setQuickSubject]=useState('Social Science');
 const [quickWork,setQuickWork]=useState<string[]>([]);
 const workOptions=[{key:'materials.draft',label:'Create Study Material',enabled:capabilities?.registration===true},{key:'materials.review',label:'Review Study Material',enabled:allowAdvanced&&capabilities?.materials===true},{key:'assessment.draft',label:'Create Online Tests',enabled:allowAdvanced},{key:'result.review',label:'Review Results',enabled:allowAnalytics}];
 const verifyAndApprove=async(p:TeacherSnapshot)=>{
  const note=reason.trim(),reference=verificationRef.trim();
  if(decisionInFlight.current||selectedRef.current!==p.user_id||p.status!=='pending'||!p.submitted_at)return;
  if(capabilities?.registration!==true){setError('Teacher approval is not enabled on the server.');return;}
  if(note.length<12||note.length>1000||!scopes.length||!scopes.every(s=>workOptions.some(w=>w.enabled&&w.key===s.workType))){setError('Enter a valid decision reason and select at least one available class, subject and work permission.');return;}
  if(verifiedRevision!==p.revision&&(!evidenceInspected||reference.length<12||reference.length>240)){setError('Inspect independent evidence and enter a valid internal case reference before approval.');return;}
  if(!window.confirm('Confirm the reviewed identity evidence and '+scopes.length+' selected teaching permissions for this exact application. Approve teacher?'))return;
  decisionInFlight.current=true;setBusy(true);setError('');setApprovalNotice('');
  let stage='Checking server verification';
  try{
   const existing=await teacherCall<unknown>('teacher_v2_verification_status',{p_teacher_user_id:p.user_id,p_profile_revision:p.revision});
   if(typeof existing!=='boolean')throw new Error('Server verification status was not confirmed.');
   if(!existing){
    stage='Recording identity verification';
    if(!evidenceInspected||reference.length<12||reference.length>240)throw new Error('Independent evidence is required for this revision.');
    const id=await teacherCall<unknown>('teacher_v2_record_identity_verification',{p_teacher_user_id:p.user_id,p_profile_revision:p.revision,p_evidence_reference:reference,p_reason:note});
    if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))throw new Error('Server verification record was not confirmed.');
   }
   setVerifiedRevision(p.revision);
   stage='Approving teacher and issuing Employee ID';
   const employeeId=await teacherCall<unknown>('teacher_v2_review',{p_user_id:p.user_id,p_revision:p.revision,p_decision:'approve',p_reason:note,p_verified:false,p_assignments:scopes});
   if(typeof employeeId!=='string'||!isValidTeacherEmployeeId(employeeId))throw new Error('Employee ID was not confirmed. Refresh the directory before retrying.');
   setApprovalNotice('Teacher approved. Employee ID: '+employeeId+'. Selected permissions saved.');
   setStatusFilter('approved');setPage(0);setReload(n=>n+1);
  }catch(e){
   // A timeout can happen after commit. Read back once and never replay a decision.
   const latest=await teacherCall<unknown>('teacher_v2_snapshot',{p_user_id:p.user_id}).catch(()=>null);
   if(selectedRef.current!==p.user_id)return;
   if(isTeacherSnapshot(latest)&&latest.user_id===p.user_id){
    if(latest.status==='approved'&&latest.employee_id&&!latest.archived_at){
     const complete=scopes.every(s=>latest.assignments.some(a=>a.status==='active'&&a.class_level===s.classLevel&&a.subject===s.subject&&a.work_type===s.workType));
     setApprovalNotice('Server confirmed approval. Employee ID: '+latest.employee_id+(complete?'. Selected permissions active.':'. Check permissions — some selected assignments are missing.'));
     setStatusFilter('approved');setPage(0);setReload(n=>n+1);return;
    }
    if(latest.status!=='pending'||latest.revision!==p.revision||!latest.submitted_at){
     setApprovalNotice('Application changed. Review the latest record before deciding.');setReload(n=>n+1);return;
    }
    setError(stage+' was not confirmed. The application is pending. '+(e instanceof Error?e.message:'Check the evidence and permissions.'));
   }else{
    setApprovalNotice('Approval could not be confirmed. Check the refreshed directory before retrying.');
    setReload(n=>n+1);
   }
  }
  finally{decisionInFlight.current=false;setBusy(false);}
 };
 const addQuickScopes=(items:TeacherAssignmentInput[])=>{try{if(items.some(s=>s.classLevel.startsWith('exam:')&&!examMaster.active.some(e=>e.id===s.classLevel)))throw Error('Exam is archived or unavailable. Refresh exam master.');setScopes(normalizeTeacherAssignments([...scopes,...items]));setError('');}catch(e){setError(e instanceof Error?e.message:'Invalid permissions');}};
 const [bulkNotice,setBulkNotice]=useState('');
 const saveBulkGrants=async(p:TeacherSnapshot)=>{
  const note=reason.trim();
  if(decisionInFlight.current||selectedRef.current!==p.user_id||p.status!=='approved'||p.archived_at||note.length<12||note.length>1000)return;
  const pending=scopes.filter(s=>!p.assignments.some(a=>a.status==='active'&&a.class_level===s.classLevel&&a.subject===s.subject&&a.work_type===s.workType));
  if(!pending.length)return;
  if(!pending.every(s=>workOptions.some(w=>w.enabled&&w.key===s.workType))){setError('One or more selected permissions are unavailable. Review the selection.');return;}
  if(!window.confirm('Grant '+pending.length+' selected permissions to this teacher? Each grant is audited separately.'))return;
  decisionInFlight.current=true;setBusy(true);setError('');setBulkNotice('');
  let completed=0;
  try{for(const s of pending){const id=await teacherCall<unknown>('teacher_v2_set_assignment',{p_teacher_user_id:p.user_id,p_class_level:s.classLevel,p_subject:s.subject,p_work_type:s.workType,p_action:'grant',p_reason:note});if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw Error('Grant confirmation unavailable');completed++;setBulkNotice('Confirmed '+completed+' / '+pending.length+' permission changes.');}}
  catch{setBulkNotice('Bulk save stopped after '+completed+' of '+pending.length+' confirmed grants. Remaining grants were not attempted after the failure. Refresh and review server permissions before retrying.');}
  finally{if(completed===pending.length)setBulkNotice('Saved '+completed+' permissions.');decisionInFlight.current=false;setBusy(false);setReload(n=>n+1);}
 };
 const [revokeIds,setRevokeIds]=useState<string[]>([]);
 const saveBulkRevokes=async(p:TeacherSnapshot)=>{
  const note=reason.trim();
  if(decisionInFlight.current||selectedRef.current!==p.user_id||p.status!=='approved'||p.archived_at||note.length<12||note.length>1000)return;
  const pending=p.assignments.filter(a=>a.status==='active'&&revokeIds.includes(a.id));
  if(!pending.length||!window.confirm('Revoke '+pending.length+' selected permissions? Each change is audited separately.'))return;
  decisionInFlight.current=true;setBusy(true);setError('');setBulkNotice('');
  let completed=0;
  try{for(const a of pending){const id=await teacherCall<unknown>('teacher_v2_set_assignment',{p_teacher_user_id:p.user_id,p_class_level:a.class_level,p_subject:a.subject,p_work_type:a.work_type,p_action:'revoke',p_reason:note});if(id!==a.id)throw Error('Revocation confirmation unavailable');completed++;setBulkNotice('Confirmed '+completed+' / '+pending.length+' permission changes.');}}
  catch{setBulkNotice('Bulk revoke stopped after '+completed+' of '+pending.length+' confirmed revocations. The failed request may have an uncertain outcome; review refreshed server permissions before retrying.');}
  finally{if(completed===pending.length)setBulkNotice('Revoked '+completed+' permissions.');setRevokeIds([]);decisionInFlight.current=false;setBusy(false);setReload(n=>n+1);}
 };
 const existingPermissions=(p:TeacherSnapshot)=><section className="min-w-0 space-y-2 border border-slate-200 bg-white p-3" aria-label="Current active permissions"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-bold text-blue-950">Current active permissions</h4><span className="text-xs text-slate-600">{revokeIds.length} marked for removal</span></div><p className="text-xs text-slate-600">Switch OFF to mark a permission for removal. Changes take effect only after confirmation and server save.</p><div className="grid gap-2 md:grid-cols-2">{p.assignments.filter(a=>a.status==='active').map(a=><button type="button" key={a.id} role="switch" aria-checked={!revokeIds.includes(a.id)} aria-label={`Current permission ${a.class_level} ${a.subject} ${a.work_type}`} disabled={busy} className="flex min-w-0 items-center justify-between gap-2 rounded-sm border p-2 text-left text-xs" onClick={()=>setRevokeIds(v=>v.includes(a.id)?v.filter(id=>id!==a.id):[...v,a.id])}><span className="min-w-0 break-words">{teacherScopeLabel(a.class_level)} · {a.subject} · {workOptions.find(w=>w.key===a.work_type)?.label||a.work_type}</span><span aria-hidden="true" className={'relative h-5 w-9 shrink-0 rounded-full transition-colors '+(revokeIds.includes(a.id)?'bg-slate-300':'bg-blue-600')}><span className={'absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform '+(revokeIds.includes(a.id)?'translate-x-0':'translate-x-4')}/></span></button>)}</div>{!p.assignments.some(a=>a.status==='active')&&<p className="text-xs text-slate-500">No active permissions.</p>}<div className="flex flex-wrap gap-2"><button type="button" disabled={busy||!revokeIds.length||reason.trim().length<12} data-testid="teacher-bulk-revoke" className="rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40" onClick={()=>void saveBulkRevokes(p)}>Save selected removals</button><button type="button" disabled={busy||!revokeIds.length} onClick={()=>setRevokeIds([])} className="rounded-sm border px-3 py-2 text-sm">Reset selection</button></div></section>;
 const permissionMatrix=()=> <section className="min-w-0 space-y-2 border border-blue-100 bg-blue-50/40 p-3" aria-label="Permission Matrix"><div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-bold text-blue-950">Permission Matrix</h4><span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-900">{scopes.length} selected</span></div>{scopes.length===0?<p className="text-xs text-slate-600">Select classes and tasks above, then add selected permissions.</p>:<div className="grid min-w-0 gap-2 md:grid-cols-2 xl:grid-cols-3">{Array.from(new Set(scopes.map(s=>JSON.stringify([s.classLevel,s.subject])))).map(key=>{const [classLevel,subject]=JSON.parse(key) as [string,string];return <div key={key} className="min-w-0 rounded-sm border border-blue-100 bg-white p-2.5"><h5 className="mb-2 break-words text-sm font-bold text-blue-950">{teacherScopeLabel(classLevel)} · {subject}</h5>{workOptions.map(w=>{const index=scopes.findIndex(s=>s.classLevel===classLevel&&s.subject===subject&&s.workType===w.key);const on=index>=0;return <button type="button" key={w.key} role="switch" aria-checked={on} aria-label={`Class ${classLevel} ${subject} ${w.label}`} data-testid={`teacher-matrix-${classLevel}-${subject}-${w.key}`} disabled={busy||(!on&&!w.enabled)} className="flex w-full min-w-0 items-center justify-between gap-2 rounded-md px-1 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-blue-50 disabled:opacity-40" onClick={()=>on?setScopes(v=>v.filter(s=>!(s.classLevel===classLevel&&s.subject===subject&&s.workType===w.key))):addQuickScopes([{classLevel,subject,workType:w.key}])}><span className="min-w-0 break-words">{w.label}</span><span aria-hidden="true" className={'relative h-5 w-9 shrink-0 rounded-full transition-colors motion-reduce:transition-none '+(on?'bg-blue-600':'bg-slate-300')}><span className={'absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform motion-reduce:transition-none '+(on?'translate-x-4':'translate-x-0')}/></span></button>})}</div>})}</div>}<p className="text-xs text-slate-500">These are selected changes, not saved permissions. Approval or assignment is required.</p></section>;
 const quickPicker=(p:TeacherSnapshot)=><section className="space-y-2 border border-blue-200 bg-blue-50/60 p-3" aria-label="Quick task and permission selection">
 <h4 className="font-bold text-blue-950">Quick Task & Permissions</h4>
 <p className="text-xs text-slate-600">Select classes, subject and tasks. Selection alone does not grant access.</p>
 {p.requested_scopes.some(s=>(!s.classLevel.startsWith("exam:")||examMaster.active.some(e=>e.id===s.classLevel))&&workOptions.some(w=>w.key===s.workType&&w.enabled))&&<button type="button" disabled={busy} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white" onClick={()=>addQuickScopes(p.requested_scopes.filter(s=>(!s.classLevel.startsWith("exam:")||examMaster.active.some(e=>e.id===s.classLevel))&&workOptions.some(w=>w.key===s.workType&&w.enabled)))}>Select all available requested permissions</button>}
 {p.requested_scopes.length>0&&<div className="flex flex-wrap gap-2">{p.requested_scopes.filter(s=>(!s.classLevel.startsWith('exam:')||examMaster.active.some(e=>e.id===s.classLevel))&&workOptions.some(w=>w.key===s.workType&&w.enabled)).map((s,i)=><button type="button" key={i} disabled={busy} className="rounded-sm border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-900" onClick={()=>addQuickScopes([s])}>+ {teacherScopeLabel(s.classLevel)} · {s.subject} · {workOptions.find(w=>w.key===s.workType)?.label}</button>)}</div>}
 <div className="flex flex-wrap gap-2">{TEACHER_CLASSES.map(level=><button key={level} type="button" data-testid={"teacher-class-"+level} disabled={busy} aria-pressed={quickClasses.includes(level)} className={'rounded-sm border px-3 py-2 text-sm font-bold '+(quickClasses.includes(level)?'bg-blue-700 text-white':'border-blue-200 bg-white text-blue-900')} onClick={()=>setQuickClasses(v=>v.includes(level)?v.filter(x=>x!==level):[...v,level])}>{level}</button>)}</div>
 <section aria-label="Competitive exam selection" className="space-y-2 border border-blue-200 bg-white p-3"><h4 className="font-bold text-blue-950">Competitive Exams · Exam-wise Approval</h4><p className="text-xs text-slate-600">Select individual exams, then subject and work. Exam approval does not authorize other exams or school classes.</p><div className="grid gap-2 sm:grid-cols-2">{examMaster.active.map(e=><button type="button" role="switch" aria-checked={quickClasses.includes(e.id)} key={e.id} disabled={busy} onClick={()=>setQuickClasses(v=>v.includes(e.id)?v.filter(x=>x!==e.id):[...v,e.id])} className="flex min-w-0 items-center justify-between gap-2 rounded-sm border p-2 text-left text-sm font-medium text-blue-950"><span>{e.label}</span><span aria-hidden="true" className={'relative h-5 w-9 shrink-0 rounded-full transition-colors '+(quickClasses.includes(e.id)?'bg-blue-600':'bg-slate-300')}><span className={'absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform '+(quickClasses.includes(e.id)?'translate-x-4':'translate-x-0')}/></span></button>)}</div></section>
 <label className="block text-sm font-semibold">Subject<select data-testid="teacher-quick-subject" disabled={busy} className="mt-1 block w-full rounded-sm border border-blue-200 bg-white p-2" value={quickSubject} onChange={e=>setQuickSubject(e.target.value)}>{TEACHER_SUBJECTS.map(s=><option key={s}>{s}</option>)}</select></label>
 <div className="grid gap-2 sm:grid-cols-2">{workOptions.map(w=><button type="button" key={w.key} disabled={busy||!w.enabled} data-testid={"teacher-task-toggle-"+w.key} role="switch" aria-checked={quickWork.includes(w.key)&&w.enabled} className="flex min-h-12 items-center justify-between gap-3 border border-blue-100 bg-white px-3 py-2 text-left text-sm font-semibold text-blue-950 disabled:cursor-not-allowed disabled:opacity-40" onClick={()=>setQuickWork(v=>v.includes(w.key)?v.filter(x=>x!==w.key):[...v,w.key])}><span>{w.label}{!w.enabled&&<span className="block text-xs font-normal text-slate-500">Unavailable</span>}</span><span aria-hidden="true" className={'relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 motion-reduce:transition-none '+(quickWork.includes(w.key)&&w.enabled?'bg-blue-600':'bg-slate-300')}><span className={'absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 motion-reduce:transition-none '+(quickWork.includes(w.key)&&w.enabled?'translate-x-5':'translate-x-0')}/></span></button>)}</div>
 <button type="button" disabled={busy||!quickClasses.length||!quickWork.some(k=>workOptions.some(w=>w.key===k&&w.enabled))} className="rounded-lg bg-blue-700 px-2 py-1.5 font-semibold text-white disabled:opacity-50" onClick={()=>addQuickScopes(quickClasses.flatMap(classLevel=>quickWork.filter(k=>workOptions.some(w=>w.key===k&&w.enabled)).map(workType=>({classLevel,subject:quickSubject,workType}))))} data-testid="teacher-permissions-select">Add selected permissions</button>
 </section>;
 if(!teacherBetaEnabled||!user||demoMode)return null;
 return <section className="min-w-0 space-y-2 border border-blue-200 bg-white p-2" aria-label="Teacher Directory v2"><header className="bg-gradient-to-r from-[#102d54] to-[#2469ad] p-2 text-white"><p className="text-xs font-semibold uppercase tracking-widest text-blue-200">Super Admin workspace</p><h2 className="mt-1 text-2xl font-bold text-white">Teacher Applications & Directory</h2><p className="mt-1 text-sm text-blue-100">Review applications, verify identities, and assign approved teaching scopes.</p></header>
 {ready&&<AdminExamMaster catalog={examMaster} disabled={busy||editing!==null||selected!==null} onChanged={()=>setReload(n=>n+1)}/>}
 {!ready?<p>{error||'Checking server authorization…'}</p>:<>
 <TeacherIdBrandControl/>
 {ready&&<details className="border border-blue-200 bg-white p-3"><summary className="cursor-pointer font-bold text-blue-950">Verify Employee ID / Barcode</summary><div className="mt-2"><TeacherIdVerification key={user.id} userId={user.id}/></div></details>}
 <TeacherResumeScannerControl/>
 <p className="border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950"><strong>Approval workflow:</strong> Open a submitted application, review the profile and photo, confirm independent identity evidence, select authorized class / subject assignments, and use Verify & Approve Teacher. Employee ID is issued by the server.</p>
 <section aria-label="Server teacher capability status" className="border border-slate-200 bg-slate-50 p-4 text-sm"><h3 className="font-bold">Teacher module availability</h3>{!capabilities?<p role="status">Server availability could not be verified. Advanced grants are unavailable.</p>:<ul className="mt-2 grid gap-1 sm:grid-cols-2"><li>Registration: {capabilities.registration?'Enabled':'Disabled'}</li><li>Advanced grants: {allowAdvanced?'Enabled':'Disabled'}</li><li>Study material authoring (server): {capabilities.materials?'Enabled':'Disabled'}</li><li>Result review grants: {allowAnalytics?'Enabled':'Disabled'}</li></ul>}<p className="mt-2 text-xs text-slate-600">Module availability is not individual permission. Exact class, subject and work grants remain required.</p></section>
 {queueSummary&&<section aria-label="Teacher application queue summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
  <div className="border border-amber-200 bg-amber-50 p-4"><p className="text-xs font-semibold text-amber-900">Submitted · Awaiting Review</p><p className="mt-2 text-3xl font-extrabold text-amber-950" aria-label="Pending teacher applications">{queueSummary.pending}</p></div>
  <div className="border border-emerald-200 bg-emerald-50 p-4"><p className="text-xs font-semibold text-emerald-900">Approved Teachers</p><p className="mt-2 text-3xl font-extrabold text-emerald-950">{queueSummary.approved}</p></div>
  <div className="border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-semibold text-slate-700">Registration Drafts · Not Submitted</p><p className="mt-2 text-3xl font-extrabold text-slate-900">{queueSummary.drafts}</p></div>
  <div className="border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-semibold text-slate-700">Rejected / Suspended</p><p className="mt-2 text-3xl font-extrabold text-slate-900">{queueSummary.rejected+queueSummary.suspended}</p></div>
  <p className="sm:col-span-2 xl:col-span-4 text-xs text-slate-500">Total teacher records: {queueSummary.total}. Counts cover all records, not only the current page. Drafts are not submitted applications.</p>
 </section>}
 {queueError&&<p role="status" className="border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">Live queue totals are temporarily unavailable. The teacher directory and review controls remain accessible.</p>}
 <form className="flex flex-wrap items-end gap-3 border border-blue-100 bg-white p-3 shadow-sm" onSubmit={e=>{e.preventDefault();if(decisionInFlight.current)return;setQuery(search.trim());setPage(0);setReload(count=>count+1);}}>
  <label className="min-w-0 w-full sm:w-44 text-sm font-medium">Application status
   <select aria-label="Filter teacher application status" value={statusFilter} disabled={busy} onChange={e=>{setPage(0);setStatusFilter(e.target.value as typeof statusFilter);}} className="mt-1 block w-full border border-slate-300 bg-white p-3">
    <option value="pending">Pending Review</option>
    <option value="draft">Unsubmitted Drafts</option>
    <option value="approved">Approved</option>
    <option value="rejected">Rejected</option>
    <option value="suspended">Suspended</option><option value="terminated">Terminated</option><option value="dismissed">Dismissed</option><option value="archived">Deleted / All Archived</option>
    <option value="all">All Teachers</option>
   </select>
  </label>
  <label className="min-w-0 flex-1 basis-48 text-sm font-medium">Search name or Employee ID<input maxLength={160} value={search} onChange={e=>setSearch(e.target.value)} className="mt-1 block w-full border border-slate-300 p-3"/></label><button disabled={busy} className="rounded-xl bg-sky-900 px-4 py-3 font-semibold text-white">Search</button><button type="button" className="border px-4 py-3" disabled={busy} onClick={()=>setReload(n=>n+1)}>Refresh</button></form><p className="text-sm text-slate-600" role="status">Showing {rows.length} {statusFilter==='all'?'teacher':'filtered teacher'} records on page {page+1}. Only submitted applications are listed under Pending Review.</p>
 {rows.map(p=><article key={p.user_id} className="min-w-0 space-y-2 border border-blue-100 bg-white p-3 shadow-sm sm:p-4"><div className="border border-blue-100 bg-gradient-to-r from-blue-50 to-blue-50 p-3"><h3 className="text-xl font-bold text-blue-950">{p.display_name} <span className="ml-2 inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold uppercase text-sky-900">{p.archived_at?(p.archive_kind==='terminated'?'Terminated':p.archive_kind==='dismissed'?'Dismissed':'Deleted / Archived'):p.status}</span></h3><p className="mt-2 break-words text-sm text-slate-700">{p.employee_id||'Employee ID not issued'} · {p.contact_email} · {p.phone}</p><details className="mt-2 text-xs text-slate-500"><summary className="cursor-pointer">Account details · Revision {p.revision}</summary><p className="break-all">{p.user_id}</p></details></div><p>{p.application_reason}</p>{p.decision_reason&&<p>Last review note: {p.decision_reason}</p>}
 <div className="flex flex-wrap gap-2">{p.requested_scopes.map((scope,i)=><span className="rounded-lg bg-blue-50 px-2 py-1 text-xs font-medium text-blue-900" key={`requested-${i}`}>{scope.classLevel.startsWith('exam:')?'Requested: Exam · '+teacherScopeLabel(scope.classLevel):'Requested: Class '+scope.classLevel} · {scope.subject} · {scope.workType}</span>)}</div>
 {p.qualifications.map((q,i)=><p key={i}>{q.title} · {q.institution} · {q.year}</p>)}
 <section aria-label={`Resume records for ${p.display_name}`} className="border border-slate-200 bg-white p-3">
  <h4 className="text-sm font-semibold text-slate-800">Submitted Resume Records</h4>
  {p.resumes.length===0?<p className="mt-1 text-sm text-slate-500">No resume on record.</p>:
   <ul className="mt-2 space-y-1">{p.resumes.map(doc=><li key={doc.id} className="break-all text-sm text-slate-700">{doc.original_filename} · <span className="text-xs text-slate-500">Verification: {doc.verification_status}</span></li>)}</ul>}
  {p.resumes.length>0&&<TeacherResumeScanSummary teacherUserId={p.user_id}/>}
  <p className="mt-2 text-xs text-slate-500">Metadata only here. Open review controls to inspect documents with a clean scan.</p>
 </section>
 {!p.archived_at&&capabilities?.registration===true&&(p.status==='pending'||p.status==='rejected')&&<button type="button" disabled={busy||editing!==null} className="mr-2 border border-blue-600 bg-white px-2 py-1.5 font-semibold text-blue-900 disabled:opacity-50" onClick={()=>{setSelected(null);selectedRef.current=null;setEditing(p.user_id);setError('');setApprovalNotice('');}}>Edit / Complete Application</button>}
 {editing===p.user_id&&<AdminApplicationEdit key={p.user_id+'-'+p.revision} p={p} busy={busy} allowAdvanced={allowAdvanced} allowAnalytics={allowAnalytics} onSave={(profile,qualifications,requested,applicationReason,submit,editReason)=>saveApplicationEdit(p,profile,qualifications,requested,applicationReason,submit,editReason)} onCancel={()=>setEditing(null)}/>}
 <button disabled={busy||editing!==null} className="rounded-xl bg-sky-900 px-2 py-1.5 font-semibold text-white" onClick={()=>{if(decisionInFlight.current)return;setSelected(p.user_id);selectedRef.current=p.user_id;setError('');setBulkNotice('');setApprovalNotice('');setEvidenceInspected(false);setRevokeIds([]);setReason('');setVerificationRef('');setVerifiedRevision(null);setQuickClasses([]);setQuickWork([]);setQuickSubject('Social Science');setScopes([]); /* Never pre-authorize applicant-requested scopes; reviewer selects each grant. */
 if(p.status==='pending'&&p.submitted_at)void teacherCall<unknown>('teacher_v2_verification_status',{
   p_teacher_user_id:p.user_id,p_profile_revision:p.revision
 }).then(recorded=>{if(selectedRef.current===p.user_id&&recorded===true)setVerifiedRevision(p.revision);})
 .catch(()=>{if(selectedRef.current===p.user_id)setError('Verification status unavailable. Confirm backend activation before reviewing.');});}} data-testid="teacher-review">{p.status==='pending'&&p.submitted_at?'Review & Approve Teacher':'Review profile and access'}</button>
 {selected===p.user_id&&<div className="space-y-2"><TeacherRegistrationEvidence key={p.user_id+":"+p.revision} userId={p.user_id} revision={p.revision}/>{p.resumes.length>0&&<TeacherCleanResumeReview key={p.user_id+":"+p.revision+":resumes"} teacherUserId={p.user_id}/> }<div className="flex flex-wrap items-center justify-between gap-2 border border-blue-100 bg-blue-50 p-3"><p className="text-sm font-semibold text-blue-950">Review & Access Controls</p><button type="button" disabled={busy} className="rounded-sm border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-900 disabled:opacity-40" onClick={()=>{if(decisionInFlight.current)return;if((reason.trim()||verificationRef.trim()||scopes.length||revokeIds.length)&&!window.confirm('Close review and discard unsaved selections? Saved server decisions will remain.'))return;selectedRef.current=null;setSelected(null);setReason('');setVerificationRef('');setVerifiedRevision(null);setEvidenceInspected(false);setScopes([]);setRevokeIds([]);setQuickClasses([]);setQuickWork([]);setError('');}}>Close Review</button></div><div className="grid min-w-0 gap-3 lg:grid-cols-2"><div className="min-w-0">{teacherPhotoUiEnabled&&<TeacherReviewPrivatePhoto teacherUserId={p.user_id}/>}</div><section className="min-w-0 border border-blue-100 bg-white p-3"><h4 className="mb-2 font-bold text-blue-950">Decision & Notes</h4><label className="block text-sm font-semibold">Decision reason (shown to teacher)<textarea maxLength={1000} rows={3} className="mt-1 block w-full rounded-sm border border-blue-200 p-2" value={reason} onChange={e=>setReason(e.target.value)}/></label></section></div>
 {p.status==='pending'&&!p.submitted_at&&<p role="status" className="rounded-sm border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Draft only: the teacher must submit the current application and accept all required declarations before verification or approval.</p>}
 {p.status==='pending'&&p.submitted_at&&<>
 <div className="space-y-2 border border-slate-200 bg-white p-3">
  <label className="block text-sm font-medium">Opaque verification case reference (no ID numbers)
   <input className="mt-1 block w-full rounded border p-2" autoComplete="off" maxLength={240} disabled={busy||verifiedRevision===p.revision} value={verificationRef} onChange={e=>setVerificationRef(e.target.value)} placeholder="Internal case reference, not identity data"/>
  </label>
  {verifiedRevision!==p.revision&&<button type="button" disabled={busy} onClick={()=>setVerificationRef("KSOL-REVIEW-"+p.user_id.slice(0,8)+"-R"+p.revision)} className="rounded-sm border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-900">Generate internal case reference</button>}
  <p className="text-xs text-slate-600">The reference labels this review only; it does not verify identity. Check the evidence yourself before confirming.</p>
  {verifiedRevision!==p.revision&&<label className="flex items-start gap-2 rounded-lg bg-blue-50 p-3 text-sm font-medium text-blue-950"><input type="checkbox" className="mt-1" checked={evidenceInspected} disabled={busy} onChange={e=>setEvidenceInspected(e.target.checked)}/>I independently inspected the identity evidence for this application revision.</label>}
  <button type="button" disabled={busy||verifiedRevision===p.revision||!evidenceInspected||verificationRef.trim().length<12||reason.trim().length<12} onClick={()=>void recordVerification(p.user_id,p.revision)} className="rounded-xl bg-blue-700 px-2 py-1.5 font-semibold text-white disabled:opacity-50" data-testid="teacher-verify-identity">Record independent verification only</button>
  {verifiedRevision===p.revision?<p role="status" className="text-sm text-emerald-800">Server verification recorded for revision {p.revision}. Ready to approve selected permissions.</p>:
  <p className="text-xs text-slate-600">Inspect evidence independently first. A checked box is not proof; the server must record a revision-bound verification before approval.</p>}
 </div>
 {quickPicker(p)}{permissionMatrix()}
 {error&&<p role="alert" className="rounded-sm border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
 <p role="status" className="rounded-sm border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">No class or subject is approved by default. {verifiedRevision===p.revision?"Identity verified. ":evidenceInspected&&verificationRef.trim().length>=12?"Identity evidence ready to record. ":"Confirm identity evidence and enter a case reference (12+ characters). "}{reason.trim().length<12?"Enter a decision reason of at least 12 characters. ":"Decision reason ready. "}{scopes.length===0?"Select at least one permission.":scopes.length+" permissions selected."}</p>
 {verifiedRevision!==p.revision&&<button type="button" disabled={busy||capabilities?.registration!==true||!evidenceInspected||verificationRef.trim().length<12||reason.trim().length<12||scopes.length===0||!scopes.every(s=>workOptions.some(w=>w.enabled&&w.key===s.workType))} onClick={()=>void verifyAndApprove(p)} className="mr-2 mt-2 w-full rounded-xl bg-emerald-700 px-4 py-3 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto" data-testid="teacher-verify-and-approve">{busy?'Processing…':'Verify & Approve Teacher'}</button>}
 {verifiedRevision===p.revision&&<button type="button" disabled={busy||capabilities?.registration!==true||scopes.length===0||reason.trim().length<12||!scopes.every(s=>workOptions.some(w=>w.enabled&&w.key===s.workType))} onClick={()=>void verifyAndApprove(p)} className="mr-2 mt-2 rounded-xl bg-emerald-700 px-4 py-3 font-bold text-white disabled:opacity-50 disabled:cursor-not-allowed" data-testid="teacher-approve">{busy?"Processing…":"Approve verified teacher"}</button>}
 <button disabled={busy||reason.trim().length<12} onClick={()=>void act(()=>teacherCall('teacher_v2_review',{p_user_id:p.user_id,p_revision:p.revision,p_decision:'reject',p_reason:reason,p_verified:false,p_assignments:[]}))} className="mr-2 mt-2 border border-red-300 bg-white px-4 py-3 font-semibold text-red-800 disabled:opacity-50" data-testid="teacher-reject">Reject application</button></>}
 {p.status==='approved'&&<>{existingPermissions(p)}{quickPicker(p)}{permissionMatrix()}<button type="button" data-testid="teacher-bulk-save" disabled={busy||reason.trim().length<12||!scopes.some(s=>!p.assignments.some(a=>a.status==='active'&&a.class_level===s.classLevel&&a.subject===s.subject&&a.work_type===s.workType))} className="rounded-xl bg-blue-700 px-4 py-3 font-bold text-white disabled:opacity-40" onClick={()=>void saveBulkGrants(p)}>Save selected permissions</button>{scopes.map((s,i)=><button key={i} disabled={busy||reason.trim().length<12} onClick={()=>void act(()=>teacherCall('teacher_v2_set_assignment',{p_teacher_user_id:p.user_id,p_class_level:s.classLevel,p_subject:s.subject,p_work_type:s.workType,p_action:'grant',p_reason:reason}))}>Assign class {s.classLevel} · {s.subject} · {s.workType}</button>)}<button disabled={busy||reason.trim().length<12} onClick={()=>void act(()=>teacherCall('teacher_v2_suspend',{p_user_id:p.user_id,p_reason:reason}))}>Suspend Teacher (Withdraw Approval)</button></>}
 {!p.archived_at&&p.status==='suspended'&&<button disabled={busy||reason.trim().length<12} onClick={()=>void act(()=>teacherCall('teacher_v2_restore',{p_user_id:p.user_id,p_reason:reason}))}>Restore Approval Status (no permissions)</button>}
 <section className="space-y-2 border border-red-200 bg-red-50/40 p-3"><h4 className="font-bold text-red-900">Service & Application Controls</h4><p className="text-xs text-slate-600">Enter the decision reason above. Suspend is temporary; termination and dismissal close teacher access and preserve the record. Delete is a recoverable archive. Restoration never restores permissions automatically.</p><div className="flex flex-wrap gap-2">{!p.archived_at&&<>{(p.status==='approved'||p.status==='suspended')&&<><button type="button" disabled={busy||reason.trim().length<12} onClick={()=>void serviceDecision(p,'terminated')} className="rounded-sm border border-red-500 bg-white px-3 py-2 text-sm font-semibold text-red-800 disabled:opacity-40">Terminate</button><button type="button" disabled={busy||reason.trim().length<12} onClick={()=>void serviceDecision(p,'dismissed')} className="rounded-lg bg-red-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">Dismiss</button></>}<button type="button" disabled={busy||reason.trim().length<12} onClick={()=>void serviceDecision(p,'deleted')} className="rounded-sm border border-red-300 bg-white px-3 py-2 text-sm font-semibold text-red-800 disabled:opacity-40">Delete / Archive Application</button></>}{p.archived_at&&<button type="button" disabled={busy||reason.trim().length<12} onClick={()=>void serviceDecision(p,'restore')} className="rounded-sm border border-blue-300 bg-white px-3 py-2 text-sm font-semibold text-blue-900 disabled:opacity-40">Restore Record Only</button>}</div></section>
 {p.assignments.map(a=><p key={a.id}>{a.class_level} · {a.subject} · {a.work_type} · {a.status} {a.status==='active'&&<button disabled={busy||reason.trim().length<12} onClick={()=>void act(()=>teacherCall('teacher_v2_set_assignment',{p_teacher_user_id:p.user_id,p_class_level:a.class_level,p_subject:a.subject,p_work_type:a.work_type,p_action:'revoke',p_reason:reason}))}>Revoke {a.class_level} · {a.subject} · {a.work_type}</button>}</p>)}
 <TeacherAuditTimeline key={user.id+":"+p.user_id} teacherId={p.user_id}/></div>}</article>)}
 {!rows.length&&<p>No matching teachers.</p>}<button disabled={busy||page===0} onClick={()=>setPage(page-1)} className="mr-2 rounded-sm border border-blue-200 bg-white px-3 py-2 text-sm disabled:opacity-40">Previous page</button><button disabled={busy||rows.length<25} onClick={()=>setPage(page+1)} className="rounded-sm border border-blue-200 bg-white px-3 py-2 text-sm disabled:opacity-40">Next page</button></>}
 {ready&&error&&<p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}{approvalNotice&&<p role="status" className="border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{approvalNotice}</p>}{bulkNotice&&<p role="status" className="border border-blue-200 bg-blue-50 p-3 text-sm">{bulkNotice}</p>}
 {ready&&<details className="border border-blue-100 bg-white p-3"><summary className="cursor-pointer font-semibold text-blue-900">Academic content review — materials and tests</summary> {ready&&teacherAdvancedEnabled&&capabilities?.registration===true&&capabilities.materials===true&&<AdminTeacherMaterialReviewWorkspace key={user.id} userId={user.id}/>}
 {ready&&allowAdvanced&&<AdminTeacherAssessmentReviewWorkspace key={'assessment-'+user.id} userId={user.id}/>}</details>}</section>;
}
