import React,{useEffect,useState} from 'react';
import {requireSupabase} from '../lib/supabase';
type Program={id:string;title_en:string;title_hi:string;category_id:string;status:string};
type Subject={id:string;program_id:string;title_en:string;title_hi:string;status:string};
type Chapter={id:string;subject_id:string;title_en:string;title_hi:string;status:string};
export type CatalogueSelection={catalogue_program_id:string|null;catalogue_subject_id:string|null;catalogue_chapter_id:string|null};
export function AdminCataloguePicker({value,onChange}:{value:CatalogueSelection;onChange:(next:CatalogueSelection)=>void}){
 const [programs,setPrograms]=useState<Program[]>([]),[subjects,setSubjects]=useState<Subject[]>([]),[chapters,setChapters]=useState<Chapter[]>([]),[error,setError]=useState('');
 useEffect(()=>{let active=true;void (async()=>{try{const db=requireSupabase();const [p,s,c]=await Promise.all([db.from('academic_catalogue_programs').select('id,title_en,title_hi,category_id,status').neq('status','archived').order('position'),db.from('academic_catalogue_subjects').select('id,program_id,title_en,title_hi,status').neq('status','archived').order('position'),db.from('academic_catalogue_chapters').select('id,subject_id,title_en,title_hi,status').neq('status','archived').order('position')]);const failure=[p,s,c].find(x=>x.error);if(failure?.error)throw failure.error;if(active){setPrograms((p.data||[]) as Program[]);setSubjects((s.data||[]) as Subject[]);setChapters((c.data||[]) as Chapter[]);}}catch(e){if(active)setError(e instanceof Error?e.message:'Catalogue load failed.');}})();return()=>{active=false;};},[]);
 const field='w-full rounded border border-indigo-200 bg-white p-2 text-xs';
 const options=(rows:{id:string;title_en:string;title_hi:string}[])=>rows.map(x=><option key={x.id} value={x.id}>{x.title_en}{x.title_hi?' / '+x.title_hi:''}</option>);
 return <fieldset className="grid gap-2 rounded border border-indigo-200 bg-indigo-50 p-2 sm:grid-cols-3"><legend className="px-1 text-xs font-bold text-indigo-900">Universal Catalogue (optional)</legend>
 <label className="text-xs font-semibold">Class / Course / Exam<select className={field} value={value.catalogue_program_id||''} onChange={e=>onChange({catalogue_program_id:e.target.value||null,catalogue_subject_id:null,catalogue_chapter_id:null})}><option value="">Legacy selection / कोई चयन नहीं</option>{options(programs)}</select></label>
 <label className="text-xs font-semibold">Subject<select className={field} value={value.catalogue_subject_id||''} disabled={!value.catalogue_program_id} onChange={e=>onChange({...value,catalogue_subject_id:e.target.value||null,catalogue_chapter_id:null})}><option value="">Select subject</option>{options(subjects.filter(x=>x.program_id===value.catalogue_program_id))}</select></label>
 <label className="text-xs font-semibold">Chapter / Topic<select className={field} value={value.catalogue_chapter_id||''} disabled={!value.catalogue_subject_id} onChange={e=>onChange({...value,catalogue_chapter_id:e.target.value||null})}><option value="">Select chapter</option>{options(chapters.filter(x=>x.subject_id===value.catalogue_subject_id))}</select></label>
 {error&&<p className="text-[10px] text-amber-800 sm:col-span-3">Catalogue unavailable: {error} Existing class/subject/chapter fields remain usable.</p>}
 </fieldset>;
}
