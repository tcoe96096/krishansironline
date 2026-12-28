import {DriveFilesPanel} from './DriveFilesPanel';
import { SupportTickets } from './SupportTickets';
import { AdminCloudWorkflowStatus } from './AdminCloudWorkflowStatus';
import React, { useEffect, useState } from 'react';
import { requireSupabase } from '../lib/supabase';
import { SUPPORT_EMAIL } from '../data/publicInfo';
import { getActiveWebsiteConfigVersions, getWebsiteConfigVersionSummaries, saveWebsiteConfigDraft, type WebsiteConfigVersion } from '../services/siteConfigService';
import { resolvePublicContact } from '../data/publicContact';
import { inspectPublicBrandSnapshot, publicBrandSnapshotEnabled } from '../services/publicBrandSnapshot';
import { assessManualEgress, validEgressGB, validEgressDay } from '../lib/manualEgressReading';

export type SystemModuleId = 'helpdesk' | 'settings' | 'backup' | 'security' | 'health';
type Destination = 'website' | 'visualStudio' | 'students' | 'communication' | 'staff';
type Props = { module: SystemModuleId; demoMode: boolean; onNavigate: (id: Destination) => void };
type Row = { label: string; value: string; detail?: string };
type AuditSource='students'|'results'|'affairs';
type AuditRow={id:string;source:AuditSource;action:string;created_at:string;outcome?:string};
const auditLabels:Record<AuditSource,string>={students:'Student governance',results:'Result templates',affairs:'Current affairs'};
const panel = 'min-w-0 border border-blue-200 bg-white p-2';
const action = 'inline-flex items-center border border-blue-200 bg-white px-2 py-1.5 text-xs font-bold text-blue-900 hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-600';
const repo = 'https://github.com/tcoe96096/krishansironline';
const titles: Record<SystemModuleId,string> = {helpdesk:'Help Desk',settings:'System Settings',backup:'Backup & Restore',security:'Security & Activity Logs',health:'Website Health'};

function External({href,children}:{href:string;children:React.ReactNode}) {
  return <a className={action} href={href} target="_blank" rel="noopener noreferrer">{children} ↗</a>;
}
function Rows({rows}:{rows:Row[]}) {
  return <div className="overflow-auto"><table className="w-full min-w-[420px] text-left text-xs"><thead><tr className="bg-[#173e70] text-white"><th className="px-2 py-1">Service</th><th className="px-2 py-1">Current status</th><th className="px-2 py-1">Details</th></tr></thead><tbody className="divide-y divide-blue-100">{rows.map(row=><tr key={row.label} className="even:bg-blue-50/50"><td className="px-2 font-semibold text-blue-950">{row.label}</td><td className="px-2 font-bold">{row.value}</td><td className="px-2 text-slate-600">{row.detail||"—"}</td></tr>)}</tbody></table></div>;
}
// Usage is an organization-level billing metric. Never infer it from row counts,
// storage bytes or request counts; never expose a management token to the client.
type StorageProviderStatus = {
 provider:string;
 connectionState:string;
 connectionVerifiedAt:string|null;
 routeEnabled:boolean;
 usageSource:string|null;
 observedAt:string|null;
 billingWindowStart:string|null;
 billingWindowEnd:string|null;
 storageBytes:number|string|null;
 classAOps:number|string|null;
 classBOps:number|string|null;
 registeredObjects:number|string;
 registeredBytes:number|string;
 activeReservations:number|string;
 reservedBytes:number|string;
};
type MediaInventory={observedAt:string;databaseBytes:number;storageBytes:number;objects:number;unknownSizes:number;buckets:{bucket:string;bytes:number;objects:number;public_access:boolean;unknown_sizes:number}[]};

function DrivePreflightPanel({demoMode}:{demoMode:boolean}){
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [failed,setFailed]=useState(false);
 const [inventory,setInventory]=useState<{total:number;verified:number;remainingBytes:number;review:number}|null>(null);
 const run=async(actionName:'status'|'preflight')=>{
  if(busy||demoMode)return;
  setBusy(true);setMessage('');setFailed(false);setInventory(null);
  try{
   const {data,error}=await requireSupabase().functions.invoke('ksol-drive-files',{body:{action:actionName}});
   const v=data?.inventory;
   if(error||!v||![v.total,v.verified,v.remainingBytes,v.review].every(n=>Number.isSafeInteger(n)&&n>=0)||v.verified>v.total)throw new Error('Unavailable');
   setInventory(v);
   if(actionName==='preflight'){
    if(data.separateAccount!==true||data.privateFolder!==true||data.fits!==true)throw new Error('Unverified');
    setMessage('Read-only preflight passed: separate account, private folder and capacity for the next part verified. No file copied.');
   }else{
    setMessage('Configuration: '+(data.configured===true?'present':'not verified')+'; transfer: '+(data.enabled===true?'enabled':'off or unknown')+'; read: '+(data.serving===true?'enabled':'off or unknown')+'; budget: '+(data.budget===true?'current':'not verified')+'. Live Drive access not tested.');
   }
  }catch{setFailed(true);setMessage('Check failed or access unavailable. Verify Super Admin authorization and server configuration. No transfer requested.');}
  finally{setBusy(false);}
 };
 return <section className="rounded border border-purple-200 bg-white p-3 space-y-2 text-xs">
  <h4 className="font-bold text-purple-950">Hybrid Storage · Google Drive</h4>
  <p>Super Admin only. Read-only checks; no migration, deletion or billing changes.</p>
  <div className="flex flex-wrap gap-2"><button type="button" disabled={busy||demoMode} onClick={()=>void run('status')} className="rounded border border-purple-300 px-2 py-1 disabled:opacity-50">Read migration status</button><button type="button" disabled={busy||demoMode} onClick={()=>void run('preflight')} className="rounded border border-purple-300 px-2 py-1 disabled:opacity-50">Run Drive preflight</button></div>
  {busy&&<p role="status">Checking…</p>}
  {inventory&&<p>Verified files: {inventory.verified} / {inventory.total} · Remaining: {(inventory.remainingBytes/1000000).toFixed(2)} MB · Review: {inventory.review}</p>}
  {message&&<p role={failed?'alert':'status'} className={failed?'text-red-700':'text-slate-700'}>{message}</p>}
 </section>;
}

function StorageInventory({demoMode}:{demoMode:boolean}){
 const [data,setData]=useState<MediaInventory|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const load=async()=>{
  if(busy||demoMode)return;
  setBusy(true);setError('');setData(null);
  try{
   const {data:response,error:e}=await requireSupabase().functions.invoke('ksol-storage-control',{body:{action:'inventory'}});
   const v=response?.inventory;
   if(e||!v||!Array.isArray(v.buckets)||![v.databaseBytes,v.storageBytes,v.objects,v.unknownSizes].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0))throw new Error('Inventory unavailable');
   setData(v as MediaInventory);
  }catch{setError('Inventory unavailable. Retry manually.');}finally{setBusy(false);}
 };
 const mb=(n:number)=>(n/1_000_000).toFixed(2)+' MB';
 return <section className="rounded border border-purple-200 p-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-bold text-purple-950">Production storage inventory</h4><button type="button" disabled={busy||demoMode} onClick={()=>void load()} className="rounded border border-purple-300 bg-white px-2 py-1 font-bold disabled:opacity-50">{busy?'Reading…':'Read actual inventory'}</button></div>
  <p className="mt-1 text-slate-600">Read-only project metadata; no file downloads, polling or billing API. This is stored size, not organization-wide billable usage or monthly egress.</p>
  {error&&<p role="alert" className="mt-2 text-red-700">{error}</p>}
  {data&&<><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{[['Database',mb(data.databaseBytes)],['Stored objects',mb(data.storageBytes)],['Files',String(data.objects)],['Unknown sizes',String(data.unknownSizes)]].map(([k,v])=><div key={k} className="rounded bg-purple-50 p-2"><p>{k}</p><strong className="text-sm">{v}</strong></div>)}</div><p className="mt-2 text-slate-500">Observed: {new Date(data.observedAt).toLocaleString()}</p><div className="mt-2 grid gap-2 sm:grid-cols-2">{[{label:'Database planning target',value:data.databaseBytes,limit:400_000_000},{label:'Stored object planning target',value:data.storageBytes,limit:800_000_000}].map(t=><div key={t.label} className="rounded border border-purple-100 p-2"><strong>{t.label} · {(100*t.value/t.limit).toFixed(1)}%</strong><progress className="mt-1 block h-2 w-full accent-purple-700" max={t.limit} value={Math.min(t.value,t.limit)}/><p className="mt-1 text-slate-600">{mb(t.value)} / {mb(t.limit)} · {t.value>=t.limit?'Target reached':t.value>=t.limit*.85?'Review usage':'Below target'}</p></div>)}</div>{data.unknownSizes>0&&<p role="alert" className="mt-1 text-amber-800">Some object sizes are unknown; totals are incomplete.</p>}<div className="mt-2 overflow-x-auto"><table className="w-full text-left"><thead><tr className="border-b"><th>Bucket</th><th>Files</th><th>Size</th><th>Access</th></tr></thead><tbody>{data.buckets.map(b=><tr key={b.bucket} className="border-b border-purple-100"><td className="py-1 break-all">{b.bucket}</td><td>{b.objects}</td><td>{mb(b.bytes)}{b.unknown_sizes>0?' + unknown':''}</td><td>{b.public_access?'Public':'Private'}</td></tr>)}</tbody></table></div></>}
 </section>;
}

