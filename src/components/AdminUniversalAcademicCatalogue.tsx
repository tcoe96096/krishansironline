import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {requireSupabase} from '../lib/supabase';
import {BookOpen,GraduationCap,Layers3,Plus,RefreshCw,Archive,Globe,AlertCircle} from 'lucide-react';

type Status='draft'|'published'|'archived';
type Category={id:string;slug:string;title_en:string;title_hi:string;status:Status;position:number};
type Program={id:string;category_id:string;slug:string;program_type:'class'|'course'|'degree'|'exam'|'training'|'custom';title_en:string;title_hi:string;status:Status;position:number};
type Subject={id:string;program_id:string;slug:string;title_en:string;title_hi:string;status:Status;position:number};
type Chapter={id:string;subject_id:string;slug:string;chapter_number:number|null;title_en:string;title_hi:string;summary_en:string;summary_hi:string;status:Status;position:number};
type Tab='categories'|'programs'|'subjects'|'chapters';
const slugify=(s:string)=>s.toLowerCase().normalize('NFKD').replace(/[\\u0300-\\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
const input='w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm';
const button='inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold disabled:opacity-50';
export function AdminUniversalAcademicCatalogue(){
 const [tab,setTab]=useState<Tab>('categories');
 const [categories,setCategories]=useState<Category[]>([]),[programs,setPrograms]=useState<Program[]>([]),[subjects,setSubjects]=useState<Subject[]>([]),[chapters,setChapters]=useState<Chapter[]>([]);
 const [loading,setLoading]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [categoryId,setCategoryId]=useState(''),[programId,setProgramId]=useState(''),[subjectId,setSubjectId]=useState('');
 const [en,setEn]=useState(''),[hi,setHi]=useState(''),[slug,setSlug]=useState(''),[kind,setKind]=useState<Program['program_type']>('course'),[number,setNumber]=useState('');
 const [editing,setEditing]=useState<{table:Tab;id:string}|null>(null);
 const reset=()=>{setEn('');setHi('');setSlug('');setNumber('');setEditing(null);};
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  try{const db=requireSupabase();
   const [a,b,c,d]=await Promise.all([
    db.from('academic_catalogue_categories').select('*').order('position').order('title_en'),
    db.from('academic_catalogue_programs').select('*').order('position').order('title_en'),
    db.from('academic_catalogue_subjects').select('*').order('position').order('title_en'),
    db.from('academic_catalogue_chapters').select('*').order('position').order('title_en')
   ]);
   const failure=[a,b,c,d].find(x=>x.error);if(failure?.error)throw failure.error;
   setCategories((a.data||[]) as Category[]);setPrograms((b.data||[]) as Program[]);setSubjects((c.data||[]) as Subject[]);setChapters((d.data||[]) as Chapter[]);
   if(!categoryId&&a.data?.[0])setCategoryId(a.data[0].id);
   if(!programId&&b.data?.[0])setProgramId(b.data[0].id);
   if(!subjectId&&c.data?.[0])setSubjectId(c.data[0].id);
  }catch(e){setError(e instanceof Error?e.message:'Catalogue unavailable. Check whether the approved database migration has been applied.');}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 const activePrograms=useMemo(()=>programs.filter(x=>x.category_id===categoryId),[programs,categoryId]);
 const activeSubjects=useMemo(()=>subjects.filter(x=>x.program_id===programId),[subjects,programId]);
 const activeChapters=useMemo(()=>chapters.filter(x=>x.subject_id===subjectId),[chapters,subjectId]);
 const save=async()=>{
  if(!en.trim()||!hi.trim()){setError('English और हिन्दी दोनों नाम भरें।');return;}
  const db=requireSupabase();setSaving(true);setError('');setNotice('');
  const common={title_en:en.trim(),title_hi:hi.trim(),slug:slugify(slug||en)};
  try{
   if(!common.slug)throw Error('Valid English slug required.');
   if(tab==='categories'){
    const payload={...common,description_en:'',description_hi:'',status:'draft' as Status};
    const q=editing?db.from('academic_catalogue_categories').update(payload).eq('id',editing.id):db.from('academic_catalogue_categories').insert(payload);
    const {error}=await q; if(error)throw error;
   }else if(tab==='programs'){
    if(!categoryId)throw Error('पहले Category बनाएं और चुनें।');
    const payload={...common,category_id:categoryId,program_type:kind,status:'draft' as Status};
    const q=editing?db.from('academic_catalogue_programs').update(payload).eq('id',editing.id):db.from('academic_catalogue_programs').insert(payload);
    const {error}=await q;if(error)throw error;
   }else if(tab==='subjects'){
    if(!programId)throw Error('पहले Programme बनाएं और चुनें।');
    const payload={...common,program_id:programId,status:'draft' as Status};
    const q=editing?db.from('academic_catalogue_subjects').update(payload).eq('id',editing.id):db.from('academic_catalogue_subjects').insert(payload);
    const {error}=await q;if(error)throw error;
   }else{
    if(!subjectId)throw Error('पहले Subject बनाएं और चुनें।');
    const payload={...common,subject_id:subjectId,chapter_number:number?Math.max(1,Number(number)||1):null,summary_en:'',summary_hi:'',topics:[],learning_outcomes:[],status:'draft' as Status};
    const q=editing?db.from('academic_catalogue_chapters').update(payload).eq('id',editing.id):db.from('academic_catalogue_chapters').insert(payload);
    const {error}=await q;if(error)throw error;
   }
   reset();setNotice('Draft record Supabase में सुरक्षित हुआ। अभी public नहीं है।');await load();
  }catch(e){setError(e instanceof Error?e.message:'Save failed. Check Admin permissions and migration status.');}
  finally{setSaving(false);}
 };
 const edit=(table:Tab,row:Category|Program|Subject|Chapter)=>{
  setTab(table);setEditing({table,id:row.id});setEn(row.title_en);setHi(row.title_hi);setSlug(row.slug);
  if(table==='programs'){const x=row as Program;setCategoryId(x.category_id);setKind(x.program_type);}
  if(table==='subjects')setProgramId((row as Subject).program_id);
  if(table==='chapters'){const x=row as Chapter;setSubjectId(x.subject_id);setNumber(x.chapter_number?String(x.chapter_number):'');}
 };
 const archive=async(table:Tab,id:string)=>{
  if(!window.confirm('इस record को archive करें? इसे delete नहीं किया जाएगा।'))return;
  setSaving(true);setError('');
  try{const {error}=await requireSupabase().from('academic_catalogue_'+table).update({status:'archived'}).eq('id',id);if(error)throw error;setNotice('Record archived.');await load();}
  catch(e){setError(e instanceof Error?e.message:'Archive failed.');}finally{setSaving(false);}
 };
 const publish=async(table:Tab,id:string)=>{
  if(!window.confirm('केवल Super Admin के लिए: इस record को public करें?'))return;
  setSaving(true);setError('');
  try{const {error}=await requireSupabase().from('academic_catalogue_'+table).update({status:'published'}).eq('id',id);if(error)throw error;setNotice('Published record updated.');await load();}
  catch(e){setError(e instanceof Error?e.message:'Publish denied. Super Admin permission required.');}finally{setSaving(false);}
 };
 const tabs:[Tab,string,string][]=[['categories','Categories','श्रेणियाँ'],['programs','Classes & Courses','कक्षा एवं कोर्स'],['subjects','Subjects','विषय'],['chapters','Chapters / Topics','अध्याय / टॉपिक']];
 const rows=(tab==='categories'?categories:tab==='programs'?programs:tab==='subjects'?subjects:chapters) as (Category|Program|Subject|Chapter)[];
 const titleFor=(id:string,items:{id:string;title_en:string}[])=>items.find(x=>x.id===id)?.title_en||'';
 return <section className="space-y-4 rounded-2xl border border-indigo-100 bg-white p-3 sm:p-5">
  <header className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-wider text-indigo-700">Universal Academic Catalogue</p><h2 className="text-xl font-extrabold text-slate-900">सभी प्रकार की Classes और Courses</h2><p className="text-xs text-slate-500">School · Competitive Exams · Higher Education · Professional · Custom</p></div><button className={button} onClick={()=>void load()} disabled={loading||saving}><RefreshCw size={14}/> Refresh</button></header>
  <nav className="flex flex-wrap gap-1 border-b pb-2">{tabs.map(([id,enLabel,hiLabel])=><button key={id} type="button" onClick={()=>{setTab(id);reset();}} className={'rounded-lg px-3 py-2 text-xs font-bold '+(tab===id?'bg-indigo-700 text-white':'bg-slate-100 text-slate-700')}>{enLabel}<span className="ml-1 opacity-75">{hiLabel}</span></button>)}</nav>
  {error&&<div role="alert" className="flex gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-800"><AlertCircle size={16}/><span>{error}</span></div>}
  {notice&&<p role="status" className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</p>}
  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
   <div className="space-y-3 rounded-xl border border-slate-200 p-3">
    <h3 className="flex items-center gap-2 font-bold text-slate-800"><Plus size={16}/> {editing?'Edit':'Add'} {tabs.find(x=>x[0]===tab)?.[1]}</h3>
    {tab==='programs'&&<><label className="block text-xs font-bold">Category<select className={input} value={categoryId} onChange={e=>setCategoryId(e.target.value)}><option value="">Select Category</option>{categories.filter(x=>x.status!=='archived').map(x=><option key={x.id} value={x.id}>{x.title_en}</option>)}</select></label><label className="block text-xs font-bold">Programme Type<select className={input} value={kind} onChange={e=>setKind(e.target.value as Program['program_type'])}>{[['class','School Class'],['course','Course'],['degree','Degree'],['exam','Competitive Exam'],['training','Professional Training'],['custom','Custom']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></>}
    {tab==='subjects'&&<label className="block text-xs font-bold">Class / Course / Programme<select className={input} value={programId} onChange={e=>setProgramId(e.target.value)}><option value="">Select Programme</option>{programs.filter(x=>x.status!=='archived').map(x=><option key={x.id} value={x.id}>{x.title_en} · {titleFor(x.category_id,categories)}</option>)}</select></label>}
    {tab==='chapters'&&<><label className="block text-xs font-bold">Subject<select className={input} value={subjectId} onChange={e=>setSubjectId(e.target.value)}><option value="">Select Subject</option>{subjects.filter(x=>x.status!=='archived').map(x=><option key={x.id} value={x.id}>{x.title_en} · {titleFor(x.program_id,programs)}</option>)}</select></label><label className="block text-xs font-bold">Chapter Number<input className={input} type="number" min="1" value={number} onChange={e=>setNumber(e.target.value)}/></label></>}
    <label className="block text-xs font-bold">Name (English)<input className={input} value={en} onChange={e=>{setEn(e.target.value);if(!slug||slug===slugify(en))setSlug(slugify(e.target.value));}} maxLength={200}/></label>
    <label className="block text-xs font-bold">नाम (हिन्दी)<input className={input} value={hi} onChange={e=>setHi(e.target.value)} maxLength={200}/></label>
    <label className="block text-xs font-bold">Unique Slug<input className={input} value={slug} onChange={e=>setSlug(e.target.value)} placeholder="e.g. ugc-net-education"/></label>
    <div className="flex gap-2"><button type="button" className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50" disabled={saving} onClick={()=>void save()}>{saving?'Saving…':'Save Draft'}</button>{editing&&<button type="button" className={button} onClick={reset}>Cancel edit</button>}</div>
    <p className="text-[10px] leading-4 text-slate-500">सभी नए records Draft रहेंगे। Public website पर अपने-आप प्रकाशित नहीं होंगे।</p>
   </div>
   <div className="space-y-2">
    <h3 className="font-bold text-slate-800">Existing Records ({rows.length})</h3>
    {loading?<p className="text-xs text-slate-500">Loading…</p>:rows.length===0?<p className="rounded-lg border border-dashed p-5 text-center text-xs text-slate-500">इस section में अभी कोई record नहीं है।</p>:rows.map(row=><article key={row.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-3"><div className="min-w-0 flex-1"><b className="block text-sm text-slate-800">{row.title_en}</b><span className="block text-xs text-slate-500">{row.title_hi} · {row.slug}</span><span className="text-[10px] uppercase text-slate-500">{row.status}{'program_type' in row?' · '+row.program_type:''}</span></div><button type="button" className={button} disabled={saving} onClick={()=>edit(tab,row)}>Edit</button>{row.status!=='published'&&<button type="button" className={button} disabled={saving} onClick={()=>void publish(tab,row.id)}><Globe size={13}/> Publish</button>}{row.status!=='archived'&&<button type="button" className={button} disabled={saving} onClick={()=>void archive(tab,row.id)}><Archive size={13}/> Archive</button>}</article>)}
   </div>
  </div>
  <footer className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[[categories.length,'Categories'],[programs.length,'Programmes'],[subjects.length,'Subjects'],[chapters.length,'Chapters']].map(([n,l])=><div key={String(l)} className="rounded-xl bg-slate-50 p-3"><b className="text-xl">{n}</b><span className="block text-[10px] text-slate-500">{l}</span></div>)}</footer>
 </section>;
}
