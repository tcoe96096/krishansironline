import {parseExtractedMcqs} from './parseExtractedMcqs';
import {parseTestDocumentMetadata} from './parseTestDocumentMetadata';
export function prepareTeacherAssessmentImport(text:string,filename:string,language:'en'|'hi',scope:{classLevel:string;subject:string}){
 const parsed=parseExtractedMcqs(text);
 if(!parsed.questions.length||parsed.questions.length>100)throw new Error('Import requires 1–100 complete MCQs.');
 const meta=parseTestDocumentMetadata(text,filename,parsed.questions.length);
 const warnings=[...parsed.warnings,...meta.warnings];
 if(meta.classLevel&&meta.classLevel!==scope.classLevel)warnings.push('Document class differs from selected assignment. Review before saving.');
 if(meta.subject&&meta.subject.toLowerCase()!==scope.subject.toLowerCase())warnings.push('Document subject differs from selected assignment. Review before saving.');
 if(meta.attemptLimit!==undefined&&meta.attemptLimit!==1)warnings.push('Attempt limit remains one.');
 const duration=meta.durationMinutes&&meta.durationMinutes<=180?meta.durationMinutes:30;
 if(meta.durationMinutes===undefined||meta.durationMinutes>180)warnings.push('Review default duration of 30 minutes.');
 const marks=meta.marksPerQuestion&&Number.isInteger(meta.marksPerQuestion)?meta.marksPerQuestion:1;
 if(meta.marksPerQuestion===undefined||!Number.isInteger(meta.marksPerQuestion))warnings.push('Review default integer marks of 1 per question.');
 const pair=(s:string)=>language==='hi'?{en:'',hi:s}:{en:s,hi:''};
 const options=(values:string[])=>language==='hi'?{en:['','','',''],hi:values}:{en:values,hi:['','','','']};
 const payload={title:pair((meta.title||'').slice(0,200)),chapter:(meta.chapter||'').slice(0,150),duration_minutes:duration,questions:parsed.questions.map(q=>({question:pair(q.question),options:options(q.options),explanation:pair(''),marks,category:'factual'})),answer_key:parsed.questions.map(q=>q.answerIndex??-1)};
 const raw=JSON.stringify(payload,null,2);
 if(raw.length>500000)throw new Error('Imported questions exceed draft size limit.');
 return {raw,warnings};
}
