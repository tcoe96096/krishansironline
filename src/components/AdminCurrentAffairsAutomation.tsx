import React from 'react';
import { AUTOMATIC_AFFAIRS } from '../data/automaticCurrentAffairs';
import { AUTOMATIC_QUESTIONS } from '../data/automaticAwareness';
import { DAILY_AFFAIRS } from '../data/dailyCurrentAffairs';
import { GK_ENTRIES } from '../data/generalAwareness';
import { OBSERVANCE_GK } from '../data/observanceGK';
const repo='https://github.com/tcoe96096/krishansironline';
const workflow=repo+'/actions/workflows/current-affairs-rss.yml';
const variables=repo+'/settings/variables/actions';
export function AdminCurrentAffairsAutomation({demoMode=false}:{demoMode?:boolean}) {
 const latest=AUTOMATIC_AFFAIRS.reduce((date,item)=>item.date>date?item.date:date,'');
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
  <dl className="grid grid-cols-2 gap-2 text-sm"><dt className="text-slate-600">Scheduled time</dt><dd className="font-bold">07:00 IST (daily)</dd><dt className="text-slate-600">Latest published source date</dt><dd className="font-bold">{demoMode?'—':latest||'No records'}</dd><dt className="text-slate-600">Control status</dt><dd>Verify in GitHub settings</dd></dl>
  <p className="text-xs text-slate-600">Counts reflect the published website bundle, not the current live workflow state. Latest source date is not the last execution time.</p>
  {!demoMode&&<><div className="flex flex-wrap gap-2">
   <a href={workflow} target="_blank" rel="noopener noreferrer" className={linkClass}>Update Now / Run workflow ↗</a>
   <a href={variables} target="_blank" rel="noopener noreferrer" className={linkClass}>ON / OFF Settings ↗</a>
   <a href={workflow} target="_blank" rel="noopener noreferrer" className={linkClass}>Run history &amp; errors ↗</a>
   <a href="/current-affairs/" className={linkClass}>Open published section ↗</a>
  </div><p className="text-xs leading-relaxed text-slate-600">Update Now: open Actions, select Run workflow on main. To pause only this collector, set repository Actions variable <code>KSOL_RSS_ENABLED</code> to <code>false</code>; set it to <code>true</code> to resume. These operations require GitHub authorization. No GitHub token is stored in the browser. Existing reviewed content remains visible when paused.</p></>}
  {demoMode&&<p className="text-xs text-slate-500">Demo mode: management links disabled.</p>}
 </section>;
}
