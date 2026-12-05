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
 [word('Haryana','हरियाणा'),word('Punjab','पंजाब'),word('Himachal Pradesh','हिमाचल प्रदेश'),word('Uttarakhand','उत्तराखंड')],
 [word('Assam','असम'),word('Tripura','त्रिपुरा'),word('Manipur','मणिपुर'),word('Mizoram','मिजोरम')],
 [word('Odisha','ओडिशा'),word('Jharkhand','झारखंड'),word('Bihar','बिहार'),word('West Bengal','पश्चिम बंगाल')],
 [word('Japan','जापान'),word('South Korea','दक्षिण कोरिया'),word('Vietnam','वियतनाम'),word('Thailand','थाईलैंड')],
 [word('Nepal','नेपाल'),word('Bhutan','भूटान'),word('Sri Lanka','श्रीलंका'),word('Bangladesh','बांग्लादेश')],
 [word('Australia','ऑस्ट्रेलिया'),word('New Zealand','न्यूजीलैंड'),word('Canada','कनाडा'),word('France','फ्रांस')],
 [word('ISRO','इसरो'),word('DRDO','डीआरडीओ'),word('CSIR','सीएसआईआर'),word('ICMR','आईसीएमआर')],
 [word('RBI','आरबीआई'),word('SEBI','सेबी'),word('NABARD','नाबार्ड'),word('SIDBI','सिडबी')],
 [word('UNESCO','यूनेस्को'),word('UNICEF','यूनिसेफ'),word('WHO','डब्ल्यूएचओ'),word('FAO','एफएओ')],
 [word('Football','फुटबॉल'),word('Hockey','हॉकी'),word('Cricket','क्रिकेट'),word('Volleyball','वॉलीबॉल')],
 [word('Archery','तीरंदाजी'),word('Wrestling','कुश्ती'),word('Boxing','मुक्केबाजी'),word('Weightlifting','भारोत्तोलन')],
 // Additional same-type alternatives, not claims about the news event.
 [word('Chandigarh','चंडीगढ़'),word('Panchkula','पंचकूला'),word('Gurugram','गुरुग्राम'),word('Faridabad','फरीदाबाद')],
 [word('Hisar','हिसार'),word('Rohtak','रोहतक'),word('Karnal','करनाल'),word('Panipat','पानीपत')],
 [word('Brahmaputra','ब्रह्मपुत्र'),word('Godavari','गोदावरी'),word('Kaveri','कावेरी'),word('Narmada','नर्मदा')],
 [word('Solar energy','सौर ऊर्जा'),word('Wind energy','पवन ऊर्जा'),word('Hydropower','जलविद्युत'),word('Geothermal energy','भूतापीय ऊर्जा')],
 [word('World Bank','विश्व बैंक'),word('Asian Development Bank','एशियाई विकास बैंक'),word('International Monetary Fund','अंतरराष्ट्रीय मुद्रा कोष'),word('New Development Bank','न्यू डेवलपमेंट बैंक')],
 [word('Brazil','ब्राजील'),word('Argentina','अर्जेंटीना'),word('Chile','चिली'),word('Peru','पेरू')],
 [word('Kenya','केन्या'),word('Tanzania','तंजानिया'),word('Uganda','युगांडा'),word('Rwanda','रवांडा')],
 [word('Germany','जर्मनी'),word('Italy','इटली'),word('Spain','स्पेन'),word('Portugal','पुर्तगाल')],
 [word('Chess','शतरंज'),word('Swimming','तैराकी'),word('Cycling','साइकिलिंग'),word('Gymnastics','जिम्नास्टिक')],
 [word('Kathak','कथक'),word('Bharatanatyam','भरतनाट्यम'),word('Odissi','ओडिसी'),word('Kuchipudi','कुचिपुड़ी')],
];
const esc=(v:string)=>v.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&');
const pattern=(v:string)=>new RegExp('(?<![\\p{L}\\p{M}\\p{N}])'+esc(v)+'(?![\\p{L}\\p{M}\\p{N}])','giu');
const pair=(v:string):Word=>({en:v,hi:v});
const hash=(v:string)=>Array.from(v).reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,0);
// Old PIB archive URLs can redirect to a listing with no article. Keep the
// exact official release ID and original source language on the detail page.
export function officialReleaseLink(raw:string,language:Lang):string{
 try{
  const url=new URL(raw);
  if(!['https:','http:'].includes(url.protocol)||!['pib.gov.in','www.pib.gov.in'].includes(url.hostname)||url.username||url.password||url.port)return raw;
  const ids=Array.from(url.searchParams.entries()).filter(([key])=>key.toLowerCase()==='prid').map(([,value])=>value);
  if(ids.length!==1||!/^\d{4,12}$/.test(ids[0]))return raw;
  return 'https://www.pib.gov.in/PressReleseDetailm.aspx?PRID='+ids[0]+'&lang='+(language==='en'?'1':'2')+'&reg=48';
 }catch{return raw;}
}
export function buildAutomaticQuestions():AutomaticQuestion[]{
 const out:AutomaticQuestion[]=[];
 const seen=new Set<string>();
 for(const item of AUTOMATIC_AFFAIRS){
  for(const language of item.languages){
   const title=item.title[language];
   const source=officialReleaseLink(item.sourceLinks[language]||item.sourceUrl,language);
   const signature=language+'|'+source;
   if(seen.has(signature))continue;
   // A long or truncated headline does not disqualify an independently verified excerpt.
   const headlineUsable=title.length>=24&&title.length<=240&&!/…|\.{3}/.test(title);
   for(const pool of headlineUsable?pools:[]){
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
      explanation:pair(title),source:'PIB — official release',sourceUrl:source,exams:[]});
    seen.add(signature);
    break; // At most one question per release and language.
   }
   // If the headline itself cannot yield a unique answer, try one validated
   // short sentence taken verbatim from the official release. Never infer facts.
   if(!seen.has(signature)){
    const label=language==='en'?'Official source excerpt: ':'मूल सरकारी विज्ञप्ति का अंश: ';
    const excerpt=item.summary[language];
    if(excerpt.startsWith(label)){
     const sentence=excerpt.slice(label.length).trim();
     if(sentence.length<55||sentence.length>240||/…|\.{3}|_____/.test(sentence)||!/[.!?।]$/.test(sentence))continue;
     for(const pool of pools){
      const matches=pool.filter(w=>pattern(w[language]).test(sentence));
      if(matches.length!==1)continue;
      const correctWord=matches[0],re=pattern(correctWord[language]);
      if(Array.from(sentence.matchAll(re)).length!==1)continue;
      const id='auto-fact-'+item.id+'-'+language,shift=hash(id)%pool.length;
      const options=[...pool.slice(shift),...pool.slice(0,shift)];
      out.push({id,category:item.category,language,date:item.date,automatic:true,
       question:pair((language==='en'?'Complete the official source excerpt: ':'मूल सरकारी विज्ञप्ति का रिक्त स्थान भरें: ')+sentence.replace(re,'_____')),
       options:options.map(w=>pair(w[language])),correct:options.indexOf(correctWord),
       explanation:pair(sentence),source:'PIB — official release excerpt',sourceUrl:source,exams:[]});
      seen.add(signature);
      break;
     }
    }
   }
  }
 }
 return out.sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}
export const AUTOMATIC_QUESTIONS=buildAutomaticQuestions();
