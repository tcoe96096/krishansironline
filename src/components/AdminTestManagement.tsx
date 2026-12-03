import React, { useCallback, useEffect, useRef, useState } from 'react';
import { requireSupabase } from '../lib/supabase';
import { extractTestDocumentText } from '../lib/extractTestDocumentText';
import { parseExtractedMcqs } from '../lib/parseExtractedMcqs';
import { parseTestDocumentMetadata } from '../lib/parseTestDocumentMetadata';
import { createFreeBilingualJsonPrompt } from '../lib/createFreeBilingualJsonPrompt';
import { ArrowLeft, Plus, Save, Send, RefreshCw, Trash2, Eye, EyeOff, ClipboardList, Search } from 'lucide-react';

type Bilingual = { en: string; hi: string };
type DraftQuestion = { question: Bilingual; options: { en: string[]; hi: string[] }; explanation: Bilingual; marks: number; category: 'factual' | 'conceptual' };
type BankSet = { id: string; title: Bilingual; class_level: string; subject: string; chapter: string; questions: DraftQuestion[]; answer_key: number[]; updated_at: string };
type TestRow = { id: string; title: Bilingual; class_level: string | null; audience_type?: 'school'|'competitive'; target_exam?: string|null; subject: string; chapter: string; duration_minutes: number; total_marks: number; attempt_limit: number; is_published: boolean; questions: DraftQuestion[] };

// Public test metadata only: never include answers or student information.
const buildTestShare = (test: TestRow) => {
  const url = new URL(import.meta.env.BASE_URL + 'online-tests/', window.location.origin);
  url.searchParams.set('testId', test.id);
  if(test.audience_type==='competitive')url.searchParams.set('exam',test.target_exam||'');
  else if(test.class_level)url.searchParams.set('class',String(test.class_level));
  const titleHi = test.title?.hi || test.title?.en || test.id;
  const titleEn = test.title?.en && test.title.en !== titleHi ? ' / ' + test.title.en : '';
  const message = [
    '🎓 *KRISHAN SIR ONLINE LEARNING*',
    '📚 *निःशुल्क शिक्षा – सभी के लिए | Free Education for All*',
    '',
    '📝 *ONLINE TEST | ऑनलाइन टेस्ट*',
    '*' + titleHi + titleEn + '*',
    (test.audience_type==='competitive'?'परीक्षा / Exam: '+test.target_exam:'कक्षा / Class: '+test.class_level),
    'विषय / Subject: ' + test.subject,
    'अध्याय / Chapter: ' + test.chapter,
    'प्रश्न / Questions: ' + (test.questions?.length || 0),
    'कुल अंक / Marks: ' + test.total_marks,
    'समय / Duration: ' + test.duration_minutes + ' min',
    'प्रयास / Attempts: ' + test.attempt_limit,
    'भाषा / Language: हिंदी + English',
    '',
    '🔗 *सीधे टेस्ट दें / Open this test:*',
    url.href,
    'अपनी कक्षा या लक्षित परीक्षा के Learner Account में लॉगिन करें।',
    '',
    '🌟 *Free learning resources | निःशुल्क अध्ययन संसाधन*',
    '• Online tests & mock test series',
    '• Study material, PPT, PDF & practice questions',
    '• Bilingual learning & online results',
    '',
    '🌐 Visit: https://krishansir.online',
    'Contact / संपर्क: 9812534934',
    'Email: krishansir.online@gmail.com',
    '📢 अपने सहपाठियों के साथ साझा करें।',
    '*Learn • Practice • Revise • Achieve*'
  ].join('\n');
  return { url: url.href, message };
};

const POSTER_TEMPLATE_KEY = 'ksol-approved-qr-poster-v3';
const POSTER_LAYOUT_KEY = 'ksol-approved-qr-poster-layout-v1';
type PosterLayout = 'generic'|'modern'|'legacy';
const readPosterLayout=():PosterLayout=>{try{const value=localStorage.getItem(POSTER_LAYOUT_KEY);return value==='modern'||value==='legacy'?value:'generic';}catch{return 'generic';}};
const loadPosterImage = (src: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
  const image=new Image(); image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('Approved poster image could not be loaded.'));image.src=src;
});
const readPosterTemplate=()=>{try{return localStorage.getItem(POSTER_TEMPLATE_KEY)||'';}catch{return '';}};
const storePosterTemplate=async(file:File)=>{
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10*1024*1024)throw new Error('PNG/JPG/WebP up to 10 MB required.');
  const url=URL.createObjectURL(file);
  try{
    const img=await loadPosterImage(url);
    if(!img.naturalWidth||!img.naturalHeight)throw new Error('Invalid image dimensions.');
    const fit=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(img.naturalWidth*fit));
    canvas.height=Math.max(1,Math.round(img.naturalHeight*fit));
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image processing unavailable.');
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    try{localStorage.setItem(POSTER_TEMPLATE_KEY,canvas.toDataURL('image/png'));}catch{localStorage.setItem(POSTER_TEMPLATE_KEY,canvas.toDataURL('image/jpeg',.96));}
  }finally{URL.revokeObjectURL(url);}
};

