import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {requireSupabase} from '../lib/supabase';
import {useLanguage} from '../context/LanguageContext';
import {Megaphone,Plus,RefreshCw,Trash2,ExternalLink,PlayCircle,Image as ImageIcon,Eye,EyeOff} from 'lucide-react';

type AdPlacement='home'|'dashboard'|'materials';
type AdType='reel'|'youtube'|'image'|'banner';
type AdRow={id:string;title:string;description:string|null;ad_type:AdType;media_url:string|null;image_url:string|null;cta_label:string;target_url:string;placement:AdPlacement;target_class:string|null;starts_at:string;ends_at:string|null;priority:number;is_active:boolean;created_at:string};
const placements:AdPlacement[]=['home','dashboard','materials'];
const localDateTime=(date=new Date())=>new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);
const emptyForm={title:'',description:'',ad_type:'reel' as AdType,media_url:'',image_url:'',cta_label:'अभी देखें',target_url:'',placement:'dashboard' as AdPlacement,target_class:'all',starts_at:localDateTime(),ends_at:'',priority:2,is_active:true};
const safeHttps=(value:string)=>{try{const url=new URL(value);return url.protocol==='https:'&&url.hostname.length>0;}catch{return false;}};
function AdMedia({type,mediaUrl,imageUrl,title}:{type:AdType;mediaUrl:string|null;imageUrl:string|null;title:string}){
 if(imageUrl&&safeHttps(imageUrl))return <img src={imageUrl} alt={title} loading="lazy" className="h-36 w-full rounded-xl bg-slate-100 object-cover"/>;
 if(type==='reel'&&mediaUrl&&/^https:\/\/(www\.|m\.)?facebook\.com\//i.test(mediaUrl))return <iframe title={title} src={'https://www.facebook.com/plugins/video.php?href='+encodeURIComponent(mediaUrl)+'&show_text=false&width=320'} loading="lazy" className="aspect-video w-full rounded-xl border-0" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen/>;
 if(type==='youtube'&&mediaUrl){const id=(()=>{try{const u=new URL(mediaUrl);return u.hostname.includes('youtu.be')?u.pathname.slice(1):u.searchParams.get('v')||u.pathname.split('/').filter(Boolean).pop()||'';}catch{return '';}})();if(/^[\w-]{11}$/.test(id))return <iframe title={title} src={'https://www.youtube-nocookie.com/embed/'+id} loading="lazy" className="aspect-video w-full rounded-xl border-0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen/>;}
 return <a href={mediaUrl||'#'} target="_blank" rel="noopener noreferrer" className="flex h-36 w-full flex-col items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-violet-950 via-indigo-800 to-fuchsia-700 text-white"><PlayCircle className="h-10 w-10"/><span className="text-sm font-bold">{type==='reel'?'Open Reel / Short':'Promotion'}</span></a>;
}

export function FloatingAdvertisement({placement,classLevel}:{placement:AdPlacement;classLevel?:string}){
 const {language}=useLanguage();
 const en=language==='en';
 const [ad,setAd]=useState<AdRow|null>(null);
 const [visible,setVisible]=useState(false);
 const [closed,setClosed]=useState(false);
 useEffect(()=>{
  let active=true;
  const dismissedKey='ksol-ad-dismissed:'+placement;
  try{if(sessionStorage.getItem(dismissedKey)==='1'){setClosed(true);return;}}catch{}
  void Promise.resolve(requireSupabase().from('ksol_advertisements').select('id,title,description,ad_type,media_url,image_url,cta_label,target_url,placement,target_class,starts_at,ends_at,priority,is_active,created_at').eq('placement',placement).eq('is_active',true).order('priority',{ascending:false}).limit(20)).then(({data,error})=>{
   if(!active||error||!Array.isArray(data))return;
   const now=Date.now();
   const rows=(data as AdRow[]).filter(row=>Date.parse(row.starts_at)<=now&&(!row.ends_at||Date.parse(row.ends_at)>now)&&(!row.target_class||row.target_class===classLevel));
   if(rows.length)setAd(rows[0]);
  }).catch(()=>{});
  return()=>{active=false;};
 },[placement,classLevel]);
 useEffect(()=>{if(!ad||closed)return;const timer=window.setTimeout(()=>setVisible(true),4500);return()=>window.clearTimeout(timer);},[ad,closed]);
 const dismiss=()=>{setVisible(false);setClosed(true);try{sessionStorage.setItem('ksol-ad-dismissed:'+placement,'1');}catch{}};
 if(!ad||!visible||closed)return null;
 return <aside aria-label={en?'Sponsored promotion':'प्रायोजित विज्ञापन'} className="fixed bottom-4 right-3 z-[55] w-[min(340px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-violet-200 bg-white p-3 text-slate-900 shadow-2xl sm:bottom-5 sm:right-5">
  <div className="mb-2 flex items-center justify-between gap-2"><span className="rounded-full bg-violet-100 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-violet-800">{en?'Advertisement':'विज्ञापन'}</span><button type="button" onClick={dismiss} aria-label={en?'Close advertisement':'विज्ञापन बंद करें'} className="rounded-full p-1 text-slate-500 hover:bg-slate-100">×</button></div>
  <AdMedia type={ad.ad_type} mediaUrl={ad.media_url} imageUrl={ad.image_url} title={ad.title}/>
  <h3 className="mt-2 text-sm font-extrabold">{ad.title}</h3>
  {ad.description&&<p className="mt-1 line-clamp-2 text-xs text-slate-600">{ad.description}</p>}
  <a href={ad.target_url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-violet-800 px-3 py-2 text-sm font-bold text-white hover:bg-violet-900">{ad.cta_label|| (en?'Learn more':'अधिक जानें')}<ExternalLink className="h-4 w-4"/></a>
 </aside>;
}

export function AdminAdvertisementManager(){
 const [rows,setRows]=useState<AdRow[]>([]);
 const [form,setForm]=useState({...emptyForm});
 const [editing,setEditing]=useState<string|null>(null);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const fetchRows=useCallback(async()=>{setLoading(true);setError('');try{const {data,error}=await requireSupabase().from('ksol_advertisements').select('*').order('created_at',{ascending:false}).limit(100);if(error)throw error;setRows((data||[]) as AdRow[]);}catch(e){setError(e instanceof Error?e.message:'विज्ञापन सूची लोड नहीं हुई।');}finally{setLoading(false);}},[]);
 useEffect(()=>{void fetchRows();},[fetchRows]);
 const activeCount=useMemo(()=>rows.filter(row=>row.is_active).length,[rows]);
 const setField=(key:keyof typeof emptyForm,value:string|number|boolean)=>setForm(old=>({...old,[key]:value}));
 const reset=()=>{setForm({...emptyForm});setEditing(null);};
 const save=async(e:React.FormEvent)=>{e.preventDefault();setError('');setNotice('');if(!form.title.trim()||!safeHttps(form.target_url)){setError('शीर्षक और HTTPS Action Link आवश्यक हैं।');return;}if(form.media_url&&!safeHttps(form.media_url)){setError('Media URL HTTPS होना चाहिए।');return;}if(form.image_url&&!safeHttps(form.image_url)){setError('Image URL HTTPS होना चाहिए।');return;}if(form.ends_at&&new Date(form.ends_at)<=new Date(form.starts_at)){setError('समाप्ति समय, प्रारंभ समय के बाद होना चाहिए।');return;}setSaving(true);try{const client=requireSupabase();const identity=await client.auth.getUser();if(identity.error||!identity.data.user)throw Error('Admin session unavailable');const payload={...(editing?{}:{created_by:identity.data.user.id}),title:form.title.trim(),description:form.description.trim()||null,ad_type:form.ad_type,media_url:form.media_url.trim()||null,image_url:form.image_url.trim()||null,cta_label:form.cta_label.trim()||'अभी देखें',target_url:form.target_url.trim(),placement:form.placement,target_class:form.target_class==='all'?null:form.target_class,starts_at:new Date(form.starts_at).toISOString(),ends_at:form.ends_at?new Date(form.ends_at).toISOString():null,priority:Number(form.priority),is_active:form.is_active};const result=editing?await client.from('ksol_advertisements').update(payload).eq('id',editing):await client.from('ksol_advertisements').insert(payload);if(result.error)throw result.error;setNotice('विज्ञापन सेव हो गया।');reset();await fetchRows();}catch(e){setError(e instanceof Error?e.message:'विज्ञापन सेव नहीं हुआ।');}finally{setSaving(false);}};
 const edit=(row:AdRow)=>{setEditing(row.id);setForm({title:row.title,description:row.description||'',ad_type:row.ad_type,media_url:row.media_url||'',image_url:row.image_url||'',cta_label:row.cta_label,target_url:row.target_url,placement:row.placement,target_class:row.target_class||'all',starts_at:localDateTime(new Date(row.starts_at)),ends_at:row.ends_at?localDateTime(new Date(row.ends_at)):'',priority:row.priority,is_active:row.is_active});window.scrollTo({top:0,behavior:'smooth'});};
 const toggle=async(row:AdRow)=>{const {error}=await requireSupabase().from('ksol_advertisements').update({is_active:!row.is_active}).eq('id',row.id);if(error)setError(error.message);else await fetchRows();};
 const remove=async(row:AdRow)=>{if(!window.confirm('क्या यह विज्ञापन हटाना चाहते हैं?'))return;const {error}=await requireSupabase().from('ksol_advertisements').delete().eq('id',row.id);if(error)setError(error.message);else await fetchRows();};
 return <section className="space-y-4">
  <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-violet-950 to-indigo-800 p-4 text-white"><div><p className="text-xs font-bold uppercase tracking-widest text-violet-200">Promotion Control Centre</p><h2 className="mt-1 text-xl font-extrabold">Advertisement Manager</h2><p className="mt-1 text-xs text-violet-100">Floating Ads · Reels · Posters · Homepage Banners</p><p className="mt-2 max-w-2xl text-xs text-violet-100">यहाँ विज्ञापन का स्थान और लक्षित कक्षा चुनें। Subject/Chapter की जरूरत नहीं है—वे केवल Study Materials की Video Library के लिए हैं।</p></div><div className="rounded-xl bg-white/10 px-4 py-2 text-center"><p className="text-2xl font-black">{activeCount}</p><p className="text-[10px] text-violet-100">Active Ads</p></div></header>
  <form onSubmit={save} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
   <div className="flex items-center justify-between"><h3 className="font-extrabold text-slate-900">{editing?'विज्ञापन संपादित करें':'नया विज्ञापन जोड़ें'}</h3><button type="button" onClick={()=>void fetchRows()} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold"><RefreshCw className="h-3.5 w-3.5"/> Refresh</button></div>
   <div className="grid gap-3 sm:grid-cols-2">
    <label className="text-xs font-bold text-slate-700">विज्ञापन शीर्षक<input required value={form.title} onChange={e=>setField('title',e.target.value)} maxLength={120} className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"/></label>
    <label className="text-xs font-bold text-slate-700">प्रकार<select value={form.ad_type} onChange={e=>setField('ad_type',e.target.value)} className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"><option value="reel">Facebook Reel / Short</option><option value="youtube">YouTube Video</option><option value="image">Poster / Image</option><option value="banner">Banner</option></select></label>
    <label className="text-xs font-bold text-slate-700 sm:col-span-2">विवरण<textarea value={form.description} onChange={e=>setField('description',e.target.value)} maxLength={500} rows={2} className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"/></label>
    <label className="text-xs font-bold text-slate-700 sm:col-span-2">Reel / Video URL<input value={form.media_url} onChange={e=>setField('media_url',e.target.value)} placeholder="https://..." className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"/></label>
    <label className="text-xs font-bold text-slate-700 sm:col-span-2">Poster / Image URL<input value={form.image_url} onChange={e=>setField('image_url',e.target.value)} placeholder="https://..." className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"/></label>
    <label className="text-xs font-bold text-slate-700">कहाँ दिखे?<select value={form.placement} onChange={e=>setField('placement',e.target.value)} className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"><option value="home">Homepage</option><option value="dashboard">Student Dashboard</option><option value="materials">Study Materials</option></select></label>
    <label className="text-xs font-bold text-slate-700">कक्षा<select value={form.target_class} onChange={e=>setField('target_class',e.target.value)} className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"><option value="all">सभी कक्षाएँ</option>{['6','7','8','9','10','11','12'].map(v=><option key={v} value={v}>कक्षा {v}</option>)}</select></label>
    <label className="text-xs font-bold text-slate-700">Action Link (HTTPS)<input required value={form.target_url} onChange={e=>setField('target_url',e.target.value)} placeholder="https://..." className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"/></label>
    <label className="text-xs font-bold text-slate-700">Button Text<input value={form.cta_label} onChange={e=>setField('cta_label',e.target.value)} maxLength={40} className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"/></label>
    <label className="text-xs font-bold text-slate-700">शुरुआत<input type="datetime-local" required value={form.starts_at} onChange={e=>setField('starts_at',e.target.value)} className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"/></label>
    <label className="text-xs font-bold text-slate-700">समाप्ति (वैकल्पिक)<input type="datetime-local" value={form.ends_at} onChange={e=>setField('ends_at',e.target.value)} className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"/></label>
    <label className="text-xs font-bold text-slate-700">Priority<select value={form.priority} onChange={e=>setField('priority',Number(e.target.value))} className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"><option value={1}>Normal</option><option value={2}>Important</option><option value={3}>High</option></select></label>
    <label className="flex items-center gap-2 self-end rounded-lg bg-slate-50 p-3 text-sm font-bold"><input type="checkbox" checked={form.is_active} onChange={e=>setField('is_active',e.target.checked)}/> विज्ञापन सक्रिय करें</label>
   </div>
   {error&&<p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs text-rose-800">{error}</p>}{notice&&<p role="status" className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</p>}
   <div className="flex flex-wrap gap-2"><button disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-violet-800 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Plus className="h-4 w-4"/>{saving?'सेव हो रहा है…':editing?'Update Advertisement':'Save Advertisement'}</button>{editing&&<button type="button" onClick={reset} className="min-h-11 rounded-xl border px-4 py-2 text-sm font-bold">Cancel</button>}</div>
  </form>
  <section className="space-y-2"><div className="flex items-center justify-between"><h3 className="font-extrabold text-slate-900">सभी विज्ञापन ({rows.length})</h3><span className="text-xs text-slate-500">Active: {activeCount}</span></div>{loading?<p className="rounded-xl border p-5 text-sm text-slate-500">विज्ञापन लोड हो रहे हैं…</p>:rows.length===0?<p className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">अभी कोई विज्ञापन नहीं है। ऊपर से पहला विज्ञापन जोड़ें।</p>:rows.map(row=><article key={row.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-800">{row.ad_type==='image'?<ImageIcon/>:<Megaphone/>}</div><div className="min-w-0 flex-1"><h4 className="truncate text-sm font-bold text-slate-900">{row.title}</h4><p className="text-xs text-slate-500">{row.placement} · {row.ad_type} · Priority {row.priority}</p><p className="text-[10px] text-slate-400">{new Date(row.starts_at).toLocaleString('en-IN')} {row.ends_at?'– '+new Date(row.ends_at).toLocaleString('en-IN'):''}</p></div><span className={'rounded-full px-2 py-1 text-[10px] font-bold '+(row.is_active?'bg-emerald-100 text-emerald-800':'bg-slate-100 text-slate-600')}>{row.is_active?'Active':'Off'}</span><div className="flex gap-1"><button type="button" onClick={()=>edit(row)} className="rounded-lg border px-3 py-2 text-xs font-bold">Edit</button><button type="button" onClick={()=>void toggle(row)} aria-label={row.is_active?'Deactivate':'Activate'} className="rounded-lg border p-2">{row.is_active?<EyeOff className="h-4 w-4"/>:<Eye className="h-4 w-4"/>}</button><button type="button" onClick={()=>void remove(row)} aria-label="Delete advertisement" className="rounded-lg border p-2 text-rose-700"><Trash2 className="h-4 w-4"/></button></div></article>)}</section>
 </section>;
}
