import {teacherExamTestTargets,rememberTeacherExamLabel,examTargetLabel} from '../lib/teacherManagementValidation';
import {requireSupabase} from '../lib/supabase';
import React, { useState, useEffect } from 'react';
import { ArrowLeft, Bell, BookOpen, CalendarDays, ChevronDown, FileText, GraduationCap, Laptop, PlayCircle, Files } from 'lucide-react';

export const EXAM_CATALOG = [
  {
    "id": "htet",
    "title": "HTET – PRT / TGT / PGT",
    "hi": "HTET – PRT / TGT / PGT",
    "topics": "Child Development • Pedagogy • Hindi & English • Reasoning • Haryana GK • Subject Knowledge",
    "topicsHi": "बाल विकास • शिक्षाशास्त्र • हिंदी एवं अंग्रेज़ी • तर्कशक्ति • हरियाणा सामान्य ज्ञान • विषय ज्ञान"
  },
  {
    "id": "ctet",
    "title": "CTET – Paper I & II",
    "hi": "CTET – पेपर I एवं II",
    "topics": "Child Development • Learning & Pedagogy • Language I & II • Mathematics • Environmental Studies • Social Studies",
    "topicsHi": "बाल विकास • अधिगम एवं शिक्षाशास्त्र • भाषा I एवं II • गणित • पर्यावरण अध्ययन • सामाजिक अध्ययन"
  },
  {
    "id": "ugc-net-political-science",
    "title": "UGC NET – Political Science",
    "hi": "UGC NET – राजनीति विज्ञान",
    "topics": "Political Theory • Indian Government • Comparative Politics • International Relations • Public Administration • Political Thought",
    "topicsHi": "राजनीतिक सिद्धांत • भारतीय शासन • तुलनात्मक राजनीति • अंतरराष्ट्रीय संबंध • लोक प्रशासन • राजनीतिक चिंतन"
  },
  {
    "id": "ugc-net-education",
    "title": "UGC NET – Education",
    "hi": "UGC NET – शिक्षा",
    "topics": "Educational Philosophy • Psychology • Research & Statistics • Curriculum • Teacher Education • Educational Management",
    "topicsHi": "शिक्षा दर्शन • मनोविज्ञान • शोध एवं सांख्यिकी • पाठ्यचर्या • शिक्षक शिक्षा • शैक्षिक प्रबंधन"
  },
  {
    "id": "upsc-hpsc",
    "title": "UPSC / HPSC – General Studies",
    "hi": "UPSC / HPSC – सामान्य अध्ययन",
    "topics": "Indian History • Geography • Constitution • Economy • Environment • Science & Technology • Current Affairs",
    "topicsHi": "भारतीय इतिहास • भूगोल • संविधान • अर्थव्यवस्था • पर्यावरण • विज्ञान एवं प्रौद्योगिकी • समसामयिकी"
  },
  {
    "id": "teacher-recruitment",
    "title": "Teacher Recruitment",
    "hi": "शिक्षक भर्ती",
    "topics": "PRT / TGT / PGT preparation • Teaching Aptitude • Child Development & Pedagogy • Subject Knowledge (including Social Science) • General Awareness",
    "topicsHi": "PRT / TGT / PGT की तैयारी • शिक्षण अभिरुचि • बाल विकास एवं शिक्षाशास्त्र • विषय ज्ञान (सामाजिक विज्ञान सहित) • सामान्य जागरूकता"
  },
  {
    "id": "railways",
    "title": "Railways",
    "hi": "रेलवे भर्ती",
    "topics": "Mathematics • General Intelligence & Reasoning • General Awareness • General Science",
    "topicsHi": "गणित • सामान्य बुद्धिमत्ता एवं तर्कशक्ति • सामान्य जागरूकता • सामान्य विज्ञान"
  },
  {
    "id": "ssc",
    "title": "SSC",
    "hi": "SSC",
    "topics": "Quantitative Aptitude • General Intelligence & Reasoning • English • General Awareness",
    "topicsHi": "गणितीय योग्यता • सामान्य बुद्धिमत्ता एवं तर्कशक्ति • अंग्रेज़ी • सामान्य जागरूकता"
  },
  {
    "id": "state-pcs",
    "title": "State PCS",
    "hi": "राज्य PCS",
    "topics": "Indian Polity • History • Geography • Economy • State-specific General Knowledge • Current Affairs",
    "topicsHi": "भारतीय राजव्यवस्था • इतिहास • भूगोल • अर्थव्यवस्था • राज्य विशेष सामान्य ज्ञान • समसामयिकी"
  },
  {
    "id": "banking",
    "title": "Banking",
    "hi": "बैंकिंग",
    "topics": "Quantitative Aptitude • Reasoning • English • Banking Awareness • General Awareness",
    "topicsHi": "गणितीय योग्यता • तर्कशक्ति • अंग्रेज़ी • बैंकिंग जागरूकता • सामान्य जागरूकता"
  },
  {
    "id": "haryana-cet",
    "title": "Haryana CET",
    "hi": "हरियाणा CET",
    "topics": "Haryana GK • General Awareness • Reasoning • Mathematics • Hindi & English • Computer Awareness",
    "topicsHi": "हरियाणा सामान्य ज्ञान • सामान्य जागरूकता • तर्कशक्ति • गणित • हिंदी एवं अंग्रेज़ी • कंप्यूटर ज्ञान"
  }
] as const;
export type PublicExamEntry={id:string;title:string;hi:string;topics:string;topicsHi:string};
// Cache only public exam labels, never student or faculty account records.
let publicExamCache:{entries:PublicExamEntry[];savedAt:number}|null=null;
let publicExamRequest:Promise<PublicExamEntry[]>|null=null;
const EXAM_CACHE_MS=60000;
function loadPublicExamCatalog():Promise<PublicExamEntry[]>{
 if(publicExamRequest)return publicExamRequest;
 if(publicExamCache&&Date.now()-publicExamCache.savedAt<EXAM_CACHE_MS)return Promise.resolve(publicExamCache.entries);
 publicExamRequest=(async()=>{
 const {data,error}=await requireSupabase().from('teacher_exam_master').select('scope_key,label,active').eq('active',true).order('label').range(0,499);
 if(error||!Array.isArray(data)||!data.every(r=>typeof r.scope_key==='string'&&/^exam:[a-z0-9][a-z0-9-]{0,62}$/.test(r.scope_key)&&typeof r.label==='string'&&r.active===true))throw Error('Exam catalog unavailable');
 const entries:PublicExamEntry[]=data.map(r=>{const id=r.scope_key.slice(5),original=EXAM_CATALOG.find(e=>e.id===id);rememberTeacherExamLabel(r.scope_key,r.label);return {id,title:r.label,hi:original?.title===r.label?original.hi:r.label,topics:original?.topics??'',topicsHi:original?.topicsHi??''};});
 publicExamCache={entries,savedAt:Date.now()};
 return entries;
 })().catch(error=>{publicExamCache=null;throw error;}).finally(()=>{publicExamRequest=null;});
 return publicExamRequest;
}
export function usePublicExamCatalog(enabled=true){
 const initial=publicExamCache&&Date.now()-publicExamCache.savedAt<EXAM_CACHE_MS?publicExamCache.entries:null;
 const [catalog,setCatalog]=useState<PublicExamEntry[]>(()=>initial??[]),[loading,setLoading]=useState(!initial),[error,setError]=useState(false);
 useEffect(()=>{
  if(!enabled)return;
  let live=true,inFlight=false;
  const refresh=()=>{
   if(!live||inFlight||document.hidden)return;
   inFlight=true;
   void loadPublicExamCatalog().then(entries=>{if(live){setCatalog(entries);setError(false);}}).catch(()=>{if(live){setCatalog([]);setError(true);}}).finally(()=>{inFlight=false;if(live)setLoading(false);});
  };
  refresh();window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
  return()=>{live=false;window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
 },[enabled]);
 return {catalog,loading,error};
}
export const DEFAULT_EXAM = 'htet';
const COMMON = [{"title":"1. बाल विकास एवं शिक्षाशास्त्र / CDP (30)","body":"<div class=\"topic\"><b>विकास / Development</b><br>विकास के सिद्धांत, वंशानुक्रम और वातावरण, संज्ञानात्मक, सामाजिक एवं भावनात्मक विकास / principles, heredity and environment, cognitive and social-emotional development.</div><div class=\"topic\"><b>अधिगम / Learning</b><br>Piaget, Vygotsky, Kohlberg, अधिगम सिद्धांत, प्रेरणा, स्मृति, बुद्धि, व्यक्तिगत भिन्नताएँ / learning theories, motivation, memory, intelligence and individual differences.</div><div class=\"topic\"><b>समावेशी शिक्षा / Inclusion</b><br>विविध शिक्षार्थी, विशेष शैक्षिक आवश्यकताएँ, लैंगिक समानता, बाल-केंद्रित कक्षा / diverse learners, special educational needs, equity and child-centred learning.</div><div class=\"topic\"><b>शिक्षण एवं मूल्यांकन / Teaching & assessment</b><br>कक्षा प्रबंधन, रचनात्मक अधिगम, आकलन, प्रतिक्रिया, उपचारात्मक शिक्षण / classroom management, constructive learning, assessment, feedback and remediation.</div>"},{"title":"2. हिंदी (15)","body":"<div class=\"topic\"><b>भाषा एवं व्याकरण</b><br>अपठित गद्यांश, संज्ञा, सर्वनाम, विशेषण, क्रिया, काल, लिंग, वचन, कारक, संधि, समास, उपसर्ग-प्रत्यय, पर्यायवाची, विलोम, मुहावरे, लोकोक्तियाँ, वर्तनी तथा वाक्य शुद्धि।</div>"},{"title":"3. English (15)","body":"<div class=\"topic\"><b>Language proficiency</b><br>Reading comprehension, parts of speech, articles, determiners, tenses, subject–verb agreement, prepositions, conjunctions, vocabulary, synonyms, antonyms, spelling, sentence correction, voice and narration.</div>"},{"title":"4. गणितीय योग्यता / Quantitative Aptitude (10)","body":"<div class=\"topic\"><b>अंकगणित / Arithmetic</b><br>संख्या पद्धति, सरलीकरण, HCF–LCM, भिन्न, दशमलव, प्रतिशत, अनुपात-समानुपात, औसत / number system, simplification, fractions, decimals, percentages, ratio and averages.</div><div class=\"topic\"><b>अनुप्रयोग / Applications</b><br>लाभ-हानि, साधारण व चक्रवृद्धि ब्याज, समय एवं कार्य, चाल-समय-दूरी, मापन, आँकड़ा विश्लेषण / profit and loss, interest, work, speed, measurement and data interpretation.</div>"},{"title":"5. तर्कशक्ति / Reasoning (10)","body":"<div class=\"topic\"><b>मौखिक एवं तार्किक / Verbal & logical</b><br>समानता, वर्गीकरण, संख्या-अक्षर श्रृंखला, कोडिंग-डिकोडिंग, रक्त संबंध, दिशा, क्रम, कथन-निष्कर्ष / analogy, classification, series, coding, relationships, directions, ordering and inference.</div><div class=\"topic\"><b>चित्रात्मक / Non-verbal</b><br>आकृति श्रृंखला, दर्पण प्रतिबिंब, पैटर्न और आकृति वर्गीकरण / figure series, mirror images and patterns.</div>"},{"title":"6. हरियाणा सामान्य ज्ञान / Haryana GK (10)","body":"<div class=\"topic\"><b>इतिहास एवं संस्कृति / History & culture</b><br>राज्य गठन, ऐतिहासिक स्थल, स्वतंत्रता आंदोलन, लोकनृत्य, लोकगीत, मेले, त्योहार, साहित्य / formation, historical sites, freedom movement and cultural traditions.</div><div class=\"topic\"><b>भूगोल एवं अर्थव्यवस्था / Geography & economy</b><br>जिले, नदियाँ, जलवायु, कृषि, सिंचाई, उद्योग, वन्यजीव और पर्यावरण / districts, rivers, climate, agriculture, irrigation, industries and biodiversity.</div><div class=\"topic\"><b>राजव्यवस्था एवं समसामयिकी / Polity & current affairs</b><br>राज्य प्रशासन, पंचायती राज, योजनाएँ, खेल, पुरस्कार, संस्थान और हाल की सत्यापित घटनाएँ / administration, local government, schemes, sports, awards and recent verified events.</div>"}];
const PRT = [{"title":"गणित / Mathematics (30)","body":"<div class=\"topic\"><b>संख्याएँ / Numbers</b><br>गिनती, स्थानीय मान, संख्या तुलना, चार मूल संक्रियाएँ, गुणज-गुणनखंड, भिन्न और दशमलव / counting, place value, operations, factors, fractions and decimals.</div><div class=\"topic\"><b>मापन एवं ज्यामिति / Measurement & geometry</b><br>लंबाई, भार, धारिता, समय, मुद्रा, परिमाप, क्षेत्रफल, आकार, सममिति / length, weight, capacity, time, money, perimeter, area, shapes and symmetry.</div><div class=\"topic\"><b>आँकड़े एवं शिक्षण / Data & pedagogy</b><br>तालिका, चित्रलेख, पैटर्न, गतिविधि आधारित गणित, गलतियों का निदान और मूल्यांकन / tables, pictographs, patterns, activities, error diagnosis and assessment.</div>"},{"title":"पर्यावरण अध्ययन / Environmental Studies (30)","body":"<div class=\"topic\"><b>परिवार एवं समाज / Family & society</b><br>परिवार, रिश्ते, समुदाय, कार्य, खेल, आवास, परिवहन और संचार / relationships, community, work, play, shelter, travel and communication.</div><div class=\"topic\"><b>प्रकृति एवं स्वास्थ्य / Nature & health</b><br>पौधे, पशु, भोजन, पानी, स्वच्छता, मानव शरीर, स्वास्थ्य और स्थानीय पर्यावरण / plants, animals, food, water, hygiene, body and surroundings.</div><div class=\"topic\"><b>पर्यावरण एवं शिक्षण / Environment & pedagogy</b><br>प्राकृतिक संसाधन, प्रदूषण, संरक्षण, अवलोकन, प्रयोग, भ्रमण, परियोजना और मूल्यांकन / resources, pollution, conservation, observation, inquiry, visits, projects and assessment.</div>"}];
const TGT = "<table><thead><tr><th>विषय / Subject</th><th>मुख्य अध्ययन क्षेत्र / Key preparation areas</th></tr></thead><tbody><tr><td>Social Studies / सामाजिक अध्ययन</td><td>इतिहास, भूगोल, नागरिक शास्त्र, अर्थशास्त्र; maps, sources, democracy and development.</td></tr><tr><td>Science / विज्ञान</td><td>पदार्थ, गति, बल, ऊर्जा, प्रकाश, विद्युत, जीव जगत, मानव शरीर, पर्यावरण / physics, chemistry and biology fundamentals.</td></tr><tr><td>Mathematics / गणित</td><td>संख्या, बीजगणित, ज्यामिति, त्रिकोणमिति, क्षेत्रमिति, सांख्यिकी, प्रायिकता / core school mathematics.</td></tr><tr><td>English</td><td>Reading, grammar, vocabulary, school literature, language teaching.</td></tr><tr><td>Hindi / हिंदी</td><td>व्याकरण, गद्य, पद्य, साहित्य, भाषा शिक्षण।</td></tr><tr><td>Sanskrit / संस्कृत</td><td>शब्दरूप, धातुरूप, संधि, समास, कारक, अनुवाद, साहित्य, शिक्षण।</td></tr><tr><td>Punjabi / पंजाबी; Urdu / उर्दू</td><td>निर्धारित पाठ, व्याकरण, पठन, साहित्य, भाषा शिक्षण / prescribed texts and language skills.</td></tr><tr><td>Physical Education / शारीरिक शिक्षा</td><td>स्वास्थ्य, खेल नियम, फिटनेस अवधारणाएँ, खेल शिक्षण / health, sports and teaching.</td></tr><tr><td>Home Science / गृह विज्ञान</td><td>पोषण, संसाधन प्रबंधन, वस्त्र, परिवार, बाल विकास / nutrition and family studies.</td></tr><tr><td>Art / कला; Music / संगीत</td><td>कला तत्व, रंग, रचना, कला इतिहास; स्वर, ताल, राग और संगीत सिद्धांत / art and music foundations.</td></tr></tbody></table>";
const PGT = "<table><thead><tr><th>विषय / Subject</th><th>मुख्य अध्ययन क्षेत्र / Key preparation areas</th></tr></thead><tbody><tr><td>Political Science / राजनीति विज्ञान</td><td>राजनीतिक सिद्धांत, भारतीय संविधान, भारतीय राजनीति, अंतरराष्ट्रीय संबंध / political theory, constitution, Indian and world politics.</td></tr><tr><td>History / इतिहास</td><td>प्राचीन, मध्यकालीन, आधुनिक भारत, विश्व इतिहास, ऐतिहासिक स्रोत / Indian and world history.</td></tr><tr><td>Geography / भूगोल</td><td>भौतिक, मानव, आर्थिक और भारतीय भूगोल, मानचित्र / physical and human geography.</td></tr><tr><td>Economics / अर्थशास्त्र</td><td>सूक्ष्म, समष्टि, सांख्यिकी, भारतीय अर्थव्यवस्था / micro, macro, statistics and Indian economy.</td></tr><tr><td>Sociology / समाजशास्त्र</td><td>समाज, संस्थाएँ, स्तरीकरण, परिवर्तन, भारतीय समाज / institutions, stratification and social change.</td></tr><tr><td>Psychology / मनोविज्ञान</td><td>विकास, संज्ञान, व्यक्तित्व, मनोवैज्ञानिक प्रक्रियाएँ / development, cognition and personality.</td></tr><tr><td>Commerce / वाणिज्य</td><td>लेखाशास्त्र, व्यवसाय अध्ययन, वित्त, प्रबंधन / accounting, business and management.</td></tr><tr><td>English</td><td>Literature, comprehension, grammar, language and literary analysis.</td></tr><tr><td>Hindi / हिंदी; Sanskrit / संस्कृत</td><td>व्याकरण, गद्य-पद्य, साहित्य, काव्य एवं भाषा अध्ययन।</td></tr><tr><td>Punjabi / पंजाबी; Urdu / उर्दू</td><td>निर्धारित साहित्य, व्याकरण, आलोचना और भाषा अध्ययन / literature and language.</td></tr></tbody></table><table><thead><tr><th>विषय / Subject</th><th>मुख्य अध्ययन क्षेत्र / Key preparation areas</th></tr></thead><tbody><tr><td>Mathematics / गणित</td><td>समुच्चय, फलन, बीजगणित, कलन, सदिश, निर्देशांक ज्यामिति, प्रायिकता / algebra, calculus, geometry and probability.</td></tr><tr><td>Physics / भौतिकी</td><td>यांत्रिकी, ऊष्मा, दोलन, विद्युत, चुंबकत्व, प्रकाशिकी, आधुनिक भौतिकी / mechanics, thermal physics, electromagnetism and optics.</td></tr><tr><td>Chemistry / रसायन विज्ञान</td><td>परमाणु संरचना, बंधन, साम्य, ऊष्मागतिकी, कार्बनिक व अकार्बनिक रसायन / physical, organic and inorganic chemistry.</td></tr><tr><td>Biology / जीवविज्ञान</td><td>कोशिका, शरीर क्रिया विज्ञान, आनुवंशिकी, विकास, पारिस्थितिकी / cell biology, physiology, genetics and ecology.</td></tr><tr><td>Computer Science / कंप्यूटर विज्ञान</td><td>प्रोग्रामिंग, डेटा संरचना, डेटाबेस, नेटवर्क, डिजिटल तर्क / programming, data structures, databases and networks.</td></tr><tr><td>Home Science / गृह विज्ञान</td><td>पोषण, मानव विकास, वस्त्र, संसाधन प्रबंधन / nutrition, human development and textiles.</td></tr><tr><td>Physical Education / शारीरिक शिक्षा</td><td>खेल विज्ञान, शरीर रचना, स्वास्थ्य, खेल मनोविज्ञान / sports science, anatomy and psychology.</td></tr><tr><td>Music / संगीत; Fine Arts / ललित कला</td><td>संगीत सिद्धांत, राग-ताल; कला इतिहास, दृश्य कला, माध्यम एवं रचना / music theory, art history and composition.</td></tr></tbody></table>";
const OFFICIAL = 'https://bseh.org.in/uploads/files/ca4d5721ceac080d7bc160f37ec6967e.pdf';
const tabs = [
  {id:'syllabus',en:'Syllabus',hi:'पाठ्यक्रम',Icon:FileText},
  {id:'materials',en:'Study Material',hi:'अध्ययन सामग्री',Icon:BookOpen},
  {id:'tests',en:'Online Tests',hi:'ऑनलाइन टेस्ट',Icon:Laptop},
  {id:'papers',en:'Previous Papers',hi:'पिछले प्रश्नपत्र',Icon:Files},
  {id:'videos',en:'Video Classes',hi:'वीडियो कक्षाएँ',Icon:PlayCircle},
  {id:'updates',en:'Exam Updates',hi:'परीक्षा सूचनाएँ',Icon:Bell},
] as const;
type Tab = typeof tabs[number]['id'];
type Level = 'PRT'|'TGT'|'PGT';
const contentClass='overflow-x-auto text-sm leading-relaxed text-slate-700 [&_.topic]:border-b [&_.topic]:border-slate-100 [&_.topic]:py-2 [&_.topic_b]:text-[#4c117e] [&_table]:w-full [&_table]:border-collapse [&_th]:bg-sky-50 [&_th]:p-2 [&_th]:text-left [&_td]:border-b [&_td]:border-slate-200 [&_td]:p-2 [&_td]:align-top';
type ExamNote={review_id:string;subject:string;chapter:string;title:string;notes:string};
function PublishedCompetitiveNotes({examId,en}:{examId:string;en:boolean}){
 const [rows,setRows]=useState<ExamNote[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(false),[page,setPage]=useState(0);
 useEffect(()=>{let current=true;setRows([]);setLoading(true);setError(false);void(async()=>{try{const {data,error}=await requireSupabase().from('teacher_competitive_notes').select('review_id,subject,chapter,title,notes').eq('exam_id',examId).eq('published',true).order('created_at',{ascending:false}).order('review_id',{ascending:false}).range(page*20,page*20+19);if(error||!Array.isArray(data))throw new Error('Notes unavailable');if(current)setRows(data);}catch{if(current)setError(true);}finally{if(current)setLoading(false);}})();return()=>{current=false;};},[examId,page]);
 return <section className="space-y-3" aria-label="Published exam notes"><h3 className="font-bold text-[#4c117e]">{en?'Exam Study Notes':'परीक्षा अध्ययन सामग्री'}</h3>{loading?<p role="status" className="sr-only">{en?'Loading notes…':'अध्ययन सामग्री लोड हो रही है…'}</p>:error?<p role="alert">{en?'Notes are temporarily unavailable.':'अध्ययन सामग्री अभी उपलब्ध नहीं है।'}</p>:!rows.length?<p className="text-sm text-slate-500">{en?'No published notes on this page.':'इस पृष्ठ पर प्रकाशित नोट्स उपलब्ध नहीं हैं।'}</p>:rows.map(r=><details key={r.review_id} className="rounded-xl border border-violet-100 bg-white p-3"><summary className="cursor-pointer font-semibold break-words text-[#4c117e]">{r.title}<span className="block text-xs font-normal text-slate-600">{r.subject} · {r.chapter}</span></summary><p className="mt-3 whitespace-pre-wrap break-words text-sm text-slate-800">{r.notes}</p></details>)}<div className="flex gap-2"><button type="button" disabled={loading||page===0} onClick={()=>setPage(v=>v-1)} className="rounded border px-3 py-1 disabled:opacity-40">{en?'Previous':'पिछला'}</button><button type="button" disabled={loading||rows.length<20} onClick={()=>setPage(v=>v+1)} className="rounded border px-3 py-1 disabled:opacity-40">{en?'Next':'अगला'}</button></div></section>;
}

export function CompetitiveExamPage({examId,language,onNavigate,catalog=EXAM_CATALOG,loading=false,error=false,initialTab='syllabus'}:{initialTab?:Tab;examId:string;language:string;onNavigate:(page:string,panel?:string)=>void;catalog?:readonly PublicExamEntry[];loading?:boolean;error?:boolean}){
  const match=catalog.find(e=>e.id===(examId==='tgt-social-science'?'teacher-recruitment':examId));
  const exam=match??EXAM_CATALOG[0];
  const en=language==='en',htet=exam.id==='htet';
  const [tab,setTab]=useState<Tab>(initialTab);
  const [level,setLevel]=useState<Level>('PRT');
  const title=htet&&exam.title===EXAM_CATALOG[0].title?'HTET 2026':en?exam.title:exam.hi;
  const date=level==='PGT'?'26 Dec 2026':'27 Dec 2026';
  const time=level==='TGT'?'10:00 AM–12:30 PM':'3:00–5:30 PM';
  const items=level==='PRT'?[...COMMON,...PRT]:[...COMMON,{title:en?'Subject-specific syllabus (60 marks)':'विषय विशेष पाठ्यक्रम (60 अंक)',body:level==='TGT'?TGT:PGT}];
  if(loading||error||!match)return <section className="mx-auto max-w-5xl space-y-4 p-5"><h1 className="text-lg font-bold text-[#4c117e]">{en?'Competitive examinations':'प्रतियोगी परीक्षाएँ'}</h1><p role={error?'alert':'status'} className={loading?'sr-only':undefined}>{loading?(en?'Loading exam catalog…':'परीक्षा सूची लोड हो रही है…'):error?(en?'Exam catalog temporarily unavailable. Refresh to retry.':'परीक्षा सूची अभी उपलब्ध नहीं है। Refresh करें।'):(en?'This exam is not currently available. Select an active exam below.':'यह परीक्षा अभी उपलब्ध नहीं है। नीचे सक्रिय परीक्षा चुनें।')}</p>{!loading&&!error&&<div className="grid gap-2 sm:grid-cols-2">{catalog.map(e=><button key={e.id} type="button" className="rounded-lg border p-3 text-left font-semibold text-indigo-950" onClick={()=>onNavigate('exams',e.id)}>{en?e.title:e.hi}</button>)}</div>}</section>;
  return <section className="bg-[#f8f5fc] py-2 sm:py-3">
    <div className="mx-auto max-w-7xl space-y-4 px-3 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600"><span>{en?'Competitive Exams':'प्रतियोगी परीक्षाएँ'} / {title}</span><button type="button" onClick={()=>onNavigate('home')} className="inline-flex min-h-9 items-center gap-1 rounded-md border border-sky-200 bg-white px-3 text-sky-900"><ArrowLeft className="h-4 w-4"/>{en?'Back to Home':'मुख्य पृष्ठ'}</button></div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#dfd2ef] bg-[#f1e9fb] p-4 sm:px-6">
        <div className="min-w-0"><h1 className="text-lg font-extrabold text-[#4c117e] sm:text-xl">{title}</h1><p className="mt-1 text-sm text-[#624778]">{htet?(en?'Haryana Teacher Eligibility Test':'हरियाणा अध्यापक पात्रता परीक्षा'):(en?'Exam preparation resources':'परीक्षा तैयारी संसाधन')}</p></div>
        <div className="flex items-center gap-2 text-xs font-semibold text-[#4c117e]">{htet&&<><CalendarDays className="h-4 w-4"/><span>26–27 Dec 2026</span></>}<GraduationCap className="h-8 w-8 shrink-0"/></div>
      </div>
      {htet&&<div role="group" aria-label={en?'HTET level':'HTET स्तर'} className="grid grid-cols-3 gap-2">{(['PRT','TGT','PGT'] as const).map((l,i)=><button key={l} type="button" aria-pressed={level===l} onClick={()=>setLevel(l)} className={'min-h-11 rounded-lg border px-2 py-2 text-sm font-bold transition '+(level===l?'border-[#c44708] bg-[#c44708] text-white':'border-sky-200 bg-white text-[#4c117e] hover:bg-sky-50')}>{l}<span className="ml-1 text-xs font-medium"> · {['I','II','III'][i]}</span></button>)}</div>}
      <div role="group" aria-label={en?'Exam resources':'परीक्षा संसाधन'} className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{tabs.map(({id,en:label,hi,Icon})=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)} className={'flex min-h-14 items-center justify-center gap-2 rounded-lg border px-2 py-2 text-xs font-bold transition sm:text-sm '+(tab===id?'border-[#c44708] bg-[#c44708] text-white':'border-sky-200 bg-white text-[#4c117e] hover:bg-sky-50')}><Icon className="h-4 w-4 shrink-0"/>{en?label:hi}</button>)}</div>
      <div className={'grid gap-4 '+(htet?'lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]':'grid-cols-1')}>
        <main className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-5">
          <h2 className="text-lg font-extrabold text-[#4c117e]">{htet?level+' – ':''}{en?tabs.find(t=>t.id===tab)?.en:tabs.find(t=>t.id===tab)?.hi}</h2>
          {tab==='syllabus'&&(htet?<><div className="grid grid-cols-3 gap-2">{[['150',en?'Questions':'प्रश्न'],['150',en?'Marks':'अंक'],['150 min',en?'Duration':'समय']].map(([n,label])=><div key={label} className="rounded-lg bg-sky-50 p-3 text-center"><p className="text-lg font-extrabold text-[#4c117e]">{n}</p><p className="text-xs text-slate-600">{label}</p></div>)}</div><p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">{en?'Independent KSOL preparation guide, not an official chapter-by-chapter syllabus. Check BSEH for the latest instructions.':'KSOL की स्वतंत्र तैयारी मार्गदर्शिका; बोर्ड का आधिकारिक अध्यायवार पाठ्यक्रम नहीं। नवीनतम निर्देश BSEH से जाँचें।'}</p><div className="space-y-2">{items.map(item=><details key={level+item.title} className="group rounded-lg border border-slate-200"><summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-3 text-sm font-bold text-[#4c117e] [&::-webkit-details-marker]:hidden"><span>{item.title}</span><ChevronDown className="h-4 w-4 shrink-0 transition group-open:rotate-180"/></summary><div className={'p-3 '+contentClass} dangerouslySetInnerHTML={{__html:item.body}}/></details>)}</div><a className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#c44708] px-4 py-2 text-sm font-bold text-white" href={import.meta.env.BASE_URL+'competitive-exams/htet/'}><FileText className="h-4 w-4"/>{en?'Read complete bilingual guide':'पूरी द्विभाषी मार्गदर्शिका पढ़ें'}</a></>:<><p className="text-sm text-slate-600">{en?'Preparation areas (not an official syllabus)':'तैयारी के मुख्य क्षेत्र (आधिकारिक पाठ्यक्रम नहीं)'}</p><div className="grid gap-2 sm:grid-cols-2">{(en?exam.topics:exam.topicsHi).split(' • ').filter(Boolean).map(t=><div key={t} className="rounded-lg border border-slate-200 p-3 text-sm font-semibold text-[#4c117e]">{t}</div>)}</div></>)}
          {tab==='syllabus'&&!htet&&!exam.topics&&<p className="text-sm text-slate-500">{en?'Syllabus details have not been published yet.':'पाठ्यक्रम का विवरण अभी प्रकाशित नहीं हुआ है।'}</p>}
          {tab==='materials'&&<div className="space-y-3"><PublishedCompetitiveNotes key={exam.id} examId={exam.id} en={en}/><button type="button" onClick={()=>onNavigate('materials')} className="min-h-10 rounded-lg bg-[#c44708] px-4 text-sm font-bold text-white">{en?'Open general study library':'सामान्य अध्ययन सामग्री'}</button></div>}
          {tab==='tests'&&<div className="space-y-3"><p className="text-sm text-slate-600">{en?'Open the published test catalogue filtered to your target examination. Login and existing eligibility rules apply to attempts.':'अपनी लक्षित परीक्षा के प्रकाशित टेस्ट देखें। टेस्ट देने के लिए लॉगिन और मौजूदा पात्रता नियम लागू रहेंगे।'}</p>{exam.id.startsWith('ugc-net')&&<p className="text-xs text-slate-500">{en?'Both UGC NET subjects currently share the UGC NET / JRF catalogue. Use the subject filter to narrow results.':'दोनों UGC NET विषयों की अभी एक ही UGC NET / JRF टेस्ट सूची है। विषय फ़िल्टर से चुनें।'}</p>}{exam.id==='state-pcs'&&<p className="text-xs text-slate-500">{en?'HPSC tests are linked here for Haryana. Separate test categories for other states are not available yet.':'हरियाणा के लिए HPSC टेस्ट यहाँ जुड़े हैं। अन्य राज्यों की अलग टेस्ट श्रेणियाँ अभी उपलब्ध नहीं हैं।'}</p>}<div className="flex flex-wrap gap-2">{teacherExamTestTargets('exam:'+exam.id).map(target=><button key={target} type="button" onClick={()=>onNavigate('tests',target)} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#c44708] px-4 text-sm font-bold text-white"><Laptop className="h-4 w-4"/>{examTargetLabel(target)} {en?'Tests':'टेस्ट'}</button>)}</div></div>}
          {tab==='papers'&&htet&&<div className="space-y-3"><p className="text-sm text-slate-600">{en?'Original BSEH papers and answer keys. Open the year below and select Level I (PRT), II (TGT) or III (PGT), then the relevant subject and set. These are official external documents, not online scored tests.':'मूल BSEH प्रश्नपत्र एवं उत्तर कुंजी। वर्ष चुनकर Level I (PRT), II (TGT) या III (PGT), विषय और सेट चुनें। ये बोर्ड के बाहरी दस्तावेज हैं, ऑनलाइन अंकित टेस्ट नहीं।'}</p>{[{year:2024,paper:'https://bseh.org.in/htet-old-question-paper-sample-2024',key:'https://bseh.org.in/answerkeyhtet24new'},{year:2023,paper:'https://bseh.org.in/htet-old-question-paper-sample-2023',key:'https://bseh.org.in/final-answer-key-of-htet-exam-dec-2023'},{year:2022,paper:'https://bseh.org.in/htet-old-question-paper-sample-2022',key:'https://bseh.org.in/final-answer-key-of-htet2022'}].map(row=><article key={row.year} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"><div><h3 className="font-bold text-[#4c117e]">HTET {row.year}</h3><p className="text-xs text-slate-500">{level} · {en?'Official BSEH archive':'बोर्ड के मूल प्रश्नपत्र'}</p></div><div className="flex flex-wrap gap-2"><a href={row.paper} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center rounded-lg bg-[#c44708] px-3 text-xs font-bold text-white">{en?'Question papers':'प्रश्नपत्र'}</a><a href={row.key} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center rounded-lg border border-sky-200 px-3 text-xs font-bold text-sky-900">{en?'Answer keys':'उत्तर कुंजी'}</a></div></article>)}<a className="inline-flex text-sm font-semibold text-sky-800 underline" href="https://bseh.org.in/htet-old-question-paper" target="_blank" rel="noreferrer">{en?'View BSEH full archive':'बोर्ड का पूरा संग्रह देखें'}</a><p className="text-xs text-slate-500">{en?'Match year, level, subject and paper set before checking answers.':'उत्तर मिलाने से पहले वर्ष, स्तर, विषय और पेपर सेट का मिलान करें।'}</p></div>}
          {((tab==='papers'&&!htet)||tab==='videos')&&<p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">{en?'No resources published in this section yet.':'इस सेक्शन में अभी सामग्री प्रकाशित नहीं है।'}</p>}
          {tab==='updates'&&(htet?<div className="space-y-2 text-sm"><p>{level}: {date} · {time}</p><a className="font-semibold text-sky-800 underline" href={OFFICIAL} target="_blank" rel="noreferrer">{en?'BSEH examination schedule':'BSEH परीक्षा कार्यक्रम'}</a></div>:<p className="text-sm text-slate-600">{en?'No exam-specific updates published yet.':'अभी परीक्षा-विशेष सूचना प्रकाशित नहीं है।'}</p>)}
        </main>
        {htet&&<aside className="space-y-3"><section className="rounded-xl border border-slate-200 bg-white p-4"><h2 className="flex items-center gap-2 font-extrabold text-[#4c117e]"><CalendarDays className="h-4 w-4"/>{en?'Exam schedule':'परीक्षा कार्यक्रम'}</h2><p className="mt-3 text-sm font-bold">{level} · {date}</p><p className="mt-1 text-sm text-slate-600">{time}</p><a className="mt-3 inline-flex text-sm font-semibold text-sky-800 underline" href={OFFICIAL} target="_blank" rel="noreferrer">{en?'Official notification':'आधिकारिक सूचना'}</a></section><section className="rounded-xl border border-slate-200 bg-white p-4"><h2 className="font-extrabold text-[#4c117e]">{en?'Quick links':'महत्वपूर्ण लिंक'}</h2><div className="mt-3 grid gap-2 text-sm"><a className="text-sky-800 underline" href="https://bseh.org.in/" target="_blank" rel="noreferrer">BSEH</a><a className="text-sky-800 underline" href="https://ncert.nic.in/textbook.php" target="_blank" rel="noreferrer">NCERT Textbooks</a></div></section></aside>}
      </div>
    </div>
  </section>;
}