const createTestPoster=async(test:TestRow,layout:PosterLayout):Promise<Blob>=>{
  const {url}=buildTestShare(test);
  let artwork:HTMLImageElement|null=null;
  const saved=readPosterTemplate();
  try{artwork=await loadPosterImage(saved||import.meta.env.BASE_URL+'images/ksol-approved-qr-poster.png');}
  catch{if(saved)throw new Error('Saved poster could not be opened. Choose another image or remove the saved template.');}
  const QRCode=await import('qrcode');
  // Render the actual test URL locally, including testId and class. Never retain
  // the decorative QR in the reference artwork or call an external QR service.
  const qr=document.createElement('canvas');
  await QRCode.toCanvas(qr,url,{errorCorrectionLevel:'M',margin:4,scale:8,color:{dark:'#000000',light:'#ffffff'}});
  await document.fonts.ready;
  const ratio=artwork?artwork.naturalWidth/artwork.naturalHeight:0;
  const modern=layout==='modern'&&!!artwork&&Math.abs(ratio-4/5)<=.025;
  const legacy=layout==='legacy'&&!!artwork&&Math.abs(ratio-2/3)<=.025;
  if(artwork&&layout!=='generic'&&!modern&&!legacy)throw new Error('Selected layout does not match the image aspect ratio. Choose Any size / Custom layout.');
  const generic=!modern&&!legacy;
  const canvas=document.createElement('canvas');
  // Keep arbitrary artwork proportional and add a separate readable information area.
  const fit=artwork?Math.min(1,1600/Math.max(artwork.naturalWidth,artwork.naturalHeight)):1;
  const artworkWidth=artwork?Math.max(1,Math.round(artwork.naturalWidth*fit)):0;
  const artworkHeight=artwork?Math.max(1,Math.round(artwork.naturalHeight*fit)):0;
  const genericWidth=Math.max(1024,artworkWidth);
  canvas.width=generic?genericWidth:1024;
  canvas.height=generic?(artworkHeight+600):modern?1280:1536;
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Poster rendering unavailable.');
  if(generic){ctx.fillStyle='#071c51';ctx.fillRect(0,0,canvas.width,canvas.height);if(artwork)ctx.drawImage(artwork,Math.floor((canvas.width-artworkWidth)/2),0,artworkWidth,artworkHeight);}
  else if(artwork)ctx.drawImage(artwork,0,0,canvas.width,canvas.height);
  const navy='#071c51',red='#a8000b',font='system-ui, "Noto Sans Devanagari", "Nirmala UI", sans-serif';
  const paint=(x:number,y:number,w:number,h:number,top:string,bottom:string)=>{
    const g=ctx.createLinearGradient(x,y,x,y+h);g.addColorStop(0,top);g.addColorStop(1,bottom);ctx.fillStyle=g;ctx.fillRect(x,y,w,h);
  };
  const label=(value:string,x:number,y:number,w:number,size:number,color:string)=>{
    ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillStyle=color;
    let n=size;ctx.font='800 '+n+'px '+font;
    while(ctx.measureText(value).width>w&&n>17){n--;ctx.font='800 '+n+'px '+font;}
    let v=value;
    if(ctx.measureText(v).width>w){const ch=Array.from(v);while(ch.length&&ctx.measureText(ch.join('')+'…').width>w)ch.pop();v=ch.join('')+'…';}
    ctx.fillText(v,x,y,w);
  };
  if(generic){
    const y=artworkHeight,w=canvas.width;
    const group=test.audience_type==='competitive'?(test.target_exam||'Competitive Exam'):'CLASS '+String(test.class_level||'');
    paint(0,y,w,600,'#071c51','#153d78');
    paint(0,y,w,7,'#ffda6a','#e4aa23');
    label('KRISHAN SIR ONLINE LEARNING',w/2,y+44,w-44,34,'#ffffff');
    label('FREE ONLINE EDUCATION',w/2,y+85,w-44,26,'#ffda6a');
    label(group+' • ONLINE TEST',w/2,y+133,w-44,38,'#ffffff');
    label(test.title?.en||test.title?.hi||test.id,w/2,y+185,w-44,36,'#ffffff');
    if(test.title?.hi&&test.title.hi!==test.title.en)label(test.title.hi,w/2,y+227,w-44,30,'#ffffff');
    const qrSize=232, qrX=w-qrSize-35, leftW=qrX-52, leftX=26+leftW/2;
    paint(24,y+256,leftW,64,'#fff5cf','#f4c344');
    label(test.subject||group,leftX,y+288,leftW-16,32,navy);
    label(String(test.questions?.length||0)+' Questions  •  '+String(test.total_marks)+' Marks',leftX,y+353,leftW-12,28,'#ffffff');
    label(String(test.duration_minutes)+' Minutes • Online Practice',leftX,y+398,leftW-12,28,'#ffffff');
    label('Free Study Material • Syllabus • Online Tests',leftX,y+446,leftW-12,25,'#ffffff');
    label('krishansir.online',leftX,y+493,leftW-12,33,'#ffda6a');
    const modules=qr.width/8,scale=Math.floor(qrSize/modules);
    if(scale<2)throw new Error('Test URL too long for QR.');
    const side=modules*scale;
    ctx.fillStyle='#fff';ctx.fillRect(qrX,y+256,qrSize,qrSize);
    ctx.save();ctx.imageSmoothingEnabled=false;
    ctx.drawImage(qr,qrX+Math.floor((qrSize-side)/2),y+256+Math.floor((qrSize-side)/2),side,side);
    ctx.restore();
    label('Scan to open test',qrX+qrSize/2,y+510,qrSize,22,'#ffda6a');
    label('START YOUR PREPARATION TODAY',w/2,y+565,w-44,30,'#ffffff');
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Poster export failed.')),'image/png'));
  }
  if(modern){
    // Approved 4:5 HTET poster layout: preserve the portrait, brand and website promotion.
    // Replace the entire fixed HTET headline/details area so other tests never retain stale labels.
    paint(16,240,574,554,'#f6faff','#dcecff');
    ctx.strokeStyle='#d6a62a';ctx.lineWidth=3;ctx.strokeRect(19,243,568,548);
    const group=test.audience_type==='competitive'?(test.target_exam||'Competitive Exam'):'CLASS '+String(test.class_level||'');
    label(group,303,297,538,72,navy);
    paint(28,343,550,58,'#ffdc57','#efb61e');label('ONLINE PRACTICE TEST',303,372,532,35,navy);
    const wrapped=(value:string,y:number,size:number,color:string,maxLines:number)=>{
      ctx.font='800 '+size+'px '+font;
      const lines:string[]=[];let line='';
      for(const word of value.split(/\s+/)){const next=line?line+' '+word:word;if(line&&ctx.measureText(next).width>532){lines.push(line);line=word;}else line=next;}
      if(line)lines.push(line);
      const visible=lines.slice(0,maxLines);
      if(lines.length>maxLines)visible[maxLines-1]+='…';
      visible.forEach((v,i)=>label(v,303,y+i*(size+7),532,size,color));
    };
    wrapped(test.title?.en||test.title?.hi||test.id,438,29,navy,2);
    wrapped(test.title?.hi||'',516,27,red,2);
    label(test.subject||'',303,584,532,28,navy);
    const details=[[String(test.questions?.length||0),'QUESTIONS'],[String(test.total_marks),'MARKS'],[String(test.duration_minutes),'MINUTES']];
    details.forEach(([v,t],i)=>{const x=30+i*183;paint(x,615,176,112,'#ffffff','#eaf3ff');ctx.strokeStyle='#d5ac39';ctx.lineWidth=2;ctx.strokeRect(x,615,176,112);label(v,x+88,653,166,40,navy);label(t,x+88,699,166,19,navy);});
    label('FREE ONLINE EDUCATION',303,759,534,30,navy);
    // Replace the decorative QR in this approved layout with the actual test URL.
    const modules=qr.width/8;const scale=Math.floor(211/modules);
    if(scale<2)throw new Error('Test URL is too long for the poster QR area.');
    const side=modules*scale;
    ctx.fillStyle='#fff';ctx.fillRect(69,823,232,211);
    ctx.save();ctx.imageSmoothingEnabled=false;
    ctx.drawImage(qr,69+Math.floor((232-side)/2),823+Math.floor((211-side)/2),side,side);
    ctx.restore();
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Poster export failed.')),'image/png'));
  }
  // Preserve the original brand artwork, icons, portrait, CTA and borders.
  paint(205,389,362,99,'#fffef5','#fff9e3');
  label(test.title?.hi||test.title?.en||test.id,386,415,356,47,red);
  label(test.title?.en||'',386,469,356,37,navy);
  const cells=[
    {x:25,w:172,v:test.audience_type==='competitive'?(test.target_exam||'Exam'):String(test.class_level),size:44},
    {x:213,w:218,v:test.subject,size:30},
    {x:443,w:164,v:String(test.questions?.length||0),size:47},
    {x:620,w:168,v:String(test.total_marks),size:47},
    {x:803,w:197,v:String(test.duration_minutes)+' मिनट',size:40}
  ];
  cells.forEach(({x,w,v,size})=>{
    paint(x,581,w,57,'#fffdf6','#fffdf3');
    label(v,x+w/2,610,w-8,size,red);
  });
  // Replace the entire sample QR including its quiet zone. Use integer-sized
  // QR modules, centered on white, so scanners can reliably decode the symbol.
  ctx.fillStyle='#fff';ctx.fillRect(692,1128,149,145);
  const modules=qr.width/8;
  const scale=Math.floor(145/modules);
  if(scale<2)throw new Error('Test URL is too long for the poster QR area.');
  const side=modules*scale;
  ctx.save();ctx.imageSmoothingEnabled=false;
  ctx.drawImage(qr,692+Math.floor((149-side)/2),1128+Math.floor((145-side)/2),side,side);
  ctx.restore();
  // Keep public contact information correct and readable on every export.
  paint(125,1334,268,44,'#fff','#fff');label('9812534934',259,1356,260,35,red);
  paint(535,1334,447,44,'#fff','#fff');label('krishansir.online@gmail.com',758,1356,438,29,red);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Poster export failed.')),'image/png'));
};

