import {teacherScopeLabel} from '../lib/teacherManagementValidation';
import React,{useEffect,useRef,useState} from 'react';
import {Plus,FolderOpen,Upload,ClipboardCheck,Save,Eye,Copy,Trash2,FileCode,FileText,ChevronLeft,ChevronRight,Search,Monitor,Smartphone,Layers} from 'lucide-react';
import {requireSupabase} from '../lib/supabase';
import {teacherAdvancedEnabled} from '../lib/teacherBetaFlags';
import {teacherCall} from '../services/teacherManagement';
import {testSubjectLanguage} from '../lib/testSubjectLanguage';
import {prepareTeacherAssessmentImport} from '../lib/teacherAssessmentDocumentImport';
import {TeacherAssessmentReviewWorkspace} from './TeacherAssessmentReviewWorkspace';
import {TeacherAssessmentVisualBuilder} from './TeacherAssessmentVisualBuilder';
import {assessmentDraftScopes,validateAssessmentDraft,type AssessmentScope} from '../lib/teacherAssessmentDraftModel';
type Payload=ReturnType<typeof validateAssessmentDraft>;
type TranslationLanguage='en'|'hi';
type DeviceTranslator={translate:(text:string)=>Promise<string>;destroy?:()=>void};
type TranslatorFactory={create:(options:{sourceLanguage:TranslationLanguage;targetLanguage:TranslationLanguage})=>Promise<DeviceTranslator>};
function browserTranslator(){return (globalThis as unknown as {Translator?:TranslatorFactory}).Translator;}
/** On-device, fill empty fields only. Never modify source text, answer keys, marks or question order. */
async function fillMissingTranslation(raw:string,source:TranslationLanguage,translator:DeviceTranslator,isCurrent:()=>boolean){
 const target=source==='en'?'hi':'en';
 const form=JSON.parse(raw) as Payload;
 if(!form||!form.title||!Array.isArray(form.questions))throw Error('Use valid test JSON before translation.');
 let changed=false;
 const fill=async(pair:{en:string;hi:string},max:number)=>{
  if(typeof pair?.[source]!=='string'||typeof pair?.[target]!=='string')throw Error('Invalid bilingual field.');
  if(!pair[source].trim()||pair[target].trim())return;
  if(!isCurrent())throw Error('Translation cancelled.');
  const result=(await translator.translate(pair[source])).trim();
  if(!result||Array.from(result).length>max)throw Error('Translated field is empty or too long. Complete it manually.');
  pair[target]=result;changed=true;
 };
 await fill(form.title,200);
 for(const q of form.questions){
  await fill(q.question,4000);
  if(!Array.isArray(q.options?.en)||!Array.isArray(q.options?.hi)||q.options.en.length!==4||q.options.hi.length!==4)throw Error('Four options required.');
  for(let i=0;i<4;i++){const pair={en:q.options.en[i],hi:q.options.hi[i]};await fill(pair,1000);q.options[target][i]=pair[target];}
  await fill(q.explanation,4000);
 }
 const next=JSON.stringify(form,null,2);
 if(next.length>500000)throw Error('Translated draft exceeds size limit.');
 return changed?next:raw;
}
type Row={id:string;author_id:string;class_level:string;subject:string;payload:Payload;created_at:string};
const cols='id,author_id,class_level,subject,payload,created_at';
const panel='min-w-0 rounded-xl border border-white bg-gradient-to-b from-white to-violet-50 p-2 shadow-[0_3px_0_#e3d5f2,0_5px_14px_rgba(62,22,101,.12)]';
const btn='inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-violet-200 bg-gradient-to-b from-white to-violet-100 px-3 py-1.5 text-xs font-bold text-violet-950 shadow-sm disabled:opacity-40';
const primary='inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-violet-300 bg-gradient-to-b from-[#8c49cb] to-[#4b1d82] px-3 py-1.5 text-xs font-bold text-white shadow-[0_2px_0_#39135e] disabled:opacity-40';
const input='block w-full rounded-lg border border-violet-200 bg-white px-2 py-1.5 text-sm';
const key=(s:AssessmentScope)=>JSON.stringify([s.classLevel,s.subject]);
const template=JSON.stringify({title:{en:'',hi:''},chapter:'',duration_minutes:30,questions:[{question:{en:'',hi:''},options:{en:['','','',''],hi:['','','','']},explanation:{en:'',hi:''},marks:1,category:'factual'}],answer_key:[-1]},null,2);
function own(v:unknown,userId:string,scopes:AssessmentScope[]):v is Row{
 if(!v||typeof v!=='object')return false;const r=v as Record<string,unknown>;
 if(typeof r.id!=='string'||r.author_id!==userId||typeof r.created_at!=='string'||!scopes.some(s=>s.classLevel===r.class_level&&s.subject===r.subject))return false;
 try{validateAssessmentDraft(r.payload,String(r.subject));return true;}catch{return false;}
}
export function TeacherAssessmentDraftWorkspace({task,userId,view='all',onOpenAssignments}:{task?:{scope:string}|null;userId:string;view?:'all'|'editor'|'review';onOpenAssignments?:()=>void}){
 const [scopes,setScopes]=useState<AssessmentScope[]>([]),[rows,setRows]=useState<Row[]>([]),[chosen,setChosen]=useState(''),[raw,setRaw]=useState(template),[editing,setEditing]=useState<string|null>(null),[preview,setPreview]=useState<Payload|null>(null);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[reload,setReload]=useState(0);
 const [mode,setMode]=useState<'visual'|'json'>('visual');
 const [tab,setTab]=useState<'create'|'library'|'import'|'review'>('create'),[search,setSearch]=useState(''),[scopeFilter,setScopeFilter]=useState(''),[previewIndex,setPreviewIndex]=useState(0),[previewMobile,setPreviewMobile]=useState(false),[showAnswers,setShowAnswers]=useState(false),[paste,setPaste]=useState(''),[libraryPage,setLibraryPage]=useState(0);
 const savedRaw=useRef(template);
 const dirty=()=>raw!==savedRaw.current;
 const canReplace=()=>!dirty()||window.confirm('Discard unsaved assessment changes?');
 const [language,setLanguage]=useState<'en'|'hi'>('en'),[warnings,setWarnings]=useState<string[]>([]),[progress,setProgress]=useState('');
 const subject=scopes.find(s=>key(s)===chosen)?.subject||'';
 const subjectLanguage=testSubjectLanguage(subject);
 const [translator,setTranslator]=useState<{source:TranslationLanguage;instance:DeviceTranslator}|null>(null),[translateStatus,setTranslateStatus]=useState(''),[translateBusy,setTranslateBusy]=useState(false);
 const translatorGeneration=useRef(0);
 const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;translatorGeneration.current++;};},[]);
 useEffect(()=>()=>{translator?.instance.destroy?.();},[translator]);
 const enableTranslation=async()=>{if(subjectLanguage||!subject||translateBusy)return;const api=browserTranslator();if(!api){setTranslateStatus('On-device translation is unavailable in this browser. Enter both languages manually.');return;}const ticket=++translatorGeneration.current;setTranslateBusy(true);setTranslateStatus('Preparing private language model…');try{const instance=await api.create({sourceLanguage:language,targetLanguage:language==='en'?'hi':'en'});if(!mounted.current||ticket!==translatorGeneration.current){instance.destroy?.();return;}setTranslator({source:language,instance});setTranslateStatus('Auto translation enabled. Review translated text before saving.');}catch{if(mounted.current&&ticket===translatorGeneration.current)setTranslateStatus('Language model unavailable. Retry in a supported desktop browser or enter the second language manually.');}finally{if(mounted.current&&ticket===translatorGeneration.current)setTranslateBusy(false);}};
 const stopTranslation=()=>{translatorGeneration.current++;setTranslator(null);setTranslateBusy(false);setTranslateStatus('');};
 useEffect(()=>{if(!translator||translator.source!==language||subjectLanguage||!subject||!ready||busy||mode!=='visual'||view==='review'||tab!=='create')return;let active=true;const timer=window.setTimeout(()=>{setTranslateStatus('Filling missing second-language fields…');void fillMissingTranslation(raw,translator.source,translator.instance,()=>active).then(next=>{if(!active)return;if(next!==raw){setRaw(previous=>previous===raw?next:previous);setPreview(null);}setTranslateStatus('Auto translation enabled · verify both languages.');}).catch(()=>{if(active)setTranslateStatus('Some fields could not be translated. Original text preserved; complete manually or retry.');});},850);return()=>{active=false;window.clearTimeout(timer);};},[raw,translator,language,subject,subjectLanguage?.name,ready,busy,mode,view,tab]);
 const lock=useRef(false);
 useEffect(()=>{if(!teacherAdvancedEnabled)return;let active=true;setReady(false);setScopes([]);setRows([]);setChosen('');setEditing(null);setRaw(template);savedRaw.current=template;setPreview(null);setError('');
 void(async()=>{try{const [caps,snapshot]=await Promise.all([teacherCall<unknown>('teacher_v2_beta_capabilities'),teacherCall<unknown>('teacher_v2_snapshot',{p_user_id:userId})]);const allowed=assessmentDraftScopes(snapshot,userId,caps,teacherAdvancedEnabled);if(!active)return;
 if(!allowed.length){setReady(true);return;}
 const {data,error:failure}=await requireSupabase().from('teacher_v2_assessment_drafts').select(cols).eq('author_id',userId).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(51);
 if(failure||!Array.isArray(data)||!data.every(r=>own(r,userId,allowed)))throw new Error('Assessment draft access is not available.');
 if(active){setScopes(allowed);setRows(data.slice(0,50));setMore(data.length>50);setChosen(key(allowed.find(s=>!testSubjectLanguage(s.subject))??allowed[0]));setReady(true);}
 }catch{if(active){setError('Assessment draft backend unavailable. Refresh access to retry.');setReady(true);}}})();
 return()=>{active=false;};},[userId,reload]);
 const importDocument=async(file:File)=>{const scope=scopes.find(s=>key(s)===chosen);if(!ready||!scope||lock.current||!window.confirm('Replace the current editor contents with imported questions? Saved drafts are unchanged until you save.'))return;lock.current=true;setBusy(true);setError('');setWarnings([]);setProgress('Reading document…');try{const {extractTestDocumentText}=await import('../lib/extractTestDocumentText');const text=await extractTestDocumentText(file,setProgress);const result=prepareTeacherAssessmentImport(text,file.name,testSubjectLanguage(scope.subject)?.slot||language,scope);setRaw(result.raw);setWarnings(result.warnings);setPreview(null);setMode('visual');setTab('create');setNotice('Questions imported into editor. Verify every question and answer before saving.');}catch(e){setError(e instanceof Error?e.message:'Document import failed.');}finally{lock.current=false;setBusy(false);setProgress('');}};
 const [more,setMore]=useState(false);
 const loadOlder=async()=>{
  if(!ready||busy||lock.current||!more)return;
  lock.current=true;setBusy(true);setError('');
  try{
   const {data,error:failure}=await requireSupabase().from('teacher_v2_assessment_drafts').select(cols)
    .eq('author_id',userId).order('created_at',{ascending:false}).order('id',{ascending:false})
    .range(rows.length,rows.length+50);
   if(failure||!Array.isArray(data)||!data.every(row=>own(row,userId,scopes)))throw Error();
   const unique=data.slice(0,50).filter(row=>!rows.some(r=>r.id===row.id));
   if(!unique.length&&data.length>50)throw Error();
   setRows(prev=>[...prev,...unique]);setMore(data.length>50);
  }catch{setError('Older drafts unavailable. Refresh access if permissions changed.');}
  finally{lock.current=false;setBusy(false);}
 };
 const lastTask=useRef<typeof task>(null);

 useEffect(()=>{
  if(!task||lastTask.current===task||!ready||busy)return;
  lastTask.current=task;
  const scope=scopes.find(s=>key(s)===task.scope);
  if(!scope){setError('Assignment unavailable. Refresh access.');return;}

  setTab('library');setSearch('');setScopeFilter(task.scope);setLibraryPage(0);setPreview(null);
  if(!editing&&!dirty())setChosen(task.scope);else setNotice('Your editor was preserved. Check the class and subject before saving.');
 },[task,ready,busy,scopes,editing,raw]);
 const reset=()=>{setEditing(null);setRaw(template);savedRaw.current=template;setPreview(null);setWarnings([]);setMode('visual');};
 const validate=()=>{if(raw.length>500000)throw new Error('JSON exceeds the draft size limit.');return validateAssessmentDraft(JSON.parse(raw),scopes.find(s=>key(s)===chosen)?.subject);};
 const save=async()=>{const s=scopes.find(x=>key(x)===chosen);if(!ready||!s||lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
 try{const payload=validate(),db=requireSupabase().from('teacher_v2_assessment_drafts');const query=editing?db.update({payload}).eq('id',editing).eq('author_id',userId).eq('class_level',s.classLevel).eq('subject',s.subject):db.insert({payload,class_level:s.classLevel,subject:s.subject});
 const {data,error:failure}=await query.select(cols).single();if(failure||!own(data,userId,[s]))throw new Error('Private save not confirmed.');setRows(prev=>[data,...prev.filter(row=>row.id!==data.id)]);setEditing(data.id);const normalized=JSON.stringify(payload,null,2);setRaw(normalized);savedRaw.current=normalized;setNotice('Private assessment draft saved. Nothing published.');
 }catch(e){setError(e instanceof Error?e.message:'Save failed.');}finally{lock.current=false;setBusy(false);}};
 const remove=async(r:Row)=>{if(lock.current||!ready||!own(r,userId,scopes)||!window.confirm('Delete this private assessment draft?'))return;lock.current=true;setBusy(true);setError('');
 try{const {data,error:failure}=await requireSupabase().from('teacher_v2_assessment_drafts').delete().eq('id',r.id).eq('author_id',userId).eq('class_level',r.class_level).eq('subject',r.subject).select(cols).single();if(failure||!own(data,userId,scopes))throw new Error('Delete not confirmed.');setRows(prev=>prev.filter(row=>row.id!==r.id));if(editing===r.id)reset();setNotice('Private draft deleted.');}catch{setError('Delete not confirmed.');}finally{lock.current=false;setBusy(false);}};
 const openDraft=(r:Row,duplicate=false)=>{if(!own(r,userId,scopes)||!canReplace())return;setChosen(key({classLevel:r.class_level,subject:r.subject}));setEditing(duplicate?null:r.id);const content=JSON.stringify(r.payload,null,2);setRaw(content);savedRaw.current=duplicate?template:content;setPreview(null);setWarnings([]);setMode('visual');setTab('create');};
 const importText=()=>{const scope=scopes.find(s=>key(s)===chosen);if(!ready||!scope||busy||!paste.trim()||paste.length>500000||!canReplace())return;try{const result=prepareTeacherAssessmentImport(paste,'pasted-questions.txt',testSubjectLanguage(scope.subject)?.slot||language,scope);setRaw(result.raw);setWarnings(result.warnings);setPreview(null);setMode('visual');setTab('create');setPaste('');setError('');setNotice('Questions imported. Verify each question and answer.');}catch(e){setError(e instanceof Error?e.message:'Import failed.');}};
 const previewTest=(payload?:Payload)=>{try{setPreview(payload??validate());setPreviewIndex(0);setShowAnswers(false);setError('');}catch(e){setPreview(null);setError(e instanceof Error?e.message:'Invalid assessment');}};
 if(!teacherAdvancedEnabled||(ready&&!scopes.length&&!error))return null;
 const currentTab=view==='review'?'review':tab;
 const scopeControl=<label className="block text-xs font-bold text-violet-950">Class / exam · subject<select className={input} disabled={busy||!!editing} value={chosen} onChange={e=>{if(!canReplace())return;setChosen(e.target.value);reset();}}>{scopes.map(s=><option key={key(s)} value={key(s)}>{teacherScopeLabel(s.classLevel)} · {s.subject}{testSubjectLanguage(s.subject)?' · '+testSubjectLanguage(s.subject)?.name+' only':' · Hindi + English'}</option>)}</select></label>;
 const translationControls=!subjectLanguage&&subject&&(currentTab==='create'||currentTab==='import')?<div className="flex flex-wrap items-center gap-2 rounded-lg border border-violet-200 bg-white px-2 py-1.5 text-xs"><label className="font-bold text-violet-900">Source language <select aria-label="Translation direction" className={btn} disabled={busy||translateBusy} value={language} onChange={e=>{stopTranslation();setLanguage(e.target.value==='hi'?'hi':'en');}}><option value="hi">Hindi → English</option><option value="en">English → Hindi</option></select></label><button type="button" disabled={busy||translateBusy} className={translator&&translator.source===language?btn:primary} onClick={()=>translator?stopTranslation():void enableTranslation()}>{translateBusy?'Preparing…':translator?'Auto translate ON · Stop':'Enable auto translate'}</button>{translateStatus&&<span role="status" className="text-slate-600">{translateStatus}</span>}<span className="text-slate-500">Missing fields only · private on-device · review required</span></div>:null;
 const filtered=rows.filter(r=>(!scopeFilter||scopeFilter===key({classLevel:r.class_level,subject:r.subject}))&&[r.payload.title.en,r.payload.title.hi,r.subject,teacherScopeLabel(r.class_level)].join(' ').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
 const libraryPageCount=Math.max(1,Math.ceil(filtered.length/10)),visiblePage=Math.min(libraryPage,libraryPageCount-1);
 return <section className="min-w-0 space-y-1.5" aria-label="Teacher assessment drafts">
 {view!=='review'&&<div className="flex min-w-0 items-center gap-1 overflow-x-auto rounded-xl border border-violet-300 bg-gradient-to-r from-[#36066d] to-[#7024af] p-1.5 shadow-[0_3px_0_#d8c6ed]" role="group" aria-label="Assessment studio views">{([{id:'create',label:'Create Test',Icon:Plus},{id:'library',label:'My Tests',Icon:FolderOpen},{id:'import',label:'Import',Icon:Upload},{id:'review',label:'Review',Icon:ClipboardCheck}] as const).map(t=><button type="button" key={t.id} disabled={busy} aria-pressed={currentTab===t.id} className={'flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold '+(currentTab===t.id?'border border-orange-200 bg-gradient-to-b from-orange-200 to-orange-500 text-orange-950 shadow-sm':'text-white hover:bg-white/15')} onClick={()=>{setPreview(null);setTab(t.id);}}><t.Icon className="h-4 w-4"/>{t.label}</button>)}{onOpenAssignments&&<button type="button" className="ml-auto flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-white hover:bg-white/15" disabled={busy} onClick={onOpenAssignments}><Layers className="h-4 w-4"/>Assigned work</button>}</div>}
 {!ready&&<p role="status" className={panel}>Checking permissions…</p>}{error&&<div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2 text-sm text-rose-900">{error}{!scopes.length&&<button type="button" className={btn} disabled={busy} onClick={()=>setReload(n=>n+1)}>Retry access</button>}</div>}{notice&&<p role="status" className="rounded-lg bg-emerald-50 px-2 py-1.5 text-xs font-semibold text-emerald-900">{notice}</p>}
 {ready&&scopes.length>0&&<>
 {(currentTab==='import'||(currentTab==='create'&&mode==='json'))&&<div className={panel}>{scopeControl}</div>}
 {translationControls}
 {subjectLanguage&&currentTab==='create'&&<p className="rounded-md bg-violet-100 px-2 py-1 text-xs font-semibold text-violet-900">{subjectLanguage.name} language subject · single-language test policy. Select an assigned non-language subject for the two-column Hindi + English editor.</p>}
 {currentTab==='create'&&<fieldset disabled={busy} className="min-w-0 space-y-1.5">
 <div className="flex flex-wrap items-center justify-between gap-1.5"><span className="text-xs font-semibold text-violet-900">{editing?'Editing saved assessment':'New private assessment'}{dirty()?' · Unsaved changes':''}</span><div className="flex gap-1"><button type="button" className={btn} onClick={()=>{if(canReplace())reset();}}><Plus className="h-3.5 w-3.5"/>New</button><button type="button" aria-pressed={mode==='visual'} className={mode==='visual'?primary:btn} onClick={()=>setMode('visual')}><FileText className="h-3.5 w-3.5"/>Visual</button><button type="button" aria-pressed={mode==='json'} className={mode==='json'?primary:btn} onClick={()=>setMode('json')}><FileCode className="h-3.5 w-3.5"/>JSON</button></div></div>
 {warnings.length>0&&<details className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900"><summary className="cursor-pointer font-bold">Import warnings ({warnings.length})</summary><ul className="list-disc pl-5">{warnings.map((w,i)=><li key={i}>{w}</li>)}</ul></details>}
 {mode==='visual'?<TeacherAssessmentVisualBuilder key={chosen+':'+(editing??'new')} subject={subject} raw={raw} sourceLanguage={language} scopeControl={scopeControl} onChange={value=>{setRaw(value);setPreview(null);}}/>:<label className={panel+' block text-xs font-bold text-violet-900'}>Test JSON (answer indexes 0–3)<textarea className={input+' mt-1 font-mono text-xs'} rows={12} maxLength={500000} value={raw} onChange={e=>{setRaw(e.target.value);setPreview(null);}}/></label>}
 <div className={panel+' flex flex-wrap items-center justify-end gap-1.5 !p-1.5'}><button type="button" className={btn} onClick={()=>previewTest()}><Eye className="h-4 w-4"/>Validate &amp; Preview</button><button type="button" className={primary} onClick={()=>void save()}><Save className="h-4 w-4"/>Save private draft</button>{editing&&<button type="button" className={btn} onClick={()=>{if(canReplace()){setPreview(null);setTab('review');}}}><ClipboardCheck className="h-4 w-4"/>Review saved test</button>}</div></fieldset>}
 {currentTab==='import'&&<div className={panel+' space-y-2'}><div className="rounded-lg bg-gradient-to-r from-[#36066d] to-[#7024af] px-3 py-2 text-sm font-bold text-white">Import PDF / Word / Text / JSON</div><p className="text-xs text-slate-600">PDF / DOCX up to 8 MB. Enable auto translation above for bilingual subjects. Answers are never guessed. Review extracted content. Scanned PDF may fetch browser OCR language assets.</p>{subjectLanguage&&<p className="text-xs font-bold text-violet-900">Document language: {subjectLanguage.name} (automatic)</p>}<label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-violet-300 bg-white p-3 text-sm font-bold text-violet-900"><Upload className="h-6 w-6"/>Choose PDF or Word document<input className="max-w-full text-xs" type="file" accept=".pdf,.docx" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void importDocument(file);}}/></label>{progress&&<p role="status" className="text-xs">{progress}</p>}<label className="block text-xs font-bold text-violet-900">Paste question text<textarea className={input} rows={5} maxLength={500000} disabled={busy} value={paste} onChange={e=>setPaste(e.target.value)}/></label><div className="flex gap-2"><button type="button" className={primary} disabled={busy||!paste.trim()} onClick={importText}>Import text</button><button type="button" className={btn} disabled={busy} onClick={()=>{setMode('json');setTab('create');}}>Open JSON editor</button></div></div>}
 {currentTab==='library'&&<div className={panel+' space-y-2'}><div className="flex flex-wrap gap-2"><label className="flex min-w-[160px] flex-1 items-center gap-2"><Search className="h-4 w-4 text-violet-800"/><input aria-label="Search tests" className={input} placeholder="Search saved tests" value={search} onChange={e=>{setSearch(e.target.value);setLibraryPage(0);}}/></label><select aria-label="Filter assigned subject" className={btn} value={scopeFilter} onChange={e=>{setScopeFilter(e.target.value);setLibraryPage(0);}}><option value="">All subjects</option>{scopes.map(s=><option key={key(s)} value={key(s)}>{teacherScopeLabel(s.classLevel)} · {s.subject}</option>)}</select></div><p className="text-xs text-slate-600">{filtered.length} of {rows.length} loaded drafts · private</p>{filtered.length===0&&<p className="rounded-lg bg-white p-2 text-sm text-slate-600">No matching drafts.</p>}{filtered.slice(visiblePage*10,visiblePage*10+10).map(r=><article key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-violet-100 bg-white p-2"><div className="min-w-0 flex-1"><p className="break-words text-sm font-bold text-violet-950">{r.payload.title.en||r.payload.title.hi}</p><p className="text-xs text-slate-600">{teacherScopeLabel(r.class_level)} · {r.subject} · {r.payload.questions.length} questions · {r.payload.total_marks} marks</p></div><div className="flex flex-wrap gap-1"><button type="button" className={btn} disabled={busy} onClick={()=>openDraft(r)}>Edit</button><button type="button" className={btn} disabled={busy} onClick={()=>previewTest(r.payload)}><Eye className="h-4 w-4"/>Preview</button><button type="button" className={btn} disabled={busy} onClick={()=>openDraft(r,true)}><Copy className="h-4 w-4"/>Duplicate</button><button type="button" className={btn} disabled={busy} onClick={()=>void remove(r)}><Trash2 className="h-4 w-4 text-rose-700"/>Delete</button></div></article>)}{more&&<button type="button" className={btn} disabled={busy} onClick={()=>void loadOlder()}>Load older drafts</button>}{libraryPageCount>1&&<div className="flex items-center justify-end gap-2"><button type="button" className={btn} disabled={visiblePage===0} onClick={()=>setLibraryPage(visiblePage-1)}><ChevronLeft className="h-4 w-4"/>Previous</button><span className="text-xs font-semibold text-violet-900">{visiblePage+1} / {libraryPageCount}</span><button type="button" className={btn} disabled={visiblePage>=libraryPageCount-1} onClick={()=>setLibraryPage(visiblePage+1)}>Next<ChevronRight className="h-4 w-4"/></button></div>}</div>}
 {currentTab==='review'&&more&&<button type="button" className={btn} disabled={busy} onClick={()=>void loadOlder()}>Load older saved tests</button>}
 {currentTab==='review'&&<TeacherAssessmentReviewWorkspace userId={userId} scopes={scopes} drafts={rows} disabled={busy}/>}
 {preview&&<section className={panel+' space-y-2'} aria-label="Assessment preview"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm text-violet-900">Student-style preview · not published</strong><div className="flex gap-1"><button type="button" aria-label="Desktop preview" aria-pressed={!previewMobile} className={previewMobile?btn:primary} onClick={()=>setPreviewMobile(false)}><Monitor className="h-4 w-4"/></button><button type="button" aria-label="Mobile preview" aria-pressed={previewMobile} className={previewMobile?primary:btn} onClick={()=>setPreviewMobile(true)}><Smartphone className="h-4 w-4"/></button><button type="button" className={btn} onClick={()=>setPreview(null)}>Close</button></div></div><div className={'mx-auto rounded-xl border border-violet-200 bg-white shadow-sm '+(previewMobile?'max-w-[360px]':'w-full')}><div className="rounded-t-xl bg-[#432574] p-3 text-white"><h4 className="font-bold">{preview.title.en||preview.title.hi}</h4><p className="text-xs">{preview.questions.length} questions · {preview.total_marks} marks · {preview.duration_minutes} min</p></div><div className="space-y-2 p-3"><p className="text-xs font-bold text-violet-900">Question {previewIndex+1} of {preview.questions.length}</p><p className="whitespace-pre-wrap font-semibold">{preview.questions[previewIndex].question.en}</p>{preview.questions[previewIndex].question.hi&&<p className="whitespace-pre-wrap">{preview.questions[previewIndex].question.hi}</p>}{preview.questions[previewIndex].options.en.map((v,j)=><div key={j} className={'rounded-lg border p-2 text-sm '+(showAnswers&&preview.answer_key[previewIndex]===j?'border-emerald-300 bg-emerald-50':'border-violet-100 bg-violet-50')}><span className="font-bold">{String.fromCharCode(65+j)}. </span>{v}{v&&preview.questions[previewIndex].options.hi[j]?' · ':''}{preview.questions[previewIndex].options.hi[j]}</div>)}{showAnswers&&<p className="text-xs text-emerald-900">{preview.questions[previewIndex].explanation.en} {preview.questions[previewIndex].explanation.hi}</p>}<div className="flex flex-wrap justify-between gap-1"><button type="button" className={btn} disabled={previewIndex===0} onClick={()=>setPreviewIndex(i=>i-1)}><ChevronLeft className="h-4 w-4"/>Previous</button><button type="button" className={btn} onClick={()=>setShowAnswers(v=>!v)}>{showAnswers?'Hide answers':'Show answers'}</button><button type="button" className={btn} disabled={previewIndex===preview.questions.length-1} onClick={()=>setPreviewIndex(i=>i+1)}>Next<ChevronRight className="h-4 w-4"/></button></div></div></div></section>}
 </>}</section>;
}
