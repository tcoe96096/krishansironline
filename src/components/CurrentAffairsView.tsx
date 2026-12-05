import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { DAILY_AFFAIRS } from '../data/dailyCurrentAffairs';
import { Calendar, Globe, Sparkles } from 'lucide-react';

const categories = [
  ['all','All Updates','सभी'],
  ['National','National','राष्ट्रीय'],
  ['Haryana State','Haryana','हरियाणा'],
  ['International','International','अंतरराष्ट्रीय'],
  ['Constitution & Polity','Polity','राजव्यवस्था'],
  ['Education & Science','Education & Science','शिक्षा एवं विज्ञान'],
  ['Economy','Economy','अर्थव्यवस्था'],
  ['Environment','Environment','पर्यावरण'],
  ['Sports','Sports','खेल'],
  ['Culture','Culture','संस्कृति'],
  ['Important Days','Important Days','महत्वपूर्ण दिवस'],
];
type Edition = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'halfyearly' | 'yearly';
const editions: {key: Edition; en: string; hi: string}[] = [
  {key:'daily',en:'Daily',hi:'दैनिक'},
  {key:'weekly',en:'Weekly',hi:'साप्ताहिक'},
  {key:'monthly',en:'Monthly',hi:'मासिक'},
  {key:'quarterly',en:'Quarterly',hi:'त्रैमासिक'},
  {key:'halfyearly',en:'Half-yearly',hi:'अर्धवार्षिक'},
  {key:'yearly',en:'Yearly',hi:'वार्षिक'},
];
const shiftDate = (iso: string, days: number) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0,10);
};
const periodKey = (iso: string, edition: Edition) => {
  if (edition === 'yearly') return iso.slice(0,4);
  if (edition === 'quarterly' || edition === 'halfyearly') {
    const span = edition === 'quarterly' ? 3 : 6;
    const month = Number(iso.slice(5,7));
    const start = Math.floor((month-1)/span)*span+1;
    return iso.slice(0,4)+'-'+String(start).padStart(2,'0');
  }
  if (edition === 'monthly') return iso.slice(0,7);
  if (edition === 'weekly') {
    const weekday = new Date(iso + 'T00:00:00Z').getUTCDay();
    return shiftDate(iso, -((weekday + 6) % 7));
  }
  return iso;
};
const periodLabel = (key: string, edition: Edition, en: boolean) => {
  if (edition === 'yearly') return key;
  const locale = en ? 'en-IN' : 'hi-IN';
  const format = (iso: string) => new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(iso+'T00:00:00Z'));
  if (edition === 'quarterly' || edition === 'halfyearly') {
    const span = edition === 'quarterly' ? 3 : 6;
    const year = Number(key.slice(0,4));
    const start = Number(key.slice(5,7));
    const monthFormat = new Intl.DateTimeFormat(locale,{month:'long',timeZone:'UTC'});
    return monthFormat.format(new Date(Date.UTC(year,start-1,1)))+' – '+monthFormat.format(new Date(Date.UTC(year,start+span-2,1)))+' '+year;
  }
  if (edition === 'monthly') return new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(key+'-01T00:00:00Z'));
  if (edition === 'weekly') return format(key)+' – '+format(shiftDate(key,6));
  return format(key);
};
export const CurrentAffairsView: React.FC = () => {
  const { language } = useLanguage();
  const en = language === 'en';
  const [category, setCategory] = useState('all');
  const [edition, setEdition] = useState<Edition>('daily');
  const [date, setDate] = useState('latest');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(30);
  const items = [...DAILY_AFFAIRS].sort((a,b) => b.date.localeCompare(a.date));
  const dates = [...new Set(items.map(item => item.date))];
  const periods = [...new Set(items.map(item => periodKey(item.date, edition)))];
  const activePeriod = date === 'latest' ? periods[0] : date;
  const editionItems = items.filter(item => date === 'all' || periodKey(item.date,edition) === activePeriod);
  const currentEdition = editions.find(e => e.key === edition)!;
  const categoryCounts = new Map<string,number>();
  for (const item of editionItems) categoryCounts.set(item.category,(categoryCounts.get(item.category) || 0)+1);
  const query = search.trim().toLowerCase();
  const filtered = editionItems.filter(item =>
    (category === 'all' || item.category === category) &&
    (!query || [item.title.en,item.title.hi,item.summary.en,item.summary.hi,item.category].join(' ').toLowerCase().includes(query))
  );
  return (
    <section id="affairs" className="py-8 sm:py-10 scroll-mt-28 bg-slate-50 border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="mb-5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-sky-800">
            <Globe className="w-4 h-4" />
            <span>{en ? 'Current Affairs & GK Hub' : 'करेंट अफेयर्स एवं जीके हब'}</span>
            {dates[0] && <span className="text-slate-500">{en ? 'Latest source date: ' : 'नवीनतम स्रोत तिथि: '}{dates[0]}</span>}
          </div>
          <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 font-display">{en ? 'Current Affairs & General Awareness' : 'करेंट अफेयर्स एवं सामान्य जागरूकता'}</h2>
          <p className="mt-1 text-sm text-slate-600">{en ? 'Source-linked educational updates for school assemblies and competitive examinations.' : 'विद्यालयी प्रार्थना सभा एवं प्रतियोगी परीक्षाओं के लिए स्रोत सहित उपयोगी समाचार।'}</p>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 bg-slate-200/70 rounded-xl p-1 mb-3" role="group" aria-label={en ? 'Select edition' : 'संस्करण चुनें'}>
          {editions.map(e => <button key={e.key} type="button" aria-pressed={edition===e.key} onClick={()=>{setEdition(e.key);setDate('latest');setCategory('all');setLimit(30);}} className={`rounded-lg min-h-10 py-2 px-1 text-xs sm:text-sm font-bold break-words ${edition===e.key?'bg-sky-900 text-white shadow-sm':'text-slate-700 hover:bg-white'}`}>{en?e.en:e.hi}</button>)}
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-600 mb-3">
          <span className="font-bold text-sky-900">{en ? currentEdition.en+' edition' : currentEdition.hi+' संस्करण'} · {activePeriod && date!=='all' ? periodLabel(activePeriod,edition,en) : (en?'All archived periods':'सभी संग्रहित अवधियाँ')}</span>
          <span>{editionItems.length} {en?'updates':'समाचार'}</span>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-2 sm:p-3 mb-4 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {categories.map(([key,english,hindi]) => <button key={key} type="button" aria-pressed={category === key} onClick={() => { setCategory(key); setLimit(30); }} className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold ${category === key ? 'bg-sky-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-sky-100'}`}>{en ? english : hindi} <span className="opacity-75 tabular-nums">({key==='all'?editionItems.length:categoryCounts.get(key)||0})</span></button>)}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input type="search" aria-label={en ? 'Search current affairs' : 'समाचार खोजें'} value={search} onChange={e => {setSearch(e.target.value);setLimit(30);}} placeholder={en ? 'Search current affairs...' : 'समाचार खोजें...'} className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            <select aria-label={en ? 'Select period' : 'अवधि चुनें'} value={date} onChange={e => {setDate(e.target.value);setLimit(30);}} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="latest">{en?'Latest available edition':'नवीनतम उपलब्ध संस्करण'}</option>
              <option value="all">{en?'Full archive':'पूरा संग्रह'}</option>
              {periods.map(p => <option key={p} value={p}>{periodLabel(p,edition,en)}</option>)}
            </select>
          </div>
        </div>
        {(['quarterly','halfyearly','yearly'] as Edition[]).includes(edition) && <p className="text-xs text-slate-600 mb-2">{en ? 'Calendar-period compilation of available published updates. Earlier dates without archived news are not yet covered.' : 'निर्धारित कैलेंडर अवधि के उपलब्ध प्रकाशित समाचारों का संकलन। जिन पुरानी तारीखों का संग्रह नहीं है, वे अभी शामिल नहीं हैं।'}</p>}
        <p className="text-xs text-slate-500 mb-3">{en?'Editions compile published source-linked updates; coverage grows as verified news is added.':'संस्करणों में प्रकाशित स्रोत-सहित समाचार संकलित होते हैं; सत्यापित समाचार जुड़ने पर संग्रह बढ़ता है।'}</p>
        {!filtered.length && <p className="text-sm text-slate-600 p-4 bg-white rounded-xl border">{en ? 'No matching updates yet.' : 'इस चयन में अभी कोई समाचार उपलब्ध नहीं है।'}</p>}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {filtered.slice(0,limit).map(item => {
            const label = categories.find(c=>c[0]===item.category);
            return <article key={item.id} className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col gap-3">
              <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                <span className="px-2 py-1 rounded bg-sky-50 text-sky-800 font-semibold">{label ? label[en ? 1 : 2] : item.category}</span>
                <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5"/>{item.date}</span>
              </div>
              <h3 className="font-bold text-slate-900 leading-snug">{en ? item.title.en : item.title.hi}</h3>
              <p className="text-sm text-slate-700 leading-relaxed">{en ? item.summary.en : item.summary.hi}</p>
              {item.eventDate && item.eventDate !== item.date && <p className="text-xs text-slate-500">{en ? 'Event date: ' : 'घटना की तारीख: '}{item.eventDate}</p>}
              <div className="mt-auto rounded-lg bg-amber-50 p-3 text-xs text-amber-950">
                <div className="flex items-center gap-1 font-bold mb-1"><Sparkles className="w-3.5 h-3.5"/>{en ? 'Exam relevance' : 'परीक्षा उपयोगिता'}</div>
                {en ? item.relevance.en : item.relevance.hi}
              </div>
              <a className="text-xs text-sky-800 font-semibold underline break-words" href={item.sourceUrl} target="_blank" rel="noopener noreferrer">{en ? 'Source: ' : 'स्रोत: '}{item.source}</a>
            </article>;
          })}
        </div>
        {filtered.length > limit && <button type="button" onClick={() => setLimit(v=>v+30)} className="block mx-auto mt-5 rounded-lg bg-sky-900 px-5 py-2 text-white text-sm font-bold">{en ? 'Load older updates' : 'पुराने समाचार देखें'}</button>}
      </div>
    </section>
  );
};