const PublishedTestShare: React.FC<{test: TestRow}> = ({test}) => {
  const [feedback, setFeedback] = useState('');
  const [poster, setPoster] = useState<File|null>(null);
  const [posterUrl, setPosterUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [templateName,setTemplateName]=useState(()=>readPosterTemplate()?'Latest QR poster saved':'Optional template — default poster available');
  const [posterLayout,setPosterLayout]=useState<PosterLayout>(readPosterLayout);
  const changePosterLayout=(value:PosterLayout)=>{setPosterLayout(value);setPoster(null);try{localStorage.setItem(POSTER_LAYOUT_KEY,value);}catch{/* current selection remains usable */}};
  const {url, message} = buildTestShare(test);
  useEffect(()=>{
    setPoster(null); setPosterUrl(''); setFeedback('');
  },[test.id,test.title?.hi,test.title?.en,test.class_level,test.audience_type,test.target_exam,test.subject,test.chapter,test.duration_minutes,test.total_marks,test.attempt_limit,test.questions?.length]);
  useEffect(()=>{
    if (!poster) {setPosterUrl('');return;}
    const objectUrl=URL.createObjectURL(poster);setPosterUrl(objectUrl);
    return ()=>URL.revokeObjectURL(objectUrl);
  },[poster]);
  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback(label + ' copied / कॉपी हो गया।');
    } catch {
      setFeedback('Copy उपलब्ध नहीं है। नीचे से लिंक या संदेश चुनकर कॉपी करें।');
    }
  };
  const generate = async () => {
    setBusy(true);setFeedback('');
    try {
      const blob=await createTestPoster(test,posterLayout);
      setPoster(new File([blob],'KSOL-'+test.id.replace(/[^a-zA-Z0-9_-]/g,'-')+'.png',{type:'image/png'}));
      setFeedback('Poster तैयार है। Share Poster + Link या Download Poster चुनें।');
    }catch(e){setFeedback(e instanceof Error?e.message:'Poster तैयार नहीं हुआ।');}
    finally{setBusy(false);}
  };
  const sharePoster = async () => {
    if (!poster) return;
    const data: ShareData = {files:[poster],text:message};
    try {
      if (!navigator.share || !navigator.canShare?.(data)) {
        setFeedback('इस ब्राउज़र में फोटो और टेक्स्ट का साथ शेयर समर्थित नहीं है। Download Poster और Copy Details से WhatsApp में भेजें।');return;
      }
      await navigator.share(data);
      setFeedback('Share विकल्प खोला गया। यदि संदेश शामिल न हो तो Copy Details से लिंक भेजें।');
    } catch(e) {
      if (e instanceof Error && e.name==='AbortError') return;
      setFeedback('Share उपलब्ध नहीं है। Download Poster और Copy Details का उपयोग करें।');
    }
  };
  const actionClass = 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100';
  return <div className="w-full min-w-0 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
    <p className="mb-2 text-xs font-bold text-emerald-900">Share published test / प्रकाशित टेस्ट साझा करें</p>
    <input readOnly aria-label="Published test link" value={url} onFocus={e=>e.currentTarget.select()} className="w-full min-w-0 rounded-lg border border-emerald-200 bg-white px-2.5 py-2 text-xs text-slate-700" />
    <div className="mt-2 flex flex-wrap gap-2">
      <button type="button" onClick={()=>void copy(url,'Link')} className={actionClass}>Copy Link</button>
      <button type="button" onClick={()=>void copy(message,'Details')} className={actionClass}>Copy Details</button>
      <a href={url} target="_blank" rel="noopener noreferrer" className={actionClass}>Open Test</a>
      <a href={'https://wa.me/?text='+encodeURIComponent(message)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800">WhatsApp Text Share</a>
      <button type="button" disabled={busy} onClick={()=>void generate()} className="rounded-lg bg-sky-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{busy?'Generating…':'Generate Branded Poster'}</button>
    </div>
    <details open={!readPosterTemplate()} className="mt-2 min-w-0 rounded-lg border border-sky-200 bg-white p-2 text-xs text-slate-600">
      <summary className="cursor-pointer font-bold text-sky-900">Original Chat Poster / मूल स्वीकृत पोस्टर</summary>
      <p className="mt-2">किसी भी आकार का PNG/JPG/WebP (10 MB तक) चुनें। सही लेआउट चुनें: Custom में चित्र का अनुपात सुरक्षित रहेगा और नीचे नया टेस्ट विवरण व QR जुड़ेगा। केवल उसी स्वीकृत चैट डिजाइन के लिए 4:5 या 2:3 विकल्प चुनें, क्योंकि उनमें विवरण निर्धारित स्थान पर बदले जाते हैं। Custom चित्र में पुराना QR या गलत टेस्ट विवरण न रखें। बिना अपलोड भी सामान्य ब्रांडेड पोस्टर उपलब्ध है।</p>
      <input type="file" accept="image/png,image/jpeg,image/webp" className="mt-2 block w-full text-xs" onChange={async e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(!f)return;try{await storePosterTemplate(f);setTemplateName(f.name);setPoster(null);setFeedback('Approved template saved. Generate Branded Poster फिर दबाएँ।');}catch(err){setFeedback(err instanceof Error?err.message:'Template save failed.');}}}/>
      <label className="mt-2 block font-semibold text-slate-700">Poster layout / पोस्टर लेआउट<select value={posterLayout} onChange={e=>changePosterLayout(e.target.value as PosterLayout)} className="mt-1 block min-h-9 w-full max-w-sm rounded-lg border border-slate-300 bg-white px-2 text-xs"><option value="generic">Any size / Custom — preserve artwork</option><option value="modern">Approved HTET chat poster (4:5)</option><option value="legacy">Original approved chat poster (2:3)</option></select></label>
      <p className="mt-1">{templateName}</p>
      <button type="button" className="mt-2 text-xs font-bold text-sky-800 underline" onClick={()=>{try{localStorage.removeItem(POSTER_TEMPLATE_KEY);changePosterLayout('generic');setTemplateName('Optional template — default poster available');setPoster(null);setFeedback('Original poster हटाया गया। फिर से चुनें।');}catch{setFeedback('Template reset failed.');}}}>Remove saved template</button>
    </details>
    {poster && posterUrl && <div className="mt-3 rounded-lg border border-sky-200 bg-white p-3">
      <img src={posterUrl} alt="Branded online test promotion poster" className="mx-auto max-h-[420px] max-w-full rounded-lg object-contain"/>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={()=>void sharePoster()} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">Share Poster + Link</button>
        <a href={posterUrl} download={poster.name} className={actionClass}>Download Poster</a>
      </div>
      <p className="mt-2 text-xs text-slate-600">Choose WhatsApp in the device share menu. If unavailable, download the poster and paste the copied details as the caption.</p>
    </div>}
    <details className="mt-2 text-xs text-slate-600"><summary className="cursor-pointer font-semibold">Message preview / संदेश देखें</summary><textarea readOnly aria-label="Share message" value={message} onFocus={e=>e.currentTarget.select()} rows={12} className="mt-2 w-full rounded-lg border border-emerald-200 bg-white p-2 text-xs"/></details>
    {feedback && <p role="status" className="mt-2 text-xs text-emerald-900">{feedback}</p>}
  </div>;
};

const blankQuestion = (): DraftQuestion => ({ question: { en: '', hi: '' }, options: { en: ['', '', '', ''], hi: ['', '', '', ''] }, explanation: { en: '', hi: '' }, marks: 1, category: 'factual' });

