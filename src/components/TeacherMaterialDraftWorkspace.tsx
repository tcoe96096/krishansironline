import {teacherScopeLabel} from '../lib/teacherManagementValidation';
import React,{useEffect,useRef,useState} from 'react';
import {requireSupabase} from '../lib/supabase';
import {teacherCall} from '../services/teacherManagement';
import {teacherAdvancedEnabled} from '../lib/teacherBetaFlags';
import {TeacherMaterialReviewWorkspace} from './TeacherMaterialReviewWorkspace';
import {materialDraftScopes,materialDraftFields,isOwnMaterialDraft,type MaterialScope,type MaterialDraft} from '../lib/teacherMaterialDraftModel';

const input='w-full rounded-lg border border-slate-300 bg-white p-2 text-sm';
const action='rounded-lg bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50';
const columns='id,author_id,class_level,subject,chapter,title,notes,created_at';
const scopeKey=(s:MaterialScope)=>JSON.stringify([s.classLevel,s.subject]);

// Draft-only. The existing database RLS independently enforces ownership, active
// assignment, registration and material-authoring capability on every request.
export function TeacherMaterialDraftWorkspace({task,userId,view='all'}:{task?:{scope:string}|null;userId:string;view?:'all'|'editor'|'review'}){
 const [scopes,setScopes]=useState<MaterialScope[]>([]),[rows,setRows]=useState<MaterialDraft[]>([]);
 const [chosen,setChosen]=useState(''),[editing,setEditing]=useState<string|null>(null);
 const [chapter,setChapter]=useState(''),[title,setTitle]=useState(''),[notes,setNotes]=useState('');
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[reload,setReload]=useState(0);
 const inFlight=useRef(false),mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  if(!teacherAdvancedEnabled)return;
  let active=true;
  setReady(false);setScopes([]);setRows([]);setChosen('');setEditing(null);setChapter('');setTitle('');setNotes('');setError('');
  void(async()=>{try{
    const [caps,snapshot]=await Promise.all([teacherCall<unknown>('teacher_v2_beta_capabilities'),teacherCall<unknown>('teacher_v2_snapshot',{p_user_id:userId})]);
    const allowed=materialDraftScopes(snapshot,userId,caps,teacherAdvancedEnabled);
    if(!active)return;
    if(!allowed.length){setReady(true);return;}
    const {data,error:failure}=await requireSupabase().from('teacher_v2_material_drafts').select(columns).eq('author_id',userId).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(51);
    if(failure||!Array.isArray(data)||!data.every(row=>isOwnMaterialDraft(row,userId,allowed)))throw new Error('Draft access could not be verified.');
    if(active){setRows(data.slice(0,50));setMore(data.length>50);setScopes(allowed);setChosen(scopeKey(allowed.find(s=>scopeKey(s)===taskScope)??allowed[0]));setReady(true);}
   }catch{if(active){setError('Unable to verify material draft access. Refresh to retry.');setReady(true);}}})();
  return()=>{active=false;};
 },[userId,reload]);
 const [more,setMore]=useState(false);
 const loadOlder=async()=>{
  if(!ready||busy||inFlight.current||!more)return;
  inFlight.current=true;setBusy(true);setError('');
  try{
   const {data,error:failure}=await requireSupabase().from('teacher_v2_material_drafts').select(columns)
    .eq('author_id',userId).order('created_at',{ascending:false}).order('id',{ascending:false})
    .range(rows.length,rows.length+50);
   if(failure||!Array.isArray(data)||!data.every(row=>isOwnMaterialDraft(row,userId,scopes)))throw Error();
   const unique=data.slice(0,50).filter(row=>!rows.some(r=>r.id===row.id));
   if(!unique.length&&data.length>50)throw Error();
   setRows(prev=>[...prev,...unique]);setMore(data.length>50);
  }catch{setError('Older drafts unavailable. Refresh access if permissions changed.');}
  finally{inFlight.current=false;setBusy(false);}
 };
 const lastTask=useRef<typeof task>(null);
 const [taskScope,setTaskScope]=useState('');
 useEffect(()=>{
  if(!task||lastTask.current===task||!ready||busy)return;
  lastTask.current=task;
  const scope=scopes.find(s=>scopeKey(s)===task.scope);
  if(!scope){setError('Assignment unavailable. Refresh access.');return;}
  setTaskScope(task.scope);
  if(!editing&&!title&&!notes&&!chapter)setChosen(task.scope);
  else setNotice('Your editor was preserved. Check the class and subject before saving.');
 },[task,ready,busy,scopes,editing,title,notes,chapter]);
 const reset=()=>{setEditing(null);setChapter('');setTitle('');setNotes('');};
 const save=async()=>{
  if(inFlight.current||!ready||!scopes.length)return;
  const scope=scopes.find(s=>scopeKey(s)===chosen);
  if(!scope)return;
  inFlight.current=true;setBusy(true);setError('');setNotice('');
  try{
   const fields=materialDraftFields(chapter,title,notes);
   const db=requireSupabase().from('teacher_v2_material_drafts');
   const query=editing?db.update(fields).eq('id',editing).eq('author_id',userId).eq('class_level',scope.classLevel).eq('subject',scope.subject):db.insert({...fields,class_level:scope.classLevel,subject:scope.subject});
   const {data,error:failure}=await query.select(columns).single();
   if(failure||!isOwnMaterialDraft(data,userId,[scope]))throw new Error('Save was not confirmed. Check your access and refresh.');
   if(mounted.current){setNotice('Draft saved privately. Nothing was published.');setRows(prev=>[data,...prev.filter(r=>r.id!==data.id)]);reset();}
  }catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Save failed.');}
  finally{inFlight.current=false;if(mounted.current)setBusy(false);}
 };
 const remove=async(row:MaterialDraft)=>{
  if(inFlight.current||!ready||!isOwnMaterialDraft(row,userId,scopes)||!window.confirm('Delete this unpublished draft?'))return;
  inFlight.current=true;setBusy(true);setError('');setNotice('');
  try{
   const {data,error:failure}=await requireSupabase().from('teacher_v2_material_drafts').delete().eq('id',row.id).eq('author_id',userId).eq('class_level',row.class_level).eq('subject',row.subject).select(columns).single();
   if(failure||!isOwnMaterialDraft(data,userId,scopes))throw new Error('Delete was not confirmed.');
   if(mounted.current){setNotice('Draft deleted.');setRows(prev=>prev.filter(r=>r.id!==row.id));if(editing===row.id)reset();}
  }catch{if(mounted.current)setError('Delete denied or not confirmed. Refresh and check your access.');}
  finally{inFlight.current=false;if(mounted.current)setBusy(false);}
 };
 if(!teacherAdvancedEnabled)return null;
 if(ready&&!scopes.length&&!error)return null;
 return <section aria-label="Teacher material drafts" className="space-y-3 rounded-2xl border border-indigo-100 bg-white/80 shadow-sm p-4">
 <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-extrabold text-sky-950">Study Material Drafts</h3><button type="button" disabled={busy||!ready} onClick={()=>{if(!(title||chapter||notes)||window.confirm('Discard editor changes and refresh assignments?'))setReload(n=>n+1);}}>Refresh access</button></div>
 <p className="text-xs text-slate-600">Private notes only. No student access, file upload or publication. Only approved class and subject assignments are available.</p>
 {!ready&&<p role="status">Checking assigned material permissions…</p>}
 {error&&<p role="alert" className="text-sm text-rose-800">{error}</p>}
 {notice&&<p role="status" className="text-sm text-teal-800">{notice}</p>}
 {ready&&scopes.length>0&&<>
 <div className={view==='review'?'hidden':'space-y-3'}><form onSubmit={e=>{e.preventDefault();void save();}} className="space-y-3 rounded-xl border p-3">
 <h4 className="font-bold">{editing?'Edit study material draft':'Create study material draft'}</h4>
 <fieldset disabled={busy} className="grid gap-3">
 <label>Approved class / exam and subject<select className={input} disabled={!!editing||busy} value={chosen} onChange={e=>setChosen(e.target.value)}>{scopes.map(s=><option key={scopeKey(s)} value={scopeKey(s)}>{teacherScopeLabel(s.classLevel)} · {s.subject}</option>)}</select></label>
 <label>Chapter<input className={input} required maxLength={160} value={chapter} onChange={e=>setChapter(e.target.value)}/></label>
 <label>Title<input className={input} required maxLength={200} value={title} onChange={e=>setTitle(e.target.value)}/></label>
 <label>Notes<textarea className={input} rows={6} maxLength={20000} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
 <div className="flex gap-3"><button className={action} type="submit" disabled={busy||!chapter.trim()||!title.trim()}>Save private draft</button>{editing&&<button type="button" onClick={reset}>Cancel edit</button>}</div>
 </fieldset></form>
 <h4 className="font-bold">My drafts</h4>{more&&<button type="button" className={action} disabled={busy} onClick={()=>void loadOlder()}>Load older drafts</button>}<select aria-label="Filter material drafts" value={taskScope} className={input} onChange={e=>setTaskScope(e.target.value)}><option value="">All assignments</option>{scopes.map(s=><option key={scopeKey(s)} value={scopeKey(s)}>{teacherScopeLabel(s.classLevel)} · {s.subject}</option>)}</select>
 {!rows.length&&<p className="text-sm">No drafts in your current assignments.</p>}
 {rows.filter(r=>!taskScope||scopeKey({classLevel:r.class_level,subject:r.subject})===taskScope).map(row=><article key={row.id} className="rounded-xl border p-3"><p className="font-semibold break-words">{row.title}</p><p className="text-xs">{teacherScopeLabel(row.class_level)} · {row.subject} · {row.chapter}</p><div className="mt-2 flex gap-3"><button type="button" disabled={busy} onClick={()=>{setChosen(scopeKey({classLevel:row.class_level,subject:row.subject}));setEditing(row.id);setChapter(row.chapter);setTitle(row.title);setNotes(row.notes);}}>Edit draft</button><button type="button" disabled={busy} onClick={()=>void remove(row)}>Delete draft</button></div></article>)}
 </div>{view!=='editor'&&<div className="space-y-3">{view==='review'&&more&&<button type="button" className={action} disabled={busy} onClick={()=>void loadOlder()}>Load older saved materials</button>}<TeacherMaterialReviewWorkspace key={userId} userId={userId} scopes={scopes} drafts={rows}/></div>}
 </>}
 </section>;
}
