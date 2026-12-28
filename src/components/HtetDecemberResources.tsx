import React, {useState} from 'react';

type Level = 1|2|3;
type Subject = {level:Level; en:string; hi:string; paper?:string; key?:string};
const board='https://bseh.org.in';
const prtKey=board+'/uploads/files/4dca0f1d93fb801dcfd377ef4ad55043.pdf';
const career='https://www.careerpower.in/blog/htet-question-paper-2026';
const prepp='https://prepp.in/htet-exam/question-paper-2026';
const prtPaper='https://quicksarkari.org/wp-content/uploads/2026/12/HTET_2026_Level1_PRT_Question_Paper_27_Dec_QuickSarkari.pdf';
const tgt: [string,string][]=[['Hindi','हिंदी'],['English','अंग्रेजी'],['Punjabi','पंजाबी'],['Sanskrit','संस्कृत'],['Urdu','उर्दू'],['Home Science','गृह विज्ञान'],['Physical Education','शारीरिक शिक्षा'],['Art','कला'],['Music','संगीत'],['Mathematics','गणित'],['Science','विज्ञान'],['Social Studies','सामाजिक अध्ययन']];
const pgt: [string,string][]=[['Hindi','हिंदी'],['English','अंग्रेजी'],['Punjabi','पंजाबी'],['Sanskrit','संस्कृत'],['Urdu','उर्दू'],['History','इतिहास'],['Political Science','राजनीति विज्ञान'],['Economics','अर्थशास्त्र'],['Geography','भूगोल'],['Home Science','गृह विज्ञान'],['Commerce','वाणिज्य'],['Sociology','समाजशास्त्र'],['Physical Education','शारीरिक शिक्षा'],['Psychology','मनोविज्ञान'],['Physics','भौतिक विज्ञान'],['Chemistry','रसायन विज्ञान'],['Biology','जीव विज्ञान'],['Mathematics','गणित'],['Music','संगीत'],['Fine Arts','ललित कला'],['Computer Science','कंप्यूटर विज्ञान']];
const tgtKeys:Record<string,string>={Hindi:board+'/uploads/files/cda27fb3893e8b99e526373497d1160d.pdf',English:board+'/uploads/files/0b77417a6b71497ead9f810daa7d852d.pdf',Art:board+'/uploads/files/afb836f026e0096690b14c184f7e6dce.pdf'};
const subjects:Subject[]=[{level:1,en:'PRT',hi:'प्राथमिक शिक्षक',paper:prtPaper,key:prtKey},...tgt.map(([en,hi]):Subject=>({level:2,en,hi,key:tgtKeys[en],paper:['Science','Social Studies','Mathematics'].includes(en)?career:undefined})),...pgt.map(([en,hi]):Subject=>({level:3,en,hi,paper:['Chemistry','Computer Science','Political Science','English','Urdu'].includes(en)?career:undefined}))];
const prtKeys:Record<string,string>={"A":"313241232121214233222334214231432412213144223342314132331232433242433231343132322421333133413243442322413111242432213312331331114323214212313424421412","B":"212311232242111433242333221324422323232441114231313422341323313222433244333231341333243123344421242344242313133123211221111313234123344141323232242114","C":"321122221332433244314122323121321324142232441132423341323231324422313331324233433133324312324433213341241421311224124322112314212112434423114334312323","D":"211244323333433121222121122432113442234221342324132314223133323243324243323134312132433331233421414431332143322114122224341141214331422123133131232424"};
const normal=(s:string)=>s.replace(/[\s,]/g,'');
const external={target:'_blank',rel:'noopener noreferrer'};
const action='inline-flex min-h-10 items-center rounded-lg border border-violet-200 px-3 py-2 text-xs font-bold text-[#4c117e] hover:bg-violet-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-700';

