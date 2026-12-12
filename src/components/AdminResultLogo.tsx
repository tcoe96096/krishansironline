import {ResultWatermarkLayer} from './ResultWatermarkLayer';
import React,{useEffect,useId,useRef,useState} from 'react';
import {defaultResultLogo,getResultLogo,prepareResultLogo,saveResultLogo,getResultBrandAsset,saveResultBrandAsset,type ResultBrandSlot} from '../services/resultCardLogo';
function BrandingSlot({actor,slot,label,onPreview}:{actor:string;slot?:ResultBrandSlot;label:string;onPreview:(value:string|null)=>void}){
 const [saved,setSaved]=useState<string|null>(null),[draft,setDraft]=useState<string|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState('Loading logo…');
 const active=useRef(false);
 useEffect(()=>{onPreview(draft);},[draft,onPreview]);
 useEffect(()=>{active.current=true;void (slot?getResultBrandAsset(slot):getResultLogo()).then(v=>{if(active.current){setSaved(v);setDraft(v??(slot?null:defaultResultLogo));setReady(true);setStatus('');}}).catch(()=>{if(active.current)setStatus('Image settings could not be loaded.');});return()=>{active.current=false;};},[actor,slot]);
 const choose=async(file:File)=>{setBusy(true);try{const v=await prepareResultLogo(file);if(active.current){setDraft(v);setStatus('Preview only — save to publish.');}}catch(e){if(active.current)setStatus(e instanceof Error?e.message:'Invalid image.');}finally{if(active.current)setBusy(false);}};
 const save=async()=>{if(!ready||busy||draft===saved)return;setBusy(true);try{if(slot)await saveResultBrandAsset(slot,draft,actor);else await saveResultLogo(draft,actor);if(active.current){setSaved(draft);setStatus('Image saved and published successfully.');}}catch(e){if(active.current)setStatus(e instanceof Error?e.message:'Save failed. Published image remains unconfirmed.');}finally{if(active.current)setBusy(false);}};
 return <section className="space-y-2"><h4 className="text-sm font-bold">{label}</h4>{draft?<img src={draft} alt="Branding preview" className="mx-auto h-28 w-full max-w-[160px] object-contain bg-white border border-blue-100"/>:<p className="text-xs text-slate-600">{slot==='watermark'?'No replacement watermark published':slot==='right_logo'?'Uses published main logo until replaced':slot?'No signature published':'No main logo published'}</p>}<label className="block text-xs">Upload PNG, JPG or WebP (up to 5 MB)<input type="file" accept="image/png,image/jpeg,image/webp" disabled={!ready||busy} className="block max-w-full mt-1" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void choose(f);}}/></label><div className="flex flex-wrap gap-2"><button type="button" disabled={!ready||busy||draft===saved||((!slot||slot==='watermark')&&!draft)} onClick={()=>void save()} className="rounded-lg bg-sky-900 text-white px-3 py-2 text-xs disabled:opacity-50">Save &amp; Publish Image</button><button type="button" disabled={!ready||busy||draft===null} onClick={()=>setDraft(slot&&slot!=='watermark'?null:saved)} className="rounded-lg border px-3 py-2 text-xs disabled:opacity-50">{slot&&slot!=='watermark'?'Restore Default':'Discard Changes'}</button></div><p role="status" className="text-xs text-slate-600">{status}</p></section>;
}

