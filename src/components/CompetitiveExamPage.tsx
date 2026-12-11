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
 return <section className="space-y-3" aria-label="Published exam notes"><h3 className="font-bold text-[#4c117e]">{en?'Exam Study Notes':'परीक्षा अध्ययन सामग्री'}</h3>{loading?<p role="status" className="sr-only">{en?'Loading notes…':'अध्ययन सामग्री लोड हो रही है…'}</p>:error?<p role="alert">{en?'Notes are temporarily unavailable.':'अध्ययन सामग्री अभी उपलब्ध नहीं है।'}</p>:!rows.length?<p className="text-sm text-slate-500">{en?'No published notes on this page.':'इस पृष्ठ पर प्रकाशित नोट्स उपलब्ध नहीं हैं।'}</p>:rows.map(r=><details key={r.review_id} className="rounded-lg border border-violet-100 bg-white px-3 py-2.5 shadow-sm"><summary className="cursor-pointer font-semibold break-words text-[#4c117e]">{r.title}<span className="block text-xs font-normal text-slate-600">{r.subject} · {r.chapter}</span></summary><p className="mt-3 whitespace-pre-wrap break-words text-sm text-slate-800">{r.notes}</p></details>)}<div className="flex gap-2"><button type="button" disabled={loading||page===0} onClick={()=>setPage(v=>v-1)} className="rounded border px-3 py-1 disabled:opacity-40">{en?'Previous':'पिछला'}</button><button type="button" disabled={loading||rows.length<20} onClick={()=>setPage(v=>v+1)} className="rounded border px-3 py-1 disabled:opacity-40">{en?'Next':'अगला'}</button></div></section>;
}


