import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, Loader2, Send, RefreshCw, Trash2, Users } from 'lucide-react';
import { requireSupabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

type NotificationRow = {
  id: string;
  title: { en?: string; hi?: string };
  body: { en?: string; hi?: string };
  target_class: string | null;
  source_type: string;
  published_at: string;
  created_at: string;
  priority: 'normal'|'important'|'urgent';
  scheduled_at: string;
  expires_at: string | null;
};
type ReadCount = Record<string, number>;

const inputClass = 'w-full min-w-0 rounded-sm border border-blue-200 bg-white px-2 py-1.5 text-xs text-slate-800 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100';
const labelClass = 'mb-1 block text-[11px] font-bold text-slate-600';

export const AdminNotificationManagement: React.FC<{ demoMode?: boolean }> = ({ demoMode = false }) => {
  const { user } = useAuth();
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [view,setView]=useState<'compose'|'history'>('compose');
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState('all');
  const [previewLang,setPreviewLang]=useState<'hi'|'en'>('hi');
  const [readCounts, setReadCounts] = useState<ReadCount>({});
  const [titleEn, setTitleEn] = useState('');
  const [titleHi, setTitleHi] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [bodyHi, setBodyHi] = useState('');
  const [targetClass, setTargetClass] = useState('');
  const [priority, setPriority] = useState<'normal'|'important'|'urgent'>('normal');
  const [scheduledAt, setScheduledAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadRows = useCallback(async () => {
    if (demoMode) { setRows([]); setLoading(false); return; }
    setLoading(true);
    setError('');
    try {
      const client = requireSupabase();
      const [notifications, receipts] = await Promise.all([
        client.from('student_notifications')
          .select('id,title,body,target_class,source_type,published_at,created_at,priority,scheduled_at,expires_at')
          .order('published_at', { ascending: false }).limit(100),
        client.from('student_notification_reads').select('notification_id'),
      ]);
      if (notifications.error) throw notifications.error;
      if (receipts.error) throw receipts.error;
      const counts: ReadCount = {};
      (receipts.data ?? []).forEach((receipt: { notification_id: string }) => {
        counts[receipt.notification_id] = (counts[receipt.notification_id] || 0) + 1;
      });
      setRows((notifications.data ?? []) as NotificationRow[]);
      setReadCounts(counts);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'सूचनाएँ लोड नहीं हो सकीं।');
    } finally {
      setLoading(false);
    }
  }, [demoMode]);

  useEffect(() => { void loadRows(); }, [loadRows]);

  const sendNotification = async (event: React.FormEvent) => {
    event.preventDefault();
    if (demoMode) return;
    if (!titleEn.trim() && !titleHi.trim()) { setError('सूचना का शीर्षक दर्ज करें।'); return; }
    if (!bodyEn.trim() && !bodyHi.trim()) { setError('सूचना का विवरण दर्ज करें।'); return; }
    if (scheduledAt && expiresAt && new Date(expiresAt).getTime() <= new Date(scheduledAt).getTime()) {
      setError('Expiry time, Schedule time के बाद होना चाहिए।');
      return;
    }
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const { error: insertError } = await requireSupabase().from('student_notifications').insert({
        title: { en: titleEn.trim(), hi: titleHi.trim() },
        body: { en: bodyEn.trim(), hi: bodyHi.trim() },
        target_class: targetClass || null,
        source_type: 'manual',
        created_by: user?.id ?? null,
        published_at: scheduledAt ? new Date(scheduledAt).toISOString() : new Date().toISOString(),
        scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : new Date().toISOString(),
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
        priority,
      });
      if (insertError) throw insertError;
      setTitleEn(''); setTitleHi(''); setBodyEn(''); setBodyHi(''); setTargetClass(''); setPriority('normal'); setScheduledAt(''); setExpiresAt('');
      setMessage(scheduledAt
        ? 'सूचना निर्धारित समय के लिए schedule हो गई है। उस समय विद्यार्थियों को दिखाई देगी।'
        : 'सूचना सफलतापूर्वक विद्यार्थियों को भेज दी गई।');
      setView('history');
      await loadRows();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'सूचना भेजी नहीं जा सकी।');
    } finally {
      setSaving(false);
    }
  };

  const deleteNotification = async (row: NotificationRow) => {
    if (!window.confirm('क्या आप इस सूचना को सभी विद्यार्थियों की सूची से हटाना चाहते हैं?')) return;
    const { error: deleteError } = await requireSupabase().from('student_notifications').delete().eq('id', row.id);
    if (deleteError) setError(deleteError.message);
    else { setMessage('सूचना हटा दी गई।'); await loadRows(); }
  };

  const localize = (value: { en?: string; hi?: string }, fallback = '') => value?.hi || value?.en || fallback;

  if (demoMode) return <section className="rounded-2xl border border-slate-200 bg-white p-5"><h3 className="font-extrabold text-slate-900">Student Notifications · Preview</h3><p className="mt-2 text-sm text-slate-500">Demo Preview में कोई Database read/write नहीं होगा।</p></section>;

  const statusOf=(row:NotificationRow)=>row.expires_at&&Date.parse(row.expires_at)<=Date.now()?'Expired':Date.parse(row.scheduled_at||row.published_at)>Date.now()?'Scheduled':'Published';
  const visibleRows=rows.filter(row=>(filter==='all'||statusOf(row)===filter)&&[row.title?.hi,row.title?.en,row.body?.hi,row.body?.en,row.target_class,row.priority].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const metrics=[['Loaded notifications',rows.length,'#78bfff'],['Published',rows.filter(r=>statusOf(r)==='Published').length,'#65e3b7'],['Scheduled',rows.filter(r=>statusOf(r)==='Scheduled').length,'#78bfff'],['Expired',rows.filter(r=>statusOf(r)==='Expired').length,'#f7cb75']] as const;
  return <section className="min-w-0 space-y-2">
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200 bg-white px-2 py-1.5"><div><h3 className="text-base font-extrabold text-blue-950">विद्यार्थी सूचनाएँ</h3><p className="text-[10px] uppercase tracking-wide text-blue-700">Digital Notification Control Center</p></div><button onClick={()=>void loadRows()} disabled={loading||saving} className="flex items-center gap-1 border border-blue-200 px-2 py-1.5 text-xs font-bold text-blue-900"><RefreshCw className={'h-4 w-4 '+(loading?'animate-spin':'')}/>Refresh</button></header>
    <div className="grid grid-cols-2 divide-x divide-white/20 bg-gradient-to-br from-[#0c274a] to-[#153e70] sm:grid-cols-4">{metrics.map(([label,n,color])=><div key={label} className="flex items-center justify-center gap-2 px-2 py-2"><svg viewBox="0 0 76 76" className="h-16 w-16 shrink-0" role="img" aria-label={label+': '+(loading||error?'unavailable':n)}><circle cx="38" cy="38" r="30" fill="#0b2444" stroke={color} strokeWidth="3"/><circle cx="38" cy="38" r="24" fill="none" stroke="#41658b"/><text x="38" y="44" textAnchor="middle" fill="#fff" fontSize="19" fontWeight="bold">{loading?'…':error?'—':n}</text></svg><span className="text-xs font-bold text-blue-100">{label}</span></div>)}</div>
    <nav aria-label="Notification workspace" className="flex border-b border-blue-200 bg-white">{([['compose','Create Notification'],['history','Notification History']] as const).map(([id,label])=><button key={id} type="button" disabled={saving} aria-pressed={view===id} onClick={()=>setView(id)} className={'border-b-2 px-3 py-2 text-xs font-bold '+(view===id?'border-blue-600 bg-blue-50 text-blue-900':'border-transparent text-slate-600')}>{label}</button>)}</nav>
    {(error||message)&&<p role="status" className={'border-l-2 p-2 text-xs '+(error?'border-rose-500 bg-rose-50 text-rose-700':'border-emerald-500 bg-emerald-50 text-emerald-700')}>{error||message}</p>}
    <form hidden={view!=='compose'} onSubmit={sendNotification} className="border border-blue-200 bg-white"><div className="grid min-w-0 lg:grid-cols-[minmax(0,1fr)_260px]"><div className="min-w-0 p-2"><h4 className="-mx-2 -mt-2 mb-2 flex items-center gap-1 bg-[#173e70] px-2 py-2 text-xs font-bold text-white"><BellRing className="h-4 w-4"/> BILINGUAL NOTIFICATION EDITOR</h4><div className="grid gap-2 md:grid-cols-2">
      <label><span className={labelClass}>Title · English</span><input className={inputClass} value={titleEn} onChange={e=>setTitleEn(e.target.value)}/></label>
      <label><span className={labelClass}>शीर्षक · हिन्दी</span><input className={inputClass} value={titleHi} onChange={e=>setTitleHi(e.target.value)}/></label>
      <label><span className={labelClass}>Description · English</span><textarea className={inputClass} rows={4} value={bodyEn} onChange={e=>setBodyEn(e.target.value)}/></label>
      <label><span className={labelClass}>विवरण · हिन्दी</span><textarea className={inputClass} rows={4} value={bodyHi} onChange={e=>setBodyHi(e.target.value)}/></label></div>
      <div className="mt-2 border border-blue-200 bg-[#edf3fa]"><div className="flex items-center justify-between bg-[#173e70] px-2 py-1.5 text-xs font-bold text-white">NOTIFICATION PREVIEW · Not sent<div className="flex gap-1">{(['hi','en'] as const).map(l=><button key={l} type="button" aria-pressed={previewLang===l} onClick={()=>setPreviewLang(l)} className={'px-2 py-0.5 '+(previewLang===l?'bg-white text-blue-900':'text-blue-100')}>{l==='hi'?'हिन्दी':'English'}</button>)}</div></div><div className="p-2 text-xs"><p className="break-words font-bold text-blue-950">{(previewLang==='hi'?titleHi:titleEn)||'Untitled'}</p><p className="mt-1 whitespace-pre-wrap break-words text-slate-600">{previewLang==='hi'?bodyHi:bodyEn}</p><p className="mt-1 text-[10px] text-blue-700">{targetClass?'Class '+targetClass:'All Classes'} · {priority}</p></div></div></div>
      <aside className="min-w-0 space-y-2 border-l border-blue-200 bg-[#edf3fa] p-2"><h4 className="-mx-2 -mt-2 bg-[#102d54] px-2 py-2 text-xs font-bold text-white">DELIVERY INSPECTOR</h4><label className="block"><span className={labelClass}>Target audience</span><select className={inputClass} value={targetClass} onChange={e=>setTargetClass(e.target.value)}><option value="">सभी कक्षाएँ (6–12)</option>{['6','7','8','9','10','11','12'].map(v=><option key={v} value={v}>Class {v}</option>)}</select></label><label className="block"><span className={labelClass}>Priority</span><select className={inputClass} value={priority} onChange={e=>setPriority(e.target.value as 'normal'|'important'|'urgent')}><option value="normal">Normal</option><option value="important">Important</option><option value="urgent">Urgent</option></select></label><label className="block"><span className={labelClass}>Schedule (optional)</span><input type="datetime-local" className={inputClass} value={scheduledAt} onChange={e=>setScheduledAt(e.target.value)}/></label><label className="block"><span className={labelClass}>Expiry (optional)</span><input type="datetime-local" className={inputClass} value={expiresAt} onChange={e=>setExpiresAt(e.target.value)}/></label></aside></div>
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#102d54] px-2 py-1.5"><span className="text-xs text-blue-100">{scheduledAt?'Scheduled delivery':'Immediate delivery'} · {targetClass?'Class '+targetClass:'All Classes'}</span><div className="flex gap-1"><button type="button" disabled={saving} onClick={()=>{setTitleEn('');setTitleHi('');setBodyEn('');setBodyHi('');setTargetClass('');setPriority('normal');setScheduledAt('');setExpiresAt('');}} className="bg-white px-2 py-1.5 text-xs font-bold text-blue-900">Clear</button><button type="submit" disabled={saving} className="flex items-center gap-1 bg-[#327dcc] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{saving?<Loader2 className="h-4 w-4 animate-spin"/>:<Send className="h-4 w-4"/>}{saving?'Sending…':scheduledAt?'Schedule Announcement':'Send Announcement'}</button></div></div></form>
    {view==='history'&&<div className="border border-blue-200 bg-white"><h4 className="bg-[#173e70] px-2 py-2 text-xs font-bold text-white">NOTIFICATION HISTORY · Manual + Automatic</h4><div className="flex flex-wrap gap-1 bg-blue-50 p-2"><input className={inputClass+' max-w-xs'} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search notifications" aria-label="Search notifications"/><select className={inputClass+' max-w-[150px]'} value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filter notification status">{['all','Published','Scheduled','Expired'].map(x=><option key={x} value={x}>{x==='all'?'All statuses':x}</option>)}</select></div>{loading?<p className="p-3 text-xs">Loading…</p>:error?<p className="p-3 text-xs text-rose-700">Unable to verify history. Refresh to retry.</p>:!visibleRows.length?<p className="p-3 text-xs">No matching notifications.</p>:<div className="max-h-[60vh] overflow-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead><tr className="sticky top-0 bg-[#173e70] text-white">{['Notification','Audience / Priority','Status / Time','Read','Action'].map(h=><th key={h} className="px-2">{h}</th>)}</tr></thead><tbody className="divide-y divide-blue-100">{visibleRows.map(row=><tr key={row.id} className="even:bg-blue-50/50"><td className="max-w-[280px] px-2"><p className="break-words font-bold text-blue-950">{localize(row.title,'Untitled')}</p><p className="line-clamp-2 text-[10px] text-slate-600">{localize(row.body)}</p></td><td className="px-2">{row.target_class?'Class '+row.target_class:'All Classes'}<p className="text-[10px] text-slate-600">{row.source_type} · {row.priority||'normal'}</p></td><td className="px-2"><p className="font-bold">{statusOf(row)}</p><p className="text-[10px] text-slate-600">{new Date(row.scheduled_at||row.published_at).toLocaleString('en-IN')}</p></td><td className="px-2"><span className="flex items-center gap-1"><Users className="h-3.5 w-3.5"/>{readCounts[row.id]||0}</span></td><td className="px-2"><button type="button" onClick={()=>void deleteNotification(row)} className="flex items-center gap-1 text-xs font-bold text-rose-700" title="Delete notification"><Trash2 className="h-4 w-4"/>Delete</button></td></tr>)}</tbody></table></div>}</div>}
    <p className="text-[10px] text-slate-600">Latest 100 notification records. Automatic notifications and student read/unread tracking retain their existing database workflow. In-site notifications only.</p>
  </section>;
};
