import { AUTOMATIC_AFFAIRS } from './automaticCurrentAffairs';
import type { GKEntry } from './generalAwareness';

type Lang = 'en' | 'hi';
type Word = {en:string;hi:string};
export type AutomaticQuestion = GKEntry & { language:Lang; date:string; automatic:true };
const word=(en:string,hi:string):Word=>({en,hi});
// Curated pools of equivalent kinds of terms. Only generate a question if exactly
// one pool member occurs in an official, non-truncated headline.
const pools:Word[][]=[
 [word('Kohima','कोहिमा'),word('Aizawl','आइजोल'),word('Imphal','इंफाल'),word('Shillong','शिलांग')],
 [word('Jaipur','जयपुर'),word('Lucknow','लखनऊ'),word('Bhopal','भोपाल'),word('Patna','पटना')],
 [word('Varanasi','वाराणसी'),word('Prayagraj','प्रयागराज'),word('Kanpur','कानपुर'),word('Agra','आगरा')],
 [word('Leh','लेह'),word('Kargil','कारगिल'),word('Jammu','जम्मू'),word('Srinagar','श्रीनगर')],
 [word('Gujarat','गुजरात'),word('Rajasthan','राजस्थान'),word('Maharashtra','महाराष्ट्र'),word('Madhya Pradesh','मध्य प्रदेश')],
 [word('Kerala','केरल'),word('Tamil Nadu','तमिलनाडु'),word('Karnataka','कर्नाटक'),word('Andhra Pradesh','आंध्र प्रदेश')],
 [word('Uzbekistan','उज्बेकिस्तान'),word('Kazakhstan','कजाकिस्तान'),word('Kyrgyzstan','किर्गिस्तान'),word('Tajikistan','ताजिकिस्तान')],
 [word('IIT Ropar','आईआईटी रोपड़'),word('IIT Jammu','आईआईटी जम्मू'),word('IIT Delhi','आईआईटी दिल्ली'),word('IIT Kanpur','आईआईटी कानपुर')],
 [word('Pickleball','पिकलबॉल'),word('Badminton','बैडमिंटन'),word('Table Tennis','टेबल टेनिस'),word('Squash','स्क्वैश')],
 [word('Ayurveda','आयुर्वेद'),word('Yoga','योग'),word('Unani','यूनानी'),word('Siddha','सिद्ध')],
 [word('National Book Trust','राष्ट्रीय पुस्तक न्यास'),word('Sahitya Akademi','साहित्य अकादमी'),word('National Archives of India','राष्ट्रीय अभिलेखागार'),word('National Library','राष्ट्रीय पुस्तकालय')],
];
const esc=(v:string)=>v.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&');
const pattern=(v:string)=>new RegExp('(?<![\\p{L}\\p{M}\\p{N}])'+esc(v)+'(?![\\p{L}\\p{M}\\p{N}])','giu');
const pair=(v:string):Word=>({en:v,hi:v});
const hash=(v:string)=>Array.from(v).reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,0);
export function buildAutomaticQuestions():AutomaticQuestion[]{
 const out:AutomaticQuestion[]=[];
 for(const item of AUTOMATIC_AFFAIRS){
  for(const language of item.languages){
   const title=item.title[language];
   if(title.length<24||title.length>240||/…|\.{3}/.test(title))continue;
   for(const pool of pools){
    const matches=pool.filter(w=>pattern(w[language]).test(title));
    if(matches.length!==1)continue;
    const correctWord=matches[0];
    const re=pattern(correctWord[language]);
    if(Array.from(title.matchAll(re)).length!==1)continue;
    const masked=title.replace(re,'_____');
    const id='auto-cloze-'+item.id+'-'+language;
    const shift=hash(id)%pool.length;
    const options=[...pool.slice(shift),...pool.slice(0,shift)];
    out.push({id,category:item.category,language,date:item.date,automatic:true,
      question:pair((language==='en'?'Complete the official headline: ':'सरकारी समाचार शीर्षक का रिक्त स्थान भरें: ')+masked),
      options:options.map(w=>pair(w[language])),correct:options.indexOf(correctWord),
      explanation:pair(title),source:'PIB — official release',sourceUrl:item.sourceLinks[language]||item.sourceUrl,exams:[]});
    break; // At most one question per release and language.
   }
  }
 }
 return out.sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}
export const AUTOMATIC_QUESTIONS=buildAutomaticQuestions();
