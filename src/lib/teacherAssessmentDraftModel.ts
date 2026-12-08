import {TEACHER_CLASSES} from './teacherManagementValidation';
import {testRequiredSlots} from './testSubjectLanguage';
import {isOwnTeacherSnapshot} from './teacherSnapshotValidation';
export type AssessmentScope={classLevel:string;subject:string};
export function assessmentDraftScopes(snapshot:unknown,userId:string,caps:unknown,enabled:boolean):AssessmentScope[]{
 if(!enabled||!caps||typeof caps!=='object'||(caps as Record<string,unknown>).registration!==true||(caps as Record<string,unknown>).advanced!==true||!isOwnTeacherSnapshot(snapshot,userId)||snapshot.status!=='approved')return [];
 const seen=new Set<string>();
 return snapshot.assignments.filter(a=>TEACHER_CLASSES.some(c=>c===a.class_level)&&a.status==='active'&&a.work_type==='assessment.draft').flatMap(a=>{const key=JSON.stringify([a.class_level,a.subject]);if(seen.has(key))return [];seen.add(key);return [{classLevel:a.class_level,subject:a.subject}];});
}
type Bilingual={en:string;hi:string};
type Question={question:Bilingual;options:{en:string[];hi:string[]};explanation:Bilingual;marks:number;category:'factual'|'conceptual'};
const record=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('Expected an object.');return v as Record<string,unknown>;};
const str=(v:unknown,max:number)=>{if(typeof v!=='string'||Array.from(v).length>max)throw new Error('Invalid text length.');return v.trim();};
const pair=(v:unknown,max:number):Bilingual=>{const r=record(v);return {en:str(r.en,max),hi:str(r.hi,max)};};
export function validateAssessmentDraft(value:unknown,subject?:string){
 const r=record(value),title=pair(r.title,200),chapter=str(r.chapter,150);
 if((!title.en&&!title.hi)||!chapter)throw new Error('Title and chapter are required.');
 const required=subject===undefined?null:testRequiredSlots(subject);
 if(required&&(['en','hi'] as const).some(l=>required.includes(l)?!title[l]:!!title[l]))throw new Error('Title must follow subject language policy.');
 const duration=r.duration_minutes;
 if(typeof duration!=='number'||!Number.isInteger(duration)||duration<1||duration>180)throw new Error('Duration must be 1–180 minutes.');
 if(!Array.isArray(r.questions)||!Array.isArray(r.answer_key)||r.questions.length<1||r.questions.length!==r.answer_key.length)throw new Error('Provide at least one question and a matching answer key.');
 const questions:Question[]=r.questions.map(v=>{
  const q=record(v),question=pair(q.question,4000),explanation=pair(q.explanation,4000),o=record(q.options);
  const optionsFor=(v:unknown)=>{if(!Array.isArray(v)||v.length!==4)throw new Error('Four options per language required.');return v.map(x=>str(x,1000));};
  const options={en:optionsFor(o.en),hi:optionsFor(o.hi)};
  if(!question.en&&!question.hi)throw new Error('Question text required.');
  for(const lang of ['en','hi'] as const){if(question[lang]&&options[lang].some(x=>!x))throw new Error('Complete all four options in each question language.');if(!question[lang]&&options[lang].some(Boolean))throw new Error('Options require matching question language.');}
  if(required&&(['en','hi'] as const).some(l=>required.includes(l)?!question[l]||options[l].some(x=>!x):!!question[l]||options[l].some(Boolean)||!!explanation[l]))throw new Error('Question must follow subject language policy.');
  if(required&&required.length===2&&Boolean(explanation.en)!==Boolean(explanation.hi))throw new Error('Optional explanation must be bilingual.');
  if(typeof q.marks!=='number'||!Number.isInteger(q.marks)||q.marks<1||q.marks>100)throw new Error('Marks must be integer 1–100.');
  if(q.category!=='factual'&&q.category!=='conceptual')throw new Error('Invalid question category.');
  return {question,options,explanation,marks:q.marks,category:q.category};
 });
 const answer_key=r.answer_key.map(v=>{if(typeof v!=='number'||!Number.isInteger(v)||v<0||v>3)throw new Error('Answers use zero-based indexes 0–3.');return v;});
 return {title,chapter,duration_minutes:duration,attempt_limit:1,questions,answer_key,total_marks:questions.reduce((n,q)=>n+q.marks,0)};
}
