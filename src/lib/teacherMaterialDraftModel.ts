import {TEACHER_CLASSES} from './teacherManagementValidation';
import {isOwnTeacherSnapshot} from './teacherSnapshotValidation';

export type MaterialScope={classLevel:string;subject:string};
export type MaterialDraft={id:string;author_id:string;class_level:string;subject:string;chapter:string;title:string;notes:string;created_at:string};
export function materialDraftScopes(snapshot:unknown,userId:string,caps:unknown,enabled:boolean):MaterialScope[]{
 if(!enabled||!caps||typeof caps!=='object'||(caps as Record<string,unknown>).registration!==true||(caps as Record<string,unknown>).materials!==true||!isOwnTeacherSnapshot(snapshot,userId)||snapshot.status!=='approved')return [];
 const seen=new Set<string>();
 return snapshot.assignments.filter(a=>TEACHER_CLASSES.some(c=>c===a.class_level)&&a.status==='active'&&a.work_type==='materials.draft').flatMap(a=>{
  const key=JSON.stringify([a.class_level,a.subject]);if(seen.has(key))return [];seen.add(key);
  return [{classLevel:a.class_level,subject:a.subject}];
 });
}
export function materialDraftFields(chapter:string,title:string,notes:string){
 const result={chapter:chapter.trim(),title:title.trim(),notes};
 if(!result.chapter||Array.from(result.chapter).length>160||!result.title||Array.from(result.title).length>200||Array.from(notes).length>20000)throw new Error('Enter a chapter and title within the allowed length (160/200); notes limit is 20,000 characters.');
 return result;
}
export function isOwnMaterialDraft(value:unknown,userId:string,scopes:MaterialScope[]):value is MaterialDraft{
 if(!value||typeof value!=='object')return false;
 const row=value as Record<string,unknown>;
 return ['id','author_id','class_level','subject','chapter','title','notes','created_at'].every(k=>typeof row[k]==='string')&&row.author_id===userId&&scopes.some(s=>s.classLevel===row.class_level&&s.subject===row.subject);
}