type OfficialResource={label:string;hi:string;url:string;authority:string};
type ResourceTab='syllabus'|'papers'|'updates';
const ref=(label:string,hi:string,url:string,authority:string):OfficialResource=>({label,hi,url,authority});
const hpsc='https://hpsc.gov.in/en-us/';
const ssc='https://ssc.gov.in/';
const rrb='https://www.rrbcdg.gov.in/';
const net={
 syllabus:[ref('Paper I and subject syllabi','पेपर I और विषयवार पाठ्यक्रम','https://www.ugcnetonline.in/syllabus-new.php','UGC')],
 papers:[ref('Historical question paper archive','पुराने प्रश्नपत्र संग्रह','https://www.ugcnetonline.in/?lang=en','UGC'),ref('NTA examination archive','NTA परीक्षा संग्रह','https://ugcnet.nta.nic.in/archive/','NTA')],
 updates:[ref('Current notices and candidate services','वर्तमान सूचनाएँ एवं अभ्यर्थी सेवाएँ','https://ugcnet.nta.nic.in/','NTA')]
};
const pcs={
 syllabus:[ref('Haryana syllabus and exam scheme','हरियाणा पाठ्यक्रम और परीक्षा योजना',hpsc,'HPSC')],
 papers:[ref('Previous year question papers (Haryana)','हरियाणा के पिछले प्रश्नपत्र',hpsc,'HPSC')],
 updates:[ref('Advertisements, schedules and results (Haryana)','विज्ञापन, कार्यक्रम और परिणाम (हरियाणा)',hpsc,'HPSC')]
};
const resources:Record<string,Partial<Record<ResourceTab,OfficialResource[]>>>={
 htet:{syllabus:[ref('Board portal — current HTET bulletin','बोर्ड पोर्टल — वर्तमान HTET विवरणिका','https://bseh.org.in/','BSEH')],updates:[ref('Latest board notices','बोर्ड की नवीनतम सूचनाएँ','https://bseh.org.in/recent-news','BSEH')]},
 ctet:{syllabus:[ref('Current information bulletin','वर्तमान सूचना विवरणिका','https://ctet.nic.in/information-bulletin/','CBSE / CTET')],papers:[ref('2026 question paper archive','2026 के प्रश्नपत्र','https://ctet.nic.in/category/archive/?cyear=2026','CBSE / CTET'),ref('2024 question paper archive','2024 के प्रश्नपत्र','https://ctet.nic.in/category/archive/?cyear=2024','CBSE / CTET'),ref('Full question paper archive','संपूर्ण प्रश्नपत्र संग्रह','https://ctet.nic.in/archive/','CBSE / CTET'),ref('Previous answer keys','पिछली उत्तर कुंजियाँ','https://ctet.nic.in/document-category/previous-year-answer-key/','CBSE / CTET')],updates:[ref('Public notices','सार्वजनिक सूचनाएँ','https://ctet.nic.in/document-category/public-notices/','CBSE / CTET')]},
 'ugc-net-political-science':net,'ugc-net-education':net,
 'state-pcs':pcs,'upsc-hpsc':{syllabus:[...pcs.syllabus,ref('Union civil services examination notices','संघ सिविल सेवा परीक्षा अधिसूचनाएँ','https://upsc.gov.in/','UPSC')],papers:[...pcs.papers,ref('Previous year question papers','पिछले वर्षों के प्रश्नपत्र','https://upsc.gov.in/examinations/previous-question-papers','UPSC')],updates:[...pcs.updates,ref('Union examination updates','संघ परीक्षा सूचनाएँ','https://upsc.gov.in/','UPSC')]},
 'teacher-recruitment':{syllabus:[ref('Post-specific recruitment syllabus','पदवार भर्ती पाठ्यक्रम','https://www.hssc.gov.in/examsyllabus','HSSC'),...pcs.syllabus],papers:pcs.papers,updates:[ref('Recruitment public notices','भर्ती सार्वजनिक सूचनाएँ','https://www.hssc.gov.in/publicNotice','HSSC'),...pcs.updates]},
 ssc:{syllabus:[ref('Exam-specific syllabus','परीक्षावार पाठ्यक्रम',ssc+'for-candidates/syllabus','SSC'),ref('Scheme of examination','परीक्षा योजना',ssc+'for-candidates/scheme-of-examination','SSC')],papers:[ref('Official portal — previous year question paper section','आधिकारिक पोर्टल — पिछले प्रश्नपत्र अनुभाग',ssc,'SSC'),ref('Official answer keys and response-sheet notices','आधिकारिक उत्तर कुंजियाँ एवं प्रतिक्रिया पत्रक सूचनाएँ',ssc+'home/answer-key','SSC')],updates:[ref('Notice board','सूचना बोर्ड',ssc+'home/notice-board','SSC'),ref('Examination calendar','परीक्षा कैलेंडर',ssc+'for-candidates/examination-calendar','SSC')]},
 railways:{syllabus:[ref('Recruitment-specific CEN and exam scheme','भर्ती-विशिष्ट CEN एवं परीक्षा योजना',rrb,'RRB Chandigarh')],papers:[ref('Recruitment notices and answer-key access when released','भर्ती सूचनाएँ और जारी होने पर उत्तर कुंजी',rrb,'RRB Chandigarh')],updates:[ref('Official recruitment notices','आधिकारिक भर्ती सूचनाएँ',rrb,'RRB Chandigarh')]},
 'haryana-cet':{syllabus:[ref('Official syllabus list','आधिकारिक पाठ्यक्रम सूची','https://www.hssc.gov.in/examsyllabus','HSSC')],papers:[ref('Commission notices and released answer keys','आयोग की सूचनाएँ एवं जारी उत्तर कुंजियाँ','https://www.hssc.gov.in/publicNotice','HSSC')],updates:[ref('CET and recruitment notices','CET एवं भर्ती सूचनाएँ','https://www.hssc.gov.in/publicNotice','HSSC')]},
 banking:{syllabus:[ref('Recruitment notifications and exam scheme','भर्ती अधिसूचनाएँ एवं परीक्षा योजना','https://www.ibps.in/crp-updates/','IBPS')],updates:[ref('CRP updates','CRP सूचनाएँ','https://www.ibps.in/crp-updates/','IBPS')]}
};
function OfficialResourcePanel({examId,tab,en}:{examId:string;tab:ResourceTab;en:boolean}){
 const links=resources[examId]?.[tab]??[];
 if(!links.length)return null;
 return <section className="space-y-2 rounded-xl border border-violet-200 bg-violet-50/40 p-3" aria-label={en?'Official resources':'आधिकारिक संसाधन'}>
 <div className="flex items-center gap-2 text-sm font-extrabold text-[#4c117e]"><FileText className="h-4 w-4"/>{en?'Official resource centre':'आधिकारिक संसाधन केंद्र'}</div>
 <p className="text-xs leading-relaxed text-slate-600">{en?'External official sources. Select the exact exam, year, subject and notification. These are not locally hosted papers or automatically imported notices.':'बाहरी आधिकारिक स्रोत। सही परीक्षा, वर्ष, विषय और अधिसूचना चुनें। ये स्थानीय प्रश्नपत्र या स्वतः आयातित सूचनाएँ नहीं हैं।'}</p>
 {links.map(r=><a key={r.url} href={r.url} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-violet-100 bg-white px-3 py-2 hover:border-violet-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-700"><span className="min-w-0"><span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">{r.authority}</span><span className="block break-words text-sm font-semibold text-[#4c117e]">{en?r.label:r.hi}</span></span><span className="shrink-0 text-xs font-bold text-[#a83b08]">{en?'Open ↗':'खोलें ↗'}</span></a>)}
 </section>;
}
type StarterNote={title:string;hi:string;body:string;bodyHi:string;check:string;checkHi:string};
const pedagogy:StarterNote={title:'Constructivist learning and formative assessment',hi:'रचनावादी अधिगम एवं निर्माणात्मक आकलन',body:'Constructivism treats learning as active meaning-making based on prior knowledge. Piaget emphasizes assimilation and accommodation; Vygotsky emphasizes social interaction and the zone of proximal development. Scaffolding means temporary support that is gradually withdrawn. Formative assessment collects evidence during learning to adjust teaching; summative assessment evaluates achievement at the end. In classroom scenarios, prefer feedback, discussion, inclusive participation and diagnosis over mere recall or punishment.',bodyHi:'रचनावाद में विद्यार्थी पूर्वज्ञान के आधार पर सक्रिय रूप से अर्थ का निर्माण करता है। पियाजे आत्मसात और समायोजन पर, वायगोत्स्की सामाजिक अंतःक्रिया और निकटस्थ विकास क्षेत्र पर बल देते हैं। स्कैफोल्डिंग अस्थायी सहायता है जिसे धीरे-धीरे हटाया जाता है। निर्माणात्मक आकलन अधिगम के दौरान शिक्षण सुधारता है, जबकि संकलनात्मक आकलन अंत में उपलब्धि मापता है। कक्षा आधारित प्रश्नों में प्रतिपुष्टि, संवाद, समावेशन और त्रुटि निदान को प्राथमिकता दें।',check:'A teacher adjusts instruction after an exit ticket. Which assessment? Formative, because evidence guides ongoing instruction.',checkHi:'शिक्षक कक्षा के अंत में छोटे प्रश्न के आधार पर अगला शिक्षण बदलता है। कौन-सा आकलन? निर्माणात्मक, क्योंकि साक्ष्य से शिक्षण सुधरता है।'};
const quant:StarterNote={title:'Percentages, ratios and successive change',hi:'प्रतिशत, अनुपात और क्रमिक परिवर्तन',body:'A percentage is a fraction with denominator 100. Convert a ratio a:b into shares a/(a+b) and b/(a+b). Successive percentage changes a% and b% combine as a+b+ab/100, using negative signs for decreases. Profit percentage uses cost price; discount percentage uses marked price. Keep the base quantity explicit before calculating. Equal percentage increase and decrease do not cancel.',bodyHi:'प्रतिशत का अर्थ प्रति सौ है। a:b अनुपात में हिस्से a/(a+b) और b/(a+b) होते हैं। क्रमिक a% और b% परिवर्तनों का कुल प्रभाव a+b+ab/100 है; कमी के लिए ऋण चिह्न लें। लाभ प्रतिशत का आधार क्रय मूल्य और छूट का आधार अंकित मूल्य है। गणना से पहले आधार राशि निश्चित करें। समान प्रतिशत वृद्धि और कमी एक-दूसरे को निरस्त नहीं करतीं।',check:'Price increases 20% and then decreases 20%. Net change = 20−20−4 = −4%.',checkHi:'मूल्य पहले 20% बढ़ा फिर 20% घटा। कुल परिवर्तन 20−20−4 = −4% है।'};
const polity:StarterNote={title:'Constitutional remedies and judicial review',hi:'संवैधानिक उपचार और न्यायिक पुनरावलोकन',body:'Article 32 protects enforcement of fundamental rights through the Supreme Court. Article 226 empowers High Courts to issue writs for fundamental rights and other legal rights. Habeas corpus concerns unlawful detention; mandamus commands performance of a public duty; prohibition prevents excess jurisdiction; certiorari quashes an unlawful decision of an inferior adjudicatory authority; quo warranto questions entitlement to a public office. Judicial review tests state action against constitutional limits.',bodyHi:'अनुच्छेद 32 सर्वोच्च न्यायालय द्वारा मौलिक अधिकारों के प्रवर्तन से संबंधित है। अनुच्छेद 226 उच्च न्यायालयों को मौलिक एवं अन्य विधिक अधिकारों के लिए रिट जारी करने की शक्ति देता है। बंदी प्रत्यक्षीकरण अवैध निरोध से, परमादेश सार्वजनिक कर्तव्य से, प्रतिषेध अधिकारिता के अतिक्रमण को रोकने से, उत्प्रेषण अधीनस्थ न्यायनिर्णायक प्राधिकारी के अवैध निर्णय को निरस्त करने से तथा अधिकार पृच्छा सार्वजनिक पद के अधिकार से संबंधित है। न्यायिक पुनरावलोकन राज्य की कार्रवाई को संवैधानिक सीमाओं पर परखता है।',check:'Which article gives High Courts wider writ jurisdiction? Article 226.',checkHi:'उच्च न्यायालयों की व्यापक रिट अधिकारिता किस अनुच्छेद में है? अनुच्छेद 226।'};
const research:StarterNote={title:'Research methods: validity, reliability and sampling',hi:'शोध विधियाँ: वैधता, विश्वसनीयता और प्रतिचयन',body:'Validity concerns whether a measure supports the intended interpretation; reliability concerns consistency. A reliable instrument may still be invalid. Probability sampling uses known selection probabilities; simple random sampling, stratification and cluster sampling solve different design problems. A correlation alone cannot establish causation. In experimental research, random assignment helps balance confounders; it is not the same as random sampling.',bodyHi:'वैधता का संबंध मापन के अभिप्रेत अर्थ से और विश्वसनीयता का संबंध परिणामों की संगति से है। विश्वसनीय उपकरण भी अवैध हो सकता है। प्रायिकता प्रतिचयन में चयन की प्रायिकताएँ ज्ञात होती हैं; सरल यादृच्छिक, स्तरीकृत और गुच्छ प्रतिचयन अलग समस्याओं का समाधान करते हैं। सहसंबंध अकेले कारणता सिद्ध नहीं करता। प्रयोग में यादृच्छिक आवंटन बाहरी चरों को संतुलित करने में मदद करता है और यह यादृच्छिक प्रतिचयन से अलग है।',check:'A scale always reads 2 kg too high. Consistent but inaccurate: reliable readings, poor validity for true weight.',checkHi:'तराजू हर बार 2 किग्रा अधिक दिखाता है। संगत लेकिन गलत: विश्वसनीयता संभव है, वास्तविक भार के लिए वैधता कम है।'};
const politicalTheory:StarterNote={title:'Liberty, equality and justice',hi:'स्वतंत्रता, समानता और न्याय',body:'Negative liberty concerns freedom from interference; positive liberty concerns the capacity for self-direction. Formal equality concerns equal legal status, while substantive equality examines practical barriers. Rawls gives equal basic liberties priority and permits social and economic inequalities subject to fair equality of opportunity and benefit to the least advantaged. Distinguish the difference principle from simple utilitarian maximization.',bodyHi:'नकारात्मक स्वतंत्रता हस्तक्षेप से मुक्ति है; सकारात्मक स्वतंत्रता आत्मनिर्देशन की क्षमता से संबंधित है। औपचारिक समानता समान विधिक स्थिति पर, वास्तविक समानता व्यावहारिक बाधाओं पर ध्यान देती है। रॉल्स समान मूल स्वतंत्रताओं को प्राथमिकता देते हैं और सामाजिक-आर्थिक असमानताओं को अवसर की उचित समानता तथा सबसे कम लाभान्वित के हित की शर्त से जोड़ते हैं। अंतर सिद्धांत को उपयोगितावादी अधिकतमकरण से अलग रखें।',check:'Which thinker proposed the difference principle? John Rawls.',checkHi:'अंतर सिद्धांत किस विचारक ने प्रतिपादित किया? जॉन रॉल्स।'};

