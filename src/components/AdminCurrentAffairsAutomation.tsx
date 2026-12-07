import automationStatus from '../data/currentAffairsStatus.json';
import React from 'react';
import { AUTOMATIC_AFFAIRS } from '../data/automaticAffairsArchive';
import { AUTOMATIC_QUESTIONS } from '../data/automaticAwareness';
import { DAILY_AFFAIRS } from '../data/dailyCurrentAffairs';
import { GK_ENTRIES } from '../data/generalAwareness';
import { OBSERVANCE_GK } from '../data/observanceGK';
const formatAutomationTime=(value:string|null,locale:string='en-IN')=>value?new Intl.DateTimeFormat(locale,{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'—';
const repo='https://github.com/tcoe96096/krishansironline';
const workflow=repo+'/actions/workflows/current-affairs-rss.yml';
const variables=repo+'/settings/variables/actions';
export function AdminCurrentAffairsAutomation({demoMode=false}:{demoMode?:boolean}) {
 const coverage=React.useMemo(()=>{
  const unique=new Map<string,{languages:Set<string>;details:Set<string>}>();
  const dates=new Set<string>();
  const categories=new Set<string>();
  const months=new Map<string,number>();
  for(const item of AUTOMATIC_AFFAIRS){
   dates.add(item.date);
   categories.add(item.category);
   const month=item.date.slice(0,7);
   months.set(month,(months.get(month)||0)+1);
   const key=item.sourceLinks.en||item.sourceLinks.hi||item.sourceUrl;
   const entry=unique.get(key)||{languages:new Set<string>(),details:new Set<string>()};
   for(const lang of item.languages){
    entry.languages.add(lang);
    if(item.summary[lang].startsWith(lang==='en'?'Official source excerpt: ':'मूल सरकारी विज्ञप्ति का अंश: '))entry.details.add(lang);
   }
   unique.set(key,entry);
  }
  const editions=[...unique.values()];
  const sortedDates=[...dates].sort();
  return {oldest:sortedDates[0]||'',latest:sortedDates[sortedDates.length-1]||'',days:dates.size,categories:categories.size,records:unique.size,bilingual:editions.filter(x=>x.languages.size===2).length,details:editions.filter(x=>x.details.size>0).length,months:[...months].sort(([a],[b])=>a.localeCompare(b))};
 },[]);
 const latest=coverage.latest;
 const metrics=[
  ['Independent official records',AUTOMATIC_AFFAIRS.length],
  ['Reviewed current affairs',DAILY_AFFAIRS.length],
  ['Automatic practice questions',AUTOMATIC_QUESTIONS.length],
  ['Static GK questions',GK_ENTRIES.length+OBSERVANCE_GK.length],
 ];
 const linkClass='rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-bold text-sky-900 hover:bg-sky-100';
 return <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4" aria-label="Current Affairs & General Awareness automation">
  <header><h2 className="text-lg font-extrabold text-slate-900">Current Affairs &amp; General Awareness</h2><p className="text-xs text-slate-600 mt-1">Independent automation · GitHub Pages · No OpenAI API</p></header>
  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">{metrics.map(([label,value])=><div key={label} className="rounded-lg border border-slate-200 bg-slate-50 p-3"><p className="text-xs text-slate-600">{label}</p><p className="text-xl font-bold text-sky-900">{demoMode?'—':value}</p></div>)}</div>
  <dl className="grid grid-cols-2 gap-2 text-sm"><dt className="text-slate-600">Scheduled time</dt><dd className="font-bold">07:00 IST (daily)</dd><dt className="text-slate-600">Latest published source date</dt><dd className="font-bold">{demoMode?'—':latest||'No records'}</dd><dt className="text-slate-600">Last successful collection (IST)</dt><dd className="font-bold">{demoMode?'—':formatAutomationTime(automationStatus.lastSuccessfulAt)}</dd><dt className="text-slate-600">Latest attempt (IST)</dt><dd>{demoMode?'—':formatAutomationTime(automationStatus.lastAttemptAt)}{!demoMode&&' · '+automationStatus.status}</dd><dt className="text-slate-600">Control status</dt><dd>Verify in GitHub settings</dd></dl>
  {!demoMode&&<details open className="rounded-xl border border-slate-200 p-3 space-y-3">
   <summary className="font-bold text-sm cursor-pointer">Archive coverage &amp; content quality</summary>
   <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
    {([['Date range',coverage.oldest+' — '+coverage.latest],['Dates covered',coverage.days],['Topic categories',coverage.categories],['Source-link groups',coverage.records],['Confirmed bilingual groups',coverage.bilingual],['Groups with source excerpts',coverage.details]] as const).map(([label,value])=><div key={label} className="bg-slate-50 rounded-lg p-2"><dt className="text-slate-600">{label}</dt><dd className="font-bold text-slate-900 mt-1">{value}</dd></div>)}
   </dl>
   <div><div className="flex justify-between text-xs mb-1"><span>Source excerpt coverage</span><span>{coverage.details}/{coverage.records}</span></div><progress aria-label="Source excerpt coverage" className="w-full h-2 accent-sky-800" value={coverage.details} max={Math.max(1,coverage.records)}/></div>
   <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{coverage.months.map(([month,count])=><div key={month} className="border rounded p-2 text-xs flex justify-between"><span>{month}</span><strong>{count}</strong></div>)}</div>
   <p className="text-xs text-slate-600">Source-link groups merge known language pairs only; they are not a count of distinct events. Excerpts are short official source passages, not reviewed analytical summaries. Experimental machine translation is not displayed.</p>
  </details>}
  <p className="text-xs text-slate-600">Counts and automation timestamps reflect the published website bundle. The latest source date is separate from the last successful collection time.</p>
  {!demoMode&&<><div className="flex flex-wrap gap-2">
   <a href={workflow} target="_blank" rel="noopener noreferrer" className={linkClass}>Update Now / Run workflow ↗</a>
   <a href={variables} target="_blank" rel="noopener noreferrer" className={linkClass}>ON / OFF Settings ↗</a>
   <a href={workflow} target="_blank" rel="noopener noreferrer" className={linkClass}>Run history &amp; errors ↗</a>
   <a href="/current-affairs/" className={linkClass}>Open published section ↗</a>
  </div><p className="text-xs leading-relaxed text-slate-600">Update Now: open Actions, select Run workflow on main. To pause only this collector, set repository Actions variable <code>KSOL_RSS_ENABLED</code> to <code>false</code>; set it to <code>true</code> to resume. These operations require GitHub authorization. No GitHub token is stored in the browser. Existing reviewed content remains visible when paused.</p></>}
  {demoMode&&<p className="text-xs text-slate-500">Demo mode: management links disabled.</p>}
 </section>;
}