export function HtetDecemberResources({en}:{en:boolean}){
 const t=(a:string,b:string)=>en?a:b;
 const [level,setLevel]=useState<Level>(1);
 const [subject,setSubject]=useState('PRT');
 const [query,setQuery]=useState('');
 const [set,setSet]=useState('A');
 const [manualKey,setManualKey]=useState('');
 const [answers,setAnswers]=useState<string[]>(()=>Array(150).fill(''));
 const [showResult,setShowResult]=useState(false);
 const [page,setPage]=useState(0);
 const [expanded,setExpanded]=useState(false);
 const [keyConfirmed,setKeyConfirmed]=useState(false);
 const selected=subjects.find(s=>s.level===level&&s.en===subject)??subjects.find(s=>s.level===level)!;
 const key=level===1?prtKeys[set]:normal(manualKey);
 const valid=/^[1-4]{150}$/.test(key);
 const attempted=answers.filter(Boolean).length;
 const correct=valid?answers.filter((a,i)=>a===key[i]).length:0;
 const clear=()=>{setAnswers(Array(150).fill(''));setShowResult(false);setPage(0);setKeyConfirmed(false);setManualKey('');};
 const chooseLevel=(l:Level)=>{setLevel(l);setSubject(subjects.find(s=>s.level===l)!.en);setQuery('');clear();};
 const keyLink=selected.key??board+(level===2?'/answerkeyl2':'/answerkeyl3');
 const filtered=subjects.filter(s=>s.level===level&&(s.en+' '+s.hi).toLowerCase().includes(query.toLowerCase().trim()));
 return <section id="htet-december-2026" aria-labelledby="htet-dec-heading" className="mx-auto my-2 w-full max-w-5xl rounded-xl border border-violet-200 bg-white p-3 sm:p-4">
  <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="htet-dec-heading" className="text-base font-extrabold text-[#4c117e] sm:text-lg">{t('HTET December 2026 · Papers & Answer Keys','HTET दिसंबर 2026 · प्रश्नपत्र और उत्तर कुंजी')}</h2><button type="button" className={action} onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded} aria-controls="htet-dec-panel">{expanded?t('Close','बंद करें'):t('Open resources','संसाधन खोलें')}</button></div>
  <p className="mt-1 text-xs text-slate-600">{t('34 subject entries · Draft BSEH keys · Paper sources and OMR self-check','34 विषयवार प्रविष्टियाँ · बोर्ड की प्रारंभिक उत्तर कुंजियाँ · प्रश्नपत्र स्रोत और OMR स्व-मूल्यांकन')}</p>
  {expanded&&<div id="htet-dec-panel" className="mt-3 space-y-3">
   <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-950">{t('Checked 28 Dec 2026. Draft keys are not final. Unofficial papers may be incomplete or memory-based. Original KSOL solutions and full question-by-question tests are pending review.','28 दिसंबर 2026 को स्रोत देखे गए। प्रारंभिक कुंजी अंतिम नहीं है। गैर-आधिकारिक पेपर अधूरे या स्मृति-आधारित हो सकते हैं। KSOL के मौलिक समाधान और पूर्ण प्रश्नवार टेस्ट समीक्षा के बाद उपलब्ध होंगे।')}</p>
   <div className="flex flex-wrap gap-2" aria-label={t('Exam level','परीक्षा स्तर')}>{([1,2,3] as Level[]).map(l=><button key={l} type="button" aria-pressed={level===l} onClick={()=>chooseLevel(l)} className={action+(level===l?' !bg-[#4c117e] !text-white':'')}>L{l} · {['PRT','TGT','PGT'][l-1]} ({subjects.filter(s=>s.level===l).length})</button>)}</div>
   <label className="block text-xs font-bold text-slate-700">{t('Find subject','विषय खोजें')}<input className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" value={query} onChange={e=>setQuery(e.target.value)} /></label>
   <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{filtered.map(s=><button key={s.en} type="button" aria-pressed={subject===s.en} className={action+' justify-start text-left '+(subject===s.en?'!border-violet-700 bg-violet-100':'')} onClick={()=>{if(subject!==s.en){setSubject(s.en);clear();}}}>{en?s.en:s.hi}</button>)}</div>
   {filtered.length===0&&<p className="text-sm">{t('No matching subject','कोई विषय नहीं मिला')}</p>}
   <div className="rounded-lg border border-violet-100 p-3">
    <h3 className="font-bold text-slate-900">L{level} · {en?selected.en:selected.hi}</h3>
    <div className="mt-2 flex flex-wrap gap-2"><a className={action} href={keyLink} {...external}>{t(selected.key?'BSEH draft key PDF':'BSEH subject key index',selected.key?'बोर्ड प्रारंभिक कुंजी PDF':'बोर्ड विषयवार कुंजी सूची')}</a>
    <a className={action} href={board} {...external}>{t('Board homepage / objection notice','बोर्ड होम / आपत्ति सूचना')}</a>
    <a className={action} href={board+'/htet-old-question-paper'} {...external}>{t('Official paper archive','आधिकारिक पेपर संग्रह')}</a>
    {selected.paper&&<a className={action} href={selected.paper} {...external}>{t('Unofficial paper source','गैर-आधिकारिक पेपर स्रोत')}</a>}
    <a className={action} href={prepp} {...external}>{t('Other paper sources','अन्य पेपर स्रोत')}</a>
    <a className={action} href={import.meta.env.BASE_URL.replace(/\/$/,'')+'/online-tests/?exam=HTET'}>{t('Existing KSOL HTET tests','मौजूदा KSOL HTET टेस्ट')}</a></div>
    {!selected.paper&&<p className="mt-2 text-xs text-slate-600">{t('Subject-specific paper not located yet.','इस विषय का प्रश्नपत्र अभी नहीं मिला है।')}</p>}
    <p className="mt-2 text-xs text-slate-600">{t('Objection review: verify question number, subject, booklet set and evidence against the board notice. Deadline reported: 30 Dec 2026; consult the board before submitting.','आपत्ति के लिए विषय, सेट, प्रश्न संख्या व प्रमाण बोर्ड सूचना से मिलाएँ। सूचित अंतिम तिथि 30 दिसंबर 2026 है; आवेदन से पहले बोर्ड सूचना देखें।')}</p>
   </div>
   <div className="rounded-lg border border-violet-200 p-3 space-y-2">
    <h3 className="font-bold text-[#4c117e]">{t('OMR self-check · 150 questions','OMR स्व-मूल्यांकन · 150 प्रश्न')}</h3>
    <p className="text-xs text-slate-600">{t('Use your own paper or the linked source. This is not a full on-screen question paper, and no student information is transmitted.','अपने पेपर या दिए गए स्रोत का उपयोग करें। यह स्क्रीन पर पूर्ण प्रश्नपत्र नहीं है और विद्यार्थी की कोई जानकारी भेजी नहीं जाती।')}</p>
    <label className="flex items-center gap-2 text-sm font-bold">{t('Booklet set','बुकलेट सेट')}<select className="rounded border border-slate-300 p-2" value={set} onChange={e=>{setSet(e.target.value);clear();}}>{['A','B','C','D'].map(s=><option key={s}>{s}</option>)}</select></label>
    {level!==1?<label className="block text-xs">{t('Paste 150 single-choice digits (1–4) from the official key for this subject and set; spaces/commas allowed. If the board gives multiple/withdrawn answers, do not use this scorer.','इस विषय और सेट की बोर्ड कुंजी से 150 उत्तर (1–4) भरें; स्पेस/कॉमा स्वीकार हैं। अनेक उत्तर या रद्द प्रश्न होने पर इस स्कोरर का उपयोग न करें।')}<textarea className="mt-1 w-full rounded border border-slate-300 p-2" rows={3} value={manualKey} onChange={e=>{setManualKey(e.target.value);setShowResult(false);setKeyConfirmed(false);}}/><span className="block">{normal(manualKey).length}/150</span></label>:<p className="text-xs text-slate-600">{t('Built-in PRT draft key transcribed from BSEH PDF (28 Dec 2026). Check against the original before relying on scores.','PRT प्रारंभिक कुंजी बोर्ड PDF से उतारी गई है (28 दिसंबर 2026)। स्कोर पर भरोसा करने से पहले मूल से मिलाएँ।')}</p>}
    <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={keyConfirmed} onChange={e=>{setKeyConfirmed(e.target.checked);setShowResult(false);}}/>{t('I checked the subject, set and key version; score is provisional.','मैंने विषय, सेट और कुंजी संस्करण मिलाया है; स्कोर प्रारंभिक है।')}</label>
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span>{t('Answered','उत्तर दिए')}: {attempted}/150</span><span>{page*25+1}–{page*25+25}</span><div className="flex gap-1"><button type="button" className={action} disabled={page===0} onClick={()=>setPage(p=>p-1)}>{t('Previous','पिछले')}</button><button type="button" className={action} disabled={page===5} onClick={()=>setPage(p=>p+1)}>{t('Next','अगले')}</button></div></div>
    <div className="grid gap-1 sm:grid-cols-2">{answers.slice(page*25,page*25+25).map((a,j)=>{const i=page*25+j;return <div key={i} className="flex items-center gap-1 rounded border border-slate-100 p-1"><span className="w-9 text-xs font-bold">Q{i+1}</span>{['1','2','3','4'].map(o=><button key={o} type="button" aria-label={'Q'+(i+1)+' option '+o} aria-pressed={a===o} onClick={()=>{setAnswers(prev=>prev.map((v,n)=>n===i?(v===o?'':o):v));setShowResult(false);}} className={'min-h-10 min-w-10 rounded border text-sm '+(a===o?'border-violet-700 bg-violet-700 text-white':'border-slate-300 bg-white')}>{o}</button>)}{showResult&&<span className="text-xs font-bold">{a===key[i]?'✓':'→ '+key[i]}</span>}</div>})}</div>
    <button className={action+' !bg-[#4c117e] !text-white disabled:opacity-50'} type="button" disabled={!valid||!keyConfirmed||attempted===0} onClick={()=>setShowResult(true)}>{t('Check provisional score','प्रारंभिक स्कोर देखें')}</button>
    {showResult&&<p role="status" className="rounded bg-violet-50 p-3 text-sm font-bold">{t('Correct','सही')}: {correct}/150 · {t('Incorrect','गलत')}: {attempted-correct} · {t('Blank','खाली')}: {150-attempted}</p>}
   </div>
  </div>}
 </section>;
}
