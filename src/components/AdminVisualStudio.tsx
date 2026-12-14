import React, { useEffect, useRef, useState } from 'react';
import { CalendarClock, FilePlus2, Maximize2, Minimize2, Monitor, Send, Smartphone, Tablet } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AdminSiteWideLiveEditor } from './AdminSiteWideLiveEditor';
import { getVisualDesignPreviewPages } from '../visual-editor/registry';
import { getWebsiteVisualVersions, getCurrentWebsiteConfigVersion, getActiveWebsiteConfigVersions, saveWebsiteConfigDraft, publishWebsiteConfig, prepareSiteLogo, resolveSiteLogo,
  scheduleStudioPublish, cancelStudioPublish, getStudioPublishSchedules, type WebsiteConfig, type StudioPublishSchedule, type WebsiteVisualVersion
} from '../services/siteConfigService';
import {
  normalizeStudioSlug, parseStudioPages, studioPagePreviewHtml, STUDIO_TEMPLATES,
  type StudioDraftPage, type StudioTemplate,
} from '../visual-editor/studioBuilder';

const standardPages = getVisualDesignPreviewPages();

export const AdminVisualStudio: React.FC = () => {
  const { user, isAdmin } = useAuth();
  const [pageId, setPageId] = useState<string>('home');
  const [editorUnsaved, setEditorUnsaved] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const restoreLock = useRef(false);
  const [editorReload, setEditorReload] = useState(0);
  const editorBlocked = Boolean(user && isAdmin && (editorUnsaved || restoreBusy));
  const [screen, setScreen] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [fullScreen, setFullScreen] = useState(false);
  useEffect(() => {
    if (!fullScreen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setFullScreen(false); };
    window.addEventListener('keydown', escape);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', escape); };
  }, [fullScreen]);
  const [customPages, setCustomPages] = useState<StudioDraftPage[]>([]);
  const [pagesReady, setPagesReady] = useState(false);
  const [pagesStatus, setPagesStatus] = useState('');
  const [newPageOpen, setNewPageOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newTemplate, setNewTemplate] = useState<StudioTemplate>('landing');
  const [creating, setCreating] = useState(false);
  const [publishPanelOpen, setPublishPanelOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [scheduleStatus,setScheduleStatus]=useState<'checking'|'ready'|'unavailable'>('checking');
  const [versions, setVersions] = useState<WebsiteVisualVersion[]>([]);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const refreshHistory = async () => {
    if (!user || !isAdmin) return;
    setHistoryBusy(true);
    setHistoryError('');
    try { setVersions(await getWebsiteVisualVersions()); }
    catch (error) { setHistoryError(error instanceof Error ? error.message : 'Cloud history unavailable.'); }
    finally { setHistoryBusy(false); }
  };
  const [draftId, setDraftId] = useState<string | null>(null);
  const [publishBusy, setPublishBusy] = useState(false);
  const [publishMessage, setPublishMessage] = useState('');
  const [scheduleAt, setScheduleAt] = useState('');
  const [recentSchedules, setRecentSchedules] = useState<StudioPublishSchedule[]>([]);
  const [publishedVersion, setPublishedVersion] = useState<number | null>(null);
  const [logoPreview,setLogoPreview]=useState<string|null>(null);
  const [logoDraft,setLogoDraft]=useState<string|null>(null);
  const [logoBusy,setLogoBusy]=useState(false);
  const [logoStatus,setLogoStatus]=useState('');
  const [logoPanel,setLogoPanel]=useState(false);

  useEffect(() => {
    let active = true;
    setPagesReady(false);
    void getActiveWebsiteConfigVersions().then(history => {
      if (!active) return;
      if (user && isAdmin) setVersions(history.map(({config,...row})=>({...row,visualEditor:config.visualEditor??null})));
      const current = history.find(item => item.status === 'draft') || history.find(item => item.status === 'published');
      setLogoPreview(resolveSiteLogo(history.find(item=>item.status==='published')?.config||null));
      setLogoDraft(current?.config.header?.logoImage||null);
      const visual = current?.config.visualEditor as { customPages?: unknown } | undefined;
      setCustomPages(parseStudioPages(visual?.customPages));
      setDraftId(history.find(item => item.status === 'draft')?.id || null);
      setPublishedVersion(history.find(item => item.status === 'published')?.version_number || null);
      setPagesReady(true);
      if (user && isAdmin) {setScheduleStatus('checking');void getStudioPublishSchedules()
        .then(items => { if (active) {setRecentSchedules(items);setScheduleStatus('ready');} })
        .catch(() => { if (active) {setScheduleStatus('unavailable');setPublishMessage('Production schedule service could not be verified. Refresh publish status before scheduling.');} });}
    }).catch(() => {
      if (!active) return;
      setCustomPages([]);
      setPagesReady(true);
      setPagesStatus('Cloud page list unavailable. Preview-only work can still be explored.');
    });
    return () => { active = false; };
  }, [user?.id, isAdmin]);

  const registryPage = standardPages.find(page => page.id === pageId);
  const customPage = customPages.find(page => page.id === pageId);
  const active = registryPage ?? (customPage ? {
    id: customPage.id, path: '/', label: customPage.title, editable: true,
  } : standardPages[0]);
  const designOnly = !active.editable;
  const base = import.meta.env.BASE_URL;
  const pagePath = active.path === '/' ? base : base + active.path.slice(1);
  const src = pagePath + (pagePath.includes('?') ? '&' : '?') + 'visual-editor=1';

  const restorePageVersion = async (versionId: string) => {
    if (!user || !isAdmin || editorBlocked || designOnly || creating || logoBusy || publishBusy || restoreLock.current) return;
    const selectedVersion = versions.find(item => item.id === versionId && item.status !== 'draft');
    if (!selectedVersion) return;
    if (!window.confirm('Replace only the saved visual design of ' + active.label + ' with version ' + selectedVersion.version_number + '? Current draft edits for this page will be replaced. Other pages, branding settings and the live website will not be changed.')) return;
    restoreLock.current = true;
    setRestoreBusy(true);
    setHistoryError('');
    try {
      const latest = await getWebsiteVisualVersions();
      const source = latest.find(item => item.id === versionId && item.status !== 'draft');
      const destination = await getCurrentWebsiteConfigVersion();
      if(destination&&!latest.some(item=>item.id===destination.id&&item.status===destination.status&&item.version_number===destination.version_number)) throw new Error('Current configuration changed. Refresh history before restoring.');
      if (!source || !destination) throw new Error('The selected version or current configuration is no longer available. Refresh history.');
      const config = destination.config;
      const current = config.visualEditor || {};
      const snapshot = source.visualEditor || {};
      const page = active.id;
      if (page.startsWith('custom-') && !parseStudioPages(snapshot.customPages).some(item => item.id === page)) throw new Error('This custom page did not exist in the selected version. Choose a version containing this page.');
      if (current.version !== undefined && current.version !== 1) throw new Error('Unsupported visual editor configuration version. Restore was not applied.');
      // Restore only the visual maps for this page, never global config, custom page metadata or logo.
      const restored = { ...current, version: 1 };
      for (const key of ['pages', 'addedComponents', 'themes', 'customPalettes', 'bulkRules', 'multiRules']) {
        const currentMap = current[key] as Record<string, unknown> | undefined;
        const sourceMap = snapshot[key] as Record<string, unknown> | undefined;
        const fallback = ['pages','bulkRules','multiRules'].includes(key) ? {} : key === 'addedComponents' ? [] : key === 'customPalettes' ? null : 'original';
        Object.assign(restored, { [key]: { ...(currentMap || {}), [page]: sourceMap?.[page] ?? fallback } });
      }
      const id = await saveWebsiteConfigDraft({ ...config, visualEditor: restored });
      setDraftId(id);
      setEditorReload(value => value + 1);
      setPublishMessage('Selected page restored from version ' + source.version_number + ' into Cloud Draft only. Review before publishing.');
      setPagesStatus('Selected page restored into Cloud Draft. Live website unchanged.');
      await refreshHistory();
    } catch (error) { setHistoryError(error instanceof Error ? error.message : 'Page restoration failed.'); }
    finally { restoreLock.current = false; setRestoreBusy(false); }
  };

  const createDraftPage = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (creating || editorBlocked || restoreLock.current) return;
    const title = newTitle.trim().slice(0, 120);
    const slug = normalizeStudioSlug(newSlug || title);
    if (!title || slug.length < 3) { setPagesStatus('Page title और कम से कम 3 अक्षरों का slug आवश्यक है।'); return; }
    if (customPages.length >= 30) { setPagesStatus('Preview Draft में अधिकतम 30 custom pages बनाए जा सकते हैं।'); return; }
    const reserved = standardPages.some(page => page.path.replace(/^\/|\/$/g, '') === slug || page.id === slug);
    if (reserved || ['admin','admin-preview','login','student-dashboard'].includes(slug) || customPages.some(page => page.slug === slug)) {
      setPagesStatus('यह URL slug पहले से मौजूद है। अलग नाम चुनें।');
      return;
    }
    const added: StudioDraftPage = {
      id: 'custom-' + slug,
      slug, title, description: newDescription.trim().slice(0, 600),
      template: newTemplate, createdAt: new Date().toISOString(),
    };
    setCreating(true);
    try {
      if (user && isAdmin) {
        if (!pagesReady) throw new Error('Cloud pages अभी लोड हो रहे हैं।');
        // Re-read on save to preserve other draft content and existing site config.
        const history = await getActiveWebsiteConfigVersions();
        const latest = history.find(item => item.status === 'draft') || history.find(item => item.status === 'published');
        const currentPages = parseStudioPages((latest?.config.visualEditor as { customPages?: unknown } | undefined)?.customPages);
        if (currentPages.some(page => page.slug === slug)) throw new Error('यह URL slug अभी किसी अन्य draft में जुड़ गया है।');
        const config: WebsiteConfig = latest?.config || { hero: {}, header: {}, sections: {}, palette: 'navy' };
        const newDraftId = await saveWebsiteConfigDraft({
          ...config,
          visualEditor: { ...(config.visualEditor || {}), customPages: [...currentPages, added] },
        });
        setDraftId(newDraftId);
      }
      setCustomPages(prev => [...prev, added]);
      setPageId(added.id);
      setNewPageOpen(false);
      setNewTitle(''); setNewSlug(''); setNewDescription('');
      setPagesStatus(user && isAdmin
        ? 'New page saved to Cloud Draft. It is NOT a public URL and is not published.'
        : 'New page created in this demo session only. Admin login is needed to save it.');
    } catch (error) {
      setPagesStatus(error instanceof Error ? error.message : 'Page draft सुरक्षित नहीं हुआ।');
    } finally {
      setCreating(false);
    }
  };

  const saveLogoDraft=async()=>{
    if(!user||!isAdmin||!logoDraft||logoBusy||editorBlocked||restoreLock.current)return;
    setLogoBusy(true);setLogoStatus('');
    try{
      const history=await getActiveWebsiteConfigVersions();
      const current=history.find(v=>v.status==='draft')||history.find(v=>v.status==='published');
      const config:WebsiteConfig=current?.config||{hero:{},header:{},sections:{},palette:'navy'};
      const id=await saveWebsiteConfigDraft({...config,header:{...config.header,logoImage:logoDraft}},true);
      setDraftId(id);setLogoStatus('Logo saved to the existing draft. Use Publish & Schedule to publish it. Current live logo is unchanged until publication.');
    }catch(error){setLogoStatus(error instanceof Error?error.message:'Logo draft save failed.');}
    finally{setLogoBusy(false);}
  };
  const refreshPublishing = async () => {
    if (!user || !isAdmin) return;
    const [versions, plans] = await Promise.all([getActiveWebsiteConfigVersions(), getStudioPublishSchedules()]);
    setDraftId(versions.find(version => version.status === 'draft')?.id || null);
    setPublishedVersion(versions.find(version => version.status === 'published')?.version_number || null);
    setLogoPreview(resolveSiteLogo(versions.find(version=>version.status==='published')?.config||null));
    setRecentSchedules(plans);
  };
  const publishNow = async () => {
    if (!user || !isAdmin || !draftId || publishBusy || editorBlocked || restoreLock.current) return;
    if (!window.confirm('Publish the currently saved Studio Draft to the connected website database? This is separate from deploying code.')) return;
    setPublishBusy(true);
    try {
      const plans = recentSchedules.filter(plan => plan.status === 'pending' && plan.source_version_id === draftId);
      for (const plan of plans) await cancelStudioPublish(plan.id);
      const version = await publishWebsiteConfig(draftId);
      setPublishMessage('Published saved Website Draft version ' + version + '. Public pages update after their publication refresh.');
      await refreshPublishing();
    } catch (error) {
      setPublishMessage(error instanceof Error ? error.message : 'Publish failed.');
    } finally {
      setPublishBusy(false);
    }
  };
  const schedulePublish = async () => {
    if (!user || !isAdmin || !draftId || !scheduleAt || publishBusy || editorBlocked || restoreLock.current || scheduleStatus!=='ready') return;
    const selected = new Date(scheduleAt);
    const diff = selected.getTime() - Date.now();
    if (!Number.isFinite(diff) || diff < 120000 || diff > 365 * 86400000) {
      setPublishMessage('Select a future date/time between 2 minutes and 365 days from now.'); return;
    }
    setPublishBusy(true);
    try {
      const saved = await scheduleStudioPublish(draftId, selected.toISOString());
      setPublishMessage('Scheduled saved Draft ID ' + saved.slice(0,8) + '… for ' + selected.toLocaleString() +
        '. This schedule runs server-side; later edits do not change the scheduled snapshot.');
      await refreshPublishing();
    } catch (error) {
      setPublishMessage(error instanceof Error ? error.message : 'Scheduling failed.');
    } finally {
      setPublishBusy(false);
    }
  };
  const cancelPublish = async (id: string) => {
    if (!user || !isAdmin || publishBusy) return;
    setPublishBusy(true);
    try {
      await cancelStudioPublish(id);
      await refreshPublishing();
      setPublishMessage('Scheduled publication cancelled.');
    } catch (error) {
      setPublishMessage(error instanceof Error ? error.message : 'Cancellation failed.');
    } finally {
      setPublishBusy(false);
    }
  };

  return <section data-testid="visual-studio-main" data-fullscreen={fullScreen} className={fullScreen ? "fixed inset-0 z-[99980] overflow-auto bg-slate-100 p-3 space-y-2" : "w-full min-w-0 min-h-[80vh] space-y-2"}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">Advanced Real Page Editor</h2>
      <div className="flex flex-wrap items-center gap-2"><span className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-bold text-sky-900">Draft-only editing</span>
      <button type="button" aria-pressed={fullScreen} onClick={() => setFullScreen(v => !v)} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-2 py-1.5 text-xs font-bold text-white">{fullScreen ? <Minimize2 className="h-4 w-4"/> : <Maximize2 className="h-4 w-4"/>}{fullScreen ? 'Exit Full Screen' : 'Launch Full Screen Editor'}</button></div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 border border-blue-200 bg-white p-2">
      <label className="text-xs font-bold text-slate-700">
        Website page
        <select data-testid="visual-studio-page" aria-label="Website page" value={active.id}
          disabled={editorBlocked}
          title={editorBlocked ? 'Save the current workspace draft before switching pages.' : undefined}
          onChange={event => setPageId(event.target.value)}
          className="ml-2 max-w-[250px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs">
          <optgroup label="Existing website pages">
            {standardPages.map(page => <option key={page.id} value={page.id}>
              {page.label}{page.editable ? '' : ' · Design only (protected)'}
            </option>)}
          </optgroup>
          {customPages.length > 0 && <optgroup label="New draft pages (not live)">
            {customPages.map(page => <option key={page.id} value={page.id}>{page.title} · Draft</option>)}
          </optgroup>}
        </select>
      </label>
      <button type="button" disabled={editorBlocked} onClick={() => {setNewPageOpen(open => !open);setHistoryOpen(false);setPublishPanelOpen(false);setLogoPanel(false);}}
        aria-expanded={newPageOpen}
        className="inline-flex items-center gap-2 rounded-lg bg-sky-900 px-2 py-1.5 text-xs font-bold text-white">
        <FilePlus2 className="h-4 w-4"/> Add New Page
      </button>
      <button type="button" aria-expanded={historyOpen} onClick={() => { setHistoryOpen(!historyOpen); if (!historyOpen) {setPublishPanelOpen(false);setLogoPanel(false);setNewPageOpen(false);void refreshHistory();} }} className="rounded-lg border bg-white px-2 py-1.5 text-xs font-bold text-slate-700">Version History</button>
      <button type="button" onClick={() => {setPublishPanelOpen(v => !v);setHistoryOpen(false);setLogoPanel(false);setNewPageOpen(false);}}
        aria-expanded={publishPanelOpen} className="inline-flex items-center gap-2 rounded-lg border border-emerald-500 bg-emerald-50 px-2 py-1.5 text-xs font-bold text-emerald-900">
        <CalendarClock className="h-4 w-4"/> Publish & Schedule
      </button>
      {user&&isAdmin&&<button type="button" aria-expanded={logoPanel} onClick={()=>{setLogoPanel(v=>!v);setHistoryOpen(false);setPublishPanelOpen(false);setNewPageOpen(false);}} className="rounded-lg border border-sky-300 bg-sky-50 px-2 py-1.5 text-xs font-bold text-sky-900">Website Logo</button>}
      {designOnly && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-xs font-semibold text-amber-900">
        Design-only safe mode: authentication, test submissions, results and admin actions stay protected. You can add static Text and Frames, and move/delete only Studio-owned Text and Frames in this draft; these changes cannot be published to protected routes.
      </p>}
      <div className="flex items-center rounded-lg border border-slate-200 p-1" role="group" aria-label="Preview screen">
        <button type="button" onClick={() => setScreen('desktop')} aria-pressed={screen === 'desktop'}
          className={'inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-bold ' + (screen === 'desktop' ? 'bg-sky-900 text-white' : 'text-slate-600')}>
          <Monitor className="h-4 w-4"/> Desktop
        </button>
        <button type="button" onClick={() => setScreen('tablet')} aria-pressed={screen === 'tablet'}
          className={'inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-bold ' + (screen === 'tablet' ? 'bg-sky-900 text-white' : 'text-slate-600')}>
          <Tablet className="h-4 w-4"/> Tablet
        </button>
        <button type="button" onClick={() => setScreen('mobile')} aria-pressed={screen === 'mobile'}
          className={'inline-flex items-center gap-1 rounded px-2 py-1.5 text-xs font-bold ' + (screen === 'mobile' ? 'bg-sky-900 text-white' : 'text-slate-600')}>
          <Smartphone className="h-4 w-4"/> Mobile
        </button>
      </div>
    </div>
    {logoPanel&&user&&isAdmin&&<section className="border border-blue-200 bg-white p-2 space-y-3">
      <h3 className="text-sm font-bold text-sky-900">Permanent Website Logo</h3>
      <p className="text-xs text-slate-600">The last published logo is used on the public header, browser icon and new revision PDFs until a replacement is published. No old-logo reset button.</p>
      <div className="flex flex-wrap gap-4">{logoPreview&&<figure><img src={logoPreview} alt="Currently published logo" className="h-20 w-20 object-contain rounded-lg border"/><figcaption className="text-xs text-slate-600">Published logo</figcaption></figure>}{logoDraft&&<figure><img src={logoDraft} alt="Draft logo" className="h-20 w-20 object-contain rounded-lg border"/><figcaption className="text-xs text-slate-600">Draft logo</figcaption></figure>}</div>
      <label className="block text-xs font-semibold">Choose PNG, JPG or WebP (up to 5 MB)<input type="file" accept="image/png,image/jpeg,image/webp" disabled={logoBusy} className="block max-w-full mt-2" onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;setLogoBusy(true);try{setLogoDraft(await prepareSiteLogo(file));setLogoStatus('Preview ready. Save logo draft before publishing.');}catch(error){setLogoStatus(error instanceof Error?error.message:'Invalid logo.');}finally{setLogoBusy(false);}}}/></label>
      <button type="button" disabled={!logoDraft||logoBusy||editorBlocked} onClick={()=>void saveLogoDraft()} className="rounded-lg bg-sky-900 px-2 py-1.5 text-xs font-bold text-white disabled:opacity-50">Save Logo Draft</button><p role="status" className="text-xs text-slate-600">{logoStatus}</p>
    </section>}
    {newPageOpen && <form data-testid="new-page-form" onSubmit={event => void createDraftPage(event)}
      className="grid gap-3 border border-blue-200 bg-white p-2 sm:grid-cols-2">
      <label className="text-xs font-bold text-slate-700">Page Title
        <input aria-label="New page title" required maxLength={120} value={newTitle}
          onChange={event => setNewTitle(event.target.value)}
          placeholder="e.g. Class 10 History Notes" className="mt-1 block w-full rounded-lg border p-2.5"/>
      </label>
      <label className="text-xs font-bold text-slate-700">URL Slug (Draft only)
        <input aria-label="New page slug" maxLength={48} value={newSlug}
          onChange={event => setNewSlug(event.target.value)}
          placeholder="e.g. class-10-history" className="mt-1 block w-full rounded-lg border p-2.5"/>
      </label>
      <label className="text-xs font-bold text-slate-700">Page Template
        <select aria-label="New page template" value={newTemplate} onChange={event => setNewTemplate(event.target.value as StudioTemplate)}
          className="mt-1 block w-full rounded-lg border p-2.5">
          {STUDIO_TEMPLATES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <label className="text-xs font-bold text-slate-700">Description
        <input aria-label="New page description" maxLength={600} value={newDescription}
          onChange={event => setNewDescription(event.target.value)}
          placeholder="A short introductory description" className="mt-1 block w-full rounded-lg border p-2.5"/>
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
        <p className="text-xs text-amber-800">New pages are saved as Studio Drafts; publishing a public URL requires a separate routing approval.</p>
        <button type="submit" disabled={creating || editorBlocked || (Boolean(user && isAdmin) && !pagesReady)}
          className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
          {creating ? 'Creating…' : 'Create Draft Page'}
        </button>
      </div>
    </form>}
    {pagesStatus && <p role="status" className="rounded-lg bg-sky-50 px-2 py-1.5 text-xs text-sky-900">{pagesStatus}</p>}
    {publishPanelOpen && <section data-testid="studio-publishing-panel" className="space-y-3 border border-blue-200 bg-white p-2">
      <div>
        <h3 className="text-sm font-extrabold text-slate-900">Publish Manager · Scheduled Publishing</h3>
        <p className="mt-1 text-xs text-slate-600">Save your changes with <strong>Save Cloud Draft</strong> in the Inspector first.
          Publish applies the saved version, not unsaved visual changes.</p>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="rounded-lg bg-sky-50 px-3 py-2 text-sky-900">Draft: {draftId ? 'Ready (' + draftId.slice(0,8) + '…)' : 'Not saved'}</span>
        <span className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-900">Live Version: {publishedVersion ?? 'None'}</span>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <button type="button" onClick={() => void publishNow()}
          disabled={!isAdmin || !draftId || publishBusy || editorBlocked}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">
          <Send className="h-4 w-4"/> {publishBusy ? 'Working…' : 'Publish Saved Draft Now'}
        </button>
        <label className="text-xs font-bold text-slate-700">Schedule local date & time
          <input type="datetime-local" aria-label="Schedule publication date and time" value={scheduleAt}
            onChange={event => setScheduleAt(event.target.value)}
            className="mt-1 block rounded-lg border p-2 text-xs"/>
        </label>
        <button type="button" onClick={() => void schedulePublish()}
          disabled={!isAdmin || !draftId || !scheduleAt || publishBusy || editorBlocked || scheduleStatus!=='ready'}
          className="rounded-lg border border-sky-800 bg-sky-50 px-4 py-2.5 text-xs font-bold text-sky-900 disabled:opacity-50">
          Schedule Publish
        </button>
      </div>
      <p role="status" className="text-xs font-semibold text-blue-900">Scheduler: {scheduleStatus==='ready'?'Service read verified':scheduleStatus==='checking'?'Checking availability…':'Unavailable — scheduled changes disabled'}</p><p className="text-[11px] text-slate-500">Timezone: {Intl.DateTimeFormat().resolvedOptions().timeZone || 'Browser local'}.
        Scheduler checks due plans around once a minute and publishes the saved snapshot.
        Only one pending publication is supported; scheduling another replaces it.</p>
      {recentSchedules.filter(item => item.status === 'pending').map(plan => <div key={plan.id}
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
        <span className="text-xs text-amber-900">Scheduled: {new Date(plan.scheduled_for).toLocaleString()} · Draft {plan.source_version_id?.slice(0,8) || 'unknown'}…</span>
        <button type="button" disabled={publishBusy || !isAdmin} onClick={() => void cancelPublish(plan.id)}
          className="rounded-lg border border-amber-500 px-3 py-1.5 text-xs font-bold text-amber-900 disabled:opacity-50">Cancel Schedule</button>
      </div>)}
      <button type="button" onClick={()=>{setScheduleStatus('checking');void refreshPublishing().then(async()=>{const items=await getStudioPublishSchedules();setRecentSchedules(items);setScheduleStatus('ready');}).catch(error=>{setScheduleStatus('unavailable');setPublishMessage(error instanceof Error?error.message:'Refresh failed');});}}
        disabled={!isAdmin || publishBusy} className="rounded-lg border px-2 py-1.5 text-xs font-bold disabled:opacity-50">Refresh Publish Status</button>
      {publishMessage && <p role="status" className="rounded-lg bg-sky-50 p-3 text-xs text-sky-900">{publishMessage}</p>}
      <p className="text-xs font-medium text-amber-900">
        Preview deployments use their connected Preview database. PR merge and Production code deployment remain separate, explicit actions.
      </p>
    </section>}
    {historyOpen && <section data-testid="studio-version-history" className="border border-blue-200 bg-white p-2 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="text-sm font-bold text-slate-900">Cloud Version History</h3><p className="text-xs text-slate-500">Latest 20 stored versions · selected-page restore · {active.label}</p></div>
        <button type="button" disabled={!user || !isAdmin || historyBusy} onClick={() => void refreshHistory()} className="rounded border px-2 py-1.5 text-xs font-bold disabled:opacity-40">{historyBusy ? 'Loading…' : 'Refresh history'}</button>
      </div>
      {!user || !isAdmin ? <p className="text-xs text-slate-600">Admin login is required to read Cloud history.</p> : historyError ? <p role="alert" className="text-xs text-rose-700">{historyError}</p> : versions.length === 0 ? <p className="text-xs text-slate-600">No stored versions available.</p> :
        <div className="max-h-64 overflow-auto">
          <table className="w-full text-left text-xs"><thead className="sticky top-0 bg-slate-100"><tr><th className="p-2">Version</th><th className="p-2">Status</th><th className="p-2">Created</th><th className="p-2">Selected page</th><th className="p-2">Restore</th></tr></thead><tbody>
            {versions.map(version => {
              const visual = version.visualEditor as { pages?: Record<string, Record<string, unknown>>; addedComponents?: Record<string, unknown[]>; themes?: Record<string, string>; customPalettes?: Record<string, unknown> } | undefined;
              const overrides = Object.keys(visual?.pages?.[active.id] || {}).length;
              const components = visual?.addedComponents?.[active.id]?.length || 0;
              return <tr key={version.id} className="border-b border-slate-100"><td className="p-2 font-bold">v{version.version_number}</td><td className="p-2 capitalize">{version.status}</td><td className="p-2">{new Date(version.created_at).toLocaleString()}</td><td className="p-2">{overrides} edits · {components} components · {visual?.customPalettes?.[active.id] ? 'custom' : visual?.themes?.[active.id] || 'original'}</td><td className="p-2">{version.status !== 'draft' && <button type="button" disabled={editorBlocked || designOnly || creating || logoBusy || publishBusy || historyBusy} onClick={() => void restorePageVersion(version.id)} className="rounded border border-sky-200 px-2 py-1 text-[11px] font-bold text-sky-800 disabled:opacity-40">Restore page to draft</button>}</td></tr>;
            })}
          </tbody></table>
        </div>}
      <p className="text-[11px] text-slate-500">Restore replaces only the selected page’s saved visual edits, bulk styles, components and theme in Draft. Global rules remain unchanged. Protected pages cannot be restored. Draft storage may reuse a version; this is not a snapshot of every edit.</p>
    </section>}
    {restoreBusy ? <p role="status" className="rounded-xl border bg-white p-6 text-center text-sm font-bold">Restoring selected page to Cloud Draft…</p> : <AdminSiteWideLiveEditor key={active.id + ':' + editorReload} src={src}
      srcDoc={customPage ? studioPagePreviewHtml(customPage) : undefined}
      pageId={active.id} pageLabel={active.label} mobile={screen === 'mobile'} tablet={screen === 'tablet'} fullScreen={fullScreen} onExitFullScreen={() => setFullScreen(false)} designOnly={designOnly}
      onUnsavedChange={setEditorUnsaved}
      onDraftSaved={savedId => { if (historyOpen) void refreshHistory(); setDraftId(savedId); setPublishMessage('Cloud Draft saved. Publish Manager can now publish or schedule this version.'); }}/>}
  </section>;
};
