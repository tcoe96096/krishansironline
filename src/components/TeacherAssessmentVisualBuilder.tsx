import React,{useState} from 'react';
import {testRequiredSlots,testSubjectLanguage,testContentDirection} from '../lib/testSubjectLanguage';
type Pair={en:string;hi:string};
type Question={question:Pair;options:{en:string[];hi:string[]};explanation:Pair;marks:number;category:'factual'|'conceptual'};
type Form={title:Pair;chapter:string;duration_minutes:number;questions:Question[];answer_key:number[]};
const pair=():Pair=>({en:'',hi:''});
const blank=():Question=>({question:pair(),options:{en:['','','',''],hi:['','','','']},explanation:pair(),marks:1,category:'factual'});
const initial=():Form=>({title:pair(),chapter:'',duration_minutes:30,questions:[blank()],answer_key:[-1]});
const input='block w-full rounded-lg border border-slate-300 p-2 text-sm';
const button='rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50';
export function TeacherAssessmentVisualBuilder({raw,onChange,subject}:{raw:string;onChange:(raw:string)=>void;subject:string}){
 const [index,setIndex]=useState(0);
 const slots=testRequiredSlots(subject),language=testSubjectLanguage(subject),direction=testContentDirection(subject);
 const labelFor=(l:'en'|'hi')=>language?.name||(l==='en'?'English':'Hindi');
 let form:Form;
 try{
  form=JSON.parse(raw);
  if(!form||typeof form.title?.en!=='string'||typeof form.title?.hi!=='string'||typeof form.chapter!=='string'||!Number.isFinite(form.duration_minutes)||!Array.isArray(form.questions)||!form.questions.length||form.questions.length>100||!Array.isArray(form.answer_key)||form.answer_key.length!==form.questions.length||!form.questions.every(q=>q&&['en','hi'].every(l=>typeof q.question?.[l as keyof Pair]==='string'&&typeof q.explanation?.[l as keyof Pair]==='string'&&Array.isArray(q.options?.[l as keyof Pair])&&q.options[l as keyof Pair].length===4&&q.options[l as keyof Pair].every(x=>typeof x==='string'))&&Number.isFinite(q.marks)))throw new Error('Invalid structure');
 }catch{return <div role="alert" className="rounded border p-3">JSON structure cannot be edited visually. Correct it in JSON mode, or <button type="button" className={button} onClick={()=>{if(window.confirm('Replace current JSON with a blank test?')){onChange(JSON.stringify(initial(),null,2));setIndex(0);}}}>Start blank test</button></div>;}
 const i=Math.min(index,form.questions.length-1),q=form.questions[i];
 const update=(next:Form)=>onChange(JSON.stringify(next,null,2));
 const edit=(next:Question)=>update({...form,questions:form.questions.map((v,j)=>j===i?next:v)});
 const answer=(n:number)=>update({...form,answer_key:form.answer_key.map((v,j)=>j===i?n:v)});
 const move=(delta:number)=>{const j=i+delta;if(j<0||j>=form.questions.length)return;const questions=[...form.questions],answer_key=[...form.answer_key];[questions[i],questions[j]]=[questions[j],questions[i]];[answer_key[i],answer_key[j]]=[answer_key[j],answer_key[i]];update({...form,questions,answer_key});setIndex(j);};
 return <div className="space-y-3" dir={direction}>
 <div className="grid gap-2 sm:grid-cols-2">{slots.map(l=><label key={l}>Title ({labelFor(l)})<input className={input} maxLength={200} value={form.title[l]} onChange={e=>update({...form,title:{...form.title,[l]:e.target.value}})}/></label>)}<label>Chapter<input className={input} maxLength={150} value={form.chapter} onChange={e=>update({...form,chapter:e.target.value})}/></label><label>Duration (minutes)<input className={input} type="number" min={1} max={180} value={form.duration_minutes} onChange={e=>update({...form,duration_minutes:Number(e.target.value)})}/></label></div>
 <div className="flex flex-wrap items-center gap-2"><strong>{form.questions.length} questions · {form.questions.reduce((n,v)=>n+v.marks,0)} marks · 1 attempt</strong><button type="button" className={button} disabled={form.questions.length>=100} onClick={()=>{update({...form,questions:[...form.questions,blank()],answer_key:[...form.answer_key,-1]});setIndex(form.questions.length);}}>+ Add question</button></div>
 <div className="flex flex-wrap gap-1" aria-label="Question navigation">{form.questions.map((_,j)=><button type="button" key={j} aria-current={i===j?'step':undefined} className={button+(i===j?' bg-sky-900 text-white':'')} onClick={()=>setIndex(j)}>{j+1}</button>)}</div>
 <div className="rounded-xl border p-3 space-y-2"><div className="flex flex-wrap gap-2"><strong>Question {i+1}</strong><button type="button" className={button} disabled={i===0} onClick={()=>move(-1)}>Move earlier</button><button type="button" className={button} disabled={i===form.questions.length-1} onClick={()=>move(1)}>Move later</button><button type="button" className={button} disabled={form.questions.length===1} onClick={()=>{if(window.confirm('Remove this question?')){update({...form,questions:form.questions.filter((_,j)=>j!==i),answer_key:form.answer_key.filter((_,j)=>j!==i)});setIndex(Math.max(0,i-1));}}}>Remove</button></div>
 <div className="grid gap-2 sm:grid-cols-2">{slots.map(l=><div key={l} className="space-y-2"><label>{labelFor(l)} question<textarea className={input} rows={3} maxLength={4000} value={q.question[l]} onChange={e=>edit({...q,question:{...q.question,[l]:e.target.value}})}/></label>{q.options[l].map((v,j)=><label key={j}>Option {String.fromCharCode(65+j)}<input className={input} maxLength={1000} value={v} onChange={e=>edit({...q,options:{...q.options,[l]:q.options[l].map((x,k)=>k===j?e.target.value:x)}})}/></label>)}<label>Explanation<textarea className={input} maxLength={4000} value={q.explanation[l]} onChange={e=>edit({...q,explanation:{...q.explanation,[l]:e.target.value}})}/></label></div>)}</div>
 <div className="grid gap-2 sm:grid-cols-3"><label>Correct answer<select className={input} value={form.answer_key[i]} onChange={e=>answer(Number(e.target.value))}><option value={-1}>Select answer</option>{[0,1,2,3].map(n=><option key={n} value={n}>{String.fromCharCode(65+n)}</option>)}</select></label><label>Marks<input className={input} type="number" min={1} max={100} value={q.marks} onChange={e=>edit({...q,marks:Number(e.target.value)})}/></label><label>Category<select className={input} value={q.category} onChange={e=>edit({...q,category:e.target.value==='conceptual'?'conceptual':'factual'})}><option value="factual">Factual</option><option value="conceptual">Conceptual</option></select></label></div>
 <div className="flex justify-between"><button type="button" className={button} disabled={i===0} onClick={()=>setIndex(i-1)}>Previous</button><button type="button" className={button} disabled={i===form.questions.length-1} onClick={()=>setIndex(i+1)}>Next</button></div></div></div>;
}