const reasoning:StarterNote={title:'Reasoning: syllogism and set relations',hi:'तर्कशक्ति: न्यायवाक्य एवं समुच्चय संबंध',body:'Represent universal statements as set inclusion and particular statements as an intersection known to contain at least one element. All A are B does not imply all B are A. Some A are B is convertible to some B are A; no A are B is convertible to no B are A. For a conclusion to follow, it must hold in every arrangement satisfying the premises. Do not assume facts from real life or infer existence from a universal statement alone in modern predicate logic.',bodyHi:'सार्वत्रिक कथन को समुच्चय के समावेशन और विशेष कथन को कम से कम एक सदस्य वाले प्रतिच्छेद से दर्शाएँ। सभी A, B हैं से सभी B, A हैं निष्कर्ष नहीं निकलता। कुछ A, B हैं से कुछ B, A हैं निकलता है; कोई A, B नहीं है से कोई B, A नहीं है भी निकलता है। वैध निष्कर्ष हर संभव व्यवस्था में सत्य होना चाहिए। वास्तविक जीवन का अतिरिक्त ज्ञान न जोड़ें और आधुनिक विधेय तर्क में केवल सार्वत्रिक कथन से अस्तित्व न मानें।',check:'All teachers are graduates. No graduate is illiterate. Conclusion: no teacher is illiterate. This follows by set inclusion.',checkHi:'सभी शिक्षक स्नातक हैं। कोई स्नातक निरक्षर नहीं है। निष्कर्ष: कोई शिक्षक निरक्षर नहीं है। यह समावेशन से सिद्ध होता है।'};
const science:StarterNote={title:'General science: work, energy and power',hi:'सामान्य विज्ञान: कार्य, ऊर्जा और शक्ति',body:'For a constant force, work W = F s cos θ, where θ is the angle between force and displacement. The SI unit is joule. Net work equals the change in kinetic energy; kinetic energy = mv²/2. Near Earth, gravitational potential energy change is mgΔh. Power is work per unit time and is measured in watts. A force perpendicular to displacement does zero work. Distinguish physical work from muscular effort.',bodyHi:'स्थिर बल के लिए कार्य W = F s cos θ है, जहाँ θ बल और विस्थापन के बीच का कोण है। SI मात्रक जूल है। कुल कार्य गतिज ऊर्जा के परिवर्तन के बराबर होता है; गतिज ऊर्जा = mv²/2। पृथ्वी के निकट गुरुत्वीय स्थितिज ऊर्जा का परिवर्तन mgΔh है। शक्ति प्रति इकाई समय किया गया कार्य है, जिसका मात्रक वाट है। विस्थापन के लंबवत बल का कार्य शून्य होता है। शारीरिक प्रयास और भौतिक कार्य को अलग समझें।',check:'A machine performs 600 J of work in 3 s. Average power = 600/3 = 200 W.',checkHi:'मशीन 3 सेकंड में 600 जूल कार्य करती है। औसत शक्ति = 600/3 = 200 वाट।'};
const comparative:StarterNote={title:'Comparative politics: institutions and political systems',hi:'तुलनात्मक राजनीति: संस्थाएँ एवं राजनीतिक व्यवस्थाएँ',body:'The institutional approach examines constitutional arrangements and organizations; behaviouralism emphasizes observable political behaviour; comparative political economy studies how institutions and markets interact. In a parliamentary system, the executive is politically accountable to the legislature and depends on its confidence. In a presidential system, the executive ordinarily has a separately constituted tenure. Federalism concerns constitutionally structured allocation of powers, while decentralization may occur in unitary systems too. Distinguish regime type from form of government.',bodyHi:'संस्थागत दृष्टिकोण संवैधानिक व्यवस्थाओं और संगठनों का अध्ययन करता है; व्यवहारवाद प्रेक्षणीय राजनीतिक व्यवहार पर बल देता है; तुलनात्मक राजनीतिक अर्थव्यवस्था संस्थाओं और बाजारों के संबंधों का अध्ययन करती है। संसदीय व्यवस्था में कार्यपालिका विधायिका के प्रति राजनीतिक रूप से उत्तरदायी होती है और उसके विश्वास पर निर्भर रहती है। अध्यक्षीय व्यवस्था में कार्यपालिका का सामान्यतः पृथक निर्धारित कार्यकाल होता है। संघवाद संवैधानिक शक्ति-वितरण है, जबकि विकेंद्रीकरण एकात्मक व्यवस्था में भी हो सकता है। शासन-प्रकार और सरकार के स्वरूप का अंतर समझें।',check:'Is administrative decentralization alone sufficient to establish federalism? No; constitutional allocation of powers is central.',checkHi:'क्या केवल प्रशासनिक विकेंद्रीकरण संघवाद सिद्ध करता है? नहीं; संवैधानिक शक्ति-वितरण केंद्रीय तत्व है।'};
const assessment:StarterNote={title:'Assessment: diagnostic, formative and summative',hi:'मूल्यांकन: निदानात्मक, निर्माणात्मक और संकलनात्मक',body:'Diagnostic assessment identifies prior knowledge, misconceptions and learning difficulties. Formative assessment uses evidence during instruction to improve learning. Summative assessment judges achievement at the end of a defined period. Criterion-referenced interpretation compares performance against learning standards, whereas norm-referenced interpretation compares learners with a reference group. Assessment for learning emphasizes actionable feedback rather than marks alone.',bodyHi:'निदानात्मक मूल्यांकन पूर्वज्ञान, भ्रांतियों और अधिगम कठिनाइयों की पहचान करता है। निर्माणात्मक मूल्यांकन शिक्षण के दौरान साक्ष्य का उपयोग करके अधिगम सुधारता है। संकलनात्मक मूल्यांकन निर्धारित अवधि के अंत में उपलब्धि का आकलन करता है। मानदंड-संदर्भित व्याख्या प्रदर्शन को अधिगम मानकों से, जबकि मानक-संदर्भित व्याख्या संदर्भ समूह से तुलना करती है। अधिगम हेतु मूल्यांकन केवल अंकों के बजाय उपयोगी प्रतिपुष्टि पर केंद्रित है।',check:'A rubric compares each response with specified learning outcomes. This is criterion-referenced interpretation.',checkHi:'रूब्रिक प्रत्येक उत्तर को निर्धारित अधिगम परिणामों से मिलाता है। यह मानदंड-संदर्भित व्याख्या है।'};
const notes:Record<string,StarterNote[]>={htet:[pedagogy,assessment,quant,reasoning],ctet:[pedagogy,assessment,quant],'teacher-recruitment':[pedagogy,assessment,polity],ssc:[quant,reasoning,polity,science],railways:[quant,reasoning,science,polity],'state-pcs':[polity,comparative,science],'upsc-hpsc':[polity,comparative,science],'haryana-cet':[polity,quant,reasoning,science],banking:[quant,reasoning],'ugc-net-political-science':[research,politicalTheory,comparative,polity],'ugc-net-education':[research,pedagogy,assessment]};
function StarterLearningNotes({examId,en}:{examId:string;en:boolean}){
 const items=notes[examId]??[];
 if(!items.length)return null;
 return <section className="space-y-2" aria-label={en?'KSOL revision notes':'KSOL पुनरावृत्ति नोट्स'}>
 <div><h3 className="text-sm font-extrabold text-[#4c117e]">{en?'KSOL Quick Revision':'KSOL त्वरित पुनरावृत्ति'}</h3><p className="text-xs text-slate-600">{en?'Original introductory notes • selected concepts, not complete syllabus':'मौलिक प्रारंभिक नोट्स • चुनिंदा अवधारणाएँ, संपूर्ण पाठ्यक्रम नहीं'}</p></div>
 {items.map((n,i)=><details key={n.title} className="group rounded-lg border border-violet-200 bg-white"><summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-bold text-[#4c117e] [&::-webkit-details-marker]:hidden"><span className="rounded-md bg-violet-100 px-2 py-1 text-xs tabular-nums">{String(i+1).padStart(2,'0')}</span><span className="flex-1">{en?n.title:n.hi}</span><ChevronDown className="h-4 w-4 shrink-0 group-open:rotate-180"/></summary><div className="space-y-3 border-t border-violet-100 p-3 text-sm leading-relaxed text-slate-700"><p>{en?n.body:n.bodyHi}</p><div className="rounded-md bg-orange-50 p-3 text-sm text-slate-900"><strong className="block text-[#a83b08]">{en?'Exam checkpoint':'परीक्षा अभ्यास'}</strong>{en?n.check:n.checkHi}</div></div></details>)}
 </section>;
}


type ExamTestSummary={id:string;title:{en?:string;hi?:string};subject:string;chapter:string;target_exam:string;total_marks:number;duration_minutes:number;updated_at:string};
function PublishedExamTests({examId,en,onNavigate}:{examId:string;en:boolean;onNavigate:(page:string,panel?:string)=>void}){
 const targets=teacherExamTestTargets('exam:'+examId);
 const [rows,setRows]=useState<ExamTestSummary[]>([]),[status,setStatus]=useState<'loading'|'ready'|'error'>('loading');
 useEffect(()=>{
  let live=true;
  setStatus('loading');setRows([]);
  const examTargets=[...teacherExamTestTargets('exam:'+examId)];
  if(!examTargets.length){setStatus('ready');return;}
  void(async()=>{try{
    const {data,error}=await requireSupabase().from('tests').select('id,title,subject,chapter,target_exam,total_marks,duration_minutes,updated_at').eq('is_published',true).eq('audience_type','competitive').in('target_exam',examTargets).order('updated_at',{ascending:false,nullsFirst:false}).order('id',{ascending:true}).limit(30);
    if(error||!Array.isArray(data))throw Error('Catalogue unavailable');
    if(live){setRows(data as ExamTestSummary[]);setStatus('ready');}
  }catch{if(live)setStatus('error');}})();
  return()=>{live=false;};
 },[examId]);
 const root=import.meta.env.BASE_URL.replace(/\/$/,'');
 const shared=examId.startsWith('ugc-net');
 return <div className="space-y-2">
  {shared&&<p className="text-xs text-slate-600">{en?'Shared UGC NET / JRF catalogue — check the subject shown on each test.':'साझा UGC NET / JRF टेस्ट सूची — प्रत्येक टेस्ट का विषय देखें।'}</p>}
  {status==='loading'?<p role="status" className="sr-only">{en?'Loading published tests':'प्रकाशित टेस्ट लोड हो रहे हैं'}</p>:status==='error'?<p role="alert" className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">{en?'Test list temporarily unavailable. Open the existing catalogue below.':'टेस्ट सूची अभी उपलब्ध नहीं है। नीचे मौजूदा टेस्ट सूची खोलें।'}</p>:rows.length===0?<p className="rounded-lg bg-violet-50 p-3 text-sm text-slate-600">{en?'No tests published for this examination yet.':'इस परीक्षा के लिए अभी टेस्ट प्रकाशित नहीं हैं।'}</p>:<div className="overflow-hidden rounded-lg border border-violet-100">
   {rows.map((t,i)=><article key={t.id} className="flex flex-wrap items-center gap-2 border-b border-violet-100 px-3 py-2.5 last:border-b-0 hover:bg-violet-50/50">
    <span className="shrink-0 rounded-md bg-violet-100 px-2 py-1 text-xs font-bold tabular-nums text-[#4c117e]">{String(i+1).padStart(2,'0')}</span>
    <div className="min-w-0 flex-1"><h3 className="break-words text-sm font-bold text-[#4c117e]">{(en?t.title?.en:t.title?.hi)||t.title?.en||t.title?.hi||t.id}</h3><p className="mt-0.5 break-words text-xs text-slate-600">{[t.subject,t.chapter].filter(Boolean).join(' · ')}</p><p className="mt-1 text-xs font-medium tabular-nums text-slate-700">{t.total_marks} {en?'marks':'अंक'} · {t.duration_minutes} {en?'min':'मिनट'}</p></div>
    <a href={root+'/online-tests/?'+new URLSearchParams({exam:t.target_exam,testId:t.id}).toString()} className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-[#a83b08] px-3 text-xs font-bold text-white hover:bg-[#883007] focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-700">{en?'Start Test':'टेस्ट शुरू करें'}</a>
   </article>)}
  </div>}
  <div className="flex flex-wrap gap-2">{targets.map(target=><button key={target} type="button" onClick={()=>onNavigate('tests',target)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-violet-200 bg-white px-3 text-xs font-bold text-[#4c117e] hover:bg-violet-50"><Laptop className="h-4 w-4"/>{examTargetLabel(target)} · {en?'All tests':'सभी टेस्ट'}</button>)}</div>
 </div>;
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
  return <section className="bg-gradient-to-b from-[#f5effc] to-white py-2 sm:py-3">
    <div className="mx-auto max-w-7xl space-y-3 px-3 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600"><span>{en?'Competitive Exams':'प्रतियोगी परीक्षाएँ'} / {title}</span><button type="button" onClick={()=>onNavigate('home')} className="inline-flex min-h-9 items-center gap-1 rounded-md border border-sky-200 bg-white px-3 text-sky-900"><ArrowLeft className="h-4 w-4"/>{en?'Back to Home':'मुख्य पृष्ठ'}</button></div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-800 bg-gradient-to-br from-[#38105d] via-[#542287] to-[#7133a3] px-4 py-3 text-white shadow-[0_3px_0_#2e0d4b,0_6px_14px_#42206b26] sm:px-6">
        <div className="min-w-0"><h1 className="text-lg font-extrabold tracking-tight text-white sm:text-xl">{title}</h1><p className="mt-1 text-xs font-medium text-violet-100 sm:text-sm">{htet?(en?'Haryana Teacher Eligibility Test':'हरियाणा अध्यापक पात्रता परीक्षा'):(en?'Exam preparation resources':'परीक्षा तैयारी संसाधन')}</p></div>
        <div className="flex items-center gap-2 text-xs font-semibold text-violet-100">{htet&&<><CalendarDays className="h-4 w-4"/><span>26–27 Dec 2026</span></>}<GraduationCap className="h-8 w-8 shrink-0"/></div>
      </div>
      {htet&&<div role="group" aria-label={en?'HTET level':'HTET स्तर'} className="grid grid-cols-3 gap-2">{(['PRT','TGT','PGT'] as const).map((l,i)=><button key={l} type="button" aria-pressed={level===l} onClick={()=>setLevel(l)} className={'min-h-11 rounded-lg border px-2 py-2 text-sm font-bold transition '+(level===l?'border-[#c44708] bg-[#c44708] text-white':'border-sky-200 bg-white text-[#4c117e] hover:bg-sky-50')}>{l}<span className="ml-1 text-xs font-medium"> · {['I','II','III'][i]}</span></button>)}</div>}
      <div role="group" aria-label={en?'Exam resources':'परीक्षा संसाधन'} className="grid grid-cols-2 gap-1.5 rounded-xl border border-violet-100 bg-white p-1.5 shadow-sm sm:grid-cols-3 lg:grid-cols-6">{tabs.map(({id,en:label,hi,Icon})=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)} className={'flex min-h-11 items-center justify-center gap-2 rounded-lg border px-2 py-2 text-xs font-bold leading-snug transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-700 sm:text-sm '+(tab===id?'border-[#9b3609] bg-gradient-to-b from-[#d65b13] to-[#a83b08] text-white shadow-[0_2px_0_#7f2c08]':'border-violet-100 bg-violet-50/50 text-[#4c117e] hover:bg-violet-100')}><Icon className="h-4 w-4 shrink-0"/>{en?label:hi}</button>)}</div>
      <div className={'grid gap-4 '+(htet?'lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]':'grid-cols-1')}>
        <main className="min-w-0 space-y-3 rounded-xl border border-violet-100 bg-white p-3 shadow-sm sm:p-4">
          <h2 className="border-b-2 border-orange-100 pb-2 text-lg font-extrabold tracking-tight text-[#4c117e]">{htet?level+' – ':''}{en?tabs.find(t=>t.id===tab)?.en:tabs.find(t=>t.id===tab)?.hi}</h2>
          {tab==='syllabus'&&(htet?<><div className="grid grid-cols-3 gap-2">{[['150',en?'Questions':'प्रश्न'],['150',en?'Marks':'अंक'],['150 min',en?'Duration':'समय']].map(([n,label])=><div key={label} className="rounded-lg bg-sky-50 p-3 text-center"><p className="text-lg font-extrabold text-[#4c117e]">{n}</p><p className="text-xs text-slate-600">{label}</p></div>)}</div><p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">{en?'Independent KSOL preparation guide, not an official chapter-by-chapter syllabus. Check BSEH for the latest instructions.':'KSOL की स्वतंत्र तैयारी मार्गदर्शिका; बोर्ड का आधिकारिक अध्यायवार पाठ्यक्रम नहीं। नवीनतम निर्देश BSEH से जाँचें।'}</p><div className="space-y-2">{items.map(item=><details key={level+item.title} className="group rounded-lg border border-slate-200"><summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-3 text-sm font-bold text-[#4c117e] [&::-webkit-details-marker]:hidden"><span>{item.title}</span><ChevronDown className="h-4 w-4 shrink-0 transition group-open:rotate-180"/></summary><div className={'p-3 '+contentClass} dangerouslySetInnerHTML={{__html:item.body}}/></details>)}</div><a className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#c44708] px-4 py-2 text-sm font-bold text-white" href={import.meta.env.BASE_URL+'competitive-exams/htet/'}><FileText className="h-4 w-4"/>{en?'Read complete bilingual guide':'पूरी द्विभाषी मार्गदर्शिका पढ़ें'}</a></>:<><p className="text-sm text-slate-600">{en?'Preparation areas (not an official syllabus)':'तैयारी के मुख्य क्षेत्र (आधिकारिक पाठ्यक्रम नहीं)'}</p><div className="divide-y divide-violet-100 rounded-lg border border-violet-100">{(en?exam.topics:exam.topicsHi).split(' • ').filter(Boolean).map((t,i)=><div key={t} className="flex items-center gap-3 px-3 py-2.5 text-sm font-semibold text-[#4c117e]"><span className="shrink-0 rounded-md bg-violet-100 px-2 py-1 text-xs tabular-nums">{String(i+1).padStart(2,'0')}</span><span>{t}</span></div>)}</div></>)}
          {tab==='syllabus'&&!htet&&!exam.topics&&<p className="text-sm text-slate-500">{en?'Syllabus details have not been published yet.':'पाठ्यक्रम का विवरण अभी प्रकाशित नहीं हुआ है।'}</p>}
          {(tab==='syllabus'||tab==='papers'||tab==='updates')&&<OfficialResourcePanel examId={exam.id} tab={tab} en={en}/>}
          {tab==='materials'&&<div className="space-y-3"><StarterLearningNotes examId={exam.id} en={en}/><PublishedCompetitiveNotes key={exam.id} examId={exam.id} en={en}/><button type="button" onClick={()=>onNavigate('materials')} className="min-h-10 rounded-lg bg-[#c44708] px-4 text-sm font-bold text-white">{en?'Open general study library':'सामान्य अध्ययन सामग्री'}</button></div>}
          {tab==='tests'&&<PublishedExamTests key={exam.id} examId={exam.id} en={en} onNavigate={onNavigate}/>} 
          {tab==='papers'&&htet&&<div className="space-y-3"><p className="text-sm text-slate-600">{en?'Original BSEH papers and answer keys. Open the year below and select Level I (PRT), II (TGT) or III (PGT), then the relevant subject and set. These are official external documents, not online scored tests.':'मूल BSEH प्रश्नपत्र एवं उत्तर कुंजी। वर्ष चुनकर Level I (PRT), II (TGT) या III (PGT), विषय और सेट चुनें। ये बोर्ड के बाहरी दस्तावेज हैं, ऑनलाइन अंकित टेस्ट नहीं।'}</p>{[{year:2024,paper:'https://bseh.org.in/htet-old-question-paper-sample-2024',key:'https://bseh.org.in/answerkeyhtet24new'},{year:2023,paper:'https://bseh.org.in/htet-old-question-paper-sample-2023',key:'https://bseh.org.in/final-answer-key-of-htet-exam-dec-2023'},{year:2022,paper:'https://bseh.org.in/htet-old-question-paper-sample-2022',key:'https://bseh.org.in/final-answer-key-of-htet2022'}].map(row=><article key={row.year} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-violet-100 border-l-4 border-l-[#7734a7] bg-violet-50/30 px-3 py-2.5"><div><h3 className="font-bold text-[#4c117e]">HTET {row.year}</h3><p className="text-xs text-slate-500">{level} · {en?'Official BSEH archive':'बोर्ड के मूल प्रश्नपत्र'}</p></div><div className="flex flex-wrap gap-2"><a href={row.paper} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center rounded-lg bg-[#c44708] px-3 text-xs font-bold text-white">{en?'Question papers':'प्रश्नपत्र'}</a><a href={row.key} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center rounded-lg border border-sky-200 px-3 text-xs font-bold text-sky-900">{en?'Answer keys':'उत्तर कुंजी'}</a></div></article>)}<a className="inline-flex text-sm font-semibold text-sky-800 underline" href="https://bseh.org.in/htet-old-question-paper" target="_blank" rel="noreferrer">{en?'View BSEH full archive':'बोर्ड का पूरा संग्रह देखें'}</a><p className="text-xs text-slate-500">{en?'Match year, level, subject and paper set before checking answers.':'उत्तर मिलाने से पहले वर्ष, स्तर, विषय और पेपर सेट का मिलान करें।'}</p></div>}
          {((tab==='papers'&&!htet&&!resources[exam.id]?.papers?.length)||tab==='videos')&&<p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">{en?'No resources published in this section yet.':'इस सेक्शन में अभी सामग्री प्रकाशित नहीं है।'}</p>}
          {tab==='updates'&&(htet?<div className="space-y-2 text-sm"><p>{level}: {date} · {time}</p><a className="font-semibold text-sky-800 underline" href={OFFICIAL} target="_blank" rel="noreferrer">{en?'BSEH examination schedule':'BSEH परीक्षा कार्यक्रम'}</a></div>:!resources[exam.id]?.updates?.length?<p className="text-sm text-slate-600">{en?'No exam-specific updates published yet.':'अभी परीक्षा-विशेष सूचना प्रकाशित नहीं है।'}</p>:null)}
        </main>
        {htet&&<aside className="space-y-3"><section className="rounded-xl border border-slate-200 bg-white p-4"><h2 className="flex items-center gap-2 font-extrabold text-[#4c117e]"><CalendarDays className="h-4 w-4"/>{en?'Exam schedule':'परीक्षा कार्यक्रम'}</h2><p className="mt-3 text-sm font-bold">{level} · {date}</p><p className="mt-1 text-sm text-slate-600">{time}</p><a className="mt-3 inline-flex text-sm font-semibold text-sky-800 underline" href={OFFICIAL} target="_blank" rel="noreferrer">{en?'Official notification':'आधिकारिक सूचना'}</a></section><section className="rounded-xl border border-slate-200 bg-white p-4"><h2 className="font-extrabold text-[#4c117e]">{en?'Quick links':'महत्वपूर्ण लिंक'}</h2><div className="mt-3 grid gap-2 text-sm"><a className="text-sky-800 underline" href="https://bseh.org.in/" target="_blank" rel="noreferrer">BSEH</a><a className="text-sky-800 underline" href="https://ncert.nic.in/textbook.php" target="_blank" rel="noreferrer">NCERT Textbooks</a></div></section></aside>}
      </div>
    </div>
  </section>;
}
