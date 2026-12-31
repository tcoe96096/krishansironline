import {readDriveCopy} from '../lib/driveDownload';
import {requireSupabase} from '../lib/supabase';

let disabledUntil=0;
// The existing RLS-protected download stays available before setup and during staged migration.
export async function downloadPrivateFile(bucket:string,path:string,type:string) {
  const client=requireSupabase();
  const source=()=>client.storage.from(bucket).download(path);
  const endpoint=import.meta.env.VITE_SUPABASE_URL;
  const apikey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if(!apikey || !endpoint || Date.now()<disabledUntil)return source();
  const session=(await client.auth.getSession()).data.session;
  if(!session)return source();
  const copy=await readDriveCopy(index=>fetch(endpoint+'/functions/v1/ksol-drive-files',{
    method:'POST',headers:{apikey,
      Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
    cache:'no-store',redirect:'error',body:JSON.stringify({action:'read',bucket,path,index})
  }).catch(()=>null),type,ms=>{disabledUntil=Date.now()+ms;});
  if(!copy)return source();
  return {data:copy,error:null};
}