export const AdminTestManagement: React.FC = () => {
  const [tests, setTests] = useState<TestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [title, setTitle] = useState<Bilingual>({ en: '', hi: '' });
  const [classLevel, setClassLevel] = useState('10');
  const [audience,setAudience]=useState<'school'|'competitive'>('school');
  const [targetExam,setTargetExam]=useState('');
  const [subject, setSubject] = useState('Social Science');
  const [chapter, setChapter] = useState('');
  const [duration, setDuration] = useState(40);
  const [attemptLimit, setAttemptLimit] = useState(1);
  const [questions, setQuestions] = useState<DraftQuestion[]>([blankQuestion()]);
  const [answers, setAnswers] = useState<number[]>([-1]);
  const [editingTestId, setEditingTestId] = useState<string | null>(null);
  const [revisionSourceId, setRevisionSourceId] = useState<string | null>(null);
  const [bulkJson, setBulkJson] = useState('');
  const [bankSets, setBankSets] = useState<BankSet[]>([]);
  const [bankSearch, setBankSearch] = useState('');
  const [bankSaving, setBankSaving] = useState(false);
  const [documentImportBusy, setDocumentImportBusy] = useState(false);
  const [documentImportStatus, setDocumentImportStatus] = useState('');
  const [documentImportWarnings, setDocumentImportWarnings] = useState<string[]>([]);
  const [documentImportFileName, setDocumentImportFileName] = useState('');
  const [aiAssistBusy, setAiAssistBusy] = useState(false);
  const [aiAnswerSuggestions, setAiAnswerSuggestions] = useState<Record<number, number | null>>({});
  const [aiReviewStatus, setAiReviewStatus] = useState('');
  const draftRevision = useRef(0);
  useEffect(() => { draftRevision.current += 1; }, [questions, title]);

  const loadTests = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const { data, error: queryError } = await requireSupabase().from('tests')
        .select('id,title,class_level,audience_type,target_exam,subject,chapter,duration_minutes,total_marks,attempt_limit,is_published,questions')
        .order('updated_at', { ascending: false });
      if (queryError) throw queryError;
      setTests((data ?? []) as TestRow[]);
    } catch (e) { setError(e instanceof Error ? e.message : 'Tests load नहीं हो पाए।'); }
    finally { setLoading(false); }
  }, []);


  const loadBankSets = useCallback(async () => {
    try {
      const { data, error: bankError } = await requireSupabase().from('question_bank_sets')
        .select('id,title,class_level,subject,chapter,questions,answer_key,updated_at')
        .order('updated_at', { ascending: false }).limit(200);
      if (bankError) throw bankError;
      setBankSets((data ?? []) as BankSet[]);
    } catch (e) { setError(e instanceof Error ? e.message : 'Question Bank लोड नहीं हो सका।'); }
  }, []);

  useEffect(() => { void loadTests(); void loadBankSets(); }, [loadTests, loadBankSets]);

  const saveCurrentToBank = async () => {
    setBankSaving(true); setError(''); setNotice('');
    try {
      if (!title.en.trim() || !title.hi.trim() || !chapter.trim() || !questions.length) throw new Error('दोनों भाषाओं में शीर्षक, अध्याय और प्रश्न आवश्यक हैं।');
      if (answers.length !== questions.length || answers.some((a, i) => !Number.isInteger(a) || a < 0 || a > 3)) throw new Error('हर प्रश्न का सही उत्तर चुनें।');
      if (questions.some(q => !q.question.en.trim() || !q.question.hi.trim() || q.options.en.length !== 4 || q.options.hi.length !== 4 || q.options.en.some(x => !x.trim()) || q.options.hi.some(x => !x.trim()))) throw new Error('हर प्रश्न और चारों विकल्प Hindi तथा English में भरें।');
      if(audience!=='school')throw new Error('Competitive question bank is not enabled yet. Save as a test draft instead.');
      const { error: insertError } = await requireSupabase().from('question_bank_sets').insert({
        title, class_level: classLevel, subject: subject.trim(), chapter: chapter.trim(),
        questions, answer_key: answers, updated_at: new Date().toISOString()
      });
      if (insertError) throw insertError;
      setNotice('प्रश्नों का सेट Question Bank में सुरक्षित हो गया।');
      await loadBankSets();
    } catch (e) { setError(e instanceof Error ? e.message : 'Question Bank में सेव नहीं हुआ।'); }
    finally { setBankSaving(false); }
  };

  const importBankSet = (set: BankSet) => {
    if (!Array.isArray(set.questions) || !Array.isArray(set.answer_key) || set.questions.length !== set.answer_key.length || set.questions.length === 0) {
      setError('इस Question Set का डेटा अधूरा है।'); return;
    }
    if (set.answer_key.some((answer, index) => !Number.isInteger(answer) || answer < 0 || answer > 3 || !Array.isArray(set.questions[index]?.options?.en) || !Array.isArray(set.questions[index]?.options?.hi) || set.questions[index].options.en.length !== 4 || set.questions[index].options.hi.length !== 4)) {
      setError('इस Question Set में किसी प्रश्न का सही उत्तर या चार विकल्प अमान्य हैं।'); return;
    }
    setClassLevel(set.class_level); setSubject(set.subject); setChapter(set.chapter);
    setAiAnswerSuggestions({}); setAiReviewStatus('');
    const untouchedBlankDraft = questions.length === 1 && answers.length === 1 && answers[0] === -1 &&
      !questions[0].question.en.trim() && !questions[0].question.hi.trim() &&
      [...questions[0].options.en, ...questions[0].options.hi].every(x => !x.trim());
    const importedQuestions = set.questions.map(q => ({
      ...q, explanation: q.explanation || { en: '', hi: '' },
      marks: Number(q.marks || 1), category: (q.category === 'conceptual' ? 'conceptual' : 'factual') as 'conceptual' | 'factual'
    }));
    // Starting from an empty form must not leave an invalid blank question at index 0.
    setQuestions(current => untouchedBlankDraft ? importedQuestions : [...current, ...importedQuestions]);
    setAnswers(current => untouchedBlankDraft ? [...set.answer_key] : [...current, ...set.answer_key]);
    setNotice(set.questions.length + ' प्रश्न वर्तमान Test Draft में जोड़ दिए गए हैं। Save Draft दबाएँ।');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };


  const importQuestionDocument = async (file?: File) => {
    if (!file || documentImportBusy) return;
    setDocumentImportBusy(true); setDocumentImportStatus('Opening document…'); setError(''); setNotice('');
    setDocumentImportWarnings([]); setDocumentImportFileName('');
    setAiAnswerSuggestions({}); setAiReviewStatus('');
    try {
      if (editingTestId) throw new Error('पहले वर्तमान Draft की editing पूरी या Cancel करें; Import मौजूदा प्रश्नों को बदल देगा।');
      const rawText = await extractTestDocumentText(file, setDocumentImportStatus);
      const parsed = parseExtractedMcqs(rawText);
      if (parsed.questions.length === 0) {
        throw new Error('चार विकल्पों वाले प्रश्न नहीं मिले। प्रश्न नंबर, A–D विकल्प और text-based PDF/DOCX format जाँचें।');
      }
      // Review-first: never invent a translation, explanation, or answer.
      const imported: DraftQuestion[] = parsed.questions.map(q => {
        const hindi = /[\u0900-\u097f]/.test(q.question);
        const missing = ['', '', '', ''];
        return {
          question: { en: hindi ? '' : q.question, hi: hindi ? q.question : '' },
          options: { en: hindi ? [...missing] : [...q.options], hi: hindi ? [...q.options] : [...missing] },
          explanation: { en: '', hi: '' }, marks: 1, category: 'factual'
        };
      });
      setQuestions(imported);
      setAnswers(parsed.questions.map(q => q.answerIndex ?? -1));
      setDocumentImportFileName(file.name);
      // Only explicit document labels are used to populate settings.
      const metadata = parseTestDocumentMetadata(rawText, file.name, parsed.questions.length);
      setDocumentImportWarnings([...parsed.warnings, ...metadata.warnings]);
      if (metadata.classLevel) setClassLevel(metadata.classLevel);
      if (metadata.subject) setSubject(metadata.subject);
      if (metadata.chapter) setChapter(metadata.chapter);
      if (metadata.durationMinutes !== undefined) setDuration(metadata.durationMinutes);
      if (metadata.attemptLimit !== undefined) setAttemptLimit(metadata.attemptLimit);
      if (metadata.title) setTitle(/[\u0900-\u097f]/.test(metadata.title)
        ? { en: '', hi: metadata.title }
        : { en: metadata.title, hi: '' });
      if (metadata.marksPerQuestion !== undefined) {
        setQuestions(current => current.map(q => ({ ...q, marks: metadata.marksPerQuestion! })));
      }
      setNotice(parsed.questions.length + ' प्रश्न Draft Form में आ गए। अनुवाद व उत्तर सुझावों के लिए नीचे AI Assist चलाएँ; उत्तरों को प्रकाशित करने से पहले जाँचें।');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF/Word document import असफल।');
    } finally { setDocumentImportBusy(false); setDocumentImportStatus(''); }
  };


  const copyFreeBilingualPrompt = async () => {
    setError(''); setNotice('');
    try {
      const prompt = createFreeBilingualJsonPrompt({ title, chapter, questions, answers });
      if (!navigator.clipboard?.writeText) throw new Error('इस ब्राउज़र में Copy उपलब्ध नहीं है। HTTPS पर वेबसाइट खोलें।');
      await navigator.clipboard.writeText(prompt);
      setNotice('₹0 ChatGPT Prompt कॉपी हुआ। ChatGPT में Paste करें, तैयार JSON को नीचे Bulk Import में Paste करें और Load Questions दबाएँ।');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ChatGPT Prompt कॉपी नहीं हो सका।');
    }
  };

  const suggestBilingualWithAi = async () => {
    if (aiAssistBusy || documentImportBusy) return;
    const startingRevision = draftRevision.current;
    setAiAssistBusy(true); setError(''); setNotice(''); setAiReviewStatus('');
    try {
      const batchInputs = questions.map((q, id) => {
        const question = q.question.en.trim() || q.question.hi.trim();
        const enReady = q.options.en.length === 4 && q.options.en.every(x => x.trim());
        const hiReady = q.options.hi.length === 4 && q.options.hi.every(x => x.trim());
        const options = enReady ? q.options.en : hiReady ? q.options.hi : [];
        if (!question || options.length !== 4) {
          throw new Error('प्रश्न ' + (id + 1) + ' में चारों विकल्प होने चाहिए।');
        }
        return { id, question, options };
      });
      if (!batchInputs.length) throw new Error('पहले PDF/Word से प्रश्न Import करें।');
      type Suggestion = {
        id: number;
        question: Bilingual;
        options: { en: string[]; hi: string[] };
        explanation: Bilingual;
        suggestedCorrectIndex: number | null;
      };
      const responses: Suggestion[] = [];
      let translatedTitle: Bilingual | null = null;
      const sourceTitle = title.en.trim() || title.hi.trim();
      const needTitleTranslation = !!sourceTitle && (!title.en.trim() || !title.hi.trim());
      for (let index = 0; index < batchInputs.length; index += 10) {
        setAiReviewStatus('AI processing ' + (index + 1) + '–' + Math.min(index + 10, batchInputs.length) + ' of ' + batchInputs.length + ' questions…');
        const { data, error: invokeError } = await requireSupabase().functions.invoke('admin-test-ai-assist', {
          body: {
            questions: batchInputs.slice(index, index + 10),
            ...(index === 0 && needTitleTranslation ? { metadata: { title: sourceTitle } } : {}),
          },
        });
        if (invokeError || data?.ok !== true || !Array.isArray(data?.suggestions) || data.suggestions.length !== Math.min(10, batchInputs.length - index)) {
          throw new Error(data?.error === 'ai_assist_disabled' || data?.error === 'ai_provider_not_configured'
            ? 'AI Assist अभी सक्रिय नहीं है। Preview में Admin-only function और server-side AI key configure करें।'
            : 'AI Assist का उत्तर अधूरा या असफल है। किसी प्रश्न में बदलाव नहीं किया गया।');
        }
        if (index === 0 && needTitleTranslation) {
          if (typeof data.translatedTitle?.en !== 'string' || !data.translatedTitle.en.trim() ||
            typeof data.translatedTitle?.hi !== 'string' || !data.translatedTitle.hi.trim()) {
            throw new Error('AI title translation invalid; no changes applied.');
          }
          translatedTitle = data.translatedTitle;
        }
        responses.push(...data.suggestions);
      }
      // Never overwrite edits/imports made while the asynchronous AI request was running.
      if (draftRevision.current !== startingRevision) {
        throw new Error('AI processing के दौरान Draft बदला है। पुराने AI परिणाम लागू नहीं किए गए। दोबारा AI Assist चलाएँ।');
      }
      // Apply only after every batch succeeds. AI never directly selects an answer.
      const byId = new Map<number, Suggestion>();
      responses.forEach(result => {
        if (!Number.isInteger(result.id) || byId.has(result.id) ||
          !result.question?.en || !result.question?.hi ||
          result.options?.en?.length !== 4 || result.options?.hi?.length !== 4 ||
          !result.options.en.every((v: string) => typeof v === 'string' && !!v.trim()) ||
          !result.options.hi.every((v: string) => typeof v === 'string' && !!v.trim()) ||
          (result.suggestedCorrectIndex !== null &&
           (!Number.isInteger(result.suggestedCorrectIndex) || result.suggestedCorrectIndex < 0 || result.suggestedCorrectIndex > 3))) {
          throw new Error('AI response validation failed; changes not applied.');
        }
        byId.set(result.id, result);
      });
      if (byId.size !== questions.length || questions.some((_, i) => !byId.has(i))) throw new Error('AI response has missing questions.');
      setQuestions(current => current.map((q, i) => {
        const suggestion = byId.get(i);
        if (!suggestion) return q;
        return {
          ...q, question: suggestion.question,
          options: { en: [...suggestion.options.en], hi: [...suggestion.options.hi] },
          explanation: suggestion.explanation,
        };
      }));
      if (translatedTitle) setTitle(translatedTitle);
      setAiAnswerSuggestions(Object.fromEntries(responses.map(x => [x.id, x.suggestedCorrectIndex])));
      setNotice('AI ने दोनों भाषाओं में प्रश्न, विकल्प और व्याख्या तैयार की है। सुझाए गए सही उत्तर नीचे हैं; Admin पुष्टि के बाद ही उन्हें चुनें।');
      setAiReviewStatus('AI suggestions ready for review · ' + responses.length + ' questions');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'AI Assist असफल रहा।');
      setAiReviewStatus('');
    } finally { setAiAssistBusy(false); }
  };

  const acceptUnselectedAiAnswers = () => {
    const candidates = Object.entries(aiAnswerSuggestions)
      .filter(([key, answer]) => answer !== null && answers[Number(key)] === -1);
    if (!candidates.length) {
      setNotice('कोई नया AI suggested answer शेष नहीं है।');
      return;
    }
    if (!window.confirm(candidates.length + ' AI suggested answers का आपने सत्यापन कर लिया है? केवल खाली Answer slots भरेंगे; पहले से चुने उत्तर नहीं बदलेंगे।')) return;
    setAnswers(current => current.map((answer, index) => {
      const suggested = aiAnswerSuggestions[index];
      return answer === -1 && suggested !== null && suggested !== undefined ? suggested : answer;
    }));
    setAiAnswerSuggestions(current => Object.fromEntries(
      Object.entries(current).filter(([key, answer]) => answer === null || answers[Number(key)] !== -1)
    ));
    setNotice('चयनित AI answers लागू किए गए हैं। Save Draft से पहले फिर जाँचें।');
  };

  const importBulkJson = () => {
    setError(''); setNotice('');
    try {
      const trimmed = bulkJson.trim();
      const fencedJson = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
      const payload = JSON.parse(fencedJson ? fencedJson[1].trim() : trimmed);
      if (!payload.title?.en?.trim() || !payload.title?.hi?.trim() || !payload.chapter?.trim() || !Array.isArray(payload.questions) || payload.questions.length === 0) throw new Error('Bilingual title, chapter और कम-से-कम एक प्रश्न आवश्यक हैं।');
      if (payload.questions.some((q: any) => !q || !['factual', 'conceptual'].includes(q.category))) throw new Error('हर प्रश्न की category factual या conceptual होनी चाहिए।');
      const mapped = payload.questions.map((q: any, i: number) => {
        if (!q.question?.en?.trim() || !q.question?.hi?.trim() || !Array.isArray(q.options?.en) || !Array.isArray(q.options?.hi) || q.options.en.length !== 4 || q.options.hi.length !== 4 || q.options.en.some((x: string) => !x?.trim()) || q.options.hi.some((x: string) => !x?.trim()) || !q.explanation?.en?.trim() || !q.explanation?.hi?.trim() || !Number.isInteger(q.correct_index) || q.correct_index < 0 || q.correct_index > 3) throw new Error('प्रश्न ' + (i + 1) + ': bilingual प्रश्न, चार विकल्प, दोनों भाषाओं में विवरण और सही उत्तर आवश्यक हैं।');
        const marks = Number(q.marks ?? 1);
        if (!Number.isFinite(marks) || marks <= 0) throw new Error('प्रश्न ' + (i + 1) + ': अंक शून्य से अधिक होने चाहिए।');
        return { question: q.question, options: q.options, explanation: q.explanation, marks, category: q.category as 'factual' | 'conceptual' };
      });
      setTitle(payload.title); setChapter(payload.chapter); setQuestions(mapped); setAnswers(payload.questions.map((q: any) => q.correct_index)); setAiAnswerSuggestions({}); setAiReviewStatus('');
      setNotice(mapped.length + ' प्रश्न लोड हो गए। अब Save Draft दबाएँ।');
    } catch (e) { setError(e instanceof Error ? e.message : 'Bulk JSON import असफल।'); }
  };


  const updateQuestion = (index: number, updater: (q: DraftQuestion) => DraftQuestion) => {
    // A suggestion is tied to the exact question/options it was generated for.
    // Manual edits invalidate the previous suggested answer for this question.
    setAiAnswerSuggestions(current => {
      if (!(index in current)) return current;
      const next = { ...current };
      delete next[index];
      return next;
    });
    setQuestions(current => current.map((q, i) => i === index ? updater(q) : q));
  };

  const addQuestion = () => {
    setAiAnswerSuggestions({});
    setAiReviewStatus('');
    setQuestions(v => [...v, blankQuestion()]);
    setAnswers(v => [...v, -1]);
  };
  const removeQuestion = (index: number) => {
    // Indices shift after removal, so every prior suggestion becomes stale.
    setAiAnswerSuggestions({});
    setAiReviewStatus('');
    setQuestions(v => v.filter((_, i) => i !== index));
    setAnswers(v => v.filter((_, i) => i !== index));
  };

  const saveDraft = async () => {
    setSaving(true); setError(''); setNotice('');
    try {
      if (!title.en.trim() || !title.hi.trim() || !chapter.trim() || !questions.length) throw new Error('दोनों भाषाओं में शीर्षक, अध्याय और कम-से-कम एक प्रश्न आवश्यक है।');
      if (!Number.isInteger(duration) || duration < 1 || duration > 600) throw new Error('टेस्ट अवधि 1 से 600 मिनट के बीच रखें।');
      if (!Number.isInteger(attemptLimit) || attemptLimit < 1 || attemptLimit > 20) throw new Error('Attempt limit 1 से 20 के बीच रखें।');
      if (answers.length !== questions.length || answers.some((answer, index) => !Number.isInteger(answer) || answer < 0 || answer >= questions[index].options.en.length)) throw new Error('हर प्रश्न के लिए सही उत्तर का विकल्प चुनना आवश्यक है।');
      const totalMarks = questions.reduce((sum, q) => sum + Number(q.marks || 0), 0);
      if (questions.some(q => !Number.isFinite(Number(q.marks)) || Number(q.marks) <= 0)) throw new Error('हर प्रश्न के अंक शून्य से अधिक होने चाहिए।');
      if (questions.some(q => !q.question.en.trim() || !q.question.hi.trim() || q.options.en.some(x => !x.trim()) || q.options.hi.some(x => !x.trim()))) throw new Error('हर प्रश्न और उसके सभी विकल्प Hindi तथा English में भरें।');
      if (questions.some(q => (!!q.explanation.en.trim() !== !!q.explanation.hi.trim()))) throw new Error('व्याख्या भरने पर Hindi और English दोनों में भरें।');
      if(audience==='competitive'&&!targetExam.trim())throw new Error('Select the target competitive examination.');
      const id = editingTestId || ('test-' + Date.now().toString(36));
      const test = {
        id, title, class_level: audience==='school'?classLevel:null, audience_type:audience,target_exam:audience==='competitive'?targetExam.trim():null,subject: subject.trim(), chapter: chapter.trim(),
        duration_minutes: duration, total_marks: totalMarks, attempt_limit: attemptLimit,
        questions: questions.map((q, i) => { const { explanation, ...rest } = q; return { ...rest, id: 'q' + (i + 1), chapter: chapter.trim(), question: q.question, options: q.options, ...(explanation.en.trim() && explanation.hi.trim() ? { explanation } : {}), marks: q.marks, category: q.category, type: 'mcq' }; })
      };
      if(audience==='competitive'){
        const {data,error}=await requireSupabase().rpc('admin_save_test',{p_test:test,p_answer_key:answers});
        if(error||data!==id)throw new Error(error?.message||'Competitive draft save could not be confirmed.');
      }else{
        const { data, error: invokeError } = await requireSupabase().functions.invoke('admin-test-import', { body: { test, answer_key: answers } });
        if (invokeError) throw invokeError;
        if (data?.ok !== true || data?.test_id !== id || data?.status !== 'draft_saved') throw new Error(data?.error || 'Draft save की पुष्टि नहीं हुई। सूची Refresh करके जाँचें।');
      }
      setNotice(revisionSourceId ? 'Revised Draft saved. Original published test and its attempts are unchanged. Review and publish the new draft separately.' : 'Test Draft सुरक्षित रूप से सेव हो गया। Publish करने से पहले सूची में जाँचें।');
      setRevisionSourceId(null);
      setTitle({ en: '', hi: '' }); setChapter(''); setQuestions([blankQuestion()]); setAnswers([-1]); setEditingTestId(null); setAttemptLimit(1); setAiAnswerSuggestions({}); setAiReviewStatus('');
      await loadTests();
    } catch (e) { setError(e instanceof Error ? e.message : 'Test save नहीं हुआ।'); }
    finally { setSaving(false); }
  };

  const editDraft = async (test: TestRow) => {
    if (saving || documentImportBusy || aiAssistBusy) return;
    if (editingTestId && !window.confirm('Discard current unsaved edits and open another test?')) return;
    if (test.is_published && !window.confirm('Edit as a new revised draft? The original published test, link and attempts stay unchanged. Publishing the revision creates a separate test and link.')) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const { data, error: fetchError } = await requireSupabase()
        .rpc('admin_get_test_for_edit', { p_test_id: test.id });
      if (fetchError) throw fetchError;
      const payload = data as { test: TestRow; answer_key: number[] } | null;
      if (!payload?.test || !Array.isArray(payload.answer_key)) throw new Error('Draft और private answer key उपलब्ध नहीं हैं।');
      const row = payload.test;
      if (row.is_published !== test.is_published) throw new Error('Publish status changed. Refresh the list and try again.');
      if (!Array.isArray(row.questions) || !row.questions.length || row.questions.some(q => !q.question || !q.options || !Array.isArray(q.options.en) || !Array.isArray(q.options.hi) || !q.options.en.length || q.options.en.length !== q.options.hi.length)) throw new Error('This test uses a format not supported by the bilingual MCQ editor.');
      setRevisionSourceId(row.is_published ? row.id : null);
      setEditingTestId(row.is_published ? 'test-' + crypto.randomUUID() : row.id);
      setAiAnswerSuggestions({}); setAiReviewStatus('');
      setTitle(row.title);
      setClassLevel(row.class_level||'10');setAudience(row.audience_type==='competitive'?'competitive':'school');setTargetExam(row.target_exam||'');
      setSubject(row.subject);
      setChapter(row.chapter);
      setDuration(row.duration_minutes);
      setAttemptLimit(row.attempt_limit);
      setQuestions((row.questions || []).map(q => ({...q, explanation: q.explanation || { en: '', hi: '' }, marks: Number(q.marks || 1), category: q.category === 'conceptual' ? 'conceptual' : 'factual'})));
      setAnswers(payload.answer_key);
      setNotice(row.is_published ? 'Published test revision: save a separate draft; the original test remains published and its results are unchanged.' : 'Draft editing mode: बदलाव सेव करने पर Test दोबारा Draft होगा।');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Test खोलना संभव नहीं हुआ।');
    } finally { setSaving(false); }
  };

  const cancelEdit = () => {
    setRevisionSourceId(null); setEditingTestId(null); setTitle({en:'',hi:''}); setChapter(''); setAttemptLimit(1);
    setQuestions([blankQuestion()]); setAnswers([-1]); setAiAnswerSuggestions({}); setAiReviewStatus('');
    setNotice('Editing रद्द कर दी गई।');
  };

  const togglePublish = async (test: TestRow) => {
    setSaving(true); setError(''); setNotice('');
    try {
      if(test.audience_type==='competitive'&&!test.is_published&&!window.confirm('Publish this test for '+test.target_exam+' aspirants?'))return;
      const desiredStatus = !test.is_published;
      const { data: published, error: rpcError } = await requireSupabase().rpc('admin_set_test_published', { p_test_id: test.id, p_publish: desiredStatus });
      if (rpcError) throw rpcError;
      if (published !== desiredStatus) throw new Error('Publish status की पुष्टि नहीं हुई। सूची Refresh करके जाँचें।');
      setNotice(!test.is_published ? 'Test प्रकाशित कर दिया गया।' : 'Test Unpublish कर दिया गया।');
      await loadTests();
    } catch (e) { setError(e instanceof Error ? e.message : 'Publish status बदल नहीं पाया।'); }
    finally { setSaving(false); }
  };

  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-sky-700">Assessment · Admin only</p><h2 className="mt-1 text-2xl font-extrabold text-slate-900">Online Test Builder</h2><p className="mt-1 text-sm text-slate-500">Bilingual MCQ बनाएं, Draft सेव करें और जाँच के बाद Publish करें।</p></div><button onClick={() => void loadTests()} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold"><RefreshCw className="h-4 w-4"/>Refresh</button></div>
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
      <h3 className="font-extrabold text-slate-900">PDF / Word Smart Import · Review Preview</h3>
      <p className="mt-1 text-sm text-slate-600">PDF या .docx चुनें। Text या scanned PDF (अधिकतम 12 OCR pages) से प्रश्न Draft Form में आएँगे। OCR ब्राउज़र में चलता है; पहली बार भाषा मॉडल इंटरनेट से डाउनलोड हो सकता है। PDF/Word फ़ाइल सर्वर पर नहीं भेजी जाती।</p>
      <label className="mt-3 block text-sm font-semibold text-slate-700">
        Question paper (PDF / DOCX, up to 8 MB)
        <input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={documentImportBusy || !!editingTestId}
          onChange={e => { const selected = e.currentTarget.files?.[0]; e.currentTarget.value = ''; void importQuestionDocument(selected); }}
          className="mt-2 block w-full rounded-xl border border-amber-300 bg-white p-2 text-sm disabled:opacity-50" />
      </label>
      {documentImportBusy && <p role="status" className="mt-2 text-xs text-slate-700">{documentImportStatus || 'फाइल से प्रश्न निकाले जा रहे हैं…'}</p>}
      <button type="button" disabled={aiAssistBusy || documentImportBusy || !!editingTestId || questions.length === 0}
        onClick={() => void suggestBilingualWithAi()}
        className="mt-3 rounded-xl border border-indigo-300 bg-white px-4 py-2.5 text-sm font-bold text-indigo-800 disabled:opacity-50">
        {aiAssistBusy ? 'AI processing…' : 'AI Assist: हिंदी + English + Answer Suggestions'}
      </button>
      <button type="button" onClick={() => void copyFreeBilingualPrompt()} disabled={documentImportBusy || aiAssistBusy || !!editingTestId}
        className="ml-2 mt-3 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-sm font-bold text-emerald-800 disabled:opacity-50">
        ₹0 Free ChatGPT JSON Prompt कॉपी करें
      </button>
      <p className="mt-2 text-xs text-slate-700">Free तरीका: PDF/Word चुनें → यह Prompt Copy करें → ChatGPT में Paste करें → मिली JSON को नीचे Bulk Import में Paste करके Load Questions दबाएँ। कोई Paid API या वेबसाइट से AI request नहीं होगी। ChatGPT उपयोग की अपनी limits हो सकती हैं; संवेदनशील सामग्री Paste न करें। अधिकतम 30 प्रश्न प्रति Prompt।</p>
      {aiReviewStatus && <p role="status" className="mt-2 text-xs font-semibold text-indigo-800">{aiReviewStatus}</p>}
      {Object.values(aiAnswerSuggestions).some(value => value !== null) && (
        <button type="button" onClick={acceptUnselectedAiAnswers}
          className="ml-2 mt-3 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-sm font-bold text-emerald-800">
          Accept reviewed AI answers (empty slots only)
        </button>
      )}
      <p className="mt-2 text-xs text-slate-600">AI Assist में प्रश्न/विकल्प सुरक्षित Admin-only backend को भेजे जाते हैं और वहाँ से configured AI provider को। यह सुविधा Preview में activate होने पर ही चलेगी। अनुमानित उत्तर अपने आप सही उत्तर नहीं बनते।</p>
      {documentImportFileName && <p role="status" className="mt-2 text-xs text-emerald-800">Loaded for review: {documentImportFileName} · {questions.length} questions</p>}
      {documentImportWarnings.length > 0 && <details className="mt-3 rounded-lg border border-amber-300 bg-white p-3 text-xs"><summary className="cursor-pointer font-bold">Import warnings ({documentImportWarnings.length})</summary><ul className="mt-2 list-disc pl-5">{documentImportWarnings.slice(0, 20).map((w,i)=><li key={i}>{w}</li>)}</ul></details>}
      <p className="mt-2 text-xs text-amber-900">Text-based PDF और DOCX के साथ scanned PDF के लिए सीमित Hindi/English OCR fallback जोड़ा गया है। OCR परिणाम में गलत अक्षर या विकल्प हो सकते हैं; review आवश्यक है। AI translation/answer suggestions server configuration के बाद Preview में उपलब्ध होंगे। जब तक दोनों भाषाओं में प्रश्न और सही उत्तर पूरे नहीं होंगे, Save Draft उन्हें स्वीकार नहीं करेगा।</p>
    </section>

    <section className="rounded-2xl border border-sky-200 bg-sky-50 p-5 sm:p-6">
      <h3 className="font-extrabold text-slate-900">Bulk Import · MCQ JSON</h3>
      <p className="mt-1 text-sm text-slate-600">किसी भी गैर-खाली सेट के bilingual प्रश्न एक साथ लोड करें। Factual और conceptual का निश्चित अनुपात आवश्यक नहीं है।</p>
      <textarea value={bulkJson} onChange={e=>setBulkJson(e.target.value)} placeholder='{"title":{"en":"Minerals and Energy Resources","hi":"खनिज तथा ऊर्जा संसाधन"},"chapter":"खनिज तथा ऊर्जा संसाधन","questions":[...]}' className="mt-3 min-h-36 w-full rounded-xl border border-sky-200 bg-white p-3 font-mono text-xs"/>
      <button type="button" onClick={importBulkJson} className="mt-3 rounded-xl bg-sky-900 px-4 py-2.5 text-sm font-bold text-white">Load Questions</button>
    </section>

    <section className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-[10px] font-extrabold uppercase tracking-widest text-indigo-700">REUSABLE REPOSITORY</p><h3 className="mt-1 text-lg font-extrabold text-slate-900">Question Bank / प्रश्न बैंक</h3><p className="mt-1 text-xs text-slate-600">Class, Subject और Chapter के अनुसार प्रश्न सेट सेव करें और नए टेस्ट में दोबारा उपयोग करें।</p></div>
        <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-indigo-800">{bankSets.length} Sets</span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" disabled={bankSaving} onClick={() => void saveCurrentToBank()} className="rounded-lg bg-indigo-800 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">{bankSaving ? 'Saving…' : 'वर्तमान प्रश्नों को Bank में सेव करें'}</button>
        <button type="button" onClick={() => void loadBankSets()} className="rounded-lg border border-indigo-200 bg-white px-4 py-2.5 text-xs font-bold text-indigo-800">Refresh Bank</button>
      </div>
      <label className="relative mt-4 block"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400"/><input value={bankSearch} onChange={e => setBankSearch(e.target.value)} placeholder="Search title, class, subject or chapter…" className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm"/></label>
      <div className="mt-3 space-y-2">
        {bankSets.filter(x => [x.title?.en, x.title?.hi, x.class_level, x.subject, x.chapter].join(' ').toLowerCase().includes(bankSearch.toLowerCase())).map(set => <div key={set.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3"><div className="min-w-0"><p className="text-sm font-bold text-slate-900">{set.title?.hi || set.title?.en}</p><p className="mt-1 text-[11px] text-slate-500">Class {set.class_level} · {set.subject} · {set.chapter} · {set.questions.length} प्रश्न</p></div><button type="button" onClick={() => importBankSet(set)} className="rounded-lg border border-indigo-200 px-3 py-2 text-xs font-bold text-indigo-800">टेस्ट में जोड़ें</button></div>)}
        {bankSets.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-center text-xs text-slate-500">अभी Question Bank खाली है। ऊपर वर्तमान प्रश्नों को सेव करें।</p>}
        {bankSets.length > 0 && bankSets.every(x => ![x.title?.en, x.title?.hi, x.class_level, x.subject, x.chapter].join(' ').toLowerCase().includes(bankSearch.toLowerCase())) && <p className="p-4 text-center text-xs text-slate-500">कोई matching question set नहीं मिला।</p>}
      </div>
      <p className="mt-3 text-[10px] text-slate-500">सुरक्षा: Question Bank admin-only RLS के अंतर्गत है; सही उत्तर Student catalogue में उपलब्ध नहीं होते।</p>
    </section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <h3 className="mb-4 flex items-center gap-2 font-extrabold text-slate-900"><Plus className="h-5 w-5 text-sky-700"/>{revisionSourceId ? 'Edit Published Test · New Revision' : editingTestId ? 'Edit Test Draft' : 'Create New Test'}</h3>
      {revisionSourceId && <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Original test remains published. Saving creates a separate draft and publishing it creates a new link and attempt history. पुराने टेस्ट और परिणाम में कोई बदलाव नहीं होगा।</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-semibold text-slate-600">Test Title (English)<input value={title.en} onChange={e=>setTitle(v=>({...v,en:e.target.value}))} className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm" /></label>
        <label className="text-xs font-semibold text-slate-600">टेस्ट शीर्षक (हिंदी)<input value={title.hi} onChange={e=>setTitle(v=>({...v,hi:e.target.value}))} className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm" /></label>
        <label className="text-xs font-semibold text-slate-600">Test audience<select value={audience} onChange={e=>setAudience(e.target.value as typeof audience)} className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"><option value="school">School Student</option><option value="competitive">Competitive Exam Aspirant</option></select></label>
        {audience==='school'?<label className="text-xs font-semibold text-slate-600">Class<select value={classLevel} onChange={e=>setClassLevel(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm">{['6','7','8','9','10','11','12'].map(x=><option key={x} value={x}>Class {x}</option>)}</select></label>:<label className="text-xs font-semibold text-slate-600">Target examination<select value={targetExam} onChange={e=>setTargetExam(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"><option value="">Select examination</option>{['UPSC','HPSC','SSC','UGC NET / JRF','HTET','CTET','Haryana CET','Teaching Recruitment','Banking','Railway','Other'].map(x=><option key={x}>{x}</option>)}</select><span className="mt-1 block text-[10px] text-amber-700">Choose the examination whose aspirants may attempt this test.</span></label>}
        <label className="text-xs font-semibold text-slate-600">Subject<input value={subject} onChange={e=>setSubject(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm" /></label>
        <label className="text-xs font-semibold text-slate-600">Chapter / अध्याय<input value={chapter} onChange={e=>setChapter(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm" /></label>
        <label className="text-xs font-semibold text-slate-600">Duration (minutes)<input type="number" min="1" max="600" value={duration} onChange={e=>setDuration(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm" /></label>
        <label className="text-xs font-semibold text-slate-600">Attempt limit (default: 1)<input type="number" min="1" max="20" value={attemptLimit} onChange={e=>setAttemptLimit(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm" /></label>
      </div>
      <div className="mt-6 space-y-4">
        {questions.map((q,i)=><div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h4 className="text-sm font-extrabold text-slate-800">Question {i+1}</h4><div className="flex items-center gap-3"><label className="flex items-center gap-2 text-xs font-semibold text-slate-600">Marks / अंक<input type="number" min="0.25" max="100" step="0.25" value={q.marks} onChange={e=>updateQuestion(i,v=>({...v,marks:Number(e.target.value)}))} className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"/></label>{questions.length>1&&<button onClick={()=>removeQuestion(i)} className="text-xs font-semibold text-rose-600"><Trash2 className="mr-1 inline h-3.5 w-3.5"/>Remove</button>}</div></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-600">Question (English)<textarea value={q.question.en} onChange={e=>updateQuestion(i,v=>({...v,question:{...v.question,en:e.target.value}}))} className="mt-1 min-h-16 w-full rounded-lg border border-slate-300 p-2 text-sm"/></label>
            <label className="text-xs font-semibold text-slate-600">प्रश्न (हिंदी)<textarea value={q.question.hi} onChange={e=>updateQuestion(i,v=>({...v,question:{...v.question,hi:e.target.value}}))} className="mt-1 min-h-16 w-full rounded-lg border border-slate-300 p-2 text-sm"/></label>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-600">Explanation (English) · optional<textarea value={q.explanation.en} onChange={e=>updateQuestion(i,v=>({...v,explanation:{...v.explanation,en:e.target.value}}))} className="mt-1 min-h-16 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm"/></label>
            <label className="text-xs font-semibold text-slate-600">व्याख्या (हिंदी) · वैकल्पिक<textarea value={q.explanation.hi} onChange={e=>updateQuestion(i,v=>({...v,explanation:{...v.explanation,hi:e.target.value}}))} className="mt-1 min-h-16 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm"/></label>
          </div>
          {Object.prototype.hasOwnProperty.call(aiAnswerSuggestions, i) && (
            <div className="mb-3 rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900">
              {aiAnswerSuggestions[i] === null
                ? 'AI: उत्तर स्पष्ट नहीं है; सही उत्तर स्वयं जाँचकर चुनें।'
                : <>AI suggested answer: <strong>{String.fromCharCode(65 + aiAnswerSuggestions[i])}</strong> · जाँचकर स्वीकार करें।
                  <button type="button" className="ml-2 rounded-md border border-indigo-300 bg-white px-2 py-1 font-bold"
                    onClick={() => {
                      const answer = aiAnswerSuggestions[i];
                      if (answer !== null && answer !== undefined) setAnswers(current => current.map((a, k) => k === i ? answer : a));
                      setAiAnswerSuggestions(current => { const next = { ...current }; delete next[i]; return next; });
                    }}>Accept answer</button></>}
            </div>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {q.options.en.map((opt,j)=><div key={j} className="rounded-lg border border-slate-200 bg-white p-3">
              <label className="text-[11px] font-bold text-slate-600">Option {j+1} (English)<input value={opt} onChange={e=>updateQuestion(i,v=>({...v,options:{...v.options,en:v.options.en.map((x,k)=>k===j?e.target.value:x)}}))} className="mt-1 w-full rounded border border-slate-300 p-2 text-sm"/></label>
              <label className="mt-2 block text-[11px] font-bold text-slate-600">विकल्प {j+1} (हिंदी)<input value={q.options.hi[j]} onChange={e=>updateQuestion(i,v=>({...v,options:{...v.options,hi:v.options.hi.map((x,k)=>k===j?e.target.value:x)}}))} className="mt-1 w-full rounded border border-slate-300 p-2 text-sm"/></label>
              <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-sky-900"><input type="radio" name={'answer-'+i} checked={answers[i]===j} onChange={()=>setAnswers(v=>v.map((x,k)=>k===i?j:x))}/>Correct answer / सही उत्तर</label>
            </div>)}
          </div>
        </div>)}
        <button onClick={addQuestion} className="inline-flex items-center gap-2 rounded-lg border border-dashed border-sky-300 px-4 py-2.5 text-sm font-bold text-sky-800"><Plus className="h-4 w-4"/>Add Question</button>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4"><p className="text-xs text-slate-500">{questions.length} questions · {questions.reduce((n,q)=>n+Number(q.marks||0),0)} marks · Saves are always Drafts</p><div className="flex flex-wrap gap-2">{editingTestId && <button type="button" onClick={cancelEdit} className="rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold text-slate-700">Cancel Edit</button>}<button disabled={saving} onClick={()=>void saveDraft()} className="inline-flex items-center gap-2 rounded-xl bg-sky-900 px-5 py-3 text-sm font-bold text-white disabled:opacity-50"><Save className="h-4 w-4"/>{saving?'Saving…':revisionSourceId?'Save Revised Draft':editingTestId?'Update Draft':'Save Draft'}</button></div></div>
    </section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><div className="mb-4 flex items-center gap-2"><ClipboardList className="h-5 w-5 text-sky-800"/><h3 className="font-extrabold text-slate-900">Saved Tests</h3></div>
      {loading?<p className="text-sm text-slate-500">Loading tests…</p>:tests.length===0?<p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">अभी कोई Test उपलब्ध नहीं है। ऊपर से पहला Draft बनाएँ।</p>:<div className="space-y-3">{tests.map(test=><div key={test.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"><div className="min-w-0"><p className="font-bold text-slate-900">{test.title?.hi || test.title?.en || test.id}</p><p className="mt-1 text-xs text-slate-500">{test.audience_type==='competitive'?test.target_exam:'Class '+test.class_level} · {test.subject} · {test.chapter} · {test.questions?.length||0} questions</p><span className={'mt-2 inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold '+(test.is_published?'bg-emerald-50 text-emerald-700':'bg-amber-50 text-amber-700')}>{test.is_published?'Published':'Draft'}</span></div><button type="button" disabled={saving || documentImportBusy || aiAssistBusy} onClick={()=>void editDraft(test)} className="inline-flex items-center gap-2 rounded-lg border border-sky-300 px-3 py-2 text-xs font-bold text-sky-800 disabled:opacity-50">{test.is_published?'Edit Published Test':'Edit Draft'}</button><button disabled={saving} onClick={()=>void togglePublish(test)} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">{test.is_published?<><EyeOff className="h-4 w-4"/>Unpublish</>:<><Send className="h-4 w-4"/>Publish</>}</button>{test.is_published && <PublishedTestShare test={test}/>}</div>)}</div>}
    </section>
    <p className="text-xs leading-5 text-slate-500">सुरक्षा: सही उत्तर अलग private answer-key table में सेव होता है; Student catalogue में सही उत्तर नहीं भेजा जाता। Publish केवल Admin action है। Scan/OCR PDF import अभी उपलब्ध नहीं है।</p>
  </div>;
};