function PublicBrandReadiness({demoMode}:{demoMode:boolean}){
 const [status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const check=async()=>{
  if(busy||demoMode||!publicBrandSnapshotEnabled)return;
  setBusy(true);setStatus('');
  try{
   const {data,error}=await requireSupabase().from('site_config_versions').select('id,version_number,published_at').eq('status','published').maybeSingle();
   if(error||!data)throw Error('Live marker unavailable');
   const m=await inspectPublicBrandSnapshot(data);
   setStatus(m?'Manifest matches live version '+data.version_number+' · '+m.slots+' slots · '+m.files+' unique JPEGs · '+(m.bytes/1000).toFixed(1)+' KB declared. Image bytes are not checked by this probe.':'No matching valid manifest. Website uses existing Supabase fallback.');
  }catch{setStatus('Readiness unavailable. No transfer requested.');}finally{setBusy(false);}
 };
 return <section className="rounded border border-purple-200 p-3">
  <h4 className="font-bold text-purple-950">Public image delivery · strict zero-cost</h4>
  <p className="mt-1 text-slate-700">{publicBrandSnapshotEnabled?'Approved package included in this build; live version match and image checks are required.':'Inactive in this build — no approved package included. Existing Supabase delivery remains unchanged.'}</p>
  <p className="mt-1 text-slate-600">Only explicitly approved permanent public copies. Never add drafts, private images or unreviewed configuration to Git history. This does not activate R2 or guarantee free bandwidth.</p>
  {!demoMode&&<div className="mt-2 flex flex-wrap gap-2"><button type="button" className={action} disabled={busy||!publicBrandSnapshotEnabled} onClick={()=>void check()}>{busy?'Checking…':'Check manifest readiness'}</button><External href="https://github.com/tcoe96096/krishansironline/blob/main/docs/KSOL-UNIVERSAL-STORAGE-V1.md">Preparation & approval</External></div>}
  {status&&<p role="status" className="mt-2 text-slate-700">{status}</p>}
 </section>;
}
function AdminResourceUsage({demoMode}:{demoMode:boolean}){
 const [uncached,setUncached]=useState(''),[cached,setCached]=useState('');
 const [providerRows,setProviderRows]=useState<StorageProviderStatus[]>([]);
 const [providerLoading,setProviderLoading]=useState(false),[providerError,setProviderError]=useState('');
 const [providerRefresh,setProviderRefresh]=useState(0);
 const [cycleStart,setCycleStart]=useState(''),[cycleEnd,setCycleEnd]=useState(''),[observedAt,setObservedAt]=useState(''),[snapshotMessage,setSnapshotMessage]=useState('');
 const key='ksol-resource-manual-snapshot-v1';
 const validGB=validEgressGB;
 const validDay=validEgressDay;
 const validCycle=validDay(cycleStart)&&validDay(cycleEnd)&&cycleStart<cycleEnd;
 const expired=validCycle&&Date.now()>=Date.parse(cycleEnd+'T00:00:00Z');
 const stale=observedAt!==''&&(!Number.isFinite(Date.parse(observedAt))||Date.now()-Date.parse(observedAt)>86400000||Date.parse(observedAt)>Date.now());
 useEffect(()=>{
  if(demoMode)return;
  try{
   const raw=localStorage.getItem(key);if(!raw)return;
   const x=JSON.parse(raw);
   if(!x||![x.uncached,x.cached,x.cycleStart,x.cycleEnd,x.observedAt].every(v=>typeof v==='string'))return;
   if(!validGB(x.uncached)||!validGB(x.cached)||!validDay(x.cycleStart)||!validDay(x.cycleEnd)||x.cycleStart>=x.cycleEnd||!Number.isFinite(Date.parse(x.observedAt)))return;
   setUncached(x.uncached);setCached(x.cached);setCycleStart(x.cycleStart);setCycleEnd(x.cycleEnd);setObservedAt(x.observedAt);
  }catch{setSnapshotMessage('Saved reading unavailable on this browser.');}
 },[demoMode]);
 const saveSnapshot=()=>{
  if(demoMode||!validGB(uncached)||!validGB(cached)||!validCycle||expired||Date.now()<Date.parse(cycleStart+'T00:00:00Z'))return;
  try{const now=new Date().toISOString();localStorage.setItem(key,JSON.stringify({uncached,cached,cycleStart,cycleEnd,observedAt:now}));setObservedAt(now);setSnapshotMessage('Manual reading saved on this browser only.');}catch{setSnapshotMessage('Browser storage unavailable. Reading not saved.');}
 };
 const clearSnapshot=()=>{
  if(demoMode)return;
  try{localStorage.removeItem(key);}catch{setSnapshotMessage('Could not clear browser storage.');return;}
  setUncached('');setCached('');setCycleStart('');setCycleEnd('');setObservedAt('');setSnapshotMessage('Manual reading cleared.');
 };
 const quota=5;
 const transferReadiness=assessManualEgress({uncached,cached,cycleStart,cycleEnd,observedAt});
 const entries=[{label:'Uncached Egress',value:uncached,update:(v:string)=>{setUncached(v);setObservedAt('');setSnapshotMessage('Unsaved manual reading.');}},{label:'Cached Egress',value:cached,update:(v:string)=>{setCached(v);setObservedAt('');setSnapshotMessage('Unsaved manual reading.');}}];
 useEffect(()=>{
  if(demoMode){setProviderRows([]);setProviderLoading(false);return}
  let active=true;
  setProviderLoading(true);setProviderError('');
  (async()=>{
   try{
    const {data,error}=await requireSupabase().functions.invoke('ksol-storage-control',{body:{action:'status'}});
    if(error||!Array.isArray(data?.providers))throw new Error('Connection status unavailable');
    if(active)setProviderRows((data.providers as StorageProviderStatus[]).filter(row=>row.provider!=='r2'));
   }catch{
    if(active)setProviderError('Storage connection status could not be loaded.');
   }finally{
    if(active)setProviderLoading(false);
   }
  })();
  return()=>{active=false};
 },[demoMode,providerRefresh]);
 const providerName:Record<string,string>={youtube:'YouTube', 'github-pages':'GitHub Pages'};
 const connectionName:Record<string,string>={not_configured:'Not configured',pending:'Setup pending',verified:'Verified',error:'Needs attention'};
 const usageName:Record<string,string>={provider_api:'Provider API',manual:'Manual dashboard reading'};
 const displayCount=(value:number|string|null, digits=0)=>{
  if(value===null||value===undefined)return 'Unknown';
  const n=Number(value);
  return Number.isFinite(n)?n.toLocaleString(undefined,{maximumFractionDigits:digits}):'Unknown';
 };
 const displayGB=(value:number|string|null)=>{
  if(value===null||value===undefined)return 'Unknown';
  const n=Number(value)/1_000_000_000;
  return Number.isFinite(n)?n.toFixed(3)+' GB':'Unknown';
 };
 return <section className="min-w-0 border border-purple-200 bg-white"><h3 className="bg-[#4c117e] px-3 py-2 text-xs font-bold text-white">RESOURCE &amp; USAGE CONTROL CENTRE</h3>
 <div className="space-y-3 p-3 text-xs">
 <p className="text-slate-700">Free plan reference: 5 GB uncached and 5 GB cached per organization per billing cycle. Enter the latest values from the official Usage dashboard; these are manual estimates, not live billing readings.</p>
 {!demoMode&&<div className="flex flex-wrap gap-2"><External href="https://supabase.com/dashboard/org/zzvopzivnbufgtdpoaqw/usage">Official Supabase Usage</External><External href="https://supabase.com/docs/guides/platform/manage-your-usage/egress">Egress guide</External></div>}
 <div className="grid gap-3 sm:grid-cols-2">{entries.map(e=>{
   const n=e.value.trim()===''?NaN:Number(e.value),valid=Number.isFinite(n)&&n>=0,percent=valid?n/quota*100:0;
   const status=!valid?'Not entered':percent>=100?'Quota exceeded':percent>=95?'Critical':percent>=85?'High usage':percent>=70?'Warning':'Within target range';
   const color=percent>=95?'bg-red-600':percent>=70?'bg-amber-500':'bg-emerald-600';
   return <div key={e.label} className="rounded border border-purple-100 p-3"><label className="block font-bold text-purple-950">{e.label} (GB)<input type="number" min="0" step="0.001" inputMode="decimal" value={e.value} onChange={ev=>e.update(ev.target.value)} className="mt-1 block w-full rounded border border-purple-200 p-2 text-sm" placeholder="Enter dashboard value"/></label><div className="mt-2 flex justify-between gap-2"><strong>{valid?percent.toFixed(1)+'%':'—'}</strong><span>{status}</span></div><div className="mt-1 h-2 overflow-hidden rounded bg-purple-100"><div className={'h-full '+color} style={{width:Math.min(100,percent)+'%'}}/></div><p className="mt-1 text-slate-600">{valid?'Remaining: '+Math.max(0,quota-n).toFixed(3)+' GB':'No usage value available'}</p></div>
 })}</div>
 {!demoMode&&<section className="rounded border border-purple-200 p-3">
  <h4 className="font-bold text-purple-950">Save official dashboard reading (manual)</h4>
  <div className="mt-2 grid gap-2 sm:grid-cols-2"><label>Billing cycle start (UTC date)<input type="date" className="block w-full rounded border p-2" value={cycleStart} onChange={e=>{setCycleStart(e.target.value);setObservedAt('');}}/></label><label>Next cycle begins (UTC date)<input type="date" className="block w-full rounded border p-2" value={cycleEnd} onChange={e=>{setCycleEnd(e.target.value);setObservedAt('');}}/></label></div>
  <div className="mt-2 flex flex-wrap gap-2"><button type="button" className={action} disabled={!validGB(uncached)||!validGB(cached)||!validCycle||expired||Date.now()<Date.parse(cycleStart+'T00:00:00Z')} onClick={saveSnapshot}>Save manual reading</button><button type="button" className={action} onClick={clearSnapshot}>Clear reading</button></div>
  {observedAt&&<p className="mt-2 text-slate-600">Saved: {new Date(observedAt).toLocaleString()} · browser-local, not verified billing data.</p>}
  {expired||stale?<p role="alert" className="mt-2 rounded bg-amber-50 p-2 text-amber-900">{expired?'Billing cycle ended. Enter the new cycle and current dashboard readings.':'Reading older than 24 hours or invalid. Check the official dashboard again.'}</p>:null}
  {validGB(uncached)&&validGB(cached)&&Math.max(Number(uncached),Number(cached))>=4&&<p role="alert" className="mt-2 rounded bg-amber-50 p-2 text-amber-900">Manual reading at or above the 4 GB internal egress target. Review current official usage before heavy transfers.</p>}
  <div className="mt-3 rounded border border-purple-200 p-3">
   <h5 className="font-bold text-purple-950">Nonessential transfer planning</h5>
   <p className="mt-1 font-semibold">{transferReadiness.status==='unconfirmed'?'HOLD — current-cycle manual reading required':transferReadiness.status==='hold'?'HOLD — internal headroom insufficient':'Review official dashboard before any transfer'}</p>
   <div className="mt-2 grid grid-cols-2 gap-2">
    <div className="rounded bg-purple-50 p-2">Uncached internal headroom<strong className="block text-sm">{transferReadiness.uncachedHeadroomMb===null?'Unknown':transferReadiness.uncachedHeadroomMb+' MB'}</strong></div>
    <div className="rounded bg-purple-50 p-2">Cached internal headroom<strong className="block text-sm">{transferReadiness.cachedHeadroomMb===null?'Unknown':transferReadiness.cachedHeadroomMb+' MB'}</strong></div>
   </div>
   <p className="mt-2 text-slate-600">Separate 4 GB planning targets; the two allowances are not interchangeable. Keep at least 100 MB reserve in each. HOLD is advisory, not an automatic block. Manual storage backup still requires its own budget gate and current official reading. No transfer or billing request starts here.</p>
  </div>
  {snapshotMessage&&<p role="status" className="mt-2">{snapshotMessage}</p>}
  <p className="mt-2 text-slate-600">Only numerical readings and dates are stored locally after your explicit save. No credentials, billing API polling, automatic upload or service shutdown.</p>
 </section>}
 <StorageInventory demoMode={demoMode}/>
 <DrivePreflightPanel demoMode={demoMode}/>
 <PublicBrandReadiness demoMode={demoMode}/>
 <section className="rounded border border-purple-200 bg-white p-3">
  <h4 className="font-bold text-purple-950">Public PDF delivery · strict zero-cost</h4>
  <p className="mt-1 text-slate-700">Independent public PDF copies may be published to the existing GitHub Pages site only after explicit owner approval and content review, before committing to the public repository. Existing private originals and Download OFF materials are not eligible. Public copies cannot be made private by unpublishing a link.</p>
  <p className="mt-1 text-slate-600">Initial limits: 10 MB per PDF, 100 MB total, up to 100 files. These limits are not bandwidth guarantees. No automatic storage transfer, paid upgrade or upload route is enabled here.</p>
  {!demoMode&&<External href="https://github.com/tcoe96096/krishansironline/blob/main/docs/KSOL-UNIVERSAL-STORAGE-V1.md">Publication procedure and safety rules</External>}
 </section>
 {!demoMode&&<DriveFilesPanel/>}
 <section aria-labelledby="storage-connection-title" className="rounded border border-indigo-200 bg-indigo-50/60 p-3">
  <div className="flex flex-wrap items-center justify-between gap-2"><h4 id="storage-connection-title" className="font-bold text-indigo-950">Storage Connection Manager</h4><button type="button" disabled={providerLoading||demoMode} onClick={()=>setProviderRefresh(v=>v+1)} className="rounded border border-indigo-300 bg-white px-2 py-1 font-bold text-indigo-900 disabled:opacity-50">{providerLoading?'Checking…':'Refresh status'}</button></div>
  <p className="mt-1 text-slate-700">File storage is managed above. YouTube and GitHub Pages remain separate publication options.</p>
  {providerError&&<p role="alert" className="mt-2 rounded bg-red-50 p-2 text-red-800">{providerError}</p>}
  {demoMode?<p className="mt-2 rounded bg-white p-2 text-slate-600">Live provider status is hidden in demo mode.</p>:providerRows.length===0?<p role="status" className="mt-2 rounded bg-white p-2 text-slate-600">{providerLoading?'Loading provider status…':'No provider status returned.'}</p>:<div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">{providerRows.map(row=>{
   const label=providerName[row.provider]||row.provider;
   const connection=connectionName[row.connectionState]||'Unknown';
   const usage=usageName[row.usageSource||'']||'Not recorded';
   const observed=row.observedAt?new Date(row.observedAt).toLocaleString():'Not observed';
   const badge=row.connectionState==='verified'?'bg-emerald-100 text-emerald-900':row.connectionState==='error'?'bg-red-100 text-red-900':'bg-slate-100 text-slate-700';
   return <article key={row.provider} className="rounded border border-indigo-100 bg-white p-3">
    <div className="flex items-start justify-between gap-2"><h5 className="font-bold text-slate-900">{label}</h5><span className={'rounded px-2 py-1 text-[10px] font-bold '+badge}>{connection}</span></div>
    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-slate-600"><dt>Routing</dt><dd className="text-right font-semibold">{row.routeEnabled?'On':'Off'}</dd><dt>Usage source</dt><dd className="text-right font-semibold">{usage}</dd><dt>Last observed</dt><dd className="text-right font-semibold">{observed}</dd><dt>Observed storage</dt><dd className="text-right font-semibold">{displayGB(row.storageBytes)}</dd><dt>Registry objects</dt><dd className="text-right font-semibold">{displayCount(row.registeredObjects)}</dd><dt>Active reservation</dt><dd className="text-right font-semibold">{displayCount(row.activeReservations)} · {displayGB(row.reservedBytes)}</dd>
    </dl>
   </article>;
  })}</div>}
  <p className="mt-2 text-[11px] text-slate-600">Internal reservations are not provider hard spending caps. A missing or stale snapshot blocks new uploads.</p>
 </section>
 <div className="rounded bg-purple-50 p-2"><h4 className="font-bold text-purple-950">Data saving policy</h4><p className="mt-1">70%: inspect usage · 85%: prioritize nonessential transfer reduction · 95%: review heavy exports and public assets urgently. These thresholds are advisory only; they do not disable login, examinations, results or backups.</p></div>
 <p className="text-slate-600">No background billing requests, no added database writes and no automatic service shutdown. The billing dashboard is authoritative. Saved manual readings are browser-local and must be refreshed after each billing cycle.</p>
 </div></section>;
}
type BackupKind='database'|'storage';
type BackupStatus={enabled:boolean;active:boolean;running:boolean;ready:boolean};
function AdminManualBackup(){
 const [kind,setKind]=useState<BackupKind>('database'),[status,setStatus]=useState<BackupStatus|null>(null),[ack,setAck]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const [incrementalBase,setIncrementalBase]=useState('');
 const [preflight,setPreflight]=useState(true);
 const [headroom,setHeadroom]=useState('');
 const headroomValid=kind!=='storage'||preflight||(/^\d{1,4}$/.test(headroom)&&Number(headroom)>=100&&Number(headroom)<=4000);
 const isPreflight=kind==='storage'&&preflight;
 const baseValid=kind!=='storage'||!incrementalBase||incrementalBase==='VERIFIED_2026_12_05'||/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\/$/.test(incrementalBase);
 const phrase=isPreflight?'PREFLIGHT_PRODUCTION_STORAGE_READ_ONLY':kind==='database'?'BACKUP_PRODUCTION_READ_ONLY':'BACKUP_PRODUCTION_STORAGE_READ_ONLY';
 const request=async(actionName:'status'|'dispatch'|'preflight')=>{
  if(busy)return;
  if(actionName!=='status'&&(!status?.ready||ack!==phrase||!baseValid||!headroomValid||!window.confirm(actionName==='preflight'?'Request a read-only storage estimate? No archive will be created.':'Request an encrypted production '+kind+' backup? This reads live data using the existing protected cloud workflow. It does not restore or delete live data.')))return;
  setBusy(true);setError('');setMessage('');setStatus(null);
  try{
   const {data,error}=await requireSupabase().functions.invoke('ksol-admin-backup',{body:{action:actionName,kind,...(actionName!=='status'?{acknowledgment:ack,...(kind==='storage'&&incrementalBase?{incrementalBase}:{}),...(kind==='storage'&&actionName==='dispatch'?{egressHeadroomMb:headroom}:{})}:{})}});
   if(error){let detail='Secure backup request unavailable.';try{const body=await error.context?.json();if(typeof body?.error==='string')detail=body.error}catch{}throw new Error(detail);}
   if(actionName==='status'){if(typeof data?.ready!=='boolean'||typeof data.enabled!=='boolean'||typeof data.active!=='boolean'||typeof data.running!=='boolean')throw new Error('Invalid readiness response');setStatus(data);}
   else {if(data?.accepted!==true||data.preflight!==(actionName==='preflight'))throw new Error('Dispatch not confirmed. Inspect history before retrying.');setAck('');setMessage(actionName==='preflight'?'GitHub accepted the read-only preflight request. Check run history for estimates; no backup requested.':'GitHub accepted the backup request. Actual completion and encrypted backup integrity must be verified in Run History.');}
  }catch(e){setError(e instanceof Error?e.message:'Request unavailable. Check history before retrying.');}finally{setBusy(false);}
 };
 return <section className="min-w-0 border border-blue-200 bg-white"><h3 className="bg-[#173e70] px-2 py-2 text-xs font-bold text-white">MANUAL ENCRYPTED BACKUP · SUPER ADMIN</h3><div className="space-y-2 p-2 text-xs"><nav aria-label="Backup type" className="flex flex-wrap gap-1">{(['database','storage'] as const).map(k=><button type="button" key={k} disabled={busy} aria-pressed={k===kind} onClick={()=>{setKind(k);setPreflight(true);setHeadroom('');setStatus(null);setAck('');setIncrementalBase('');setMessage('');setError('')}} className={action+(kind===k?' bg-blue-100':'')}>{k==='database'?'Database backup':'Storage backup'}</button>)}</nav><button type="button" className={action} disabled={busy} onClick={()=>void request('status')}>{busy?'Checking / requesting…':'Verify backup readiness'}</button><Rows rows={[{label:'Production backup opt-in',value:status?status.enabled?'Enabled':'Disabled':'Not verified'},{label:'GitHub workflow',value:status?status.active?'Active':'Inactive':'Not verified'},{label:'Existing backup runs',value:status?status.running?'Queued or running':'None in recent runs':'Not verified'}]}/><p>Read-only encrypted backup only. Existing workflow opt-ins, concurrency controls and credential checks remain in force. Readiness does not attest backup integrity.</p>{kind==='storage'&&<div className="space-y-2 rounded border border-blue-200 bg-blue-50 p-2"><label className="flex items-center gap-2 font-bold"><input type="checkbox" checked={preflight} disabled={busy} onChange={e=>{setPreflight(e.target.checked);setHeadroom('');setAck('');setMessage('');setError('');}}/> Read-only preflight (recommended first)</label><p>{isPreflight?'Estimate data transfer and Drive capacity. No backup archive or source object-byte downloads. Billing headroom is not verified.':'Actual backup mode: verify official egress headroom and the preflight result first. This creates a new encrypted archive.'}</p></div>}{kind==='storage'&&<div className="space-y-1 rounded border border-blue-200 bg-blue-50 p-2"><label className="block font-bold text-blue-950">Optional verified checkpoint or exact prior archive run<input className="mt-1 block w-full max-w-xl border border-blue-200 bg-white px-2 py-1.5 font-mono text-xs" maxLength={100} value={incrementalBase} disabled={busy} onChange={e=>setIncrementalBase(e.target.value.trim())} autoComplete="off" spellCheck={false} placeholder="Leave blank for full export"/></label><p>Choose the independently verified 5 December 2026 checkpoint, or enter the exact prior archive folder including its trailing slash. The checkpoint must resolve uniquely and match the expected inventory before use. Matching objects can be reused without downloading them again from Supabase. The new archive remains a full independent copy; Drive space and workflow quotas still apply. No archive is selected automatically.</p><button type="button" className={action} disabled={busy} onClick={()=>{setIncrementalBase('VERIFIED_2026_12_05');setAck('');setMessage('');setError('');}}>Use verified 5 December 2026 checkpoint (95 files)</button>{!baseValid&&<p role="alert" className="text-red-700">Invalid archive run format.</p>}</div>}{kind==='storage'&&!preflight&&<div className="space-y-1 rounded border border-amber-300 bg-amber-50 p-2"><External href="https://supabase.com/dashboard/org/zzvopzivnbufgtdpoaqw/usage">Check official organization usage</External><label className="block font-bold text-blue-950">Current remaining headroom (MB)<input className="mt-1 block w-full max-w-md rounded border border-blue-200 bg-white px-2 py-1.5" inputMode="numeric" maxLength={4} value={headroom} disabled={busy} onChange={e=>{setHeadroom(e.target.value);setAck('');}} placeholder="Enter remaining MB"/></label><p>Use the smaller remaining amount under the 4 GB internal target for cached and uncached Egress, based on current official readings. The worker requires estimated transfer plus 100 MB reserve. This is a manual attestation, not a live provider quota guarantee.</p>{!headroomValid&&<p role="alert" className="text-red-700">Enter a current value from 100 to 4000 MB. Otherwise use read-only preflight.</p>}</div>}<label className="block font-bold text-blue-950">Type <code>{phrase}</code> to acknowledge<input className="mt-1 block w-full max-w-md border border-blue-200 px-2 py-1.5 text-xs" value={ack} disabled={busy||!status?.ready} onChange={e=>setAck(e.target.value)} autoComplete="off" spellCheck={false}/></label><button type="button" disabled={busy||!status?.ready||ack!==phrase||!baseValid||!headroomValid} onClick={()=>void request(isPreflight?'preflight':'dispatch')} className="bg-[#195ca5] px-3 py-2 text-xs font-bold text-white disabled:opacity-40">{isPreflight?'Request read-only preflight':'Request encrypted backup'}</button>{message&&<p role="status" className="bg-blue-50 p-2 text-blue-900">{message}</p>}{error&&<p role="alert" className="bg-rose-50 p-2 text-rose-800">{error}</p>}<p className="text-slate-600">No restore, download of backup data or credential access is provided.</p></div></section>;
}
type ContactFields=ReturnType<typeof resolvePublicContact>;
const contactLabels:Record<keyof ContactFields,string>={contactAddressEn:'Public address · English',contactAddressHi:'Public address · Hindi',contactPhone:'Public telephone',contactEmail:'Public email'};
function AdminContactSettings({onNavigate}:{onNavigate:Props['onNavigate']}){
 const [versions,setVersions]=useState<WebsiteConfigVersion[]>([]),[contact,setContact]=useState<ContactFields|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[dirty,setDirty]=useState(false);
 const source=versions.find(v=>v.status==='draft')||versions.find(v=>v.status==='published');
 const published=versions.find(v=>v.status==='published');
 const load=async()=>{if(busy)return;if(dirty&&!window.confirm('Discard unsaved contact edits and reload the current shared draft?'))return;setBusy(true);setError('');setMessage('');try{const v=await getActiveWebsiteConfigVersions();const base=v.find(x=>x.status==='draft')||v.find(x=>x.status==='published');if(!base)throw Error('No website configuration available. Initialize the configuration through Visual Studio first.');setVersions(v);setContact(resolvePublicContact(base.config.header));setDirty(false);}catch(e){setError(e instanceof Error?e.message:'Configuration unavailable');}finally{setBusy(false);}};
 useEffect(()=>{void load()},[]);
 useEffect(()=>{if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty]);
 const save=async()=>{if(!source||!contact||!dirty||busy)return;
  const next={contactAddressEn:contact.contactAddressEn.trim(),contactAddressHi:contact.contactAddressHi.trim(),contactPhone:contact.contactPhone.trim(),contactEmail:contact.contactEmail.trim()};
  if(!next.contactAddressEn||!next.contactAddressHi||next.contactAddressEn.length>220||next.contactAddressHi.length>220||!/^\+?[\d\s()-]{7,35}$/.test(next.contactPhone)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.contactEmail)||next.contactEmail.length>100){setError('Enter valid bilingual addresses, phone and email.');return;}
  if(!window.confirm('Save these contact fields into the shared Website Configuration draft? Other existing draft settings will be retained. This does not publish the website. Avoid simultaneous edits in Visual Studio.'))return;
  setBusy(true);setError('');setMessage('');
  try{const current=await getActiveWebsiteConfigVersions();const base=current.find(v=>v.status==='draft')||current.find(v=>v.status==='published');if(!base||base.id!==source.id||base.created_at!==source.created_at||JSON.stringify(base.config)!==JSON.stringify(source.config))throw Error('Shared configuration changed. Reload and review before saving.');
   const id=await saveWebsiteConfigDraft({...base.config,header:{...base.config.header,...next}});
   const confirmed=await getActiveWebsiteConfigVersions();const draft=confirmed.find(v=>v.id===id&&v.status==='draft');if(!draft||Object.entries(next).some(([k,v])=>draft.config.header?.[k]!==v))throw Error('Draft read-back did not confirm the contact values. Reload before retrying.');
   setVersions(confirmed);setContact(resolvePublicContact(draft.config.header));setDirty(false);setMessage('Shared configuration draft saved and read back. Live contact details remain unchanged until publication.');
  }catch(e){setError(e instanceof Error?e.message:'Draft save not confirmed');}finally{setBusy(false);}
 };
 const active=published?resolvePublicContact(published.config.header):null;
 return <section className="min-w-0 border border-blue-200 bg-white"><h3 className="bg-[#173e70] px-2 py-2 text-xs font-bold text-white">PUBLIC CONTACT CONFIGURATION · SHARED DRAFT</h3><div className="grid gap-2 p-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"><div className="space-y-2"><div className="flex flex-wrap justify-between gap-1 text-xs"><strong>{source?'Editing '+source.status+' v'+source.version_number:'Source not verified'}</strong><button type="button" className={action} disabled={busy} onClick={()=>void load()}>Reload current configuration</button></div>{contact&&(Object.keys(contactLabels) as (keyof ContactFields)[]).map(k=><label key={k} className="block text-xs font-bold text-blue-950">{contactLabels[k]}<input className="mt-1 block w-full border border-blue-200 px-2 py-1.5 text-xs font-normal" type={k==='contactEmail'?'email':k==='contactPhone'?'tel':'text'} maxLength={k==='contactEmail'?100:k==='contactPhone'?35:220} value={contact[k]} disabled={busy} onChange={e=>{setContact({...contact,[k]:e.target.value});setDirty(true);}}/></label>)}<button type="button" disabled={!source||!contact||!dirty||busy} className="bg-[#195ca5] px-3 py-2 text-xs font-bold text-white disabled:opacity-40" onClick={()=>void save()}>Save shared draft</button></div><aside className="border border-blue-200 bg-blue-50 p-2 text-xs"><h4 className="font-bold text-blue-950">PUBLISHED CONTACT · READ ONLY</h4>{active?(Object.keys(contactLabels) as (keyof ContactFields)[]).map(k=><div key={k} className="border-b border-blue-100 py-2"><p className="text-slate-600">{contactLabels[k]}</p><p className="break-words font-semibold">{active[k]}</p></div>):<p>Published configuration not verified.</p>}<p className="py-2 text-slate-600">The shared draft is also used by Visual Studio. Save one workspace at a time. Review all draft changes before publishing.</p><button type="button" className={action} disabled={busy} onClick={()=>{if(!dirty||window.confirm('Leave unsaved contact edits?'))onNavigate('visualStudio')}}>Review / publish in Visual Studio ›</button></aside></div>{error&&<p role="alert" className="bg-rose-50 p-2 text-xs text-rose-800">{error}</p>}{message&&<p role="status" className="bg-blue-50 p-2 text-xs text-blue-900">{message}</p>}</section>;
}

