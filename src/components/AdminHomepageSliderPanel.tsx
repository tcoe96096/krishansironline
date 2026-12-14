import React,{useEffect,useState} from 'react';
import {Images,Save,Send,RefreshCw} from 'lucide-react';
import {AdminHomeSlider} from './AdminHomeSlider';
import {prepareHomeSlide,isSlideImage} from '../services/homeSlider';
import {getActiveWebsiteConfigVersions,saveWebsiteConfigDraft,publishWebsiteConfig,type WebsiteConfig,type WebsiteConfigVersion} from '../services/siteConfigService';

const current=(history:WebsiteConfigVersion[])=>history.find(v=>v.status==='draft')||history.find(v=>v.status==='published');
const empty:WebsiteConfig={hero:{},header:{},sections:{},palette:'navy'};
const message=(e:unknown)=>e instanceof Error?e.message:typeof e==='object'&&e&&'message' in e?String(e.message):String(e);
export const AdminHomepageSliderPanel:React.FC<{demoMode?:boolean;posterOnly?:boolean}>=({demoMode=false,posterOnly=false})=>{
  const [value,setValue]=useState(''),[baseline,setBaseline]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[saved,setSaved]=useState<WebsiteConfigVersion|null>(null);
  const [hasDraft,setHasDraft]=useState(false);
  const [poster,setPoster]=useState(''),[posterBaseline,setPosterBaseline]=useState('');
  const dirty=value!==baseline||poster!==posterBaseline;
  const load=async()=>{setBusy(true);setReady(false);setStatus('');try{const history=await getActiveWebsiteConfigVersions(),draft=history.find(v=>v.status==='draft'),raw=current(history)?.config.hero?.sliderConfig||'';setValue(raw);setBaseline(raw);const card=current(history)?.config.hero?.htetMissionPoster||'';setPoster(isSlideImage(card)?card:'');setPosterBaseline(isSlideImage(card)?card:'');setSaved(draft||null);setHasDraft(!!draft);setReady(true);}catch(e){setStatus(message(e));}finally{setBusy(false);}};
  useEffect(()=>{if(!demoMode)void load();},[demoMode]);
  // Shared draft workflow: preserve the latest unrelated configuration and verify the exact saved revision.
  const saveDraft=async():Promise<WebsiteConfigVersion>=>{
    const history=await getActiveWebsiteConfigVersions(),latest=current(history),config=latest?.config||empty;
    if((config.hero?.htetMissionPoster||'')!==posterBaseline)throw Error('HTET poster changed in another editor. Reload before saving.');
    if((config.hero?.sliderConfig||'')!==baseline)throw Error('Slider was changed in another editor. Reload before saving.');
    const hero=posterOnly?{...config.hero,htetMissionPoster:poster}:{...config.hero,sliderConfig:value};
    const id=await saveWebsiteConfigDraft({...config,hero});
    const after=await getActiveWebsiteConfigVersions(),draft=after.find(v=>v.status==='draft'&&v.id===id);
    if(!draft||(draft.config.hero?.sliderConfig||'')!==value||(draft.config.hero?.htetMissionPoster||'')!==poster)throw Error('Draft could not be verified. Reload before publishing.');
    setBaseline(value);setPosterBaseline(poster);setSaved(draft);setHasDraft(true);
    return draft;
  };
  const save=async()=>{setBusy(true);setStatus('');try{await saveDraft();setStatus(posterOnly?'HTET poster draft saved. Publish Live to apply it.':'Slider draft saved. Publish Live to apply it.');}catch(e){setStatus(message(e));}finally{setBusy(false);}};
  const publish=async()=>{
    if(!ready||busy||demoMode||(!posterOnly&&(!saved||dirty)))return;
    setBusy(true);setStatus('');
    try{
      const history=await getActiveWebsiteConfigVersions(),published=history.find(v=>v.status==='published'),existing=history.find(v=>v.status==='draft');
      if(posterOnly&&!dirty&&!saved){
        if(existing||(published?.config.hero?.htetMissionPoster||'')!==poster)throw Error('Website configuration changed. Reload before publishing.');
        setStatus(poster?'HTET poster is already published live · Version '+published?.version_number:'No HTET poster is currently published. Choose a file to publish.');
        return;
      }
      // A poster-only action must not publish unrelated website changes.
      if(posterOnly&&existing){
        const withoutPoster=(config:WebsiteConfig)=>{const hero={...config.hero};delete hero.htetMissionPoster;return {...config,hero};};
        const canonical=(v:unknown):string=>JSON.stringify(v,(_key,val)=>val&&typeof val==='object'&&!Array.isArray(val)?Object.fromEntries(Object.keys(val).sort().map(k=>[k,val[k]])):val);
        if(!published||canonical(withoutPoster(existing.config))!==canonical(withoutPoster(published.config)))throw Error('Other website changes are present in the shared draft. Review them in Website Publishing & History before publishing the HTET poster.');
      }
      if(!window.confirm(posterOnly?(poster?'Publish this HTET poster live now?':'Remove the HTET poster from the live website?'):'Publish the complete current website draft, including any other saved website changes?'))return;
      const expected=posterOnly&&dirty?await saveDraft():saved;
      if(!expected)throw Error('No draft is available to publish.');
      const latest=await getActiveWebsiteConfigVersions(),draft=latest.find(v=>v.status==='draft');
      if(!draft||draft.id!==expected.id||draft.created_at!==expected.created_at||JSON.stringify(draft.config)!==JSON.stringify(expected.config))throw Error('The shared website draft has changed. Reload and review before publishing.');
      if(posterOnly){
        const live=latest.find(v=>v.status==='published');
        const normalize=(config:WebsiteConfig)=>{const hero={...config.hero};delete hero.htetMissionPoster;return JSON.stringify({...config,hero},(_key,val)=>val&&typeof val==='object'&&!Array.isArray(val)?Object.fromEntries(Object.keys(val).sort().map(k=>[k,val[k]])):val);};
        if(!live||normalize(draft.config)!==normalize(live.config))throw Error('Unrelated website changes detected. Publish cancelled.');
      }
      const version=await publishWebsiteConfig(draft.id);
      setSaved(null);setHasDraft(false);setStatus((posterOnly?'HTET poster published live · Version ':'Published live · Version ')+version);
    }catch(e){setStatus(message(e));}finally{setBusy(false);}
  };
  return <section className="min-w-0 space-y-2" aria-label={posterOnly?"HTET Test Series Poster":"Homepage Slider"}>
    <header className="border-b border-blue-200 bg-white px-2 py-1.5"><div className="flex items-center gap-2 text-sky-900"><Images className="h-6 w-6"/><h2 className="text-base font-extrabold text-blue-950">{posterOnly?"HTET Test Series Poster":"Homepage Slider"}</h2></div><p className="mt-1 text-sm text-slate-600">{posterOnly?"HTET के स्वतंत्र कार्ड का पोस्टर अपलोड करें। मुख्य स्लाइडर में कोई परिवर्तन नहीं होगा।":"होमपेज पर फोटो और पोस्टर अपलोड, बदलें और प्रकाशित करें। मूल Welcome Frame एवं SEO सुरक्षित हैं।"}</p></header>
    <div className={posterOnly?"rounded-2xl border border-slate-200 bg-white p-4 sm:p-5":"min-w-0 border border-blue-200 bg-white p-2"}>
      {demoMode?<p className="text-sm text-slate-600">Read-only demo. Sign in as Admin to upload.</p>:<>
      {posterOnly&&<div className="mb-4 space-y-3 border border-red-200 bg-red-50/50 p-3">
        <h3 className="font-extrabold text-red-950">HTET Mission Success — Separate Card Poster</h3>
        <p className="text-xs text-slate-600">Upload the independent compact test-series poster (3:2 recommended). This does not add it to the main homepage slider.</p>
        {poster&&<img src={poster} alt="HTET card poster preview" className="block w-full max-w-[400px] rounded-sm border bg-white object-contain"/>}
        <div className="flex flex-wrap items-center gap-2">
          <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Upload HTET card poster" disabled={!ready||busy} className="max-w-full text-sm" onChange={async e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return;setBusy(true);try{setPoster(await prepareHomeSlide(file));setStatus('HTET card poster ready. Click Publish Live or Save Draft.');}catch(error){setStatus(message(error));}finally{setBusy(false);}}}/>
          {poster&&<button type="button" disabled={!ready||busy} onClick={()=>{setPoster('');setStatus('Unsaved HTET poster removal');}} className="rounded border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-800">Remove poster</button>}
        </div>
      </div>}
      {!posterOnly&&<AdminHomeSlider value={value} onChange={next=>{setValue(next);setStatus('Unsaved changes');}} disabled={!ready||busy}/>}
      <div className={posterOnly?"mt-4 flex flex-wrap gap-2 border-t border-slate-200 pt-4":"sticky bottom-0 z-10 mt-2 flex flex-wrap items-center gap-2 border border-[#173e70] bg-gradient-to-b from-[#35669a] to-[#102d54] p-2"}>
        <button type="button" disabled={busy} onClick={()=>{if(!dirty||window.confirm('Discard unsaved slider or HTET poster changes?'))void load();}} className="inline-flex items-center gap-1 rounded border border-[#9cb5d1] bg-gradient-to-b from-white to-[#ccdced] px-2 py-1.5 text-xs font-bold text-[#173e70] shadow-[0_2px_0_#8fa6c0] active:translate-y-0.5 disabled:opacity-50"><RefreshCw className="h-4 w-4"/>Reload</button>
        <button type="button" disabled={!ready||busy||!dirty} onClick={()=>void save()} className="inline-flex items-center gap-1 rounded border border-[#427fb6] bg-gradient-to-b from-[#70a7da] to-[#195ca5] px-3 py-1.5 text-xs font-bold text-white shadow-[0_2px_0_#103b70] active:translate-y-0.5 disabled:opacity-50"><Save className="h-4 w-4"/>Save Draft</button>
        <button type="button" disabled={!ready||busy||(!posterOnly&&(!saved||dirty))} onClick={()=>void publish()} className="inline-flex items-center gap-1 rounded border border-emerald-700 bg-gradient-to-b from-emerald-500 to-emerald-800 px-3 py-1.5 text-xs font-bold text-white shadow-[0_2px_0_#06462f] active:translate-y-0.5 disabled:opacity-50"><Send className="h-4 w-4"/>Publish Live</button>
      </div>
      {hasDraft&&<p className="mt-2 text-xs text-amber-800">Website configuration uses a shared draft. Publishing applies all saved changes in this draft, not only slider changes.</p>}
      {status&&<p role="status" className="mt-2 text-sm text-slate-700">{status}</p>}</>}
    </div>
  </section>;
};
