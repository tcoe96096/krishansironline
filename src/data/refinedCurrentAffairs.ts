import type { DailyAffair } from './dailyCurrentAffairs';
import { GK_ENTRIES, type GKEntry } from './generalAwareness';
type Lang='en'|'hi';
export type CapsuleEdition='weekly'|'monthly'|'quarterly'|'halfyearly'|'yearly';
export type CapsuleRow=DailyAffair & {automatic?:true;languages?:Lang[];sourceLinks?:{en?:string;hi?:string}};
const limits:Record<CapsuleEdition,number>={weekly:40,monthly:120,quarterly:250,halfyearly:400,yearly:750};
export function capsuleStart(today:string,edition:CapsuleEdition){
 const d=new Date(today+'T00:00:00Z');
 if(edition==='weekly'||edition==='monthly'){d.setUTCDate(d.getUTCDate()-(edition==='weekly'?6:29));return d.toISOString().slice(0,10);}
 const day=d.getUTCDate(),span=edition==='quarterly'?3:edition==='halfyearly'?6:12;
 d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-span);
 const max=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
 d.setUTCDate(Math.min(day,max)+1);return d.toISOString().slice(0,10);
}
const rules:[RegExp,string[]][]=[
 [/\b(?:ISRO|Indian Space Research Organisation)\b|इसरो|भारतीय अंतरिक्ष अनुसंधान संगठन/i,['gk-isro-']],
 [/\b(?:RBI|Reserve Bank of India)\b|भारतीय रिजर्व बैंक|आरबीआई/i,['gk-rbi-']],
 [/\b(?:Dholavira)\b|धोलावीरा/i,['gk-culture-dholavira-']],
 [/\b(?:Ramsar|wetlands?)\b|रामसर|आर्द्रभूमि/i,['gk-wetlands-']],
 [/\bParis Agreement\b|पेरिस समझौता/i,['gk-paris-']],
 [/\b(?:UN Security Council|United Nations Security Council|UNSC)\b|संयुक्त राष्ट्र सुरक्षा परिषद/i,['gk-un-sc-','gk-un-council-vote']],
 [/\b(?:UN Charter|United Nations Charter)\b|संयुक्त राष्ट्र चार्टर/i,['gk-un-charter-']],
 [/\bWorld Environment Day\b|विश्व पर्यावरण दिवस/i,['gk-environment-day']],
 [/\bInternational Day of Yoga\b|अंतरराष्ट्रीय योग दिवस|अंतर्राष्ट्रीय योग दिवस/i,['gk-yoga-day']],
 [/\bWorld Water Day\b|विश्व जल दिवस/i,['gk-water-day']],
 [/\b(?:Haryana formation|Haryana Day)\b|हरियाणा दिवस|हरियाणा का गठन/i,['gk-haryana-formation','gk-haryana-location']],
];
export function linkedGK(row:CapsuleRow):GKEntry[]{
 const value=Object.values(row.title).join(' ')+' '+Object.values(row.summary).join(' ');
 const prefixes=rules.filter(([pattern])=>pattern.test(value)).flatMap(([,ids])=>ids);
 return GK_ENTRIES.filter(q=>prefixes.some(id=>q.id.startsWith(id))).slice(0,6);
}
const routine=/auction results?|underwriting auction|money market operations|government stock|cut.off yield|congratulat|greets? on|condoles? the|बधाई|शुभकामना|नीलामी परिणाम|शोक व्यक्त/i;
const substantive=/\b(?:act|bill|policy|scheme|mission|agreement|treaty|summit|report|index|award|appointed|launch|inaugurat|budget|election|judgment|court|record|champion|research|satellite|conservation|university|commission|census|reserve|rank|gdp|inflation)\b|अधिनियम|विधेयक|नीति|योजना|मिशन|समझौता|सम्मेलन|रिपोर्ट|सूचकांक|पुरस्कार|नियुक्त|बजट|निर्वाचन|न्यायालय|उपग्रह|संरक्षण|विश्वविद्यालय|आयोग|जनगणना|मुद्रास्फीति/i;
export function verifiedDetail(row:CapsuleRow,lang:Lang){
 return !row.automatic||Boolean(row.summary[lang]?.startsWith(lang==='en'?'Official source excerpt: ':'मूल सरकारी विज्ञप्ति का अंश: '));
}
export function examTags(row:CapsuleRow){
 const c=row.category;const tags=['SSC','State PCS','Railways'];
 if(c==='Haryana State')tags.push('Haryana CET','Teacher Recruitment');
 if(['Education & Science','Culture','Constitution & Polity','Environment','Important Days'].includes(c))tags.push('Teacher Recruitment');
 if(['Education & Science','Constitution & Polity','International','Economy','Reports & Indices','Environment'].includes(c))tags.push('UGC NET');
 return tags;
}
const normalized=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
const sourceKey=(s:string)=>{try{const u=new URL(s);const id=u.searchParams.get('PRID')||u.searchParams.get('prid');return /(^|\.)pib\.gov\.in$/.test(u.hostname)&&id?'pib:'+id:u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'');}catch{return s;}};
export function selectCapsule<T extends CapsuleRow>(rows:T[],edition:CapsuleEdition,today:string,lang:Lang):T[]{
 const start=capsuleStart(today,edition);
 const candidates=rows.filter(row=>row.date>=start&&row.date<=today).map(row=>{
  const l=row.automatic&&!row.languages?.includes(lang)?row.languages?.[0]||lang:lang;
  const title=row.title[l],detail=verifiedDetail(row,l),facts=linkedGK(row).length;
  const score=(!row.automatic?6:0)+(detail?5:0)+(substantive.test(title)?4:0)+(facts?3:0)+(row.category==='Haryana State'?3:0)+(row.languages?.includes(lang)?1:0)-(routine.test(title)?12:0);
  return {row,title,score,detail,facts};
 }).filter(x=>x.score>=4&&(x.detail||x.facts>0));
 candidates.sort((a,b)=>b.score-a.score||b.row.date.localeCompare(a.row.date)||a.row.id.localeCompare(b.row.id));
 const seen=new Set<string>(),titles=new Set<string>(),result:T[]=[],deferred:T[]=[];
 const counts=new Map<string,number>(),cap=limits[edition],categoryCap=Math.ceil(cap/5);
 for(const {row} of candidates){
  const keys=[row.sourceUrl,...Object.values(row.sourceLinks||{}).filter((x):x is string=>typeof x==='string')].map(sourceKey);
  const names=Object.values(row.title).map(normalized).filter(Boolean);
  if(keys.some(k=>seen.has(k))||names.some(k=>titles.has(k)))continue;
  keys.forEach(k=>seen.add(k));names.forEach(k=>titles.add(k));
  const count=counts.get(row.category)||0;
  if(count>=categoryCap){deferred.push(row);continue;}
  counts.set(row.category,count+1);result.push(row);
  if(result.length>=cap)break;
 }
 if(result.length<cap)result.push(...deferred.slice(0,cap-result.length));
 return result.sort((a,b)=>a.category.localeCompare(b.category)||b.date.localeCompare(a.date));
}