function SeoMetadataPreview({initialTitle,initialDescription}:{initialTitle:string;initialDescription:string}){
 const [title,setTitle]=useState(initialTitle),[description,setDescription]=useState(initialDescription);
 const [importError,setImportError]=useState('');
 const [cloudBusy,setCloudBusy]=useState(false),[cloudStatus,setCloudStatus]=useState('');
 const [publishBusy,setPublishBusy]=useState(false),[publishStatus,setPublishStatus]=useState('');
 const [seoVersions,setSeoVersions]=useState<{sha:string;date:string;message:string}[]|null>(null);
 const [historyBusy,setHistoryBusy]=useState(false),[historyStatus,setHistoryStatus]=useState('');
 const seoHistory=async(sha?:string)=>{
  if(historyBusy)return;
  if(sha&&!window.confirm('Replace the current draft with this historical SEO version? This does not publish.'))return;
  setHistoryBusy(true);setHistoryStatus('');
  try{
   const {data,error}=await requireSupabase().functions.invoke('ksol-seo-publish',{body:sha?{action:'restore',sha}:{action:'history'}});
   if(error||data?.error)throw Error(data?.error||error?.message||'History request failed.');
   if(sha){if(typeof data?.metadata?.title!=='string'||typeof data?.metadata?.description!=='string')throw Error('Invalid historical metadata');setTitle(data.metadata.title);setDescription(data.metadata.description);setPublishPreview(null);setHistoryStatus('Historical version loaded into draft. Verify preview before publishing.');}
   else{if(!Array.isArray(data?.versions))throw Error('Invalid history response');setSeoVersions(data.versions);}
  }catch(e){setHistoryStatus(e instanceof Error?e.message:'History request failed.');}finally{setHistoryBusy(false);}
 };

 const [publishPreview,setPublishPreview]=useState<{sha:string;digest:string;proposed:{title:string;description:string};unchanged:boolean}|null>(null);
 const publishSeo=async(publish:boolean)=>{
  if(publishBusy)return;
  const metadata={title:title.trim(),description:description.trim()};
  if(publish&&(!publishPreview||JSON.stringify(metadata)!==JSON.stringify(publishPreview.proposed)||!window.confirm('Publish this homepage SEO metadata to the live website?')))return;
  setPublishBusy(true);setPublishStatus('');
  try{
   const {data,error}=await requireSupabase().functions.invoke('ksol-seo-publish',{body:{action:publish?'publish':'preview',metadata,...(publish?{sha:publishPreview?.sha,digest:publishPreview?.digest,acknowledgment:'PUBLISH_HOMEPAGE_SEO'}:{})}});
   if(error||data?.error)throw Error(data?.error||error?.message||'SEO request failed.');
   if(publish){setPublishPreview(null);setPublishStatus(data?.unchanged?'No changes needed.':data?.commit?'Committed: '+data.commit+' — live verification pending.':'Publication not confirmed.');}
   else{if(typeof data?.sha!=='string'||typeof data?.digest!=='string'||JSON.stringify(data.proposed)!==JSON.stringify(metadata))throw Error('Invalid preview response.');setPublishPreview(data);setPublishStatus(data.unchanged?'Source already matches.':'Preview verified. Review before publishing.');}
  }catch(e){setPublishPreview(null);setPublishStatus(e instanceof Error?e.message:'SEO request failed.');}finally{setPublishBusy(false);}
 };

 const cloudDraft=async(save:boolean)=>{
  if(cloudBusy)return;
  setCloudBusy(true);setCloudStatus('');
  try{
   const db=requireSupabase();const {data,error}=await db.auth.getUser();if(error||!data.user)throw Error('Authorized session required.');
   const owner=data.user.id;
   if(save){
    if(!title.trim()||!description.trim())throw Error('Title and description required.');
    const {data:row,error:err}=await db.from('admin_workspace_drafts').upsert({owner_id:owner,workspace:'seo',payload:{schemaVersion:1,route:'/',title:title.trim(),description:description.trim()},updated_at:new Date().toISOString()},{onConflict:'owner_id,workspace'}).select('updated_at').single();
    if(err||!row)throw Error(err?.message||'Cloud save not confirmed.');
    setCloudStatus('Cloud draft saved.');
   }else{
    const {data:row,error:err}=await db.from('admin_workspace_drafts').select('payload').eq('owner_id',owner).eq('workspace','seo').maybeSingle();
    if(err)throw Error(err.message);if(!row){setCloudStatus('No cloud SEO draft found.');return;}
    const p=row.payload;if(!p||p.schemaVersion!==1||p.route!=='/'||typeof p.title!=='string'||typeof p.description!=='string'||!p.title.trim()||!p.description.trim()||p.title.length>200||p.description.length>500)throw Error('Invalid cloud draft.');
    setTitle(p.title);setDescription(p.description);setCloudStatus('Cloud draft restored. Not published.');
   }
  }catch(e){setCloudStatus(e instanceof Error?e.message:'Cloud operation failed.');}finally{setCloudBusy(false);}
 };

 const importDraft=async(file:File)=>{
  setImportError('');
  try{
   if(file.size>16384)throw Error('Draft file exceeds 16 KB.');
   const draft=JSON.parse(await file.text());
   if(!draft||draft.schemaVersion!==1||draft.route!=='/'||typeof draft.title!=='string'||typeof draft.description!=='string'||!draft.title.trim()||!draft.description.trim()||draft.title.length>200||draft.description.length>500)throw Error('Invalid homepage SEO draft.');
   setTitle(draft.title);setDescription(draft.description);
  }catch(e){setImportError(e instanceof Error?e.message:'Unable to import draft.');}
 };

 return <section className="my-3 space-y-3 rounded-xl border border-violet-200 bg-white p-3">
 <h4 className="font-bold text-violet-950">SEO Metadata Draft Preview</h4><p className="text-xs text-slate-600">Editing and draft storage do not publish changes. Search engines may display different text.</p>
 <label className="block text-sm font-semibold">Page title<input className="mt-1 block w-full rounded border p-2" value={title} maxLength={200} onChange={e=>setTitle(e.target.value)}/><span className="text-xs font-normal">{title.length} characters · suggested 50–60</span></label>
 <label className="block text-sm font-semibold">Meta description<textarea className="mt-1 block w-full rounded border p-2" rows={3} maxLength={500} value={description} onChange={e=>setDescription(e.target.value)}/><span className="text-xs font-normal">{description.length} characters · suggested 140–160</span></label>
 <div className="rounded-lg border bg-white p-3 break-words"><p className="text-xs text-slate-600">https://krishansir.online/</p><p className="text-lg font-medium text-blue-800">{title||'Page title'}</p><p className="text-sm text-slate-700">{description||'Meta description'}</p></div>
 <div className="flex flex-wrap gap-2"><button type="button" className={action} onClick={()=>{setTitle(initialTitle);setDescription(initialDescription);}}>Reset to live metadata</button><button type="button" className={action} disabled={!title.trim()||!description.trim()} onClick={()=>{const blob=new Blob([JSON.stringify({schemaVersion:1,route:'/',title:title.trim(),description:description.trim()},null,2)+'\n'],{type:'application/json'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='ksol-homepage-seo-draft.json';document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}}>Export SEO draft</button></div><label className="block text-sm font-semibold">Import SEO draft<input type="file" accept=".json,application/json" className="mt-1 block max-w-full text-xs" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void importDraft(file);}}/></label>{importError&&<p role="alert" className="text-xs text-red-800">{importError}</p>}<p className="text-xs text-slate-600">Export is a local draft file for review; it does not change the live website.</p><div className="flex flex-wrap gap-2"><button type="button" className={action} disabled={cloudBusy||!title.trim()||!description.trim()} onClick={()=>void cloudDraft(true)}>Save cloud draft</button><button type="button" className={action} disabled={cloudBusy} onClick={()=>{if(window.confirm('Restore cloud draft and replace current editor text?'))void cloudDraft(false);}}>Restore cloud draft</button></div>{cloudStatus&&<p role="status" className="text-xs">{cloudStatus}</p>}<div className="rounded-lg border border-violet-200 p-3 space-y-2"><h5 className="font-semibold">Live SEO publication</h5><p className="text-xs">Requires a configured publishing service and Super Admin authorization. Draft saving does not publish.</p><div className="flex flex-wrap gap-2"><button type="button" className={action} disabled={publishBusy||!title.trim()||!description.trim()} onClick={()=>void publishSeo(false)}>Verify publication preview</button><button type="button" className={action} disabled={publishBusy||!publishPreview||publishPreview.unchanged||title.trim()!==publishPreview.proposed.title||description.trim()!==publishPreview.proposed.description} onClick={()=>void publishSeo(true)}>Publish SEO</button></div>{publishStatus&&<p role="status" className="text-xs break-words">{publishStatus}</p>}<div className="border-t pt-3 space-y-2"><h5 className="font-semibold">SEO Version History</h5><button type="button" className={action} disabled={historyBusy||publishBusy} onClick={()=>void seoHistory()}>Load publication history</button>{seoVersions!==null&&(seoVersions.length===0?<p className="text-xs">No SEO publications recorded yet.</p>:<div className="max-h-64 overflow-auto space-y-1">{seoVersions.map(v=><div key={v.sha} className="flex flex-wrap items-center justify-between gap-2 border rounded p-2"><span className="text-xs">{new Date(v.date).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST · {v.sha.slice(0,7)}</span><button type="button" className={action} disabled={historyBusy||publishBusy} onClick={()=>void seoHistory(v.sha)}>Restore to draft</button></div>)}</div>)}{historyStatus&&<p role="status" className="text-xs">{historyStatus}</p>}</div></div>
 </section>;
}
function AdminSeoInspection(){
 const [rows,setRows]=useState<Row[]>([]),[busy,setBusy]=useState(false),[checked,setChecked]=useState('');
 const inspect=async()=>{if(busy)return;setBusy(true);setRows([]);setChecked('');
 const read=async(path:string)=>{const response=await fetch(new URL(path,window.location.origin),{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)});if(!response.ok)throw Error('HTTP '+response.status);return response.text()};
 const checks=await Promise.allSettled([read('/'),read('/robots.txt'),read('/sitemap.xml')]);
 const out:Row[]=[];const add=(label:string,value:string,detail?:string)=>out.push({label,value,detail});
 const home=checks[0];if(home.status==='fulfilled'){const doc=new DOMParser().parseFromString(home.value,'text/html');const meta=(name:string)=>doc.querySelector('meta[name="'+name+'"]')?.getAttribute('content')?.trim()||'';const title=doc.querySelector('title')?.textContent?.trim()||'';const desc=meta('description');const canonical=doc.querySelector('link[rel="canonical"]')?.getAttribute('href')||'';add('Homepage title',title?'Present':'Missing',title);add('Meta description',desc?'Present':'Missing',desc);add('Homepage canonical',canonical==='https://krishansir.online/'?'Expected URL':'Review',canonical||'Missing');add('Robots meta',meta('robots')||'Not specified','Raw HTML directive, not Google indexing status.');}else add('Homepage HTML','Unavailable');
 const robots=checks[1];if(robots.status==='fulfilled'){const declared=robots.value.split(/\r?\n/).some(line=>/^\s*Sitemap:\s*https:\/\/krishansir\.online\/sitemap\.xml\s*$/i.test(line));add('robots.txt sitemap reference',declared?'Present':'Review','Checks declaration only, not crawler access rules.');}else add('robots.txt','Unavailable');
 const sitemap=checks[2];if(sitemap.status==='fulfilled'){const doc=new DOMParser().parseFromString(sitemap.value,'application/xml');const valid=!doc.querySelector('parsererror')&&doc.documentElement.localName==='urlset';const urls=valid?Array.from(doc.getElementsByTagNameNS('*','loc')).map(x=>x.textContent?.trim()||''):[];const unique=new Set(urls);const external=urls.filter(x=>{try{return new URL(x).origin!=='https://krishansir.online'}catch{return true}}).length;add('Sitemap XML',valid?'Parsed':'Invalid or unexpected format',valid?urls.length+' URL entries · '+(urls.length-unique.size)+' duplicates · '+external+' invalid / noncanonical-origin URLs':'Expected a URL set.');}else add('Sitemap XML','Unavailable');
 setRows(out);setChecked(new Date().toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}));setBusy(false);
 };
 return <section className={panel}><h3 className="bg-[#173e70] px-2 py-2 text-xs font-bold text-white">SEO MANAGEMENT · LIVE SOURCE INSPECTION</h3><p className="my-2 text-xs text-slate-600">Inspect actual public HTML, robots.txt and sitemap without changing published content. Google indexing and ranking are not verified here.</p><div className="flex flex-wrap gap-2"><button type="button" className={action} disabled={busy} onClick={()=>void inspect()}>{busy?'Inspecting…':'Inspect live SEO'}</button><External href="https://search.google.com/search-console">Google Search Console</External><External href={repo+'/blob/main/index.html'}>Metadata source</External></div>{checked&&<p className="my-2 text-xs">Checked: {checked} IST</p>}{rows.length>0&&<Rows rows={rows}/>}{rows.some(r=>r.label==="Homepage title")&&<SeoMetadataPreview key={checked} initialTitle={rows.find(r=>r.label==="Homepage title")?.detail||""} initialDescription={rows.find(r=>r.label==="Meta description")?.detail||""}/>}</section>;
}
export const AdminSystemModules:React.FC<Props> = ({module,demoMode,onNavigate})=>{
  const [rows,setRows]=useState<Row[]>([]);
  const [audit,setAudit]=useState<AuditRow[]>([]);
  const [auditQuery,setAuditQuery]=useState('');
  const [auditSource,setAuditSource]=useState<'all'|AuditSource>('all');
  const visibleAudit=audit.filter(row=>(auditSource==='all'||row.source===auditSource)&&[auditLabels[row.source],row.action,row.outcome].join(' ').toLowerCase().includes(auditQuery.trim().toLowerCase()));
  const projectRef=(()=>{try{const host=new URL(import.meta.env.VITE_SUPABASE_URL||'').hostname;return /^([a-z0-9]{20})\.supabase\.co$/.exec(host)?.[1]||null;}catch{return null;}})();
  const dashboard=projectRef?'https://supabase.com/dashboard/project/'+projectRef:'https://supabase.com/dashboard';
  const [loading,setLoading]=useState(false);
  const [checked,setChecked]=useState('');
  const [refresh,setRefresh]=useState(0);
  const liveCheck=['settings','security','health'].includes(module);
  const [autoRefresh,setAutoRefresh]=useState(false);
  const [healthTab,setHealthTab]=useState<'overview'|'availability'|'workflows'|'backup'|'diagnostics'|'resources'>('overview');
  useEffect(()=>{
    if(demoMode||module!=='health'||healthTab!=='overview'||!autoRefresh||loading)return;
    const timer=window.setTimeout(()=>{if(document.visibilityState==='visible')setRefresh(x=>x+1);},300000);
    const resume=()=>{if(document.visibilityState==='visible')setRefresh(x=>x+1);};
    document.addEventListener('visibilitychange',resume);
    return()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',resume);};
  },[demoMode,module,healthTab,autoRefresh,loading,refresh]);
  useEffect(()=>{
    let cancelled=false;
    setRows([]);setAudit([]);setChecked('');setLoading(false);
    if(demoMode||!liveCheck)return;
    setLoading(true);
    void(async()=>{
      const out:Row[]=[];
      const add=(label:string,value:string,detail?:string)=>out.push({label,value,detail});
      try{
        const client=requireSupabase();
        if(module==='settings'){
          const versions=await getWebsiteConfigVersionSummaries();
          const published=versions.find(v=>v.status==='published');
          const draft=versions.find(v=>v.status==='draft');
          add('Published website configuration',published?'Version '+published.version_number:'No published version returned',published?.published_at?new Date(published.published_at).toLocaleString():undefined);
          add('Latest draft',draft?'Version '+draft.version_number:'No draft returned');
        }
        if(module==='security'||module==='health'){
          const auth=await client.auth.getUser();
          add('Current authentication',!auth.error&&auth.data.user?'Authenticated':'Unavailable','Current session only; not a historical login audit.');
        }
        if(module==='security'){
          const auth=await client.auth.getUser();
          if(auth.error||!auth.data.user)throw new Error('Session unavailable');
          const role=await client.from('user_roles').select('role').eq('user_id',auth.data.user.id).in('role',['admin','super_admin']);
          if(role.error)throw role.error;
          const superAdmin=role.data?.some(x=>x.role==='super_admin')??false;
          const admin=superAdmin||(role.data?.some(x=>x.role==='admin')??false);
          add('Current access',superAdmin?'Super Admin':admin?'Admin':'Not verified','Own role read from the live database.');
          const collected:AuditRow[]=[];
          if(admin){
            const logs=await client.from('student_admin_audit').select('id,action,created_at').order('created_at',{ascending:false}).limit(50);
            add('Student administrative activity',logs.error?'Unavailable':String(logs.data?.length??0)+' recent records','Latest 50 permitted records.');
            if(!logs.error)collected.push(...(logs.data??[]).map(x=>({id:String(x.id),source:'students' as const,action:x.action,created_at:x.created_at})));
          }
          if(superAdmin){
            const [resultLog,affairLog]=await Promise.all([
              client.from('result_card_template_audit').select('id,template_key,template_version,created_at').order('created_at',{ascending:false}).limit(50),
              client.from('current_affairs_admin_audit').select('id,action,phase,created_at').order('created_at',{ascending:false}).limit(50)
            ]);
            add('Result template activity',resultLog.error?'Unavailable':String(resultLog.data?.length??0)+' recent records','Super Admin only; no personal student data selected.');
            add('Current affairs activity',affairLog.error?'Unavailable':String(affairLog.data?.length??0)+' recent events','Super Admin only; request and outcome events.');
            if(!resultLog.error)collected.push(...(resultLog.data??[]).map(x=>({id:String(x.id),source:'results' as const,action:'Template '+x.template_key+' · v'+x.template_version,created_at:x.created_at})));
            if(!affairLog.error)collected.push(...(affairLog.data??[]).map(x=>({id:String(x.id),source:'affairs' as const,action:x.action,created_at:x.created_at,outcome:x.phase})));
          }else{
            add('Result template activity','Restricted','Super Admin required.');
            add('Current affairs activity','Restricted','Super Admin required.');
          }
          add('Teacher / purge audit','Separate protected controls','No direct browser read grants; permissions unchanged.');
          if(!cancelled)setAudit(collected.sort((a,b)=>b.created_at.localeCompare(a.created_at)));
        }
        if(module==='health'){
          const start=performance.now();
          const db=await client.from('site_config_versions').select('id',{head:true,count:'exact'}).eq('status','published');
          add('Database read',db.error?'Unavailable':'Responding',Math.round(performance.now()-start)+' ms from this browser; not uptime.');
          try{
            const siteStart=performance.now();
            const response=await fetch(import.meta.env.BASE_URL,{method:'GET',cache:'no-store',signal:AbortSignal.timeout(8000)});
            add('Website HTTP',response.ok?'HTTP '+response.status:'HTTP error '+response.status,Math.round(performance.now()-siteStart)+' ms from this browser.');
          }catch{add('Website HTTP','Unavailable');}
          add('Backup / recovery','See recovery runs','No live backup attestation is exposed to this browser.');
        }
      }catch{add('Service check','Unavailable','Configuration, permissions or network may prevent this check.');}
      if(!cancelled){setRows(out);setChecked(new Date().toLocaleString());setLoading(false);}
    })();
    return()=>{cancelled=true;};
  },[module,demoMode,refresh,liveCheck]);
  const findRow=(label:string)=>rows.find(row=>row.label===label);
  const latency=(label:string)=>{const r=findRow(label);const n=r?.detail?.match(/^(\d+) ms/);return n&&r?.value!=='Unavailable'?Number(n[1]):null;};
  const gaugeItems=[{label:'Website HTTP',row:findRow('Website HTTP'),n:findRow('Website HTTP')?.value.match(/\d{3}/)?.[0]??'—',ok:findRow('Website HTTP')?.value.startsWith('HTTP 2'),detail:latency('Website HTTP')===null?'—':latency('Website HTTP')+' ms'},{label:'Database read',row:findRow('Database read'),n:latency('Database read')??'—',ok:findRow('Database read')?.value==='Responding',detail:'Milliseconds · browser'},{label:'Authentication',row:findRow('Current authentication'),n:findRow('Current authentication')?.value==='Authenticated'?'✓':'—',ok:findRow('Current authentication')?.value==='Authenticated',detail:'Current session'},{label:'Backup / recovery',row:findRow('Backup / recovery'),n:'—',ok:false,detail:'Not independently verified'}];
  const responses=[{label:'Website',value:latency('Website HTTP')},{label:'Database',value:latency('Database read')}];
  const maxLatency=Math.max(1,...responses.map(x=>x.value??0));
  return <section className="min-w-0 space-y-2" data-testid={'admin-module-'+module}>
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200 bg-white px-2 py-1.5"><div><h2 className="text-base font-extrabold text-blue-950">{titles[module]}</h2><p className="text-[10px] uppercase tracking-wide text-blue-700">{module==="health"?"Live System Monitoring Center":"Digital Operations Workspace"} · {demoMode?"Demo — no live reads or actions":"Authorized administration"}</p></div>{!demoMode&&liveCheck&&<button type="button" className={action} disabled={loading} onClick={()=>setRefresh(x=>x+1)}>{loading?"Checking…":"↻ Check now"}</button>}</header>
    {demoMode?<p className={panel}>Live controls and account information are available only in the authorized Admin Panel.</p>:<>
      {module==='helpdesk'&&<div className={panel}><h3 className="text-xs font-bold text-blue-950">Student &amp; Teacher Support</h3><p className="my-1 text-xs text-slate-600">Existing support channel: {SUPPORT_EMAIL}. Open your mail application to reply or compose a message. Do not include passwords or OTPs.</p><div className="flex flex-wrap gap-2"><a className={action} href={'mailto:'+SUPPORT_EMAIL}>Compose support email</a><External href={import.meta.env.BASE_URL+'support/'}>Public Support Centre</External><button className={action} onClick={()=>onNavigate('students')}>Student management</button><button className={action} onClick={()=>onNavigate('communication')}>Announcements &amp; notifications</button></div></div>}{module==='helpdesk'&&<SupportTickets admin/>}
      {module==='settings'&&<div className={panel}><h3 className="text-xs font-bold text-blue-950">Website configuration</h3><p className="my-1 text-xs text-slate-600">Use the existing single-editor draft and publish workflow. No duplicate settings store is created.</p><div className="flex flex-wrap gap-2"><button className={action} onClick={()=>onNavigate('visualStudio')}>Open website editor</button><button className={action} onClick={()=>onNavigate('website')}>Publishing &amp; history</button><External href={repo+'/settings/pages'}>Hosting settings</External></div><div className="mt-2 border-t border-blue-200 bg-blue-50 p-2"><h4 className="text-sm font-bold text-slate-900">Maintenance notice</h4><p className="my-2 text-xs text-slate-600">Use the bilingual Website Maintenance Notice template in Communication to set the notice, start and expiry times, publish, pin, or unpublish. This does not lock the website or interrupt running examinations.</p><button className={action} onClick={()=>onNavigate('communication')}>Manage maintenance notices</button></div><p className="mt-3 text-xs text-slate-600">A full service shutdown mode is not enabled. Contact fields use the shared configuration editor below; SEO remains managed through the existing website publishing source.</p></div>}
      {module==='settings'&&<AdminContactSettings onNavigate={onNavigate}/>}
      {module==='settings'&&<AdminSeoInspection/>}
      {module==='backup'&&<div className={panel}><h3 className="text-xs font-bold text-blue-950">Cloud Backup &amp; Recovery</h3><p className="my-1 text-xs text-slate-600">Open the existing GitHub Actions workflows to inspect actual backup and isolated cloud recovery runs. GitHub permissions and workflow approvals remain in force.</p><div className="flex flex-wrap gap-2"><External href={repo+'/actions'}>Backup &amp; workflow history</External><External href={repo+'/actions/workflows/ksol-hosted-application-database-restore.yml'}>Cloud database recovery</External><External href={repo+'/actions/workflows/ksol-hosted-storage-restore.yml'}>Cloud storage recovery</External></div><p className="mt-3 text-xs text-amber-800">No direct live restore action, recovery credential or unverified success status is exposed here. Cloud recovery readiness must be verified in the actual workflow.</p></div>}
      {module==='security'&&<div className={panel}><h3 className="text-xs font-bold text-blue-950">Security &amp; permissions</h3><div className="mt-3 flex flex-wrap gap-2"><button className={action} onClick={()=>onNavigate('staff')}>Staff &amp; permissions</button><button className={action} onClick={()=>onNavigate('students')}>Student governance</button><External href={repo+'/settings/security_analysis'}>Repository security</External></div><div className="mt-2 border-t border-blue-200 bg-blue-50 p-2"><h4 className="text-sm font-bold">Authentication audit &amp; security</h4><p className="my-2 text-xs text-slate-600">Open the connected Supabase project and select Authentication → Audit Logs to inspect real login, logout, signup and token events. Project access requires separate Supabase authorization. Raw authentication logs and IP addresses are not exposed by this website.</p><div className="flex flex-wrap gap-2"><External href={dashboard}>Open Supabase project</External><External href="https://supabase.com/docs/guides/auth/audit-logs">Audit log guide</External></div></div><p className="mt-3 text-xs text-slate-600">The activity console reads existing permitted student, result-template and current affairs audit events. Teacher and purge audit retain separate protected controls. Full authentication history remains in the provider dashboard.</p></div>}
      {module==='health'&&<>
        <div className="grid grid-cols-2 divide-x divide-white/15 bg-gradient-to-br from-[#0c274a] to-[#153e70] text-white lg:grid-cols-4">{gaugeItems.map((g,i)=>{const color=loading?'#79c7ff':g.ok?'#65e3b7':i===3?'#b4c5da':g.row?'#f6c477':'#9eb2ca';return <div key={g.label} className="flex min-w-0 flex-col items-center px-2 py-2"><p className="text-center text-[10px] font-bold uppercase tracking-wide text-blue-200">{g.label}</p><svg viewBox="0 0 120 120" className="h-24 w-24 sm:h-28 sm:w-28" role="img" aria-label={g.label+': '+(loading?'Checking':g.row?.value||'Unverified')}><circle cx="60" cy="60" r="44" fill="#0b2444" stroke="#315984"/>{Array.from({length:36},(_,j)=><line key={j} x1={60+48*Math.cos(j*Math.PI/18)} y1={60+48*Math.sin(j*Math.PI/18)} x2={60+53*Math.cos(j*Math.PI/18)} y2={60+53*Math.sin(j*Math.PI/18)} stroke="#6c9dc9"/>)}<circle cx="60" cy="60" r="39" fill="none" stroke={color} strokeWidth="5"/><text x="60" y="65" textAnchor="middle" fontSize="22" fontWeight="bold" fill="#fff">{loading?'…':g.n}</text></svg><p className="text-center text-xs font-bold" style={{color}}>{loading?'Checking…':i===3?'Unverified':g.row?.value||'Not checked'}</p><p className="text-center text-[10px] text-blue-200">{loading?'—':g.detail}</p></div>})}</div>
        <nav aria-label="Health workspaces" className="flex flex-wrap border-b border-blue-200 bg-white">{([['overview','Service Overview'],['availability','Availability History'],['workflows','Workflow Monitoring'],['backup','Backup & Recovery'],['diagnostics','Diagnostics'],['resources','Resource & Usage']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={healthTab===id} onClick={()=>setHealthTab(id)} className={'border-b-2 px-3 py-2 text-xs font-bold '+(healthTab===id?'border-blue-600 bg-blue-50 text-blue-900':'border-transparent text-slate-600 hover:bg-blue-50')}>{label}</button>)}</nav>
        {healthTab==='overview'&&<div className="grid min-w-0 border border-blue-200 bg-white lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"><div className="min-w-0"><h3 className="bg-[#173e70] px-2 py-2 text-xs font-bold text-white">SERVICE STATUS MATRIX</h3>{loading?<p role="status" className="p-2 text-xs">Checking services…</p>:<Rows rows={rows}/>}</div><aside className="min-w-0 border-l border-blue-200 bg-[#e3edf8]"><h3 className="bg-[#102d54] px-2 py-2 text-xs font-bold text-white">LIVE RESPONSE COMPARISON</h3>{responses.map(x=><div key={x.label} className="px-2 py-2"><div className="flex justify-between text-xs"><span>{x.label}</span><strong>{loading||x.value===null?'—':x.value+' ms'}</strong></div><div className="mt-1 h-2 bg-blue-200"><div className="h-full bg-[#3279ba]" style={{width:loading||x.value===null?'0%':(x.value/maxLatency*100)+'%'}}/></div></div>)}<p className="px-2 py-1 text-[10px] text-slate-600">Relative to latest measured response; not uptime or SLA.</p></aside></div>}
        {healthTab==='resources'&&<AdminResourceUsage demoMode={demoMode}/>}
        {healthTab==='availability'&&<AdminCloudWorkflowStatus healthOnly/>}
        {healthTab==='workflows'&&<><AdminCloudWorkflowStatus deploymentOnly/><AdminCloudWorkflowStatus/></>}
        {healthTab==='backup'&&<><AdminManualBackup/><AdminCloudWorkflowStatus/></>}
        {healthTab==='diagnostics'&&<div className={panel}><h3 className="text-xs font-bold text-blue-950">Browser service diagnostics</h3><p className="my-2 text-xs text-slate-600">Independent scheduled checks cover public HTTP availability only. Inspect actual workflow results to verify execution.</p>{loading?<p role="status" className="text-xs">Checking services…</p>:<Rows rows={rows}/>}<div className="mt-2 flex flex-wrap gap-1"><External href={repo+'/actions/workflows/ksol-public-website-health.yml'}>Hourly availability check history</External><External href={repo+'/actions'}>Deployment &amp; recovery runs</External></div></div>}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#102d54] px-2 py-1.5 text-xs text-blue-100"><label className="flex items-center gap-1"><input type="checkbox" checked={autoRefresh} onChange={e=>setAutoRefresh(e.target.checked)}/> Auto-refresh overview · 5 min</label><span>{checked?'Checked: '+checked:'Not checked'}</span><a href={repo+'/actions'} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-blue-100 underline">Workflow history / errors ↗</a></div>
      </>}
      {module==='backup'&&<><AdminManualBackup/><AdminCloudWorkflowStatus key={module}/></>}
      {liveCheck&&module!=='health'&&<div className={panel}><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="text-xs font-bold text-blue-950">Current status</h3><button className={action} disabled={loading} onClick={()=>setRefresh(x=>x+1)}>{loading?'Checking…':'Refresh'}</button></div>{loading?<p role="status" className="text-xs text-slate-600">Checking services…</p>:<Rows rows={rows}/>}{checked&&<p className="mt-1 text-[10px] text-slate-500">Checked: {checked}</p>}</div>}
      {module==='security'&&!loading&&<section className="min-w-0 border border-blue-200 bg-white"><h3 className="bg-[#173e70] px-2 py-2 text-xs font-bold text-white">ADMIN ACTIVITY CONSOLE</h3><div className="flex flex-wrap items-center gap-1 bg-blue-50 p-2"><input type="search" value={auditQuery} onChange={e=>setAuditQuery(e.target.value)} placeholder="Search action or outcome" aria-label="Search activity" className="min-w-0 flex-1 border border-blue-200 px-2 py-1.5 text-xs"/><select value={auditSource} onChange={e=>setAuditSource(e.target.value as 'all'|AuditSource)} aria-label="Filter audit source" className="border border-blue-200 px-2 py-1.5 text-xs"><option value="all">All permitted sources</option>{Object.entries(auditLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div><p className="px-2 py-1 text-[10px] text-slate-600">{visibleAudit.length} of {audit.length} loaded events · Up to 50 per available source · IST</p>{visibleAudit.length?<div className="max-h-[55vh] overflow-auto"><table className="w-full min-w-[420px] text-left text-xs"><thead><tr className="bg-blue-100 text-blue-950"><th scope="col" className="p-1.5">Source</th><th scope="col">Action</th><th scope="col">Outcome</th><th scope="col">Time (IST)</th></tr></thead><tbody>{visibleAudit.map(row=><tr key={row.source+'-'+row.id} className="border-t border-blue-100 even:bg-blue-50/50"><td className="p-1.5 font-semibold">{auditLabels[row.source]}</td><td className="break-words">{row.action.replaceAll('_',' ')}</td><td className={row.outcome==='confirmed'?'text-emerald-700':row.outcome==='unconfirmed'?'text-amber-800':'text-slate-600'}>{row.outcome||'Recorded'}</td><td>{new Date(row.created_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}</td></tr>)}</tbody></table></div>:<p className="p-2 text-xs text-slate-600">No matching permitted events returned. Check service status above for unavailable or restricted sources.</p>}<p className="border-t border-blue-100 p-2 text-[10px] text-slate-600">Read-only recent administrative metadata; not a complete authentication or security history. Existing RLS and access rules remain in force.</p></section>}
    </>}
  </section>;
};
