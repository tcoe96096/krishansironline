import React, { useEffect, useState } from 'react';
import { ArrowRight, CloudUpload, GitBranch, History, RefreshCw, Server, Settings2, ShieldCheck } from 'lucide-react';
import { getWebsiteConfigVersionSummaries, type WebsiteConfigVersionSummary } from '../services/siteConfigService';

type Props = {
  demoMode?: boolean;
  onOpenVisualStudio: () => void;
  historyOnly?: boolean;
};

/**
 * Website Publishing & History is intentionally a status-only module.
 * All page editing, draft saving, and publishing actions live in Visual Studio.
 */
export const AdminWebsitePublishing: React.FC<Props> = ({ demoMode = false, onOpenVisualStudio, historyOnly = false }) => {
  const [versions, setVersions] = useState<WebsiteConfigVersionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState('');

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

  const inspected = versions.find(version => version.id === selectedId) ?? published ?? versions[0];
  const date = (value: string | null | undefined) => value ? new Date(value).toLocaleString('en-IN') : '—';
  const summaryCards = [
    { label: 'Environment', value: demoMode ? 'Demo' : 'Production', detail: 'Release environment', Icon: Server },
    { label: 'Source branch', value: 'main', detail: 'Primary source branch', Icon: GitBranch },
    { label: 'Hosting', value: 'GitHub Pages', detail: 'Website hosting', Icon: CloudUpload },
    { label: 'Current configuration', value: demoMode ? 'Not loaded' : error ? 'Unavailable' : published ? 'Version ' + published.version_number : loading ? 'Checking…' : 'Not available', detail: 'Latest published version', Icon: Settings2 },
  ];
  const releaseStages = [['Draft', 'Prepare'], ['Review', 'Inspect changes'], ['Approval', 'Authorized admin'], ['Publish', 'Visual Studio'], ['Verify', 'Production check']];

  return <section id="ksol-publishing-history" className="ksol-publishing-history min-w-0 space-y-3" data-testid="website-publishing-history">
    <style>{`
      #ksol-publishing-history{color:#183553}
      #ksol-publishing-history .ksol-release-head{position:relative;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;overflow:hidden;padding:15px 18px;border:1px solid #78b7eb!important;border-radius:17px!important;background:linear-gradient(112deg,#071d43 0%,#103c78 46%,#1766ad 76%,#0b2b59 100%)!important;box-shadow:inset 0 2px 2px rgba(255,255,255,.48),inset 0 -7px 14px rgba(0,12,38,.55),0 5px 0 #163f70,0 10px 18px rgba(16,45,84,.2)!important}
      #ksol-publishing-history .ksol-release-head:before{content:"";position:absolute;inset:1px 2px 55%;border-radius:14px;background:linear-gradient(180deg,rgba(255,255,255,.22),transparent);pointer-events:none}
      #ksol-publishing-history .ksol-release-brand{position:relative;display:flex;min-width:0;align-items:center;gap:13px}
      #ksol-publishing-history .ksol-release-mark{display:grid;width:52px;height:52px;flex:none;place-items:center;border:3px solid #d9efff;border-radius:50%;background:radial-gradient(circle at 32% 22%,#fff 0%,#a5d7ff 17%,#2768b4 50%,#081e4c 78%);color:white;box-shadow:0 0 0 3px #4e87bf,inset 0 2px 5px #fff,0 5px 12px rgba(0,10,34,.55)}
      #ksol-publishing-history .ksol-release-head h2{margin:0;color:#fff!important;font-size:clamp(18px,2vw,25px);font-weight:950;line-height:1.15;letter-spacing:-.45px;text-shadow:0 2px 4px #00132f}
      #ksol-publishing-history .ksol-release-head p{margin:5px 0 0;color:#c5e4ff!important;font-size:10px;font-weight:800;letter-spacing:1.05px;text-transform:uppercase}
      #ksol-publishing-history .ksol-release-actions{position:relative;display:flex;flex-wrap:wrap;gap:9px}
      #ksol-publishing-history .ksol-metal-button{display:inline-flex;min-height:38px;align-items:center;justify-content:center;gap:7px;padding:8px 13px;border:1px solid #c5e6ff!important;border-radius:10px!important;background:linear-gradient(180deg,#fff 0%,#e8f3ff 48%,#b5d1ef 100%)!important;color:#123a6b!important;font-size:12px;font-weight:900;box-shadow:inset 0 1px 2px #fff,0 4px 0 #668db7,0 7px 12px rgba(0,15,42,.3)!important;transition:transform .16s ease,filter .16s ease}
      #ksol-publishing-history .ksol-metal-button-primary{border-color:#a6e5ff!important;background:linear-gradient(180deg,#64d2ff 0%,#148de0 42%,#0755a7 55%,#07366f 100%)!important;color:#fff!important;text-shadow:0 1px 2px #062c5d;box-shadow:inset 0 2px 3px rgba(255,255,255,.7),0 4px 0 #042650,0 7px 13px rgba(0,15,42,.42)!important}
      #ksol-publishing-history .ksol-metal-button:hover:not(:disabled){filter:brightness(1.06);transform:translateY(-2px)}
      #ksol-publishing-history .ksol-metal-button:active:not(:disabled){transform:translateY(2px);box-shadow:inset 0 2px 4px rgba(0,20,50,.25)!important}
      #ksol-publishing-history .ksol-metal-button:disabled{cursor:wait;opacity:.65}
      #ksol-publishing-history .ksol-release-tile{position:relative;display:flex;min-width:0;min-height:104px;align-items:center;gap:12px;overflow:hidden;padding:13px;border:1px solid #80c4f5!important;border-radius:14px!important;background:linear-gradient(145deg,#1a70bb 0%,#0b478c 52%,#061f4c 100%)!important;box-shadow:inset 0 2px 3px rgba(255,255,255,.55),inset 0 -5px 10px rgba(0,10,34,.48),0 4px 0 #143e6d,0 8px 14px rgba(16,45,84,.2)!important}
      #ksol-publishing-history .ksol-release-tile:before{content:"";position:absolute;top:0;left:12%;width:76%;height:2px;background:linear-gradient(90deg,transparent,#fff,transparent)}
      #ksol-publishing-history .ksol-release-tile-icon{display:grid;width:40px;height:40px;flex:none;place-items:center;border:1px solid #d8efff;border-radius:11px;background:linear-gradient(145deg,#f7fcff 0%,#a9d3f5 48%,#3979b6 100%);color:#123d72;box-shadow:inset 0 2px 3px #fff,0 3px 6px rgba(0,15,42,.45)}
      #ksol-publishing-history .ksol-release-tile-label{margin:0 0 5px;color:#c3e3ff;font-size:10px;font-weight:900;letter-spacing:.8px;text-transform:uppercase}
      #ksol-publishing-history .ksol-release-tile-value{display:block;overflow-wrap:anywhere;color:#fff;font-size:clamp(14px,1.45vw,19px);font-weight:950;line-height:1.16;text-shadow:0 1px 3px #001b42}
      #ksol-publishing-history .ksol-release-tile-detail{display:block;margin-top:5px;color:#c3dcf5;font-size:10px}
      #ksol-publishing-history .ksol-pipeline-card{overflow:hidden;border:1px solid #78b7eb!important;border-radius:14px!important;background:linear-gradient(115deg,#071d43,#0d4d91 68%,#092b5c)!important;box-shadow:inset 0 2px 3px rgba(255,255,255,.35),inset 0 -5px 10px rgba(0,10,34,.4),0 5px 12px rgba(16,45,84,.18)!important}
      #ksol-publishing-history .ksol-pipeline-heading{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:11px 14px;border-bottom:1px solid rgba(173,218,255,.32)}
      #ksol-publishing-history .ksol-pipeline-heading h3{margin:0;color:#fff!important;font-size:12px;font-weight:950;letter-spacing:.7px}
      #ksol-publishing-history .ksol-pipeline-heading p{margin:3px 0 0;color:#c5e4ff!important;font-size:10px}
      #ksol-publishing-history .ksol-pipeline-guide{display:inline-flex;align-items:center;gap:6px;border:1px solid rgba(191,225,255,.42);border-radius:999px;padding:5px 9px;color:#e5f3ff;font-size:10px;font-weight:800;background:rgba(255,255,255,.09)}
      #ksol-publishing-history .ksol-stage{display:flex;min-width:0;flex-direction:column;align-items:center;gap:5px;text-align:center;padding:8px 4px}
      #ksol-publishing-history .ksol-stage-number{display:grid;width:31px;height:31px;place-items:center;border:1px solid #b7e0ff;border-radius:50%;background:linear-gradient(145deg,#d9efff,#5b9ed9 52%,#174a86);color:#082b59;font-size:12px;font-weight:950;box-shadow:inset 0 2px 3px #fff,0 3px 6px rgba(0,12,40,.35)}
      #ksol-publishing-history .ksol-stage strong{color:#fff;font-size:11px;font-weight:900}
      #ksol-publishing-history .ksol-stage span:last-child{color:#c5def6;font-size:10px}
      #ksol-publishing-history .ksol-history-shell{overflow:hidden;border:1px solid #b7cce3!important;border-radius:14px!important;background:linear-gradient(180deg,#fff,#f3f8ff)!important;box-shadow:0 6px 16px rgba(16,45,84,.11),inset 0 1px 0 #fff!important}
      #ksol-publishing-history .ksol-history-title{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:11px 13px;background:linear-gradient(180deg,#356da5,#173f70)!important;color:#fff!important;font-size:11px;font-weight:950;letter-spacing:.65px}
      #ksol-publishing-history .ksol-history-title small{color:#d0e8ff;font-size:10px;font-weight:650;letter-spacing:0}
      #ksol-publishing-history .ksol-history-table{width:100%;min-width:480px;border-collapse:separate;border-spacing:0;font-size:11px}
      #ksol-publishing-history .ksol-history-table thead tr{background:linear-gradient(180deg,#356da5,#173f70)!important;color:#fff!important}
      #ksol-publishing-history .ksol-history-table thead th{padding:9px 10px;border-bottom:1px solid #7ea6cc;background:transparent!important;color:#fff!important;font-size:10px;font-weight:900;letter-spacing:.35px;text-transform:uppercase}
      #ksol-publishing-history .ksol-history-table tbody td{padding:9px 10px;border-bottom:1px solid #dce7f3;color:#294562}
      #ksol-publishing-history .ksol-history-table tbody tr:last-child td{border-bottom:0}
      #ksol-publishing-history .ksol-history-table tbody tr.selected{background:linear-gradient(90deg,#d7eaff,#edf6ff)!important}
      #ksol-publishing-history .ksol-history-table tbody tr:not(.selected):nth-child(even){background:#f4f8fd!important}
      #ksol-publishing-history .ksol-inspect-button{border:1px solid #9abce0!important;border-radius:7px!important;padding:5px 9px;background:linear-gradient(180deg,#fff,#dbeafa)!important;color:#164a7c!important;font-size:10px;font-weight:900;box-shadow:0 2px 0 #9ab3ce,0 3px 7px rgba(16,45,84,.12)!important}
      #ksol-publishing-history .ksol-release-inspector{border-left:1px solid #c7d8ea;background:linear-gradient(145deg,#f5f9ff,#e4eef9)}
      #ksol-publishing-history .ksol-release-inspector-heading{display:flex;align-items:center;gap:8px;padding:11px 13px;background:linear-gradient(180deg,#1c548d,#102d54);color:#fff;font-size:11px;font-weight:950;letter-spacing:.55px}
      #ksol-publishing-history .ksol-inspector-row{padding:10px 13px;border-bottom:1px solid #d6e3f1}
      #ksol-publishing-history .ksol-inspector-row dt{color:#58718b;font-size:10px}
      #ksol-publishing-history .ksol-inspector-row dd{margin-top:2px;overflow-wrap:anywhere;color:#15395f;font-size:11px;font-weight:900}
      #ksol-publishing-history .ksol-release-note{display:flex;align-items:flex-start;gap:9px;padding:11px 13px;border:1px solid #4b78a6!important;border-radius:11px!important;background:linear-gradient(105deg,#071d43,#123e72)!important;color:#dceeff!important;font-size:11px;box-shadow:inset 0 1px 2px rgba(255,255,255,.2),0 4px 10px rgba(16,45,84,.16)!important}
      #ksol-publishing-history .ksol-error-state{border:1px solid #fecdd3;background:#fff1f2;color:#be123c}
      @media(max-width:640px){#ksol-publishing-history .ksol-release-head{padding:12px}#ksol-publishing-history .ksol-release-mark{width:43px;height:43px}#ksol-publishing-history .ksol-release-actions{width:100%}#ksol-publishing-history .ksol-metal-button{flex:1;padding-inline:8px;font-size:11px}#ksol-publishing-history .ksol-release-tile{min-height:92px;padding:10px;gap:8px}#ksol-publishing-history .ksol-release-tile-icon{width:33px;height:33px}#ksol-publishing-history .ksol-release-inspector{border-top:1px solid #c7d8ea;border-left:0}}
      @media(prefers-reduced-motion:reduce){#ksol-publishing-history .ksol-metal-button{transition:none}}
    `}</style>

    <header className="ksol-release-head">
      <div className="ksol-release-brand">
        <div className="ksol-release-mark"><History className="h-6 w-6"/></div>
        <div className="min-w-0">
          <h2>{historyOnly ? 'Version History' : 'Website Publishing & History'}</h2>
          <p>Digital Release Studio · Configuration versions</p>
        </div>
      </div>
      <div className="ksol-release-actions">
        {!demoMode && <button type="button" onClick={() => void refreshVersions()} disabled={loading} className="ksol-metal-button">
          <RefreshCw className={'h-4 w-4 ' + (loading ? 'animate-spin' : '')}/>Refresh History
        </button>}
        <button type="button" onClick={onOpenVisualStudio} className="ksol-metal-button ksol-metal-button-primary">
          Open Visual Studio <ArrowRight className="h-4 w-4"/>
        </button>
      </div>
    </header>

    {!historyOnly && <>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {summaryCards.map(({ label, value, detail, Icon }) => <div key={label} className="ksol-release-tile">
          <span className="ksol-release-tile-icon"><Icon className="h-5 w-5"/></span>
          <div className="min-w-0">
            <p className="ksol-release-tile-label">{label}</p>
            <strong className="ksol-release-tile-value">{value}</strong>
            <span className="ksol-release-tile-detail">{detail}</span>
          </div>
        </div>)}
      </div>

      <section className="ksol-pipeline-card">
        <div className="ksol-pipeline-heading">
          <div><h3>CONTROLLED RELEASE PIPELINE</h3><p>Process guide only — not live deployment status</p></div>
          <span className="ksol-pipeline-guide"><ShieldCheck className="h-3.5 w-3.5"/> Protected release flow</span>
        </div>
        <ol className="grid grid-cols-2 gap-1 p-2 sm:grid-cols-5">
          {releaseStages.map(([label, detail], index) => <li key={label} className="ksol-stage">
            <span className="ksol-stage-number">{index + 1}</span>
            <strong>{label}</strong>
            <span>{detail}</span>
          </li>)}
        </ol>
      </section>
    </>}

    <div className="ksol-history-shell grid min-w-0 lg:grid-cols-[minmax(0,1fr)_270px]">
      <div className="min-w-0">
        <h3 className="ksol-history-title"><span className="inline-flex items-center gap-2"><History className="h-4 w-4"/>VERSION HISTORY</span><small>Latest 20 configurations</small></h3>
        {demoMode ? <p className="p-4 text-xs text-slate-600">Demo: live data and publishing actions unavailable.</p>
          : error ? <p role="alert" className="ksol-error-state m-3 rounded-lg p-3 text-xs">{error}</p>
          : loading && !versions.length ? <p role="status" className="p-4 text-xs text-slate-600">Loading version history…</p>
          : !versions.length ? <p className="p-4 text-xs text-slate-600">No saved configuration versions. Save a draft in Visual Studio.</p>
          : <div className="max-h-[60vh] overflow-auto">
            <table className="ksol-history-table">
              <thead><tr><th>Version</th><th>Created</th><th>Status</th><th>Published</th><th>Action</th></tr></thead>
              <tbody>{versions.map(version => <tr key={version.id} className={inspected?.id === version.id ? 'selected' : ''}>
                <td className="font-black">v{version.version_number}</td>
                <td>{date(version.created_at)}</td>
                <td><span className={'inline-flex rounded-md border px-2 py-1 text-[10px] font-extrabold ' + statusStyle(version.status)}>{version.status}</span></td>
                <td>{date(version.published_at)}</td>
                <td><button type="button" onClick={() => setSelectedId(version.id)} className="ksol-inspect-button">Inspect <span aria-hidden="true">›</span></button></td>
              </tr>)}</tbody>
            </table>
          </div>}
      </div>

      <aside className="ksol-release-inspector min-w-0">
        <h3 className="ksol-release-inspector-heading"><Settings2 className="h-4 w-4"/>RELEASE INSPECTOR</h3>
        <dl>
          {[
            ['Current published', demoMode ? '—' : error ? 'Unavailable' : published ? 'Version ' + published.version_number : 'Not available'],
            ['Latest saved draft', demoMode ? '—' : error ? 'Unavailable' : draft ? 'Version ' + draft.version_number : 'No saved draft'],
            ['Selected version', inspected && !error ? 'Version ' + inspected.version_number : '—'],
            ['Status', inspected && !error ? inspected.status : '—'],
            ['Created', inspected && !error ? date(inspected.created_at) : '—'],
            ['Published', inspected && !error ? date(inspected.published_at) : '—'],
          ].map(([label, value]) => <div key={label} className="ksol-inspector-row"><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </aside>
    </div>

    <div className="ksol-release-note"><ShieldCheck className="h-4 w-4 shrink-0"/>
      <span>Single-editor rule: all editing, Save Draft and Publish &amp; Schedule remain in Visual Studio. Configuration history is not code deployment history.</span>
    </div>
  </section>;
};
