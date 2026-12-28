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
  const blobs:Blob[]=[];
  const limit=4*1024*1024;
  let version='',size=0;
  for(let index=0;index<16;index++){
    const r=await fetch(endpoint+'/functions/v1/ksol-drive-files',{
      method:'POST',headers:{apikey,
        Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
      cache:'no-store',redirect:'error',body:JSON.stringify({action:'read',bucket,path,index})
    }).catch(()=>null);
    if(!r || r.status>=500 || r.status===401 || r.status===404){
      if(index===0){disabledUntil=Date.now()+60000;return source();}
      throw new Error('File transfer interrupted. Reopen the file.');
    }
    if(!r.ok){
      const code=(await r.json().catch(()=>({}))).error;
      if(index===0&&code==='DRIVE_OFF'){disabledUntil=Date.now()+300000;return source();}
      if(index===0&&code==='NO_COPY')return source();
      throw new Error('Private download not available.');
    }
    const v=r.headers.get('X-KSOL-Version'),n=Number(r.headers.get('X-KSOL-Size'));
    if(!v||!Number.isSafeInteger(n)||n<1||n>16*limit||(index>0&&(v!==version||n!==size)))
      throw new Error('File changed. Reopen it.');
    version=v;size=n;
    const part=await r.blob();
    if(part.size!==Math.min(limit,size-index*limit))throw new Error('Incomplete file.');
    blobs.push(part);
    if((index+1)*limit>=size)return {data:new Blob(blobs,{type}),error:null};
  }
  throw new Error('File too large.');
}
