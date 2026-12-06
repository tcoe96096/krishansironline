import React from 'react';
import { BookOpen, ClipboardList, ArrowRight, FileText } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { CLASSES_METADATA } from '../data/portalData';
import type { ClassLevel } from '../types';

const levels:ClassLevel[]=['6','7','8','9','10','11','12'];
export function parseSchoolClass(value:string|null|undefined):ClassLevel|undefined {
 return value&&levels.includes(value as ClassLevel)?value as ClassLevel:undefined;
}
export function ClassLearningPage({level,onNavigate}:{level:ClassLevel;onNavigate:(section:string,filter?:string)=>void}) {
 const {language}=useLanguage();
 const en=language==='en';
 const item=CLASSES_METADATA.find(c=>c.level===level);
 return <section lang={language} aria-label={en?'Class '+level+' resources':'कक्षा '+level+' के संसाधन'} className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:px-6 sm:py-6">
  <nav aria-label={en?'Choose a class':'कक्षा चुनें'} className="grid grid-cols-4 gap-2 sm:grid-cols-8">
   <button type="button" onClick={()=>onNavigate('classes')} className="min-h-10 rounded-lg border border-[#dfd2ef] bg-white px-2 text-xs font-bold text-[#4c117e] hover:bg-[#f1e9fb]">{en?'All Classes':'सभी कक्षाएँ'}</button>
   {levels.map(l=><button key={l} type="button" aria-current={l===level?'page':undefined} onClick={()=>onNavigate('classes',l)} className={'min-h-10 rounded-lg border px-2 text-xs font-bold '+(l===level?'border-[#c44708] bg-[#c44708] text-white':'border-[#dfd2ef] bg-white text-[#4c117e] hover:bg-[#f1e9fb]')}>{en?'Class '+l:'कक्षा '+l}</button>)}
  </nav>
  <div className="grid gap-3 sm:grid-cols-2">
   {[{id:'materials',title:en?'Study Materials':'अध्ययन सामग्री',desc:en?'Find class-wise notes, PPTs, PDFs and learning resources.':'कक्षावार नोट्स, PPT, PDF और अध्ययन संसाधन देखें।',Icon:FileText},{id:'tests',title:en?'Online Tests':'ऑनलाइन टेस्ट',desc:en?'Browse published tests and practise questions for this class.':'इस कक्षा के प्रकाशित टेस्ट और अभ्यास प्रश्न देखें।',Icon:ClipboardList}].map(({id,title,desc,Icon})=><button key={id} type="button" onClick={()=>onNavigate(id,level)} className="flex items-center gap-4 rounded-xl border border-[#dfd2ef] bg-white p-4 text-left shadow-sm transition-colors hover:border-[#c44708] hover:bg-[#faf7ff] sm:p-6"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#f1e9fb] text-[#4c117e]"><Icon className="h-6 w-6"/></span><span className="min-w-0 flex-1"><span className="block font-extrabold text-[#4c117e]">{title}</span><span className="mt-1 block text-sm leading-6 text-[#29233b]">{desc}</span></span><ArrowRight className="h-5 w-5 shrink-0 text-[#c44708]"/></button>)}
  </div>
  {item&&<article className="rounded-xl border border-[#dfd2ef] bg-white p-5 sm:p-6"><h2 className="flex items-center gap-2 text-lg font-extrabold text-[#4c117e]"><BookOpen className="h-5 w-5 shrink-0"/>{en?'Curriculum focus':'पाठ्यक्रम का मुख्य क्षेत्र'}</h2><p className="mt-3 font-semibold text-[#4c117e]">{item.title[language]}</p><p className="mt-2 text-sm leading-7 text-[#29233b]">{item.description[language]}</p><ul className="mt-4 grid gap-2 sm:grid-cols-2">{item.subjects.map(subject=><li key={subject.en} className="rounded-lg border border-[#dfd2ef] bg-[#faf7ff] px-3 py-2 text-sm text-[#29233b]">{subject[language]}</li>)}</ul><p className="mt-4 text-xs leading-6 text-slate-600">{en?'The subject focus above reflects the existing curriculum guide. Other published subjects and resources may be available in the study materials and test catalogues; availability varies.':'ऊपर दिए विषय मौजूदा पाठ्यक्रम मार्गदर्शिका पर आधारित हैं। अन्य प्रकाशित विषय और संसाधन अध्ययन सामग्री और टेस्ट सूची में उपलब्ध हो सकते हैं; उपलब्धता अलग-अलग हो सकती है।'}</p></article>}
 </section>;
}
