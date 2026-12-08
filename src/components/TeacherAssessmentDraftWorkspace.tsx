import {teacherScopeLabel} from '../lib/teacherManagementValidation';
import React,{useEffect,useRef,useState} from 'react';
import {requireSupabase} from '../lib/supabase';
import {teacherAdvancedEnabled} from '../lib/teacherBetaFlags';
import {teacherCall} from '../services/teacherManagement';
import {testSubjectLanguage} from '../lib/testSubjectLanguage';
import {prepareTeacherAssessmentImport} from '../lib/teacherAssessmentDocumentImport';
import {TeacherAssessmentReviewWorkspace} from './TeacherAssessmentReviewWorkspace';
import {TeacherAssessmentVisualBuilder} from './TeacherAssessmentVisualBuilder';
import {assessmentDraftScopes,validateAssessmentDraft,type AssessmentScope} from '../lib/teacherAssessmentDraftModel';
type Payload=ReturnType<typeof validateAssessmentDraft>;
type Row={id:string;author_id:string;class_level:string;subject:string;payload:Payload;created_at:string};
const cols='id,author_id,class_level,subject,payload,created_at';
const key=(s:AssessmentScope)=>JSON.stringify([s.classLevel,s.subject]);
const template=JSON.stringify({title:{en:'',hi:''},chapter:'',duration_minutes:30,questions:[{question:{en:'',hi:''},options:{en:['','','',''],hi:['','','','']},explanation:{en:'',hi:''},marks:1,category:'factual'}],answer_key:[-1]},null,2);
function own(v:unknown,userId:string,scopes:AssessmentScope[]):v is Row{
 if(!v||typeof v!=='object')return false;const r=v as Record<string,unknown>;
 if(typeof r.id!=='string'||r.author_id!==userId||typeof r.created_at!=='string'||!scopes.some(s=>s.classLevel===r.class_level&&s.subject===r.subject))return false;
 try{validateAssessmentDraft(r.payload,String(r.subject));return true;}catch{return false;}
}
export function TeacherAssessmentDraftWorkspace({userId,view='all'}:{userId:string;view?:'all'|'editor'|'review'}){
 const [scopes,setScopes]=useState<AssessmentScope[]>([]),[rows,setRows]=useState<Row[]>([]),[chosen,setChosen]=useState(''),[raw,setRaw]=useState(template),[editing,setEditing]=useState<string|null>(null),[preview,setPreview]=useState<Payload|null>(null);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[reload,setReload]=useState(0);
 const [mode,setMode]=useState<'visual'|'json'>('visual');
 const [language,setLanguage]=useState<'en'|'hi'>('en'),[warnings,setWarnings]=useState<string[]>([]),[progress,setProgress]=useState('');
 const subject=scopes.find(s=>key(s)===chosen)?.subject||'';
 const subjectLanguage=testSubjectLanguage(subject);
 const lock=useRef(false);
 useEffect(()=>{if(!teacherAdvancedEnabled)return;let active=true;setReady(false);setScopes([]);setRows([]);setChosen('');setEditing(null);setRaw(template);setPreview(null);setError('');
 void(async()=>{try{const [caps,snapshot]=await Promise.all([teacherCall<unknown>('teacher_v2_beta_capabilities'),teacherCall<unknown>('teacher_v2_snapshot',{p_user_id:userId})]);const allowed=assessmentDraftScopes(snapshot,userId,caps,teacherAdvancedEnabled);if(!active)return;
 if(!allowed.length){setReady(true);return;}
 const {data,error:failure}=await requireSupabase().from('teacher_v2_assessment_drafts').select(cols).eq('author_id',userId).order('created_at',{ascending:false}).limit(100);
 if(failure||!Array.isArray(data)||!data.every(r=>own(r,userId,allowed)))throw new Error('Assessment draft access is not available.');
 if(active){setScopes(allowed);setRows(data);setChosen(key(allowed[0]));setReady(true);}
 }catch{if(active){setError('Assessment draft backend unavailable. Refresh access to retry.');setReady(true);}}})();
 return()=>{active=false;};},[userId,reload]);
 const importDocument=async(file:File)=>{const scope=scopes.find(s=>key(s)===chosen);if(!ready||!scope||lock.current||!window.confirm('Replace the current editor contents with imported questions? Saved drafts are unchanged until you save.'))return;lock.current=true;setBusy(true);setError('');setWarnings([]);setProgress('Reading document…');try{const {extractTestDocumentText}=await import('../lib/extractTestDocumentText');const text=await extractTestDocumentText(file,setProgress);const result=prepareTeacherAssessmentImport(text,file.name,testSubjectLanguage(scope.subject)?.slot||language,scope);setRaw(result.raw);setWarnings(result.warnings);setPreview(null);setMode('visual');setNotice('Questions imported into editor. Verify every question and answer before saving.');}catch(e){setError(e instanceof Error?e.message:'Document import failed.');}finally{lock.current=false;setBusy(false);setProgress('');}};
 const reset=()=>{setEditing(null);setRaw(template);setPreview(null);};
 const validate=()=>{if(raw.length>500000)throw new Error('JSON exceeds the draft size limit.');return validateAssessmentDraft(JSON.parse(raw),scopes.find(s=>key(s)===chosen)?.subject);};
 const save=async()=>{const s=scopes.find(x=>key(x)===chosen);if(!ready||!s||lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
 try{const payload=validate(),db=requireSupabase().from('teacher_v2_assessment_drafts');const query=editing?db.update({payload}).eq('id',editing).eq('author_id',userId).eq('class_level',s.classLevel).eq('subject',s.subject):db.insert({payload,class_level:s.classLevel,subject:s.subject});
 const {data,error:failure}=await query.select(cols).single();if(failure||!own(data,userId,[s]))throw new Error('Private save not confirmed.');setNotice('Private assessment draft saved. Nothing published.');setReload(n=>n+1);
 }catch(e){setError(e instanceof Error?e.message:'Save failed.');}finally{lock.current=false;setBusy(false);}};
 const remove=async(r:Row)=>{if(lock.current||!ready||!own(r,userId,scopes)||!window.confirm('Delete this private assessment draft?'))return;lock.current=true;setBusy(true);setError('');
 try{const {data,error:failure}=await requireSupabase().from('teacher_v2_assessment_drafts').delete().eq('id',r.id).eq('author_id',userId).eq('class_level',r.class_level).eq('subject',r.subject).select(cols).single();if(failure||!own(data,userId,scopes))throw new Error('Delete not confirmed.');setNotice('Private draft deleted.');setReload(n=>n+1);}catch{setError('Delete not confirmed.');}finally{lock.current=false;setBusy(false);}};
 if(!teacherAdvancedEnabled||(ready&&!scopes.length&&!error))return null;
 return <section className="space-y-3 rounded-xl border border-indigo-100 bg-white/80 shadow-sm p-4" aria-label="Teacher assessment drafts"><h3 className="font-bold">Online Test · Private Drafts</h3><p className="text-sm">Only assigned classes and subjects. Answer keys remain private. No student publication.</p>
 <button type="button" disabled={busy||!ready} onClick={()=>setReload(n=>n+1)}>Refresh access</button>
 {!ready&&<p role="status">Checking permissions…</p>}{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {ready&&scopes.length>0&&<><div className={view==='review'?'hidden':'space-y-3'}><fieldset disabled={busy} className="space-y-2"><label className="block">Class / exam and subject<select className="block w-full rounded-lg border border-indigo-100 bg-white/90 p-2" disabled={!!editing} value={chosen} onChange={e=>{if(raw!==template&&!window.confirm('Change subject and reset unsaved test contents?'))return;setChosen(e.target.value);reset();setWarnings([]);}}>{scopes.map(s=><option key={key(s)} value={key(s)}>{teacherScopeLabel(s.classLevel)} · {s.subject}</option>)}</select></label>
 <div className="rounded-lg border p-3 space-y-2"><h4 className="font-bold">Import PDF / Word</h4><p className="text-xs">Up to 8 MB. Select source language; no automatic translation or guessed answers. Review all extracted content. Scanned PDF uses browser OCR which may fetch language assets.</p><label>Document language{subjectLanguage?<strong> {subjectLanguage.name} (automatic)</strong>:<select className="rounded-lg border border-indigo-100 bg-white/90 p-2" value={language} onChange={e=>setLanguage(e.target.value==='hi'?'hi':'en')}><option value="en">English</option><option value="hi">Hindi</option></select>}</label><label className="block">Choose document<input type="file" accept=".pdf,.docx" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void importDocument(file);}}/></label>{progress&&<p role="status">{progress}</p>}{warnings.length>0&&<div className="rounded border border-amber-300 p-2 text-sm"><strong>Import warnings</strong><ul className="list-disc pl-5">{warnings.map((w,i)=><li key={i}>{w}</li>)}</ul></div>}</div>
 <div className="flex gap-2"><button type="button" aria-pressed={mode==='visual'} className="rounded-lg border border-indigo-200 bg-white/90 px-3 py-2 text-indigo-950" onClick={()=>setMode('visual')}>Visual builder</button><button type="button" aria-pressed={mode==='json'} className="rounded-lg border border-indigo-200 bg-white/90 px-3 py-2 text-indigo-950" onClick={()=>setMode('json')}>JSON import / edit</button></div>
 {mode==='visual'?<TeacherAssessmentVisualBuilder subject={subject} raw={raw} onChange={value=>{setRaw(value);setPreview(null);}}/>:(<label className="block">Test JSON (answer indexes 0–3)<textarea className="block w-full rounded-lg border border-indigo-100 bg-white/90 p-2 font-mono text-xs" rows={12} maxLength={500000} value={raw} onChange={e=>{setRaw(e.target.value);setPreview(null);}}/></label>)}
 <div className="flex flex-wrap gap-3"><button type="button" onClick={()=>{try{setPreview(validate());setError('');}catch(e){setPreview(null);setError(e instanceof Error?e.message:'Invalid JSON');}}}>Validate &amp; Preview</button><button type="button" onClick={()=>void save()}>Save private draft</button>{editing&&<button type="button" onClick={reset}>Cancel edit</button>}</div></fieldset>
 {preview&&<div className="rounded border p-3"><h4>{preview.title.en||preview.title.hi}</h4><p>{preview.questions.length} questions · {preview.total_marks} marks · {preview.duration_minutes} minutes</p>{preview.questions.map((q,i)=><div key={i} className="mt-2 border-t pt-2"><p>{i+1}. {q.question.en} {q.question.hi}</p>{q.options.en.map((v,j)=><p key={j}>{j+1}. {v} {q.options.hi[j]} {preview.answer_key[i]===j?'✓':''}</p>)}</div>)}</div>}
 <h4 className="font-bold">My drafts</h4>{rows.map(r=><article key={r.id} className="rounded-lg border border-indigo-100 bg-white/90 p-2"><p>{r.payload.title.en||r.payload.title.hi} · {teacherScopeLabel(r.class_level)} · {r.subject}</p><div className="flex gap-3"><button type="button" disabled={busy} onClick={()=>{setChosen(key({classLevel:r.class_level,subject:r.subject}));setEditing(r.id);setRaw(JSON.stringify(r.payload,null,2));setPreview(null);}}>Edit</button><button type="button" disabled={busy} onClick={()=>void remove(r)}>Delete</button></div></article>)}</div><div className={view==='editor'?'hidden':'space-y-3'}><TeacherAssessmentReviewWorkspace userId={userId} scopes={scopes} drafts={rows} disabled={busy}/></div></>}</section>;
}
