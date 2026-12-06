import React,{useRef,useState} from 'react';
import {readHomeSlider,prepareHomeSlide,safeSlideHref,MAX_HOME_SLIDES,type HomeSliderSettings,type HomeSlide} from '../services/homeSlider';
import {ArrowUp,ArrowDown,GripVertical,Trash2,ImagePlus} from 'lucide-react';

export const AdminHomeSlider:React.FC<{value:string;onChange:(value:string)=>void;disabled?:boolean}>=({value,onChange,disabled})=>{
  const settings=readHomeSlider(value);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const drag=useRef<string|null>(null);
  const commit=(next:HomeSliderSettings)=>onChange(JSON.stringify(next));
  const patch=(partial:Partial<HomeSliderSettings>)=>commit({...settings,...partial});
  const update=(id:string,partial:Partial<HomeSlide>)=>patch({slides:settings.slides.map(s=>s.id===id?{...s,...partial}:s)});
  const reorder=(id:string,destination:number)=>{const items=[...settings.slides],from=items.findIndex(s=>s.id===id);if(from<0||destination<0||destination>=items.length||from===destination)return;const [item]=items.splice(from,1);items.splice(destination,0,item);patch({slides:items});};
  const upload=async(file:File|undefined,id?:string)=>{if(!file||disabled||busy)return;setBusy(true);setError('');try{const image=await prepareHomeSlide(file);if(id)update(id,{image});else if(settings.slides.length<MAX_HOME_SLIDES)patch({slides:[...settings.slides,{id:crypto.randomUUID(),image,title:file.name.replace(/\.[^.]+$/,'').slice(0,150),href:'',enabled:true}]});}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
  const blocked=disabled||busy;
  const action='inline-flex h-9 items-center justify-center rounded-md border border-slate-200 px-2 text-xs font-semibold text-slate-700 hover:bg-sky-50 disabled:opacity-40';
  return <fieldset disabled={blocked} className="min-w-0 space-y-3">
    <div className="rounded-xl bg-sky-50 p-3 text-xs leading-relaxed text-sky-950"><b>Homepage Slider Management</b><p className="mt-1">Welcome banner is fixed as slide 1. No fixed width, height or aspect ratio is required for photo uploads. Images keep their original proportions without cropping or stretching. Add up to 9 photos/posters; the public slider displays a maximum of 10 slides including automatic cards. Use only images approved for public display. SEO photo and metadata are separate.</p></div>
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.autoPlay} onChange={e=>patch({autoPlay:e.target.checked})}/>Auto play</label>
      <label className="flex items-center gap-2 text-sm">Seconds per slide <input type="number" min={3} max={15} step={1} value={settings.seconds} onChange={e=>patch({seconds:Math.max(3,Math.min(15,Number(e.target.value)||5))})} className="w-20 rounded border border-slate-200 p-2"/></label>
      {([{key:'autoTests',label:'Automatic latest test card'},{key:'autoMaterials',label:'Automatic latest material card'},{key:'autoNotices',label:'Automatic latest notice card'}] as const).map(item=><label key={item.key} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={settings[item.key]} onChange={e=>patch({[item.key]:e.target.checked})}/>{item.label}</label>)}
    </div>
    <p className="text-xs text-slate-500">Automatic cards are generated from published titles and details, not original poster images. Manual slides have priority when the 10-slide limit is reached.</p>
    <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-sky-200 p-5 text-sm font-bold text-sky-900"><ImagePlus className="h-7 w-7"/>{busy?'Preparing image…':'Upload photo / poster'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={blocked||settings.slides.length>=MAX_HOME_SLIDES} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';void upload(file);}} className="max-w-full text-xs font-normal"/><span className="text-xs font-normal text-slate-500">Any portrait, landscape, square or wide image · JPG, PNG, WebP · up to 25 MB / 64 MP · automatic fit and compression</span></label>
    {error&&<p role="alert" className="text-xs text-rose-700">{error}</p>}
    <p className="text-xs font-semibold text-slate-600">{settings.slides.length}/{MAX_HOME_SLIDES} uploaded slides · Drag or use arrows to reorder</p>
    {settings.slides.map((s,i)=><article key={s.id} draggable={!blocked} onDragStart={()=>{drag.current=s.id;}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(drag.current)reorder(drag.current,i);drag.current=null;}} onDragEnd={()=>{drag.current=null;}} className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-center gap-2"><GripVertical className="h-4 w-4 text-slate-400"/><img src={s.image} alt={s.title||'Slide preview'} className="h-16 w-24 rounded bg-slate-100 object-contain"/><div className="min-w-0 flex-1"><b className="block truncate text-xs">{i+2}. {s.title||'Untitled slide'}</b><label className="mt-1 flex items-center gap-1 text-xs"><input type="checkbox" checked={s.enabled} onChange={e=>update(s.id,{enabled:e.target.checked})}/>Show on homepage</label></div><button type="button" title="Move up" aria-label="Move up" disabled={i===0} onClick={()=>reorder(s.id,i-1)} className={action}><ArrowUp className="h-4 w-4"/></button><button type="button" title="Move down" aria-label="Move down" disabled={i===settings.slides.length-1} onClick={()=>reorder(s.id,i+1)} className={action}><ArrowDown className="h-4 w-4"/></button><button type="button" title="Delete" aria-label="Delete slide" onClick={()=>patch({slides:settings.slides.filter(x=>x.id!==s.id)})} className={action}><Trash2 className="h-4 w-4 text-rose-600"/></button></div>
      <label className="block text-xs">Title / image description<input maxLength={150} value={s.title} onChange={e=>update(s.id,{title:e.target.value})} className="mt-1 block w-full rounded border border-slate-200 p-2"/></label>
      <label className="block text-xs">Website link (optional)<input key={s.id+'-href'} defaultValue={s.href} onBlur={e=>{const input=e.currentTarget.value.trim(),safe=safeSlideHref(input);if(input&&!safe){setError('Use a valid krishansir.online learning page link.');e.currentTarget.value=s.href;return;}setError('');e.currentTarget.value=safe;update(s.id,{href:safe});}} placeholder="/online-tests/?testId=..." className="mt-1 block w-full rounded border border-slate-200 p-2"/></label>
      <label className="block text-xs font-semibold">Replace image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';void upload(file,s.id);}} className="mt-1 block max-w-full text-xs"/></label>
    </article>)}
    <p className="text-xs text-slate-500">Save Draft → Publish Live. Removed images may remain in archived website configuration history.</p>
  </fieldset>;
};
