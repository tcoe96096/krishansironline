import React,{useEffect,useState} from 'react';
import {requireSupabase} from '../lib/supabase';
import {useLanguage} from '../context/LanguageContext';

type Kind='assessment'|'material';
type Scope={classLevel:string;subject:string};
type Item={id:string;author_id:string;class_level:string;subject:string;draft_id:string;status:string};
const size=20;

export function useTeacherHistory<T extends Item>(kind:Kind,userId:string,scopes:Scope[],columns:string,valid:(value:unknown)=>value is T,reload:number){
 const [rows,setRows]=useState<T[]>([]);
 const [pending,setPending]=useState(new Set<string>());
 const [page,setPage]=useState(0),[status,setStatus]=useState(''),[total,setTotal]=useState(0);
 const [error,setError]=useState(''),[loading,setLoading]=useState(true);
 useEffect(()=>{
  let live=true;
  setLoading(true);setError('');setRows([]);setTotal(0);
  const base=()=>requireSupabase().from('teacher_v2_'+kind+'_reviews');
  async function load(){
   const query=base().select(columns,{count:'exact'}).eq('author_id',userId);
   if(status)query.eq('status',status);
   const result=await query.order('submitted_at',{ascending:false}).order('id',{ascending:false}).range(page*size,(page+1)*size-1);
   if(!live)return;
   const data:unknown=result.data;
   const own=(row:Item)=>row.author_id===userId&&scopes.some(s=>s.classLevel===row.class_level&&s.subject===row.subject);
   if(result.error||result.count===null||!Array.isArray(data)||!data.every(valid)||!data.every(r=>own(r)&&(!status||r.status===status)))throw Error();
   if(page&&page*size>=result.count){setPage(0);return;}
   // Pending drafts must stay locked even if the user is browsing a different page or status.
   const ids=new Set<string>();
   for(let offset=0;live;){
    const pendingPage=await base().select('id,draft_id,author_id,class_level,subject',{count:'exact'})
     .eq('author_id',userId).eq('status','pending').order('id').range(offset,offset+199);
    if(pendingPage.error||pendingPage.count===null||!pendingPage.data)throw Error();
    for(const row of pendingPage.data){
     if(!own(row as Item)||typeof row.draft_id!=='string')throw Error();
     ids.add(row.draft_id);
    }
    offset+=pendingPage.data.length;
    if(offset>=pendingPage.count)break;
    if(!pendingPage.data.length)throw Error();
   }
   if(live){setPending(ids);setTotal(result.count);setRows(data);setLoading(false);}
  }
  void load().catch(()=>{if(live){setError('Review history unavailable. Refresh to retry.');setLoading(false);}});
  return ()=>{live=false;};
 },[kind,userId,scopes,columns,valid,reload,page,status]);
 const reset=()=>{setPage(0);setStatus('');};
 return {rows,pending,error,loading,reset,controls:{page,status,total,setPage,setStatus}};
}

export function TeacherReviewPager({controls,disabled}:{controls:ReturnType<typeof useTeacherHistory>['controls'];disabled:boolean}){
 const {page,status,total,setPage,setStatus}=controls;
 const {language}=useLanguage();
 const en=language==='en';
 return <div className="my-2 flex flex-wrap items-center gap-2 rounded-lg bg-violet-50 p-2 text-sm text-violet-950">
  <select className="rounded border bg-white p-2" aria-label={en?'Review status':'समीक्षा स्थिति'} disabled={disabled} value={status} onChange={e=>{setPage(0);setStatus(e.target.value);}}>
   <option value="">{en?'All submissions':'सभी आवेदन'}</option>
   <option value="pending">{en?'Pending':'लंबित'}</option>
   <option value="approved">{en?'Approved':'स्वीकृत'}</option>
   <option value="rejected">{en?'Returned':'सुधार हेतु वापस'}</option>
  </select>
  <span role="status">{total?page*size+1:0}–{Math.min(total,(page+1)*size)} / {total}</span>
  <button type="button" className="rounded border bg-white p-2 disabled:opacity-40" disabled={disabled||!page} onClick={()=>setPage(page-1)}>{en?'Previous':'पिछला'}</button>
  <button type="button" className="rounded border bg-white p-2 disabled:opacity-40" disabled={disabled||(page+1)*size>=total} onClick={()=>setPage(page+1)}>{en?'Next':'अगला'}</button>
 </div>;
}
