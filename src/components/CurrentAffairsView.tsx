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
export const CurrentAffairsView: React.FC = () => {
  const { language } = useLanguage();
  const en = language === 'en';
  const [category, setCategory] = useState('all');
  const [date, setDate] = useState('all');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(30);
  const items = [...DAILY_AFFAIRS].sort((a,b) => b.date.localeCompare(a.date));
  const dates = [...new Set(items.map(item => item.date))];
  const query = search.trim().toLowerCase();
  const filtered = items.filter(item =>
    (category === 'all' || item.category === category) &&
    (date === 'all' || item.date === date) &&
    (!query || [item.title.en,item.title.hi,item.summary.en,item.summary.hi,item.category].join(' ').toLowerCase().includes(query))
  );
  return (
    <section id="affairs" className="py-6 sm:py-10 bg-slate-50 border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="mb-5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-sky-800">
            <Globe className="w-4 h-4" />
            <span>{en ? 'Daily Educational GK & Events' : 'दैनिक समसामयिकी एवं सामान्य ज्ञान'}</span>
            {dates[0] && <span className="text-slate-500">{en ? 'Latest source date: ' : 'नवीनतम स्रोत तिथि: '}{dates[0]}</span>}
          </div>
          <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900 font-display">{en ? 'Daily Current Affairs' : 'दैनिक करेंट अफेयर्स'}</h2>
          <p className="mt-1 text-sm text-slate-600">{en ? 'Source-linked educational updates for school assemblies and competitive examinations.' : 'विद्यालयी प्रार्थना सभा एवं प्रतियोगी परीक्षाओं के लिए स्रोत सहित उपयोगी समाचार।'}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-3 mb-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            {categories.map(([key,english,hindi]) => <button key={key} type="button" aria-pressed={category === key} onClick={() => { setCategory(key); setLimit(30); }} className={`px-3 py-2 rounded-lg text-xs font-semibold ${category === key ? 'bg-sky-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-sky-100'}`}>{en ? english : hindi}</button>)}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input type="search" aria-label={en ? 'Search current affairs' : 'समाचार खोजें'} value={search} onChange={e => {setSearch(e.target.value);setLimit(30);}} placeholder={en ? 'Search current affairs...' : 'समाचार खोजें...'} className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
            <select aria-label={en ? 'Filter by date' : 'तारीख चुनें'} value={date} onChange={e => {setDate(e.target.value);setLimit(30);}} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="all">{en ? 'All dates' : 'सभी तारीखें'}</option>
              {dates.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
        </div>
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
