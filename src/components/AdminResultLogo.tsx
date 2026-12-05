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
 return <section className="rounded-xl border border-sky-200 p-3 space-y-2"><h4 className="text-sm font-bold">{label}</h4>{draft?<img src={draft} alt="Branding preview" className="w-24 h-24 rounded-lg object-contain bg-white border"/>:<p className="text-xs text-slate-600">{slot==='watermark'?'No replacement watermark published':slot==='right_logo'?'Uses published main logo until replaced':slot?'No signature published':'No main logo published'}</p>}<label className="block text-xs">Upload PNG, JPG or WebP (up to 5 MB)<input type="file" accept="image/png,image/jpeg,image/webp" disabled={!ready||busy} className="block max-w-full mt-1" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void choose(f);}}/></label><div className="flex flex-wrap gap-2"><button type="button" disabled={!ready||busy||draft===saved||((!slot||slot==='watermark')&&!draft)} onClick={()=>void save()} className="rounded-lg bg-sky-900 text-white px-3 py-2 text-xs disabled:opacity-50">Save &amp; Publish Image</button><button type="button" disabled={!ready||busy||draft===null} onClick={()=>setDraft(slot&&slot!=='watermark'?null:saved)} className="rounded-lg border px-3 py-2 text-xs disabled:opacity-50">{slot&&slot!=='watermark'?'Restore Default':'Discard Changes'}</button></div><p role="status" className="text-xs text-slate-600">{status}</p></section>;
}

const artwork=import.meta.env.BASE_URL+'images/ksol-result-report-template-final.png';
export function AdminResultLogo({actor}:{actor:string}){
 const [left,setLeft]=useState<string|null>(defaultResultLogo);
 const [right,setRight]=useState<string|null>(null);
 const [watermark,setWatermark]=useState<string|null>(null);
 const [signature,setSignature]=useState<string|null>(null);
 const [academicSignature,setAcademicSignature]=useState<string|null>(null);
 const clip=useId().replace(/:/g,'');
 return <div className="space-y-4"><div className="grid gap-3 sm:grid-cols-2"><BrandingSlot actor={actor} label="Left Logo" onPreview={setLeft}/><BrandingSlot actor={actor} slot="right_logo" label="Right Logo" onPreview={setRight}/><BrandingSlot actor={actor} slot="watermark" label="Watermark" onPreview={setWatermark}/><BrandingSlot actor={actor} slot="signature" label="Mentor &amp; Educator Signature" onPreview={setSignature}/><BrandingSlot actor={actor} slot="academic_signature" label="Academic Team Signature" onPreview={setAcademicSignature}/></div>
 <figure className="mx-auto w-full max-w-3xl">
 <figcaption className="mb-2 text-sm font-semibold text-slate-800">Live Result Card Preview <span className="font-normal text-xs text-slate-500">• Changes appear before publishing • No student data</span></figcaption>
 <svg viewBox="0 0 1056 1472" width="100%" className="rounded-xl border" role="img" aria-label="Result card branding live preview">
 <image href={artwork} width="1056" height="1472" preserveAspectRatio="none"/>
 <defs><clipPath id={clip+'-left'}><circle cx="136" cy="108" r="99"/></clipPath><clipPath id={clip+'-right'}><circle cx="970" cy="174" r="38"/></clipPath></defs>
 <ResultWatermarkLayer watermark={watermark}/>
 <g><circle cx="136" cy="108" r="101" fill="white" stroke="#eab308" strokeWidth="3"/>{(left??defaultResultLogo)?<image href={left??defaultResultLogo} x="37" y="9" width="198" height="198" preserveAspectRatio="xMidYMid meet" clipPath={'url(#'+clip+'-left)'}/>:<text x="136" y="115" textAnchor="middle" fontSize="24" fill="#123e65">KSOL</text>}</g>
 {<g><circle cx="970" cy="174" r="40" fill="white" stroke="#eab308" strokeWidth="2"/><image href={right??left??defaultResultLogo} x="932" y="136" width="76" height="76" preserveAspectRatio="xMidYMid meet" clipPath={'url(#'+clip+'-right)'}/></g>}
 {[[50,academicSignature],[819,signature]].map(([x,value])=><g key={Number(x)}><rect x={Number(x)} y="1239" width="194" height="75" fill="white"/>{typeof value==='string'&&<image href={value} x={Number(x)} y="1239" width="194" height="70" preserveAspectRatio="xMidYMid meet"/>}<line x1={Number(x)} x2={Number(x)+194} y1="1312" y2="1312" stroke="#526078"/></g>)}
 </svg>
 <p className="mt-2 text-xs text-slate-600">Save &amp; Publish Image to replace the current main result logo permanently. Other branding slots remain independent. A published watermark replaces the old artwork portrait; only the latest watermark is shown.</p>
 </figure></div>;
}
