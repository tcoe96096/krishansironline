import {TEACHER_CLASSES} from '../lib/teacherManagementValidation';
import React,{useEffect,useState} from 'react';
import {requireSupabase} from '../lib/supabase';
import {teacherCall} from '../services/teacherManagement';
import {teacherAdvancedEnabled} from '../lib/teacherBetaFlags';
import {isMaterialReview,reviewColumns,type MaterialReview} from '../lib/teacherMaterialReviewModel';
import {reviewedMaterialDocx} from '../lib/reviewedMaterialDocx';
import type {PresentationDetails} from '../services/presentationService';

export function ApprovedTeacherMaterialImport({userId,disabled,onImport}:{userId:string;disabled:boolean;onImport:(details:PresentationDetails,file:File)=>void}){
 const [rows,setRows]=useState<MaterialReview[]>([]),[ready,setReady]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(''),[page,setPage]=useState(0),[reload,setReload]=useState(0),[selected,setSelected]=useState('');
 useEffect(()=>{let active=true;setReady(false);setRows([]);setSelected('');setError('');
 if(!teacherAdvancedEnabled)return;
 setLoading(true);
 void(async()=>{try{
  if(await teacherCall<boolean>('is_super_admin')!==true)return;
  const caps=await teacherCall<Record<string,unknown>>('teacher_v2_beta_capabilities');
  if(caps?.registration!==true||caps.materials!==true)return;
  if(active)setReady(true);
  const {data,error:failure}=await requireSupabase().from('teacher_v2_material_reviews').select(reviewColumns).eq('status','approved').in('class_level',[...TEACHER_CLASSES]).order('submitted_at',{ascending:false}).order('id',{ascending:false}).range(page*25,page*25+24);
  if(failure||!Array.isArray(data)||!data.every(r=>isMaterialReview(r)&&r.status==='approved'))throw new Error('Review queue unavailable.');
  if(active)setRows(data);
 }catch{if(active)setError('Approved teacher material could not be loaded. Existing upload remains available.');}finally{if(active)setLoading(false);}})();return()=>{active=false;};
 },[userId,page,reload]);
 if(!teacherAdvancedEnabled||(!ready&&!error))return null;
 const row=rows.find(r=>r.id===selected);
 const prepare=()=>{
  if(disabled||loading||!row)return;
  try{
   const file=new File([reviewedMaterialDocx(row)],'teacher-material-'+row.id+'.docx',{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
   if(row.chapter.length>150)throw new Error('Chapter exceeds the publication limit of 150 characters. Shorten it in a new review.');
   onImport({class_level:row.class_level,subject:row.subject,chapter:row.chapter,title:row.title},file);
   setError('');
  }catch(e){setError(e instanceof Error?e.message:'Could not prepare Word draft.');}
 };
 return <section className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-3" aria-label="Import approved teacher material">
 <h3 className="font-bold text-sky-950">Import approved teacher notes</h3><p className="text-xs text-slate-600">School material only. Competitive exam drafts remain in the review workspace until exam-specific publication is connected. Prepare a Word source from the approved snapshot. Nothing is uploaded or published until you explicitly select Upload Material. Conversion and preview use the existing library.</p>
 {loading&&<p role="status">Loading approved submissions…</p>}{error&&<p role="alert">{error}</p>}
 <label className="block text-sm">Approved submission<select className="mt-1 w-full rounded border bg-white p-2" disabled={disabled||loading} value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose approved notes</option>{rows.map(r=><option key={r.id} value={r.id}>Class {r.class_level} · {r.subject} · {r.title}</option>)}</select></label>
 {row&&<div className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded border bg-white p-2 text-sm">{row.notes}</div>}
 <div className="flex flex-wrap items-center gap-2"><button type="button" disabled={disabled||loading||!row} onClick={prepare} className="rounded bg-sky-900 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">Prepare private Word draft</button><button type="button" disabled={disabled||loading||page===0} onClick={()=>setPage(p=>p-1)}>Previous</button><button type="button" disabled={disabled||loading||rows.length<25} onClick={()=>setPage(p=>p+1)}>Next</button><button type="button" disabled={disabled||loading} onClick={()=>setReload(n=>n+1)}>Refresh</button></div>
 </section>;
}
