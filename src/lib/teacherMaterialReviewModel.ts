import {TEACHER_SCOPE_KEYS,TEACHER_SUBJECTS} from './teacherManagementValidation';
import type {MaterialScope} from './teacherMaterialDraftModel';

export type MaterialReview={id:string;draft_id:string;author_id:string;class_level:string;subject:string;chapter:string;title:string;notes:string;status:'pending'|'approved'|'rejected';submitted_at:string;reviewed_by:string|null;reviewed_at:string|null;review_note:string|null};
export const reviewColumns='id,draft_id,author_id,class_level,subject,chapter,title,notes,status,submitted_at,reviewed_by,reviewed_at,review_note';
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function isMaterialReview(value:unknown):value is MaterialReview{
 if(!value||typeof value!=='object')return false;
 const r=value as Record<string,unknown>;
 if(!uuid(r.id)||!uuid(r.draft_id)||!uuid(r.author_id)||!TEACHER_SCOPE_KEYS.some(x=>x===r.class_level)||!TEACHER_SUBJECTS.some(x=>x===r.subject)||!['chapter','title','notes','submitted_at'].every(k=>typeof r[k]==='string'))return false;
 if(r.status==='pending')return r.reviewed_by===null&&r.reviewed_at===null&&r.review_note===null;
 return (r.status==='approved'||r.status==='rejected')&&uuid(r.reviewed_by)&&r.reviewed_by!==r.author_id&&typeof r.reviewed_at==='string'&&typeof r.review_note==='string';
}
export function isOwnMaterialReview(value:unknown,userId:string,scopes:MaterialScope[]):value is MaterialReview{
 return isMaterialReview(value)&&value.author_id===userId&&scopes.some(s=>s.classLevel===value.class_level&&s.subject===value.subject);
}
export function materialReviewNote(note:string){
 const result=note.trim();if(Array.from(result).length<12||Array.from(result).length>1000)throw new Error('Enter a review note of 12–1000 characters.');return result;
}
export function confirmedReviewId(value:unknown,expected?:string){
 return uuid(value)&&(expected===undefined||value===expected);
}
