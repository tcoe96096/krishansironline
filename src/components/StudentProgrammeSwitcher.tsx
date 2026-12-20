import React,{useCallback,useEffect,useState} from 'react';
import {requireSupabase} from '../lib/supabase';

type Programme={id:string;title_en:string;title_hi:string;program_type:string};
type Enrollment={id:string;programme_id:string;enrollment_status:string};
export const StudentProgrammeSwitcher:React.FC<{studentId:string;en?:boolean;selectedProgrammeId?:string;onSelectProgramme?:(id:string)=>void}> = ({studentId,en=false,selectedProgrammeId='',onSelectProgramme})=>{
 const [programmes,setProgrammes]=useState<Programme[]>([]);
 const [enrollments,setEnrollments]=useState<Enrollment[]>([]);
 const [choice,setChoice]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const load=useCallback(async()=>{
  const db=requireSupabase();
  const [p,e]=await Promise.all([
   db.from('academic_catalogue_programs').select('id,title_en,title_hi,program_type').eq('status','published').order('position').order('title_en'),
   db.from('student_programme_enrollments').select('id,programme_id,enrollment_status').eq('student_id',studentId).order('created_at',{ascending:false})
  ]);
  if(p.error)throw p.error;if(e.error)throw e.error;
  setProgrammes((p.data||[]) as Programme[]);setEnrollments((e.data||[]) as Enrollment[]);
 },[studentId]);
 useEffect(()=>{let live=true;void load().catch(()=>{if(live)setError(en?'Programme enrolments are not available yet.':'कोर्स/प्रोग्राम सुविधा अभी उपलब्ध नहीं है।');});return()=>{live=false;};},[load,en]);
 const request=async()=>{
  if(!choice||busy)return;setBusy(true);setError('');setNotice('');
  try{
   const {data:identity,error:identityError}=await requireSupabase().auth.getUser();
   if(identityError||identity.user?.id!==studentId)throw new Error('Student session verification failed');
   const {error}=await requireSupabase().from('student_programme_enrollments').insert({student_id:studentId,programme_id:choice,enrollment_status:'pending'});
   if(error)throw error;
   setChoice('');setNotice(en?'Request submitted for approval.':'Enrollment अनुरोध स्वीकृति के लिए भेज दिया गया है।');await load();
  }catch(e){setError(e instanceof Error?e.message:(en?'Request failed':'अनुरोध असफल हुआ'));}finally{setBusy(false);}
 };
 const names=new Map(programmes.map(p=>[p.id,p]));
 const active=enrollments.filter(x=>x.enrollment_status==='active');
 const selectedActive=active.find(x=>x.programme_id===selectedProgrammeId)||active[0];
 useEffect(()=>{if(selectedActive&&selectedActive.programme_id!==selectedProgrammeId)onSelectProgramme?.(selectedActive.programme_id);},[selectedActive?.programme_id,selectedProgrammeId,onSelectProgramme]);
 const pending=enrollments.filter(x=>x.enrollment_status==='pending');
 if(!programmes.length&&!enrollments.length&&!error)return null;
 return <section className="space-y-2 rounded-xl border border-indigo-200 bg-white p-3">
  <div><h4 className="text-sm font-extrabold text-slate-900">{en?'My courses & programmes':'मेरे कोर्स और प्रोग्राम'}</h4><p className="text-xs text-slate-500">{en?'Approved programmes are shown here. New requests require administrator approval.':'स्वीकृत प्रोग्राम यहाँ दिखेंगे। नए कोर्स के लिए Admin की स्वीकृति आवश्यक है।'}</p></div>
  {active.length>0?<div className="space-y-1"><label className="block text-xs font-semibold text-slate-700">{en?'Currently viewing programme':'वर्तमान अध्ययन प्रोग्राम'}<select value={selectedActive?.programme_id||''} onChange={e=>onSelectProgramme?.(e.target.value)} className="mt-1 w-full rounded-lg border border-indigo-200 bg-white p-2 text-sm">{active.map(x=><option key={x.id} value={x.programme_id}>{names.get(x.programme_id)?.title_hi||names.get(x.programme_id)?.title_en||x.programme_id} · {names.get(x.programme_id)?.program_type||'programme'}</option>)}</select></label><p className="text-[11px] text-slate-500">{en?'Content lists below are scoped to this active programme where catalogue links exist.':'नीचे की सामग्री सूची इस Active Programme के अनुसार दिखाई जाएगी।'}</p></div>:<p className="text-xs text-slate-500">{en?'No active programme enrollment.':'अभी कोई Active Enrollment नहीं है।'}</p>}
  {pending.length>0&&<p className="text-xs font-semibold text-amber-700">{en?'Pending requests: ':'लंबित अनुरोध: '}{pending.length}</p>}
  {programmes.length>0&&<div className="flex flex-col gap-2 sm:flex-row"><select value={choice} onChange={e=>setChoice(e.target.value)} className="min-w-0 flex-1 rounded-lg border p-2 text-xs"><option value="">{en?'Request another course':'नया कोर्स चुनें'}</option>{programmes.filter(p=>!enrollments.some(x=>x.programme_id===p.id&&x.enrollment_status!=='archived')).map(p=><option key={p.id} value={p.id}>{p.title_hi} / {p.title_en} · {p.program_type}</option>)}</select><button type="button" disabled={!choice||busy} onClick={()=>void request()} className="rounded-lg bg-indigo-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{busy?(en?'Sending…':'भेज रहे हैं…'):(en?'Request enrollment':'Enrollment अनुरोध भेजें')}</button></div>}
  {notice&&<p role="status" className="text-xs text-emerald-700">{notice}</p>}{error&&<p role="alert" className="text-xs text-rose-700">{error}</p>}
 </section>;
};
