import React,{useEffect,useState} from 'react';
import {requireSupabase} from '../lib/supabase';
import {PPT_CLASSES,PPT_SUBJECTS} from '../services/presentationService';
import {StudyVideoPlayer} from './StudyVideoPlayer';
import {parseStudyVideoLink} from '../lib/studyVideoPolicy';
import {AdminCataloguePicker,type CatalogueSelection} from './AdminCataloguePicker';

type VideoLink={id:string;class_level:string;subject:string;chapter:string;title:string;youtube_id:string|null;provider:'youtube'|'facebook';video_url:string|null;published:boolean;catalogue_program_id?:string|null;catalogue_subject_id?:string|null;catalogue_chapter_id?:string|null};
const columns='id,class_level,subject,chapter,title,youtube_id,provider,video_url,published,catalogue_program_id,catalogue_subject_id,catalogue_chapter_id';
const pageSize=30;
const field='w-full rounded border border-purple-200 bg-white p-2 text-sm';
const btn='rounded border border-purple-200 bg-white px-3 py-2 text-xs font-bold disabled:opacity-50';
const videoUrl=(row:VideoLink)=>row.video_url||(row.youtube_id?'https://www.youtube.com/watch?v='+row.youtube_id:'');
async function readLinks(level:string,page:number,admin:boolean,subject='all'){
 let query=requireSupabase().from('ksol_study_video_links').select(columns).eq('class_level',level);
 if(!admin)query=query.eq('published',true);
 if(subject!=='all')query=query.eq('subject',subject);
 const {data,error}=await query.order('created_at',{ascending:false}).order('id',{ascending:false}).range(page*pageSize,page*pageSize+pageSize);
 if(error)throw error;
 const rows=(data||[]) as VideoLink[];
 return {rows:rows.slice(0,pageSize),more:rows.length>pageSize};
}
export function AdminStudyVideoLinks(){
 const [level,setLevel]=useState('10'),[subject,setSubject]=useState('History'),[chapter,setChapter]=useState(''),[title,setTitle]=useState(''),[url,setUrl]=useState('');
 const [catalogue,setCatalogue]=useState<CatalogueSelection>({catalogue_program_id:null,catalogue_subject_id:null,catalogue_chapter_id:null});
 const [rows,setRows]=useState<VideoLink[]>([]),[page,setPage]=useState(0),[more,setMore]=useState(false),[rev,setRev]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[preview,setPreview]=useState<VideoLink|null>(null),[editing,setEditing]=useState<string|null>(null);
 useEffect(()=>{let alive=true;setRows([]);setMore(false);setBusy(true);readLinks(level,page,true).then(x=>{if(alive){setRows(x.rows);setMore(x.more);}}).catch(()=>{if(alive)setMessage('वीडियो सूची लोड नहीं हुई। Refresh करें; समस्या बनी रहे तो Admin access और database permissions जाँचें।');}).finally(()=>{if(alive)setBusy(false);});return()=>{alive=false;};},[level,page,rev]);
 const clear=()=>{setEditing(null);setChapter('');setTitle('');setUrl('');setCatalogue({catalogue_program_id:null,catalogue_subject_id:null,catalogue_chapter_id:null});};
 const save=async()=>{
  const parsed=parseStudyVideoLink(url);
  if(!parsed||!title.trim()||!chapter.trim()){setMessage('Paste a public Facebook Reel or YouTube HTTPS link and enter title and chapter.');return;}
  setBusy(true);setMessage('');
  try{
   const fields={class_level:level,subject,chapter:chapter.trim(),title:title.trim(),provider:parsed.provider,video_url:parsed.url,youtube_id:parsed.provider==='youtube'?parsed.youtubeId:null,...catalogue};
   const client=requireSupabase().from('ksol_study_video_links');
   const {error}=editing?await client.update({...fields,published:false}).eq('id',editing).select('id').single():await client.insert(fields).select('id').single();
   if(error)throw error;
   clear();setPage(0);setRev(v=>v+1);setMessage('Draft saved. Preview playback, then publish when ready.');
  }catch{setMessage('वीडियो सेव नहीं हुआ। लिंक और Admin access जाँचकर Refresh करें, फिर दोबारा प्रयास करें।');}
  finally{setBusy(false);}
 };
 const publish=async(row:VideoLink)=>{
  if(!row.published&&!window.confirm('Publish only a public educational video that you have permission to embed. Facebook videos must be public and allow embedding. Continue?'))return;
  setBusy(true);setMessage('');setPreview(null);
  try{const {error}=await requireSupabase().from('ksol_study_video_links').update({published:!row.published}).eq('id',row.id).select('id').single();if(error)throw error;setRev(v=>v+1);setMessage(row.published?'Unpublished from KSOL. Source platform visibility is unchanged.':'Published in KSOL.');}
  catch{setMessage('Publication not confirmed. Refresh before retrying.');}
  finally{setBusy(false);}
 };
 return <section className="space-y-3 rounded border border-purple-200 p-3">
  <h3 className="font-bold text-purple-950">Video Link Library / वीडियो लिंक लाइब्रेरी</h3>
  <p className="text-xs text-slate-600">यह केवल पढ़ाई के वीडियो के लिए है। Class, Subject और Chapter से विद्यार्थी पाठ्यक्रम के अनुसार वीडियो खोजेंगे; Title वीडियो का नाम होगा। यह विज्ञापन नहीं है।</p>\n  <p className="text-xs text-slate-600">Paste a public Facebook Reel or YouTube link. KSOL stores only the URL and lesson details; playback is embedded from the original platform. No video upload, paid API or video hosting.</p>
  <form className="grid gap-2 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();if(!busy)void save();}}>
   <AdminCataloguePicker value={catalogue} onChange={setCatalogue}/><label className="text-xs font-bold">Legacy Class<select className={field} value={level} disabled={busy} onChange={e=>{setLevel(e.target.value);setPage(0);setPreview(null);clear();}}>{PPT_CLASSES.map(x=><option key={x}>{x}</option>)}</select></label>
   <label className="text-xs font-bold">Subject<select className={field} value={subject} onChange={e=>setSubject(e.target.value)}>{PPT_SUBJECTS.map(x=><option key={x}>{x}</option>)}</select></label>
   <label className="text-xs font-bold">Chapter<input className={field} required maxLength={150} value={chapter} onChange={e=>setChapter(e.target.value)}/></label>
   <label className="text-xs font-bold">Title<input className={field} required maxLength={200} value={title} onChange={e=>setTitle(e.target.value)}/></label>
   <label className="text-xs font-bold sm:col-span-2">Facebook Reel / YouTube HTTPS link<input className={field} type="url" required maxLength={1000} value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://www.facebook.com/share/r/..."/></label>
   <div className="flex gap-2"><button className={btn} disabled={busy}>{editing?'Save as draft':'Save draft'}</button>{editing&&<button type="button" className={btn} onClick={clear} disabled={busy}>Cancel edit</button>}</div>
  </form>
  <p role="status" className="text-xs">{message}</p>
  <div className="flex gap-2"><button className={btn} disabled={busy} onClick={()=>setRev(v=>v+1)}>Refresh</button><button className={btn} disabled={busy||page===0} onClick={()=>setPage(v=>v-1)}>Previous</button><button className={btn} disabled={busy||!more} onClick={()=>setPage(v=>v+1)}>Next</button></div>
  {rows.map(row=><article key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-purple-100 py-2 text-xs"><div><strong>{row.title}</strong><p>{row.subject} · {row.chapter} · {row.provider==='facebook'?'Facebook Reel':'YouTube'} · {row.published?'Published':'Draft'}</p></div><div className="flex gap-1"><button className={btn} onClick={()=>setPreview(row)}>Preview</button><button className={btn} disabled={busy} onClick={()=>{setEditing(row.id);setLevel(row.class_level);setSubject(row.subject);setChapter(row.chapter);setTitle(row.title);setUrl(videoUrl(row));setCatalogue({catalogue_program_id:row.catalogue_program_id||null,catalogue_subject_id:row.catalogue_subject_id||null,catalogue_chapter_id:row.catalogue_chapter_id||null});}}>Edit</button><button className={btn} disabled={busy} onClick={()=>void publish(row)}>{row.published?'Unpublish':'Publish'}</button></div></article>)}
  {preview&&<div><button className={btn} onClick={()=>setPreview(null)}>Close preview</button><StudyVideoPlayer key={preview.id} src={videoUrl(preview)} title={preview.title}/></div>}
 </section>;
}
export function PublicStudyVideoLinks({level,subject,language}:{level:string;subject:string;language:string}){
 const en=language==='en';
 const [open,setOpen]=useState(false),[rows,setRows]=useState<VideoLink[]>([]),[page,setPage]=useState(0),[more,setMore]=useState(false),[rev,setRev]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(false),[active,setActive]=useState<VideoLink|null>(null);
 useEffect(()=>{if(!open)return;let alive=true;setBusy(true);setError(false);setRows([]);setMore(false);setActive(null);readLinks(level,page,false,subject).then(x=>{if(alive){setRows(x.rows);setMore(x.more);}}).catch(()=>{if(alive)setError(true);}).finally(()=>{if(alive)setBusy(false);});return()=>{alive=false;};},[open,level,subject,page,rev]);
 return <section className="my-3 rounded-xl border border-purple-200 bg-white p-3">
  <button type="button" className="w-full text-left font-bold text-purple-900" aria-expanded={open} onClick={()=>{setOpen(v=>!v);setActive(null);setRows([]);setMore(false);setError(false);}}>{en?'Video lessons':'वीडियो कक्षाएं'} {open?'−':'+'}</button>
  {open&&<div className="mt-3 space-y-2">{busy?<p role="status">{en?'Loading…':'लोड हो रहा है…'}</p>:error?<p role="status">{en?'Video library unavailable.':'वीडियो सूची उपलब्ध नहीं है।'}</p>:rows.length===0?<p className="text-xs">{en?'No published video lessons for this selection.':'इस चयन के लिए वीडियो प्रकाशित नहीं हैं।'}</p>:rows.map(row=><button type="button" key={row.id} className="block w-full rounded bg-purple-50 p-2 text-left text-sm" onClick={()=>setActive(row)}><strong>{row.title}</strong><span className="block text-xs">{row.subject} · {row.chapter} · {row.provider==='facebook'?'Facebook Reel':'YouTube'}</span></button>)}
  <div className="flex gap-2"><button className={btn} disabled={busy} onClick={()=>setRev(v=>v+1)}>{en?'Refresh':'रिफ्रेश'}</button><button className={btn} disabled={busy||page===0} onClick={()=>setPage(v=>v-1)}>{en?'Previous':'पिछला'}</button><button className={btn} disabled={busy||!more} onClick={()=>setPage(v=>v+1)}>{en?'Next':'अगला'}</button></div>
  {active&&<StudyVideoPlayer key={active.id} src={videoUrl(active)} title={active.title}/>}</div>}
 </section>;
}
