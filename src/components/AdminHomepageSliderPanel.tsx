import React,{useEffect,useState} from 'react';
import {Images,Save,Send,RefreshCw} from 'lucide-react';
import {AdminHomeSlider} from './AdminHomeSlider';
import {getWebsiteConfigVersions,saveWebsiteConfigDraft,publishWebsiteConfig,type WebsiteConfig,type WebsiteConfigVersion} from '../services/siteConfigService';

const current=(history:WebsiteConfigVersion[])=>history.find(v=>v.status==='draft')||history.find(v=>v.status==='published');
const empty:WebsiteConfig={hero:{},header:{},sections:{},palette:'navy'};
const message=(e:unknown)=>e instanceof Error?e.message:typeof e==='object'&&e&&'message' in e?String(e.message):String(e);
export const AdminHomepageSliderPanel:React.FC<{demoMode?:boolean}>=({demoMode=false})=>{
  const [value,setValue]=useState(''),[baseline,setBaseline]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[saved,setSaved]=useState<WebsiteConfigVersion|null>(null);
  const [hasDraft,setHasDraft]=useState(false);
  const load=async()=>{setBusy(true);setReady(false);setStatus('');try{const history=await getWebsiteConfigVersions(),draft=history.find(v=>v.status==='draft'),raw=current(history)?.config.hero?.sliderConfig||'';setValue(raw);setBaseline(raw);setSaved(draft||null);setHasDraft(!!draft);setReady(true);}catch(e){setStatus(message(e));}finally{setBusy(false);}};
  useEffect(()=>{if(!demoMode)void load();},[demoMode]);
  const save=async()=>{setBusy(true);setStatus('');try{const history=await getWebsiteConfigVersions(),latest=current(history),config=latest?.config||empty;if((config.hero?.sliderConfig||'')!==baseline)throw Error('Slider was changed in another editor. Reload before saving.');const id=await saveWebsiteConfigDraft({...config,hero:{...config.hero,sliderConfig:value}});const after=await getWebsiteConfigVersions(),draft=after.find(v=>v.status==='draft'&&v.id===id);if(!draft||draft.config.hero?.sliderConfig!==value)throw Error('Draft could not be verified. Reload before publishing.');setBaseline(value);setSaved(draft);setHasDraft(true);setStatus('Slider draft saved. Publish Live to apply it.');}catch(e){setStatus(message(e));}finally{setBusy(false);}};
  const publish=async()=>{if(!saved||value!==baseline||!window.confirm('Publish the complete current website draft, including any other saved website changes?'))return;setBusy(true);setStatus('');try{const history=await getWebsiteConfigVersions(),draft=history.find(v=>v.status==='draft');if(!draft||draft.id!==saved.id||draft.created_at!==saved.created_at||JSON.stringify(draft.config)!==JSON.stringify(saved.config))throw Error('The shared website draft has changed. Reload and review before publishing.');const version=await publishWebsiteConfig(draft.id);setSaved(null);setHasDraft(false);setStatus('Published live · Version '+version);}catch(e){setStatus(message(e));}finally{setBusy(false);}};
  return <section className="space-y-4" aria-label="Homepage Slider">
    <header className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center gap-2 text-sky-900"><Images className="h-6 w-6"/><h2 className="text-xl font-extrabold">Homepage Slider</h2></div><p className="mt-1 text-sm text-slate-600">होमपेज पर फोटो और पोस्टर अपलोड, बदलें और प्रकाशित करें। मूल Welcome Frame एवं SEO सुरक्षित हैं।</p></header>
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      {demoMode?<p className="text-sm text-slate-600">Read-only demo. Sign in as Admin to upload.</p>:<><AdminHomeSlider value={value} onChange={next=>{setValue(next);setStatus('Unsaved changes');}} disabled={!ready||busy}/>
      <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-200 pt-4">
        <button type="button" disabled={busy} onClick={()=>{if(value===baseline||window.confirm('Discard unsaved slider changes?'))void load();}} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm disabled:opacity-50"><RefreshCw className="h-4 w-4"/>Reload</button>
        <button type="button" disabled={!ready||busy||value===baseline} onClick={()=>void save()} className="inline-flex items-center gap-2 rounded-lg bg-sky-900 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><Save className="h-4 w-4"/>Save Draft</button>
        <button type="button" disabled={!ready||busy||!saved||value!==baseline} onClick={()=>void publish()} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><Send className="h-4 w-4"/>Publish Live</button>
      </div>
      {hasDraft&&<p className="mt-2 text-xs text-amber-800">Website configuration uses a shared draft. Publishing applies all saved changes in this draft, not only slider changes.</p>}
      {status&&<p role="status" className="mt-2 text-sm text-slate-700">{status}</p>}</>}
    </div>
  </section>;
};