const artwork=import.meta.env.BASE_URL+'images/ksol-result-report-template-final.png';
export function AdminResultLogo({actor}:{actor:string}){
 const [left,setLeft]=useState<string|null>(defaultResultLogo);
 const [right,setRight]=useState<string|null>(null);
 const [watermark,setWatermark]=useState<string|null>(null);
 const [signature,setSignature]=useState<string|null>(null);
 const [academicSignature,setAcademicSignature]=useState<string|null>(null);
 const clip=useId().replace(/:/g,'');
 const [activeSlot,setActiveSlot]=useState(0);
 const slots=[{label:"Left Logo",slot:undefined,onPreview:setLeft},{label:"Right Logo",slot:"right_logo" as const,onPreview:setRight},{label:"Watermark",slot:"watermark" as const,onPreview:setWatermark},{label:"Mentor & Educator Signature",slot:"signature" as const,onPreview:setSignature},{label:"Academic Team Signature",slot:"academic_signature" as const,onPreview:setAcademicSignature}];
 return <div className="grid min-w-0 border border-blue-200 bg-[#e0eaf5] lg:grid-cols-[160px_minmax(0,1fr)_240px]">
 <nav aria-label="Branding elements" className="min-w-0 border-r border-blue-200 bg-[#153d70] text-white">
 <h4 className="border-b border-white/20 px-3 py-2 text-xs font-bold uppercase tracking-wide">Design elements</h4>
 <div className="flex flex-wrap lg:block">{slots.map((item,index)=><button type="button" key={item.label} aria-pressed={activeSlot===index} onClick={()=>setActiveSlot(index)} className={"block border-b border-white/10 px-3 py-2 text-left text-xs lg:w-full "+(activeSlot===index?"bg-[#317ac8] font-bold":"text-blue-100 hover:bg-white/10")}>{item.label}</button>)}</div>
 <p className="hidden px-3 py-3 text-[10px] text-blue-200 lg:block">Fixed report content is protected. Select a branding element to edit.</p>
 </nav>
 <figure className="min-w-0 bg-[#cbdbea] p-2">
 <figcaption className="mb-2 flex items-center justify-between bg-white px-2 py-1.5 text-xs font-semibold text-blue-900">Live Result Card Preview <span className="font-normal text-[10px] text-slate-500">No student data</span></figcaption>
 <div className="max-h-[68vh] overflow-auto"><div className="mx-auto w-full max-w-[440px]"> <svg viewBox="0 0 1056 1472" width="100%" className="border bg-white shadow-lg" role="img" aria-label="Result card branding live preview">
 <image href={artwork} width="1056" height="1472" preserveAspectRatio="none"/>
 <defs><clipPath id={clip+'-left'}><circle cx="136" cy="108" r="99"/></clipPath><clipPath id={clip+'-right'}><circle cx="970" cy="174" r="38"/></clipPath></defs>
 <ResultWatermarkLayer watermark={watermark}/>
 <g><circle cx="136" cy="108" r="101" fill="white" stroke="#eab308" strokeWidth="3"/>{(left??defaultResultLogo)?<image href={left??defaultResultLogo} x="37" y="9" width="198" height="198" preserveAspectRatio="xMidYMid meet" clipPath={'url(#'+clip+'-left)'}/>:<text x="136" y="115" textAnchor="middle" fontSize="24" fill="#123e65">KSOL</text>}</g>
 {<g><circle cx="970" cy="174" r="40" fill="white" stroke="#eab308" strokeWidth="2"/><image href={right??left??defaultResultLogo} x="932" y="136" width="76" height="76" preserveAspectRatio="xMidYMid meet" clipPath={'url(#'+clip+'-right)'}/></g>}
 {[[50,academicSignature],[819,signature]].map(([x,value])=><g key={Number(x)}><rect x={Number(x)} y="1239" width="194" height="75" fill="white"/>{typeof value==='string'&&<image href={value} x={Number(x)} y="1239" width="194" height="70" preserveAspectRatio="xMidYMid meet"/>}<line x1={Number(x)} x2={Number(x)+194} y1="1312" y2="1312" stroke="#526078"/></g>)}
 </svg></div></div>
 <p className="mt-2 text-xs text-slate-600">Save &amp; Publish Image to replace the current main result logo permanently. Other branding slots remain independent. A published watermark replaces the old artwork portrait; only the latest watermark is shown.</p>
 </figure>
 <aside className="min-w-0 border-l border-blue-200 bg-white"><h4 className="bg-[#173e70] px-3 py-2 text-xs font-bold uppercase tracking-wide text-white">Properties</h4>{slots.map((item,index)=><div key={item.label} hidden={activeSlot!==index} className="p-2"><BrandingSlot actor={actor} slot={item.slot} label={item.label} onPreview={item.onPreview}/></div>)}</aside></div>;
}
