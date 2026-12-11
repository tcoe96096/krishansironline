import React,{useEffect,useState} from 'react';
import {Images,Save,Send,RefreshCw} from 'lucide-react';
import {AdminHomeSlider} from './AdminHomeSlider';
import {prepareHomeSlide,isSlideImage} from '../services/homeSlider';
import {getWebsiteConfigVersions,saveWebsiteConfigDraft,publishWebsiteConfig,type WebsiteConfig,type WebsiteConfigVersion} from '../services/siteConfigService';

const current=(history:WebsiteConfigVersion[])=>history.find(v=>v.status==='draft')||history.find(v=>v.status==='published');
const empty:WebsiteConfig={hero:{},header:{},sections:{},palette:'navy'};
const message=(e:unknown)=>e instanceof Error?e.message:typeof e==='object'&&e&&'message' in e?String(e.message):String(e);
export const AdminHomepageSliderPanel:React.FC<{demoMode?:boolean;posterOnly?:boolean}>=({demoMode=false,posterOnly=false})=>{
  const [value,setValue]=useState(''),[baseline,setBaseline]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[saved,setSaved]=useState<WebsiteConfigVersion|null>(null);
  const [hasDraft,setHasDraft]=useState(false);
  const [poster,setPoster]=useState(''),[posterBaseline,setPosterBaseline]=useState('');
  const dirty=value!==baseline||poster!==posterBaseline;
  const load=async()=>{setBusy(true);setReady(false);setStatus('');try{const history=await getWebsiteConfigVersions(),draft=history.find(v=>v.status==='draft'),raw=current(history)?.config.hero?.sliderConfig||'';setValue(raw);setBaseline(raw);const card=current(history)?.config.hero?.htetMissionPoster||'';setPoster(isSlideImage(card)?card:'');setPosterBaseline(isSlideImage(card)?card:'');setSaved(draft||null);setHasDraft(!!draft);setReady(true);}catch(e){setStatus(message(e));}finally{setBusy(false);}};
  useEffect(()=>{if(!demoMode)void load();},[demoMode]);
  const save=async()=>{setBusy(true);setStatus('');try{const history=await getWebsiteConfigVersions(),latest=current(history),config=latest?.config||empty;if((config.hero?.htetMissionPoster||'')!==posterBaseline)throw Error('HTET poster changed in another editor. Reload before saving.');if((config.hero?.sliderConfig||'')!==baseline)throw Error('Slider was changed in another editor. Reload before saving.');const id=await saveWebsiteConfigDraft({...config,hero:{...config.hero,sliderConfig:value,htetMissionPoster:poster}});const after=await getWebsiteConfigVersions(),draft=after.find(v=>v.status==='draft'&&v.id===id);if(!draft||draft.config.hero?.sliderConfig!==value||(draft.config.hero?.htetMissionPoster||'')!==poster)throw Error('Draft could not be verified. Reload before publishing.');setBaseline(value);setPosterBaseline(poster);setSaved(draft);setHasDraft(true);setStatus(posterOnly?'HTET poster draft saved. Publish Live to apply it.':'Slider draft saved. Publish Live to apply it.');}catch(e){setStatus(message(e));}finally{setBusy(false);}};
  const publish=async()=>{if(!saved||dirty||!window.confirm('Publish the complete current website draft, including any other saved website changes?'))return;setBusy(true);setStatus('');try{const history=await getWebsiteConfigVersions(),draft=history.find(v=>v.status==='draft');if(!draft||draft.id!==saved.id||draft.created_at!==saved.created_at||JSON.stringify(draft.config)!==JSON.stringify(saved.config))throw Error('The shared website draft has changed. Reload and review before publishing.');const version=await publishWebsiteConfig(draft.id);setSaved(null);setHasDraft(false);setStatus('Published live · Version '+version);}catch(e){setStatus(message(e));}finally{setBusy(false);}};
  return <section className="space-y-4" aria-label={posterOnly?"HTET Test Series Poster":"Homepage Slider"}>
    <header className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex items-center gap-2 text-sky-900"><Images className="h-6 w-6"/><h2 className="text-xl font-extrabold">{posterOnly?"HTET Test Series Poster":"Homepage Slider"}</h2></div><p className="mt-1 text-sm text-slate-600">{posterOnly?"HTET के स्वतंत्र कार्ड का पोस्टर अपलोड करें। मुख्य स्लाइडर में कोई परिवर्तन नहीं होगा।":"होमपेज पर फोटो और पोस्टर अपलोड, बदलें और प्रकाशित करें। मूल Welcome Frame एवं SEO सुरक्षित हैं।"}</p></header>
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      {demoMode?<p className="text-sm text-slate-600">Read-only demo. Sign in as Admin to upload.</p>:<>
      {posterOnly&&<div className="mb-4 space-y-3 rounded-xl border border-red-200 bg-red-50/50 p-3">
        <h3 className="font-extrabold text-red-950">HTET Mission Success — Separate Card Poster</h3>
        <p className="text-xs text-slate-600">Upload the independent compact test-series poster (3:2 recommended). This does not add it to the main homepage slider.</p>
        {poster&&<img src={poster} alt="HTET card poster preview" className="block w-full max-w-[400px] rounded-lg border bg-white object-contain"/>}
        <div className="flex flex-wrap items-center gap-2">
          <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Upload HTET card poster" disabled={!ready||busy} className="max-w-full text-sm" onChange={async e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return;setBusy(true);try{setPoster(await prepareHomeSlide(file));setStatus('HTET card poster ready. Save Draft to continue.');}catch(error){setStatus(message(error));}finally{setBusy(false);}}}/>
          {poster&&<button type="button" disabled={!ready||busy} onClick={()=>{setPoster('');setStatus('Unsaved HTET poster removal');}} className="rounded border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-800">Remove poster</button>}
        </div>
      </div>}
      {!posterOnly&&<AdminHomeSlider value={value} onChange={next=>{setValue(next);setStatus('Unsaved changes');}} disabled={!ready||busy}/>}
      <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-200 pt-4">
        <button type="button" disabled={busy} onClick={()=>{if(!dirty||window.confirm('Discard unsaved slider or HTET poster changes?'))void load();}} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm disabled:opacity-50"><RefreshCw className="h-4 w-4"/>Reload</button>
        <button type="button" disabled={!ready||busy||!dirty} onClick={()=>void save()} className="inline-flex items-center gap-2 rounded-lg bg-sky-900 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><Save className="h-4 w-4"/>Save Draft</button>
        <button type="button" disabled={!ready||busy||!saved||dirty} onClick={()=>void publish()} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><Send className="h-4 w-4"/>Publish Live</button>
      </div>
      {hasDraft&&<p className="mt-2 text-xs text-amber-800">Website configuration uses a shared draft. Publishing applies all saved changes in this draft, not only slider changes.</p>}
      {status&&<p role="status" className="mt-2 text-sm text-slate-700">{status}</p>}</>}
    </div>
  </section>;
};
