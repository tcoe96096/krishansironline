import React,{useEffect,useState} from 'react';
import {readTeacherIdAssets,saveTeacherIdAsset,type TeacherIdAssetSlot,type TeacherIdAssets} from '../services/teacherIdCardAssets';
export function TeacherIdBrandControl(){
 const [assets,setAssets]=useState<TeacherIdAssets|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [reload,setReload]=useState(0);
 useEffect(()=>{let active=true;setAssets(null);setError('');void readTeacherIdAssets().then(v=>{if(active)setAssets(v);}).catch(()=>{if(active)setError('Card branding could not be loaded. Super Admin access required.');});return()=>{active=false;};},[reload]);
 const save=async(slot:TeacherIdAssetSlot,file:File|null)=>{
  if(busy||!assets||!window.confirm(file?'Apply this official '+slot+' to approved faculty cards?':'Remove the '+slot+' from future faculty card renders?'))return;
  setBusy(true);setError('');setNotice('');
  try{await saveTeacherIdAsset(slot,file);setAssets(await readTeacherIdAssets());setNotice((slot==='signature'?'Authorized signature':'Official stamp')+(file?' saved.':' removed.'));}
  catch(e){setError(e instanceof Error?e.message:'Save failed.');}
  finally{setBusy(false);}
 };
 return <details className="rounded-xl border border-violet-200 bg-white p-4"><summary className="cursor-pointer font-bold text-violet-950">Faculty ID Card · Signature &amp; Stamp</summary><p className="mt-2 text-xs text-slate-600">Super Admin only. Upload official artwork intended for distribution on printed faculty cards. PNG, JPG or WebP up to 3 MB; transparent PNG recommended. Previously printed cards cannot be changed.</p><div className="mt-3 grid gap-3 sm:grid-cols-2">
 {(['signature','stamp'] as const).map(slot=><section key={slot} className="rounded-lg border border-violet-100 p-3"><h4 className="text-sm font-bold text-violet-950">{slot==='signature'?'Authorized Signature':'Official Stamp'}</h4><div className="my-2 flex h-24 items-center justify-center rounded-md bg-slate-50">{assets?.[slot]?<img className="max-h-full max-w-full object-contain" src={assets[slot]!} alt={slot}/>:<span className="text-xs text-slate-500">Not uploaded</span>}</div><label className="block text-xs font-semibold text-violet-800">{assets?.[slot]?'Replace':'Upload'} {slot}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy||!assets} className="mt-1 block w-full text-xs" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void save(slot,file);}}/></label>{assets?.[slot]&&<button type="button" disabled={busy} className="mt-2 text-xs font-semibold text-rose-800" onClick={()=>void save(slot,null)}>Remove {slot}</button>}</section>)}</div><button type="button" disabled={busy} className="mt-3 rounded-lg border border-violet-200 px-3 py-2 text-xs font-bold text-violet-900" onClick={()=>setReload(n=>n+1)}>Refresh branding</button>{busy&&<p role="status" className="mt-2 text-xs">Saving…</p>}{notice&&<p role="status" className="mt-2 text-xs text-emerald-800">{notice}</p>}{error&&<p role="alert" className="mt-2 text-xs text-rose-800">{error}</p>}</details>;
}
