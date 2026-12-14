import React, { useEffect, useState } from 'react';
import { ArrowRight, History, RefreshCw, ShieldCheck } from 'lucide-react';
import { getWebsiteConfigVersionSummaries, type WebsiteConfigVersionSummary } from '../services/siteConfigService';

type Props = {
  demoMode?: boolean;
  onOpenVisualStudio: () => void;
  historyOnly?:boolean;
};

/**
 * Website Publishing & History is intentionally a status-only module.
 * All page editing, draft saving, and publishing actions live in Visual Studio.
 */
export const AdminWebsitePublishing: React.FC<Props> = ({ demoMode = false, onOpenVisualStudio, historyOnly=false }) => {
  const [versions, setVersions] = useState<WebsiteConfigVersionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedId,setSelectedId]=useState('');

  const refreshVersions = async () => {
    if (demoMode) return;
    setLoading(true);
    setError('');
    try {
      setVersions(await getWebsiteConfigVersionSummaries());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Website version history could not be loaded.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!demoMode) void refreshVersions();
  }, [demoMode]);

  const published = versions.find((version) => version.status === 'published');
  const draft = versions.find((version) => version.status === 'draft');

  const statusStyle = (status: WebsiteConfigVersionSummary['status']) => {
    if (status === 'published') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'draft') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  const inspected=versions.find(v=>v.id===selectedId)??published??versions[0];
  const date=(value:string|null|undefined)=>value?new Date(value).toLocaleString('en-IN'):'—';
  return <section className="min-w-0 space-y-2" data-testid="website-publishing-history">
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200 bg-white px-2 py-1.5"><div><h2 className="text-base font-extrabold text-blue-950">{historyOnly?'Version History':'Website Publishing & History'}</h2><p className="text-[10px] uppercase tracking-wide text-blue-700">Digital Release Studio · Configuration versions</p></div><div className="flex flex-wrap gap-1">{!demoMode&&<button onClick={()=>void refreshVersions()} disabled={loading} className="inline-flex items-center gap-1 border border-blue-200 px-2 py-1.5 text-xs font-bold text-blue-900 disabled:opacity-50"><RefreshCw className={'h-4 w-4 '+(loading?'animate-spin':'')}/>Refresh History</button>}<button onClick={onOpenVisualStudio} className="inline-flex items-center gap-1 bg-[#195ca5] px-2 py-1.5 text-xs font-bold text-white">Open Visual Studio <ArrowRight className="h-4 w-4"/></button></div></header>
    {!historyOnly&&<><div className="admin-metrics grid grid-cols-2 divide-x divide-white/20 lg:grid-cols-4">{[['Environment',demoMode?'Demo':'Production'],['Source branch','main'],['Hosting','GitHub Pages'],['Current configuration',demoMode?'Not loaded':error?'Unavailable':published?'Version '+published.version_number:loading?'Checking…':'Not available']].map(([label,value])=><div key={label} className="min-w-0 px-3 py-2"><p className="text-[10px] uppercase text-blue-100">{label}</p><p className="break-words text-lg font-bold text-white">{value}</p></div>)}</div>
    <div className="border border-blue-200 bg-[#e4edf7]"><h3 className="bg-[#173e70] px-2 py-1.5 text-xs font-bold text-white">CONTROLLED RELEASE PIPELINE · Process guide, not live deployment status</h3><ol className="grid grid-cols-2 gap-2 p-2 sm:grid-cols-5">{[['Draft','Prepare'],['Review','Inspect changes'],['Approval','Authorized admin'],['Publish','Visual Studio'],['Verify','Production check']].map(([label,detail],i)=><li key={label} className="flex flex-col items-center gap-1 text-center"><span className="grid h-7 w-7 place-items-center rounded-full bg-[#245f9f] text-xs font-bold text-white ring-2 ring-blue-200">{i+1}</span><strong className="text-xs text-blue-950">{label}</strong><span className="text-[10px] text-slate-600">{detail}</span></li>)}</ol></div></>}
    <div className="grid min-w-0 border border-blue-200 bg-white lg:grid-cols-[minmax(0,1fr)_250px]"><div className="min-w-0"><h3 className="flex items-center justify-between bg-[#173e70] px-2 py-2 text-xs font-bold text-white">VERSION HISTORY <span className="font-normal text-blue-200">Latest 20 configurations</span></h3>
    {demoMode?<p className="p-3 text-xs text-slate-600">Demo: live data and publishing actions unavailable.</p>:error?<p role="alert" className="p-3 text-xs text-rose-700">{error}</p>:loading&&!versions.length?<p role="status" className="p-3 text-xs">Loading version history…</p>:!versions.length?<p className="p-3 text-xs">No saved configuration versions. Save a draft in Visual Studio.</p>:<div className="max-h-[60vh] overflow-auto"><table className="w-full min-w-[480px] text-left text-xs"><thead><tr className="bg-blue-50 text-blue-950"><th className="px-2 py-1">Version</th><th className="px-2 py-1">Created</th><th className="px-2 py-1">Status</th><th className="px-2 py-1">Published</th><th className="px-2 py-1">Action</th></tr></thead><tbody className="divide-y divide-blue-100">{versions.map(v=><tr key={v.id} className={inspected?.id===v.id?'bg-blue-100':'even:bg-slate-50'}><td className="px-2 font-bold">{v.version_number}</td><td className="px-2">{date(v.created_at)}</td><td className="px-2"><span className={'border px-1 py-0.5 text-[10px] font-bold '+statusStyle(v.status)}>{v.status}</span></td><td className="px-2">{date(v.published_at)}</td><td className="px-2"><button type="button" onClick={()=>setSelectedId(v.id)} className="font-bold text-blue-800 hover:underline">Inspect ›</button></td></tr>)}</tbody></table></div>}</div>
    <aside className="min-w-0 border-l border-blue-200 bg-[#edf3fa]"><h3 className="bg-[#102d54] px-2 py-2 text-xs font-bold text-white">RELEASE INSPECTOR</h3><dl className="divide-y divide-blue-100 text-xs">{[['Current published',demoMode?'—':error?'Unavailable':published?'Version '+published.version_number:'Not available'],['Latest saved draft',demoMode?'—':error?'Unavailable':draft?'Version '+draft.version_number:'No saved draft'],['Selected version',inspected&&!error?'Version '+inspected.version_number:'—'],['Status',inspected&&!error?inspected.status:'—'],['Created',inspected&&!error?date(inspected.created_at):'—'],['Published',inspected&&!error?date(inspected.published_at):'—']].map(([label,value])=><div key={label} className="px-2 py-1.5"><dt className="text-[10px] text-slate-600">{label}</dt><dd className="break-words font-bold text-blue-950">{value}</dd></div>)}</dl></aside></div>
    <div className="flex items-start gap-2 bg-[#102d54] px-2 py-2 text-xs text-blue-100"><ShieldCheck className="h-4 w-4 shrink-0"/><span>Single-editor rule: all editing, Save Draft and Publish & Schedule remain in Visual Studio. Configuration history is not code deployment history.</span></div>
  </section>;
};
