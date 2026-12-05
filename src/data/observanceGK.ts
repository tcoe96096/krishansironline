import type { GKEntry } from './generalAwareness';
// Fixed-date observances verified against the United Nations official calendar.
// Do not add movable observances to this list.
const days: [string,string,string,number,number][] = [
 ['braille','World Braille Day','विश्व ब्रेल दिवस',1,4],
 ['education','International Day of Education','अंतरराष्ट्रीय शिक्षा दिवस',1,24],
 ['clean-energy','International Day of Clean Energy','अंतरराष्ट्रीय स्वच्छ ऊर्जा दिवस',1,26],
 ['wetlands','World Wetlands Day','विश्व आर्द्रभूमि दिवस',2,2],
 ['human-fraternity','International Day of Human Fraternity','अंतरराष्ट्रीय मानव बंधुत्व दिवस',2,4],
 ['pulses','World Pulses Day','विश्व दलहन दिवस',2,10],
 ['mother-language','International Mother Language Day','अंतरराष्ट्रीय मातृभाषा दिवस',2,21],
 ['french-language','French Language Day','फ्रांसीसी भाषा दिवस',3,20],
 ['health','World Health Day','विश्व स्वास्थ्य दिवस',4,7],
 ['chinese-language','Chinese Language Day','चीनी भाषा दिवस',4,20],
 ['mother-earth','International Mother Earth Day','अंतरराष्ट्रीय पृथ्वी माता दिवस',4,22],
 ['peacekeepers','International Day of UN Peacekeepers','संयुक्त राष्ट्र शांति सैनिकों का अंतरराष्ट्रीय दिवस',5,29],
 ['russian-language','Russian Language Day','रूसी भाषा दिवस',6,6],
 ['parliamentarism','International Day of Parliamentarism','अंतरराष्ट्रीय संसदवाद दिवस',6,30],
 ['kiswahili','World Kiswahili Language Day','विश्व किस्वाहिली भाषा दिवस',7,7],
 ['youth','International Youth Day','अंतरराष्ट्रीय युवा दिवस',8,12],
 ['literacy','International Literacy Day','अंतरराष्ट्रीय साक्षरता दिवस',9,8],
 ['sign-languages','International Day of Sign Languages','अंतरराष्ट्रीय सांकेतिक भाषा दिवस',9,23],
 ['non-violence','International Day of Non-Violence','अंतरराष्ट्रीय अहिंसा दिवस',10,2],
 ['teachers','World Teachers’ Day','विश्व शिक्षक दिवस',10,5],
 ['post','World Post Day','विश्व डाक दिवस',10,9],
 ['mental-health','World Mental Health Day','विश्व मानसिक स्वास्थ्य दिवस',10,10],
 ['girl-child','International Day of the Girl Child','अंतरराष्ट्रीय बालिका दिवस',10,11],
 ['un-day','United Nations Day','संयुक्त राष्ट्र दिवस',10,24],
 ['tolerance','International Day for Tolerance','अंतरराष्ट्रीय सहिष्णुता दिवस',11,16],
 ['neutrality','International Day of Neutrality','अंतरराष्ट्रीय तटस्थता दिवस',12,12],
];
const monthsEn=['January','February','March','April','May','June','July','August','September','October','November','December'];
const monthsHi=['जनवरी','फरवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितंबर','अक्टूबर','नवंबर','दिसंबर'];
const format=(month:number,day:number)=>({en:day+' '+monthsEn[month-1],hi:day+' '+monthsHi[month-1]});
export const OBSERVANCE_GK: GKEntry[]=days.map(([id,en,hi,month,day],index)=>{
 const possible=[day,...Array.from({length:27},(_,i)=>((day+i+3)%28)+1).filter(d=>d!==day).slice(0,3)];
 const shift=index%4;
 const values=[...possible.slice(shift),...possible.slice(0,shift)];
 const answer=format(month,day);
 return {
  id:'gk-un-day-'+id,category:'Important Days',
  question:{en:'When is '+en+' observed?',hi:hi+' कब मनाया जाता है?'},
  options:values.map(d=>format(month,d)),correct:values.indexOf(day),
  explanation:{en:en+' is observed on '+answer.en+'.',hi:hi+' '+answer.hi+' को मनाया जाता है।'},
  source:'United Nations — international observances calendar',
  sourceUrl:'https://www.un.org/en/observances/list-days-weeks',
  exams:['HSSC','HPSC','CET','HTET','SSC','UPSC'],
 };
});
