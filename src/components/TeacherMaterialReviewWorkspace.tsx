import {teacherScopeLabel} from '../lib/teacherManagementValidation';
import React,{useEffect,useRef,useState} from 'react';
import {requireSupabase} from '../lib/supabase';
import {teacherCall} from '../services/teacherManagement';
import {type MaterialDraft,type MaterialScope} from '../lib/teacherMaterialDraftModel';
import {isMaterialReview,isOwnMaterialReview,materialReviewNote,confirmedReviewId,reviewColumns,type MaterialReview} from '../lib/teacherMaterialReviewModel';

const button='rounded-lg bg-sky-900 px-3 py-2 text-sm font-bold text-white disabled:opacity-50';
export function TeacherMaterialReviewWorkspace({userId,scopes,drafts}:{userId:string;scopes:MaterialScope[];drafts:MaterialDraft[]}){
 const [rows,setRows]=useState<MaterialReview[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[reload,setReload]=useState(0),[busy,setBusy]=useState(false);
 const [selected,setSelected]=useState('');
 const lock=useRef(false);
 useEffect(()=>{let current=true;setLoading(true);setRows([]);setError('');
  void(async()=>{try{const {data,error:failure}=await requireSupabase().from('teacher_v2_material_reviews').select(reviewColumns).eq('author_id',userId).order('submitted_at',{ascending:false}).limit(100);
   if(failure||!Array.isArray(data)||!data.every(r=>isOwnMaterialReview(r,userId,scopes)))throw new Error('Review backend is unavailable.');
   if(current)setRows(data);
  }catch{if(current)setError('Material review is not available. Private drafts remain usable.');}finally{if(current)setLoading(false);}})();
  return()=>{current=false;};
 },[userId,scopes,reload]);
 const pending=new Set(rows.filter(r=>r.status==='pending').map(r=>r.draft_id));
 const available=drafts.filter(d=>!pending.has(d.id));
 const send=async()=>{const draft=available.find(d=>d.id===selected);if(lock.current||loading||error||!draft||!window.confirm('Send an immutable copy of this saved draft to Super Admin? It will not be published.'))return;
  lock.current=true;setBusy(true);setNotice('');
  try{const id=await teacherCall<unknown>('teacher_v2_submit_material_review',{p_draft_id:draft.id,p_chapter:draft.chapter,p_title:draft.title,p_notes:draft.notes});
   if(!confirmedReviewId(id))throw new Error('Submission was not confirmed.');setNotice('Submitted for editorial review.');setSelected('');setReload(n=>n+1);
  }catch(e){setNotice(e instanceof Error?e.message:'Submission failed.');}finally{lock.current=false;setBusy(false);}
 };
 return <section aria-label="My material review submissions" className="space-y-3 rounded-xl border p-3">
 <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-bold">Submit saved drafts for Admin review</h4><button type="button" disabled={loading||busy} onClick={()=>setReload(n=>n+1)}>Refresh review status</button></div>
 <p className="text-xs text-slate-600">Admin receives a copy. Later private edits do not change a submitted copy. Approval here does not publish to students.</p>
 {loading&&<p role="status">Checking review access…</p>}{error&&<p role="status">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {!loading&&!error&&<><label className="block">Saved draft<select className="mt-1 w-full rounded-lg border p-2" value={selected} disabled={busy} onChange={e=>setSelected(e.target.value)}><option value="">Choose a draft</option>{available.map(d=><option key={d.id} value={d.id}>{d.title} · {teacherScopeLabel(d.class_level)} · {d.subject}</option>)}</select></label><button type="button" className={button} disabled={busy||!available.some(d=>d.id===selected)} onClick={()=>void send()}>Submit to Super Admin</button>
 <p className="text-xs text-slate-500">Latest 100 submissions in your active assignments.</p>{rows.map(r=><article className="rounded-lg border p-2 text-sm" key={r.id}><p className="font-semibold">{r.title}</p><p>{teacherScopeLabel(r.class_level)} · {r.subject} · {r.status==='approved'?'Editorially approved (not published)':r.status==='rejected'?'Returned for revision':'Pending review'}</p>{r.review_note&&<p className="whitespace-pre-wrap break-words">Review note: {r.review_note}</p>}</article>)}</>}
 </section>;
}

function CompetitiveNotesPublication({row}:{row:MaterialReview}){
 const [published,setPublished]=useState<boolean|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const inFlight=useRef(false);
 useEffect(()=>{let current=true;setPublished(null);setError('');void(async()=>{try{const {data,error}=await requireSupabase().from('teacher_competitive_notes').select('published').eq('review_id',row.id).maybeSingle();if(error)throw error;if(current)setPublished(data?.published??false);}catch{if(current)setError('Publication status unavailable.');}})();return()=>{current=false;};},[row.id]);
 const toggle=async()=>{if(inFlight.current||published===null||row.status!=='approved'||!window.confirm(published?'Unpublish these exam notes?':'Publish this approved copy for the exact examination? It becomes visible to students.'))return;
 inFlight.current=true;setBusy(true);setError('');try{
 const client=requireSupabase();const {data:existing,error:readError}=await client.from('teacher_competitive_notes').select('review_id,published').eq('review_id',row.id).maybeSingle();if(readError)throw readError;
 if(Boolean(existing?.published)!==published)throw new Error('Publication changed. Reopen the review to refresh.');
 const desired=!published;
 const q=existing?client.from('teacher_competitive_notes').update({published:desired}).eq('review_id',row.id).eq('published',published):client.from('teacher_competitive_notes').insert({review_id:row.id,exam_id:row.class_level.slice(5),subject:row.subject,chapter:row.chapter,title:row.title,notes:row.notes,published:true});
 const {data,error}=await q.select('published').single();if(error||data?.published!==desired)throw new Error('Publication change not confirmed. Refresh before retrying.');setPublished(desired);
 }catch(e){setError(e instanceof Error?e.message:'Publication failed. Refresh before retrying.');}finally{inFlight.current=false;setBusy(false);}};
 return <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 space-y-2"><p className="text-xs font-semibold text-indigo-950">Exam publication · {published===null?'Checking':published?'Published':'Not published'}</p>{error&&<p role="alert" className="text-sm text-red-800">{error}</p>}<button type="button" disabled={busy||published===null} onClick={()=>void toggle()} className="rounded-lg bg-indigo-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy?'Saving…':published?'Unpublish Exam Notes':'Publish Exam Notes'}</button></div>;
}

export function AdminTeacherMaterialReviewWorkspace({userId}:{userId:string}){
 const [rows,setRows]=useState<MaterialReview[]>([]),[status,setStatus]=useState<'pending'|'approved'|'rejected'>('pending'),[page,setPage]=useState(0),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[reload,setReload]=useState(0);
 const [selected,setSelected]=useState<string|null>(null),[note,setNote]=useState(''),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 useEffect(()=>{let current=true;setLoading(true);setRows([]);setError('');setSelected(null);setNote('');
  void(async()=>{try{
   if(await teacherCall<boolean>('is_super_admin')!==true)throw new Error('Super Admin required.');
   const {data,error:failure}=await requireSupabase().from('teacher_v2_material_reviews').select(reviewColumns).eq('status',status).order('submitted_at',{ascending:false}).order('id',{ascending:false}).range(page*25,page*25+24);
   if(failure||!Array.isArray(data)||!data.every(r=>isMaterialReview(r)&&r.status===status))throw new Error('Review queue is unavailable.');
   if(current)setRows(data);
  }catch{if(current)setError('Unable to verify or load the review queue. Backend activation may be pending.');}finally{if(current)setLoading(false);}})();return()=>{current=false;};
 },[userId,status,page,reload]);
 const decide=async(row:MaterialReview,decision:'approved'|'rejected')=>{
  if(lock.current||loading||error||row.status!=='pending'||row.author_id===userId||selected!==row.id)return;
  let reason:string;try{reason=materialReviewNote(note);}catch(e){setNotice(e instanceof Error?e.message:'Invalid note');return;}
  if(!window.confirm('Record this editorial decision? No material will be published.'))return;
  lock.current=true;setBusy(true);setNotice('');
  try{const id=await teacherCall<unknown>('teacher_v2_decide_material_review',{p_review_id:row.id,p_decision:decision,p_note:reason});
   if(!confirmedReviewId(id,row.id))throw new Error('Decision not confirmed.');setNotice('Editorial decision recorded.');setReload(n=>n+1);
  }catch(e){setNotice(e instanceof Error?e.message:'Decision failed.');}finally{lock.current=false;setBusy(false);}
 };
 return <section className="space-y-3 rounded-2xl border border-sky-200 bg-white p-4" aria-label="Super Admin material review queue">
 <h3 className="font-bold text-sky-950">Teacher Study Material Review</h3><p className="text-xs text-slate-600">Read immutable submitted copies. Editorial approval is separate from student publication.</p>
 <div className="flex flex-wrap gap-2"><label>Review status <select className="rounded border p-2" disabled={busy} value={status} onChange={e=>{setStatus(e.target.value as typeof status);setPage(0);}}><option value="pending">Pending</option><option value="approved">Editorially approved</option><option value="rejected">Returned</option></select></label><button type="button" disabled={busy||loading} onClick={()=>setReload(n=>n+1)}>Refresh queue</button></div>
 {loading&&<p role="status">Checking queue…</p>}{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {!loading&&!error&&<>{!rows.length&&<p>No submissions on this page.</p>}{rows.map(row=><article key={row.id} className="space-y-2 rounded-xl border bg-slate-50 p-3"><p className="font-bold break-words">{row.title}</p><p className="text-sm">{teacherScopeLabel(row.class_level)} · {row.subject} · {row.chapter}</p><p className="text-xs break-all">Author account: {row.author_id} · Submitted: {row.submitted_at}</p><button type="button" disabled={busy} onClick={()=>{setSelected(selected===row.id?null:row.id);setNote('');}}>Read submitted copy</button>{selected===row.id&&<><div className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded border bg-white p-3 text-sm">{row.notes||'No notes'}</div>{row.review_note&&<p className="whitespace-pre-wrap break-words">Review note: {row.review_note}</p>}{row.status==='approved'&&row.class_level.startsWith('exam:')&&<CompetitiveNotesPublication row={row}/>}{row.status==='pending'&&row.author_id!==userId&&<><label>Review note<textarea className="block w-full rounded border p-2" maxLength={1000} disabled={busy} value={note} onChange={e=>setNote(e.target.value)}/></label><div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={busy||note.trim().length<12} onClick={()=>void decide(row,'approved')}>Approve editorial review</button><button type="button" disabled={busy||note.trim().length<12} onClick={()=>void decide(row,'rejected')}>Return for revision</button></div></>}</>}</article>)}
 <div className="flex gap-3"><button type="button" disabled={busy||page===0} onClick={()=>setPage(n=>n-1)}>Previous</button><span>Page {page+1}</span><button type="button" disabled={busy||rows.length<25} onClick={()=>setPage(n=>n+1)}>Next</button></div></>}
 </section>;
}
