import { AdminCloudWorkflowStatus } from './AdminCloudWorkflowStatus';
import React, { useEffect, useState } from 'react';
import { requireSupabase } from '../lib/supabase';
import { SUPPORT_EMAIL } from '../data/publicInfo';
import { getWebsiteConfigVersions } from '../services/siteConfigService';

export type SystemModuleId = 'helpdesk' | 'settings' | 'backup' | 'security' | 'health';
type Destination = 'website' | 'visualStudio' | 'students' | 'communication' | 'staff';
type Props = { module: SystemModuleId; demoMode: boolean; onNavigate: (id: Destination) => void };
type Row = { label: string; value: string; detail?: string };
const panel = 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-5';
const action = 'inline-flex items-center rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-sky-900 hover:bg-sky-50 focus-visible:ring-2 focus-visible:ring-sky-600';
const repo = 'https://github.com/tcoe96096/krishansironline';
const titles: Record<SystemModuleId,string> = {helpdesk:'Help Desk',settings:'System Settings',backup:'Backup & Restore',security:'Security & Activity Logs',health:'Website Health'};

function External({href,children}:{href:string;children:React.ReactNode}) {
  return <a className={action} href={href} target="_blank" rel="noopener noreferrer">{children} ↗</a>;
}
function Rows({rows}:{rows:Row[]}) {
  return <dl className="grid gap-3 sm:grid-cols-2">{rows.map(row=><div key={row.label} className="rounded-xl border border-slate-100 bg-slate-50 p-3"><dt className="text-xs font-semibold text-slate-600">{row.label}</dt><dd className="mt-1 break-words text-sm font-bold text-slate-900">{row.value}</dd>{row.detail&&<p className="mt-1 text-xs text-slate-600">{row.detail}</p>}</div>)}</dl>;
}
export const AdminSystemModules:React.FC<Props> = ({module,demoMode,onNavigate})=>{
  const [rows,setRows]=useState<Row[]>([]);
  const [audit,setAudit]=useState<{id:string;action:string;created_at:string}[]>([]);
  const [auditQuery,setAuditQuery]=useState('');
  const visibleAudit=audit.filter(row=>row.action.toLowerCase().includes(auditQuery.trim().toLowerCase()));
  const projectRef=(()=>{try{const host=new URL(import.meta.env.VITE_SUPABASE_URL||'').hostname;return /^([a-z0-9]{20})\.supabase\.co$/.exec(host)?.[1]||null;}catch{return null;}})();
  const dashboard=projectRef?'https://supabase.com/dashboard/project/'+projectRef:'https://supabase.com/dashboard';
  const [loading,setLoading]=useState(false);
  const [checked,setChecked]=useState('');
  const [refresh,setRefresh]=useState(0);
  const liveCheck=['settings','security','health'].includes(module);
  const [autoRefresh,setAutoRefresh]=useState(true);
  useEffect(()=>{
    if(demoMode||module!=='health'||!autoRefresh||loading)return;
    const timer=window.setTimeout(()=>{if(document.visibilityState==='visible')setRefresh(x=>x+1);},60000);
    const resume=()=>{if(document.visibilityState==='visible')setRefresh(x=>x+1);};
    document.addEventListener('visibilitychange',resume);
    return()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',resume);};
  },[demoMode,module,autoRefresh,loading,refresh]);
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
          const versions=await getWebsiteConfigVersions();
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
          const logs=await client.from('student_admin_audit').select('id,action,created_at').order('created_at',{ascending:false}).limit(50);
          add('Student administrative activity',logs.error?'Unavailable':String(logs.data?.length??0)+' recent records','Latest 50 permitted records, not a complete security log.');
          if(!cancelled&&!logs.error)setAudit(logs.data??[]);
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
  return <section className="space-y-4" data-testid={'admin-module-'+module}>
    <header className={panel}><h2 className="text-xl font-extrabold text-slate-900">{titles[module]}</h2><p className="mt-1 text-sm text-slate-600">KSOL Admin Control Center · {demoMode?'Design demo — no live reads or actions':'Authorized administration'}</p></header>
    {demoMode?<p className={panel}>Live controls and account information are available only in the authorized Admin Panel.</p>:<>
      {module==='helpdesk'&&<div className={panel}><h3 className="font-bold">Student &amp; Teacher Support</h3><p className="my-2 text-sm text-slate-600">Existing support channel: {SUPPORT_EMAIL}. Open your mail application to reply or compose a message. Do not include passwords or OTPs.</p><div className="flex flex-wrap gap-2"><a className={action} href={'mailto:'+SUPPORT_EMAIL}>Compose support email</a><External href={import.meta.env.BASE_URL+'support/'}>Public Support Centre</External><button className={action} onClick={()=>onNavigate('students')}>Student management</button><button className={action} onClick={()=>onNavigate('communication')}>Announcements &amp; notifications</button></div><p className="mt-3 text-xs text-amber-800">Ticket inbox, priority and resolution tracking require a separately secured support-ticket backend; no ticket records are currently loaded here.</p></div>}
      {module==='settings'&&<div className={panel}><h3 className="font-bold">Website configuration</h3><p className="my-2 text-sm text-slate-600">Use the existing single-editor draft and publish workflow. No duplicate settings store is created.</p><div className="flex flex-wrap gap-2"><button className={action} onClick={()=>onNavigate('visualStudio')}>Open website editor</button><button className={action} onClick={()=>onNavigate('website')}>Publishing &amp; history</button><External href={repo+'/settings/pages'}>Hosting settings</External></div><div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3"><h4 className="text-sm font-bold text-slate-900">Maintenance notice</h4><p className="my-2 text-xs text-slate-600">Use the bilingual Website Maintenance Notice template in Communication to set the notice, start and expiry times, publish, pin, or unpublish. This does not lock the website or interrupt running examinations.</p><button className={action} onClick={()=>onNavigate('communication')}>Manage maintenance notices</button></div><p className="mt-3 text-xs text-slate-600">A full service shutdown mode is not enabled. Contact and SEO fields depend on the existing editor.</p></div>}
      {module==='backup'&&<div className={panel}><h3 className="font-bold">Cloud Backup &amp; Recovery</h3><p className="my-2 text-sm text-slate-600">Open the existing GitHub Actions workflows to inspect actual backup and isolated cloud recovery runs. GitHub permissions and workflow approvals remain in force.</p><div className="flex flex-wrap gap-2"><External href={repo+'/actions'}>Backup &amp; workflow history</External><External href={repo+'/actions/workflows/ksol-hosted-application-database-restore.yml'}>Cloud database recovery</External><External href={repo+'/actions/workflows/ksol-hosted-storage-restore.yml'}>Cloud storage recovery</External></div><p className="mt-3 text-xs text-amber-800">No direct live restore action, recovery credential or unverified success status is exposed here. Cloud recovery readiness must be verified in the actual workflow.</p></div>}
      {module==='security'&&<div className={panel}><h3 className="font-bold">Security &amp; permissions</h3><div className="mt-3 flex flex-wrap gap-2"><button className={action} onClick={()=>onNavigate('staff')}>Staff &amp; permissions</button><button className={action} onClick={()=>onNavigate('students')}>Student governance</button><External href={repo+'/settings/security_analysis'}>Repository security</External></div><div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3"><h4 className="text-sm font-bold">Authentication audit &amp; security</h4><p className="my-2 text-xs text-slate-600">Open the connected Supabase project and select Authentication → Audit Logs to inspect real login, logout, signup and token events. Project access requires separate Supabase authorization. Raw authentication logs and IP addresses are not exposed by this website.</p><div className="flex flex-wrap gap-2"><External href={dashboard}>Open Supabase project</External><External href="https://supabase.com/docs/guides/auth/audit-logs">Audit log guide</External></div></div><p className="mt-3 text-xs text-slate-600">The student activity table shows permitted recent administrative actions. Teacher-specific audit is accessible through Staff &amp; Permissions when activated. Full authentication history remains in the provider dashboard.</p></div>}
      {module==='health'&&<div className={panel}><h3 className="font-bold">Service diagnostics</h3><p className="my-2 text-sm text-slate-600">Browser checks refresh every minute while this page is visible. Independent scheduled GitHub checks cover public HTTP availability only; inspect run results to confirm execution.</p><div className="flex flex-wrap gap-2"><External href={repo+'/actions/workflows/ksol-public-website-health.yml'}>Hourly availability check history</External><External href={repo+'/actions'}>Deployment &amp; recovery runs</External></div><label className="mt-3 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={autoRefresh} onChange={e=>setAutoRefresh(e.target.checked)}/> Auto-refresh while open</label></div>}
      {(module==='backup'||module==='health')&&<AdminCloudWorkflowStatus key={module} healthOnly={module==='health'}/>}
      {liveCheck&&<div className={panel}><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Current status</h3><button className={action} disabled={loading} onClick={()=>setRefresh(x=>x+1)}>{loading?'Checking…':'Refresh'}</button></div>{loading?<p role="status" className="text-sm text-slate-600">Checking services…</p>:<Rows rows={rows}/>}{checked&&<p className="mt-3 text-xs text-slate-500">Checked: {checked}</p>}</div>}
      {module==='security'&&!loading&&audit.length>0&&<div className={panel}><h3 className="mb-3 font-bold">Recent student admin activity</h3><label className="mb-3 block text-xs font-semibold text-slate-600">Filter latest 50 records by action<input type="search" value={auditQuery} onChange={e=>setAuditQuery(e.target.value)} placeholder="Search action" className="mt-1 block w-full rounded-lg border border-slate-200 p-2 text-sm"/></label><p className="mb-2 text-xs text-slate-500">{visibleAudit.length} of {audit.length} loaded actions</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th scope="col" className="p-2">Action</th><th scope="col" className="p-2">Time</th></tr></thead><tbody>{visibleAudit.map(row=><tr key={row.id} className="border-t border-slate-100"><td className="p-2">{row.action}</td><td className="p-2">{new Date(row.created_at).toLocaleString()}</td></tr>)}</tbody></table></div></div>}
    </>}
  </section>;
};
