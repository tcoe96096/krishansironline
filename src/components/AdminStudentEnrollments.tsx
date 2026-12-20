import React,{useCallback,useEffect,useState} from 'react';
import {requireSupabase} from '../lib/supabase';

type Programme={id:string;title_en:string;title_hi:string;program_type:string;status:string};
type Enrollment={id:string;programme_id:string;enrollment_status:'pending'|'active'|'paused'|'archived';requested_at:string;review_note:string|null};
const label=(p:Programme)=>p.title_hi+' / '+p.title_en+' · '+p.program_type;

export const AdminStudentEnrollments:React.FC<{studentId:string;language?:'hi'|'en'}>=({studentId,language='hi'})=>{
 const en=language==='en';
 const [programmes,setProgrammes]=useState<Programme[]>([]);
 const [rows,setRows]=useState<Enrollment[]>([]);
 const [selected,setSelected]=useState('');
 const [note,setNote]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const load=useCallback(async()=>{
  setError('');
  const db=requireSupabase();
  const [p,e]=await Promise.all([
   db.from('academic_catalogue_programs').select('id,title_en,title_hi,program_type,status').in('status',['published','draft']).order('title_en'),
   db.from('student_programme_enrollments').select('id,programme_id,enrollment_status,requested_at,review_note').eq('student_id',studentId).order('requested_at',{ascending:false})
  ]);
  if(p.error)throw p.error;if(e.error)throw e.error;
  setProgrammes((p.data||[]) as Programme[]);setRows((e.data||[]) as Enrollment[]);
 },[studentId]);
 useEffect(()=>{void load().catch(e=>setError(e.message||'डेटा लोड नहीं हुआ'));},[load]);
 const save=async(id:string,status:Enrollment['enrollment_status'])=>{
  if(busy)return;setBusy(true);setError('');setMessage('');
  try{
   const {data:identity,error:identityError}=await requireSupabase().auth.getUser();
   if(identityError||!identity.user)throw new Error('Admin session required');
   const {error}=await requireSupabase().from('student_programme_enrollments').update({
    enrollment_status:status,reviewed_at:new Date().toISOString(),reviewed_by:identity.user.id,review_note:note.trim()||null,updated_at:new Date().toISOString()
   }).eq('id',id);
   if(error)throw error;
   setMessage(en?'Enrollment updated.':'Enrollment स्थिति अपडेट हुई।');setNote('');await load();
  }catch(e){setError(e instanceof Error?e.message:'Update failed');}finally{setBusy(false);}
 };
 const add=async()=>{
  if(!selected||busy)return;setBusy(true);setError('');setMessage('');
  try{
   const {data:identity,error:identityError}=await requireSupabase().auth.getUser();
   if(identityError||!identity.user)throw new Error('Admin session required');
   const {error}=await requireSupabase().from('student_programme_enrollments').insert({student_id:studentId,programme_id:selected,enrollment_status:'active',reviewed_at:new Date().toISOString(),reviewed_by:identity.user.id,review_note:note.trim()||'Admin assigned'});
   if(error)throw error;setSelected('');setNote('');setMessage(en?'Programme assigned.':'प्रोग्राम असाइन हुआ।');await load();
  }catch(e){setError(e instanceof Error?e.message:'Assignment failed');}finally{setBusy(false);}
 };
 const byId=new Map(programmes.map(p=>[p.id,p]));
 return <section className="space-y-3 rounded-xl border border-indigo-100 bg-white p-3">
  <div><h4 className="text-sm font-extrabold text-slate-900">{en?'Course / Programme Enrollments':'कोर्स / प्रोग्राम Enrollment'}</h4><p className="text-xs text-slate-500">{en?'Manage multiple programmes without changing the legacy student profile.':'पुरानी विद्यार्थी प्रोफाइल बदले बिना कई प्रोग्राम मैनेज करें।'}</p></div>
  {error&&<p role="alert" className="rounded-lg bg-rose-50 p-2 text-xs text-rose-700">{error}</p>}
  {message&&<p role="status" className="rounded-lg bg-emerald-50 p-2 text-xs text-emerald-700">{message}</p>}
  <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
   <select value={selected} onChange={e=>setSelected(e.target.value)} className="min-w-0 rounded-lg border p-2 text-xs"><option value="">{en?'Select a programme':'प्रोग्राम चुनें'}</option>{programmes.map(p=><option key={p.id} value={p.id}>{label(p)} · {p.status}</option>)}</select>
   <button type="button" disabled={!selected||busy} onClick={()=>void add()} className="rounded-lg bg-indigo-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{en?'Assign active':'Active असाइन करें'}</button>
  </div>
  <input value={note} onChange={e=>setNote(e.target.value.slice(0,240))} placeholder={en?'Review note (optional)':'रिव्यू नोट (वैकल्पिक)'} className="w-full rounded-lg border p-2 text-xs"/>
  {rows.length===0?<p className="rounded-lg border border-dashed p-4 text-center text-xs text-slate-500">{en?'No programme enrollments yet.':'अभी कोई Enrollment नहीं है।'}</p>:<div className="space-y-2">{rows.map(row=><article key={row.id} className="space-y-2 rounded-lg border border-slate-200 p-3">
   <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="break-words text-xs font-bold text-slate-800">{byId.get(row.programme_id)?label(byId.get(row.programme_id)!):row.programme_id}</p><p className="text-[10px] text-slate-500">{new Date(row.requested_at).toLocaleDateString()}</p></div><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold">{row.enrollment_status}</span></div>
   {row.review_note&&<p className="text-xs text-slate-500">{row.review_note}</p>}
   <div className="flex flex-wrap gap-1">{(['pending','active','paused','archived'] as const).filter(s=>s!==row.enrollment_status).map(s=><button key={s} type="button" disabled={busy} onClick={()=>void save(row.id,s)} className="rounded-md border px-2 py-1 text-[10px] font-semibold disabled:opacity-50">{s}</button>)}</div>
  </article>)}</div>}
 </section>;
};
