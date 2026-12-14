import React,{useEffect,useState} from 'react';
import {requireSupabase} from '../lib/supabase';
import {PPT_CLASSES,PPT_SUBJECTS} from '../services/presentationService';
import {StudyVideoPlayer} from './StudyVideoPlayer';

type VideoLink={id:string;class_level:string;subject:string;chapter:string;title:string;youtube_id:string;published:boolean};
const columns='id,class_level,subject,chapter,title,youtube_id,published';
const pageSize=30;
const field='w-full rounded border border-purple-200 bg-white p-2 text-sm';
const btn='rounded border border-purple-200 bg-white px-3 py-2 text-xs font-bold disabled:opacity-50';
export function parseStudyYouTubeId(raw:string):string|null{
 try{
  const u=new URL(raw.trim());
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
  let id='';
  if(u.hostname==='youtu.be'&&/^\/[\w-]{11}\/?$/.test(u.pathname))id=u.pathname.split('/')[1];
  else if(['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(u.hostname)){
   if(u.pathname==='/watch'&&u.hostname!=='www.youtube-nocookie.com')id=u.searchParams.get('v')||'';
   else if(/^\/(embed|shorts|live)\/[\w-]{11}\/?$/.test(u.pathname))id=u.pathname.split('/')[2];
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id)?id:null;
 }catch{return null;}
}
const videoUrl=(id:string)=>'https://www.youtube.com/watch?v='+id;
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
 const [rows,setRows]=useState<VideoLink[]>([]),[page,setPage]=useState(0),[more,setMore]=useState(false),[rev,setRev]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[preview,setPreview]=useState<VideoLink|null>(null),[editing,setEditing]=useState<string|null>(null);
 useEffect(()=>{let alive=true;setRows([]);setMore(false);setBusy(true);readLinks(level,page,true).then(x=>{if(alive){setRows(x.rows);setMore(x.more);}}).catch(()=>{if(alive)setMessage('Video catalogue unavailable. Refresh to retry.');}).finally(()=>{if(alive)setBusy(false);});return()=>{alive=false;};},[level,page,rev]);
 const clear=()=>{setEditing(null);setChapter('');setTitle('');setUrl('');};
 const save=async()=>{
  const id=parseStudyYouTubeId(url);
  if(!id||!title.trim()||!chapter.trim()){setMessage('Enter a valid HTTPS YouTube video link, title and chapter.');return;}
  setBusy(true);setMessage('');
  try{
   const fields={class_level:level,subject,chapter:chapter.trim(),title:title.trim(),youtube_id:id};
   const client=requireSupabase().from('ksol_study_video_links');
   const {error}=editing?await client.update({...fields,published:false}).eq('id',editing).select('id').single():await client.insert(fields).select('id').single();
   if(error)throw error;
   clear();setPage(0);setRev(v=>v+1);setMessage('Draft saved. Preview and publish when ready.');
  }catch{setMessage('Save not confirmed. Refresh before retrying.');setBusy(false);}
 };
 const publish=async(row:VideoLink)=>{
  if(!row.published&&!window.confirm('Publish only an educational video approved for public viewing. Unlisted links can be shared. Have you checked playback and permission?'))return;
  setBusy(true);setMessage('');
  try{const {error}=await requireSupabase().from('ksol_study_video_links').update({published:!row.published}).eq('id',row.id).select('id').single();if(error)throw error;setRev(v=>v+1);setMessage(row.published?'Unpublished from KSOL. YouTube visibility is unchanged.':'Published in KSOL.');}
  catch{setMessage('Publication not confirmed. Refresh before retrying.');setBusy(false);}
 };
 return <section className="space-y-3 rounded border border-purple-200 p-3">
  <h3 className="font-bold text-purple-950">YouTube Video Library / वीडियो कक्षाएं</h3>
  <p className="text-xs text-slate-600">Upload approved educational videos in YouTube Studio, then paste the link here. No video bytes, OAuth or paid API are used by KSOL. Private student videos are not allowed. Unlisted links can be shared.</p>
  <form className="grid gap-2 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();if(!busy)void save();}}>
   <label className="text-xs font-bold">Class<select className={field} value={level} disabled={busy} onChange={e=>{setLevel(e.target.value);setPage(0);setPreview(null);clear();}}>{PPT_CLASSES.map(x=><option key={x}>{x}</option>)}</select></label>
   <label className="text-xs font-bold">Subject<select className={field} value={subject} onChange={e=>setSubject(e.target.value)}>{PPT_SUBJECTS.map(x=><option key={x}>{x}</option>)}</select></label>
   <label className="text-xs font-bold">Chapter<input className={field} required maxLength={150} value={chapter} onChange={e=>setChapter(e.target.value)}/></label>
   <label className="text-xs font-bold">Title<input className={field} required maxLength={200} value={title} onChange={e=>setTitle(e.target.value)}/></label>
   <label className="text-xs font-bold sm:col-span-2">YouTube HTTPS link<input className={field} type="url" required maxLength={1000} value={url} onChange={e=>setUrl(e.target.value)}/></label>
   <div className="flex gap-2"><button className={btn} disabled={busy}>{editing?'Save as draft':'Save draft'}</button>{editing&&<button type="button" className={btn} onClick={clear} disabled={busy}>Cancel edit</button>}</div>
  </form>
  <p role="status" className="text-xs">{message}</p>
  <div className="flex gap-2"><button className={btn} disabled={busy} onClick={()=>setRev(v=>v+1)}>Refresh</button><button className={btn} disabled={busy||page===0} onClick={()=>setPage(v=>v-1)}>Previous</button><button className={btn} disabled={busy||!more} onClick={()=>setPage(v=>v+1)}>Next</button></div>
  {rows.map(row=><article key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-purple-100 py-2 text-xs"><div><strong>{row.title}</strong><p>{row.subject} · {row.chapter} · {row.published?'Published':'Draft'}</p></div><div className="flex gap-1"><button className={btn} onClick={()=>setPreview(row)}>Preview</button><button className={btn} disabled={busy} onClick={()=>{setEditing(row.id);setSubject(row.subject);setChapter(row.chapter);setTitle(row.title);setUrl(videoUrl(row.youtube_id));}}>Edit</button><button className={btn} disabled={busy} onClick={()=>void publish(row)}>{row.published?'Unpublish':'Publish'}</button></div></article>)}
  {preview&&<div><button className={btn} onClick={()=>setPreview(null)}>Close preview</button><StudyVideoPlayer key={preview.id} src={videoUrl(preview.youtube_id)} title={preview.title}/></div>}
 </section>;
}
export function PublicStudyVideoLinks({level,subject,language}:{level:string;subject:string;language:string}){
 const en=language==='en';
 const [open,setOpen]=useState(false),[rows,setRows]=useState<VideoLink[]>([]),[page,setPage]=useState(0),[more,setMore]=useState(false),[rev,setRev]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState(false),[active,setActive]=useState<VideoLink|null>(null);
 useEffect(()=>{if(!open)return;let alive=true;setBusy(true);setError(false);setRows([]);setActive(null);readLinks(level,page,false,subject).then(x=>{if(alive){setRows(x.rows);setMore(x.more);}}).catch(()=>{if(alive)setError(true);}).finally(()=>{if(alive)setBusy(false);});return()=>{alive=false;};},[open,level,subject,page,rev]);
 return <section className="my-3 rounded-xl border border-purple-200 bg-white p-3">
  <button type="button" className="w-full text-left font-bold text-purple-900" aria-expanded={open} onClick={()=>{setOpen(v=>!v);setActive(null);}}>{en?'Video lessons':'वीडियो कक्षाएं'} {open?'−':'+'}</button>
  {open&&<div className="mt-3 space-y-2">{busy?<p role="status">{en?'Loading…':'लोड हो रहा है…'}</p>:error?<p role="status">{en?'Video library unavailable.':'वीडियो सूची उपलब्ध नहीं है।'}</p>:rows.length===0?<p className="text-xs">{en?'No published video lessons for this selection.':'इस चयन के लिए वीडियो प्रकाशित नहीं हैं।'}</p>:rows.map(row=><button type="button" key={row.id} className="block w-full rounded bg-purple-50 p-2 text-left text-sm" onClick={()=>setActive(row)}><strong>{row.title}</strong><span className="block text-xs">{row.subject} · {row.chapter}</span></button>)}
  <div className="flex gap-2"><button className={btn} disabled={busy} onClick={()=>setRev(v=>v+1)}>{en?'Refresh':'रिफ्रेश'}</button><button className={btn} disabled={busy||page===0} onClick={()=>setPage(v=>v-1)}>{en?'Previous':'पिछला'}</button><button className={btn} disabled={busy||!more} onClick={()=>setPage(v=>v+1)}>{en?'Next':'अगला'}</button></div>
  {active&&<StudyVideoPlayer key={active.id} src={videoUrl(active.youtube_id)} title={active.title}/>}</div>}
 </section>;
}
