import {downloadPrivateFile} from '../services/driveFiles';
import React,{useEffect,useState} from 'react';
import {teacherCall} from '../services/teacherManagement';
type CleanDocument={id:string;path:string;filename:string;size:number;sha256:string;status:'pending'|'verified'|'rejected'};
function validDocument(d:unknown):d is CleanDocument{
 if(!d||typeof d!=='object')return false;
 const x=d as CleanDocument;
 return typeof x.id==='string'&&/^[0-9a-f-]{36}$/.test(x.id)&&typeof x.path==='string'&&/^[0-9a-f-]{36}[/][0-9a-f-]{36}[.](pdf|docx)$/.test(x.path)&&x.path.split('/')[1].split('.')[0]===x.id&&typeof x.filename==='string'&&Number.isSafeInteger(x.size)&&x.size>0&&x.size<=5242880&&typeof x.sha256==='string'&&/^[0-9a-f]{64}$/.test(x.sha256)&&['pending','verified','rejected'].includes(x.status);
}
export function TeacherCleanResumeReview({teacherUserId}:{teacherUserId:string}){
 const [docs,setDocs]=useState<CleanDocument[]>([]),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState(''),[reload,setReload]=useState(0),[selected,setSelected]=useState<CleanDocument|null>(null),[reason,setReason]=useState('');
 useEffect(()=>{let active=true;setDocs([]);setLoaded(false);setSelected(null);setReason('');setError('');void teacherCall<unknown>('teacher_resume_admin_clean_list',{p_teacher_user_id:teacherUserId}).then(data=>{if(!active)return;if(!Array.isArray(data)||!data.every(validDocument)||data.some(d=>!d.path.startsWith(teacherUserId+'/')))throw Error('Invalid document response');setDocs(data);setLoaded(true);}).catch(()=>{if(active)setError('Clean document review unavailable.');});return()=>{active=false;};},[teacherUserId,reload]);
 const download=async(d:CleanDocument)=>{
  if(busy)return;setBusy(true);setError('');setNotice('');setSelected(null);setReason('');
  try{
   const {data,error}=await downloadPrivateFile('teacher-resumes-private',d.path,d.path.endsWith('.pdf')?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document');if(error||!data||data.size!==d.size)throw Error('Private document download denied or size changed.');
   const bytes=await data.arrayBuffer(),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
   if(digest!==d.sha256)throw Error('Document hash does not match clean scan. Do not review.');
   const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));const a=document.createElement('a');a.href=url;a.download='teacher-resume-'+d.id+'.'+d.path.split('.').pop();a.rel='noopener';document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),60000);
   if(d.status==='pending')setSelected(d);setNotice('Clean scan hash matched. Review the downloaded document independently. A clean scan does not guarantee authenticity or complete safety.');
  }catch(e){setError(e instanceof Error?e.message:'Download failed.');}finally{setBusy(false);}
 };
 const review=async(decision:'verified'|'rejected')=>{
  if(busy||!selected||reason.trim().length<12)return;
  if(!window.confirm('Record your independent document review? This does not approve the teacher.'))return;
  setBusy(true);setError('');try{const ok=await teacherCall<boolean>('teacher_resume_admin_review',{p_id:selected.id,p_sha256:selected.sha256,p_decision:decision,p_reason:reason.trim()});if(ok!==true)throw Error('Review was not confirmed.');setNotice('Document review saved. Refresh the main teacher record to update its summary.');setReload(n=>n+1);}catch(e){setError(e instanceof Error?e.message:'Review failed.');}finally{setBusy(false);}
 };
 return <section aria-label="Clean resume review" className="space-y-3 rounded-xl border border-violet-200 bg-white p-3"><h4 className="text-sm font-bold text-violet-900">Independent Resume Review</h4><p className="text-xs text-slate-600">Only submitted documents with a recorded clean scan are available. Downloads are hash-checked; files are never automatically opened.</p>{loaded&&!docs.length&&<p className="text-xs text-slate-500">No clean submitted resumes available.</p>}{docs.map(d=><div key={d.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-violet-100 p-2 text-xs"><span className="min-w-0 flex-1 break-all">{d.filename} · {d.status}</span><button type="button" disabled={busy} className="rounded-lg border border-violet-300 px-3 py-2 font-semibold text-violet-900 disabled:opacity-50" onClick={()=>void download(d)}>Download clean file</button></div>)}{selected&&<div className="space-y-2 rounded-lg bg-violet-50 p-3"><label className="block text-xs font-semibold">Independent review reason<textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={1000} className="mt-1 block w-full rounded border border-violet-200 bg-white p-2" placeholder="Record findings after inspecting the document (at least 12 characters)"/></label><div className="flex gap-2"><button type="button" disabled={busy||reason.trim().length<12} onClick={()=>void review('verified')} className="rounded bg-violet-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Mark verified</button><button type="button" disabled={busy||reason.trim().length<12} onClick={()=>void review('rejected')} className="rounded border border-rose-300 bg-white px-3 py-2 text-xs font-semibold text-rose-900 disabled:opacity-50">Reject document</button></div></div>}{notice&&<p role="status" className="text-xs text-slate-700">{notice}</p>}{error&&<p role="alert" className="text-xs text-rose-700">{error}</p>}</section>;
}
