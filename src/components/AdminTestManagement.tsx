import {usePublicExamCatalog} from './CompetitiveExamPage';
import {activeExamTargets,examTargetLabel} from '../lib/teacherManagementValidation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {testRequiredSlots,testSubjectLanguage,testContentDirection} from '../lib/testSubjectLanguage';
import { useAuth } from '../context/AuthContext';
import { ApprovedTeacherAssessmentImport } from './ApprovedTeacherAssessmentImport';
import { requireSupabase } from '../lib/supabase';
import {AdminCataloguePicker,type CatalogueSelection} from './AdminCataloguePicker';
import { extractTestDocumentText } from '../lib/extractTestDocumentText';
import { parseExtractedMcqs } from '../lib/parseExtractedMcqs';
import { parseTestDocumentMetadata } from '../lib/parseTestDocumentMetadata';
import { createFreeBilingualJsonPrompt } from '../lib/createFreeBilingualJsonPrompt';
import { ArrowLeft, Plus, Save, Send, RefreshCw, Trash2, Eye, EyeOff, ClipboardList, Search } from 'lucide-react';

type Bilingual = { en: string; hi: string };
type DraftQuestion = { question: Bilingual; options: { en: string[]; hi: string[] }; explanation: Bilingual; marks: number; category: 'factual' | 'conceptual' };
type BankSet = { id: string; title: Bilingual; class_level: string; target_exam?:string; audience_type?:'school'|'competitive'; subject: string; chapter: string; questions: DraftQuestion[]; answer_key: number[]; updated_at: string };
type TestRow = { id: string; title: Bilingual; class_level: string | null; audience_type?: 'school'|'competitive'; target_exam?: string|null; subject: string; chapter: string; catalogue_program_id?:string|null; catalogue_subject_id?:string|null; catalogue_chapter_id?:string|null; duration_minutes: number; total_marks: number; attempt_limit: number; is_published: boolean; questions: DraftQuestion[] };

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
    (test.audience_type==='competitive'?'परीक्षा / Exam: '+examTargetLabel(test.target_exam||'Competitive'):'कक्षा / Class: '+test.class_level),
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

// Store the original image separately for each test; no shared poster or automatic rewriting.
type PosterArea = {x:number;y:number;size:number};
type SavedTestPoster = {testId:string;file:Blob;name:string;area:PosterArea|null;qrPercent?:number};
const POSTER_DB='ksol-per-test-posters-v1';
const openPosterDB=():Promise<IDBDatabase>=>new Promise((resolve,reject)=>{
  const request=indexedDB.open(POSTER_DB,1);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('posters'))request.result.createObjectStore('posters',{keyPath:'testId'});};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error||new Error('Poster storage unavailable.'));
});
async function readTestPoster(testId:string):Promise<SavedTestPoster|null>{
  const db=await openPosterDB();
  try{return await new Promise((resolve,reject)=>{
    const req=db.transaction('posters','readonly').objectStore('posters').get(testId);
    req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);
  });}finally{db.close();}
}
async function writeTestPoster(testId:string,poster:SavedTestPoster|null):Promise<void>{
  const db=await openPosterDB();
  try{await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('posters','readwrite');
    const store=tx.objectStore('posters');
    if(poster)store.put(poster);else store.delete(testId);
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Poster save aborted.'));
  });}finally{db.close();}
}
const loadPosterImage = (src:string):Promise<HTMLImageElement>=>new Promise((resolve,reject)=>{
  const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Poster image could not be loaded.'));img.src=src;
});
async function withPosterImage<T>(file:Blob,fn:(image:HTMLImageElement)=>Promise<T>):Promise<T>{
  const url=URL.createObjectURL(file);
  try{return await fn(await loadPosterImage(url));}finally{URL.revokeObjectURL(url);}
}
function squareArea(cx:number,cy:number,size:number,w:number,h:number):PosterArea{
  const side=Math.max(1,Math.min(Math.round(size),w,h));
  return {x:Math.max(0,Math.min(w-side,Math.round(cx-side/2))),y:Math.max(0,Math.min(h-side,Math.round(cy-side/2))),size:side};
}
async function detectPosterQR(image:HTMLImageElement):Promise<PosterArea|null>{
  // Automatic detection when supported by the browser; never guess an arbitrary image layout.
  type QRDetector={detect:(image:HTMLImageElement)=>Promise<Array<{boundingBox:{x:number;y:number;width:number;height:number}}>>};
  const Detector=(window as unknown as {BarcodeDetector?:new(options:{formats:string[]})=>QRDetector}).BarcodeDetector;
  if(!Detector)return null;
  try{
    const codes=await new Detector({formats:['qr_code']}).detect(image);
    if(codes.length!==1)return null;
    const b=codes[0].boundingBox;
    if(!b.width||!b.height)return null;
    return squareArea(b.x+b.width/2,b.y+b.height/2,Math.max(b.width,b.height)*1.26,image.naturalWidth,image.naturalHeight);
  }catch{return null;}
}
async function prepareTestPoster(testId:string,file:File):Promise<SavedTestPoster>{
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10*1024*1024)throw new Error('PNG/JPG/WebP up to 10 MB required.');
  return withPosterImage(file,async image=>{
    if(!image.naturalWidth||!image.naturalHeight)throw new Error('Invalid image dimensions.');
    const record={testId,file,name:file.name,area:await detectPosterQR(image)};
    await writeTestPoster(testId,record);return record;
  });
}
async function createTestPoster(test:TestRow,record:SavedTestPoster):Promise<Blob>{
  if(record.testId!==test.id)throw new Error('Poster belongs to another test.');
  if(!record.area)throw new Error('Tap the QR space on the uploaded poster first.');
  const area=record.area;
  const {url}=buildTestShare(test);
  return withPosterImage(record.file,async artwork=>{
    const canvas=document.createElement('canvas');
    canvas.width=artwork.naturalWidth;canvas.height=artwork.naturalHeight;
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Poster rendering unavailable.');
    // Exactly the original image dimensions and artwork. Only the QR square is changed.
    ctx.drawImage(artwork,0,0);
    const QRCode=await import('qrcode');
    const qr=document.createElement('canvas');
    await QRCode.toCanvas(qr,url,{errorCorrectionLevel:'M',margin:4,scale:8,color:{dark:'#000000',light:'#ffffff'}});
    const modules=qr.width/8;
    const percent=Math.max(40,Math.min(100,record.qrPercent??100));
    const scale=Math.floor(area.size*percent/100/modules);
    if(scale<2)throw new Error('QR space is too small to scan. Use a larger QR space on the original poster.');
    const side=modules*scale;
    ctx.fillStyle='#fff';ctx.fillRect(area.x,area.y,area.size,area.size);
    ctx.save();ctx.imageSmoothingEnabled=false;
    ctx.drawImage(qr,area.x+Math.floor((area.size-side)/2),area.y+Math.floor((area.size-side)/2),side,side);
    ctx.restore();
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Poster export failed.')),'image/png'));
  });
}

const PosterAreaOutline:React.FC<{area:PosterArea;imageUrl:string;url:string;percent:number}>=({area,imageUrl,url,percent})=>{
  const [dims,setDims]=useState<{w:number;h:number}|null>(null);
  useEffect(()=>{let active=true;setDims(null);void loadPosterImage(imageUrl).then(img=>{if(active)setDims({w:img.naturalWidth,h:img.naturalHeight});}).catch(()=>{});return()=>{active=false;};},[imageUrl]);
  const [qr,setQr]=useState('');
  useEffect(()=>{let active=true;setQr('');void import('qrcode').then(m=>m.default.toDataURL(url,{margin:4,scale:8,errorCorrectionLevel:'M'})).then(src=>{if(active)setQr(src);}).catch(()=>{});return()=>{active=false;};},[url]);
  if(!dims)return null;
  return <span aria-hidden="true" className="pointer-events-none absolute grid place-items-center border-2 border-dashed border-emerald-500 bg-white" style={{left:100*area.x/dims.w+'%',top:100*area.y/dims.h+'%',width:100*area.size/dims.w+'%',height:100*area.size/dims.h+'%'}}>{qr&&<img src={qr} alt="" style={{width:percent+'%',height:percent+'%',objectFit:'contain',imageRendering:'pixelated'}}/>}</span>;
};
const PublishedTestShare: React.FC<{test: TestRow}> = ({test}) => {
  const [feedback, setFeedback] = useState('');
  const [poster, setPoster] = useState<File|null>(null);
  const [posterUrl, setPosterUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [original,setOriginal]=useState<SavedTestPoster|null>(null);
  const [originalUrl,setOriginalUrl]=useState('');
  const [storageBusy,setStorageBusy]=useState(true);
  const [renderVersion,setRenderVersion]=useState(0);
  const [draftArea,setDraftArea]=useState<PosterArea|null>(null);
  const [draftPercent,setDraftPercent]=useState(100);
  const [imageDims,setImageDims]=useState<{w:number;h:number}|null>(null);
  useEffect(()=>{setDraftArea(original?.area??null);setDraftPercent(original?.qrPercent??100);},[original]);
  useEffect(()=>{setImageDims(null);},[originalUrl]);
  const adjustmentDirty=JSON.stringify(draftArea)!==JSON.stringify(original?.area??null)||draftPercent!==(original?.qrPercent??100);
  useEffect(()=>{
    let active=true;setOriginal(null);setStorageBusy(true);
    void readTestPoster(test.id).then(value=>{if(active)setOriginal(value);}).catch(()=>{if(active)setFeedback('Saved poster storage unavailable.');}).finally(()=>{if(active)setStorageBusy(false);});
    return()=>{active=false;};
  },[test.id]);
  useEffect(()=>{
    if(!original){setOriginalUrl('');return;}
    const src=URL.createObjectURL(original.file);setOriginalUrl(src);
    return()=>URL.revokeObjectURL(src);
  },[original?.file]);
  const uploadOriginal=async(file:File)=>{
    setStorageBusy(true);setFeedback('');
    try{const record=await prepareTestPoster(test.id,file);setOriginal(record);setPoster(null);setFeedback(record.area?'Poster saved. Preparing test QR automatically…':'Poster saved. Tap the empty QR space on the image below once.');}
    catch(e){setFeedback(e instanceof Error?e.message:'Poster upload failed.');}
    finally{setStorageBusy(false);}
  };
  const placeQR=(event:React.MouseEvent<HTMLImageElement>)=>{
    if(!original||storageBusy||busy)return;
    const img=event.currentTarget,rect=img.getBoundingClientRect();
    const x=(event.clientX-rect.left)/rect.width*img.naturalWidth,y=(event.clientY-rect.top)/rect.height*img.naturalHeight;
    const size=draftArea?.size||Math.round(Math.min(img.naturalWidth,img.naturalHeight)*.23);
    setDraftArea(squareArea(x,y,size,img.naturalWidth,img.naturalHeight));
  };
  const resizeQRBox=(size:number)=>{if(draftArea&&imageDims&&Number.isFinite(size))setDraftArea(squareArea(draftArea.x+draftArea.size/2,draftArea.y+draftArea.size/2,size,imageDims.w,imageDims.h));};
  const moveQRBox=(axis:'x'|'y',value:number)=>{if(draftArea&&imageDims&&Number.isFinite(value)){const limit=(axis==='x'?imageDims.w:imageDims.h)-draftArea.size;setDraftArea({...draftArea,[axis]:Math.max(0,Math.min(limit,Math.round(value)))});}};
  const applyQR=async()=>{
    if(!original||!draftArea||storageBusy||busy)return;
    const updated={...original,area:draftArea,qrPercent:draftPercent};
    setStorageBusy(true);
    try{await writeTestPoster(test.id,updated);setOriginal(updated);setPoster(null);setFeedback('QR size and position saved. Preparing poster automatically…');}
    catch(e){setFeedback(e instanceof Error?e.message:'Could not save QR settings.');}
    finally{setStorageBusy(false);}
  };
  const removeOriginal=async()=>{
    setStorageBusy(true);
    try{await writeTestPoster(test.id,null);setOriginal(null);setPoster(null);setFeedback('Only this test’s poster was removed.');}
    catch(e){setFeedback(e instanceof Error?e.message:'Could not remove poster.');}
    finally{setStorageBusy(false);}
  };
  const {url, message} = buildTestShare(test);
  // The image changes only with the original poster or test URL. Caption details are always rebuilt from current test metadata.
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
  // Restore a share-ready poster after upload, QR placement, refresh or test-link changes.
  useEffect(()=>{
    let active=true;
    setPoster(null);
    if(!original?.area||original.testId!==test.id||storageBusy){setBusy(false);return;}
    setBusy(true);
    void createTestPoster(test,original).then(blob=>{
      if(!active)return;
      setPoster(new File([blob],'KSOL-'+test.id.replace(/[^a-zA-Z0-9_-]/g,'-')+'.png',{type:'image/png'}));
      setFeedback('Poster + test details ready. Share Poster + Details दबाएँ।');
    }).catch(e=>{if(active)setFeedback(e instanceof Error?e.message:'Poster तैयार नहीं हुआ।');})
    .finally(()=>{if(active)setBusy(false);});
    return()=>{active=false;};
  },[original,storageBusy,url,renderVersion]);
  const copyCaption=async():Promise<boolean>=>{
    try{await navigator.clipboard.writeText(message);return true;}
    catch{
      // Older desktop browsers can still copy plain text in a direct click.
      const field=document.createElement('textarea');field.value=message;
      field.style.position='fixed';field.style.left='-9999px';document.body.appendChild(field);
      try{field.focus();field.select();return document.execCommand('copy');}
      catch{return false;}finally{field.remove();}
    }
  };
  const sharePoster = async () => {
    if(!poster)return;
    const data:ShareData={files:[poster],text:message};
    // Start clipboard copying while the click still has user activation.
    // Do not await it before navigator.share, which also needs activation.
    const captionCopy=copyCaption();
    try{
      if(!navigator.share||(navigator.canShare&&!navigator.canShare(data))){
        const copied=await captionCopy;
        setFeedback(copied?'पूरा विवरण कॉपी हो गया। Download Poster से फोटो सेव करें, WhatsApp में फोटो लगाएँ और कैप्शन पेस्ट करें।':'इस ब्राउज़र में संयुक्त शेयरिंग उपलब्ध नहीं है। नीचे संदेश कॉपी करके पोस्टर के साथ भेजें।');
        return;
      }
      await navigator.share(data);
      const copied=await captionCopy;
      setFeedback(copied?'Share menu opened. विवरण भी कॉपी है। यदि WhatsApp में कैप्शन खाली है, फोटो भेजने से पहले Paste करें।':'Share menu opened. यदि WhatsApp में विवरण नहीं दिखे तो नीचे Copy Caption दबाकर फोटो के कैप्शन में पेस्ट करें।');
    }catch(e){
      if(e instanceof Error&&e.name==='AbortError')return;
      const copied=await captionCopy;
      setFeedback(copied?'संयुक्त शेयर उपलब्ध नहीं है। विवरण कॉपी है; पोस्टर डाउनलोड करके WhatsApp में कैप्शन पेस्ट करें।':'संयुक्त शेयर उपलब्ध नहीं है। Download Poster और Copy Caption का उपयोग करें।');
    }
  };
  const prepareWhatsApp=()=>{
    if(!poster||!posterUrl)return;
    const copied=copyCaption();
    const link=document.createElement('a');link.href=posterUrl;link.download=poster.name;
    document.body.appendChild(link);link.click();link.remove();
    void copied.then(ok=>setFeedback(ok?'Poster download requested. पूरा विवरण कॉपी है। WhatsApp में फोटो लगाकर कैप्शन पेस्ट करें।':'Poster download requested. नीचे दिए कैप्शन को चुनकर कॉपी करें।'));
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
      <button type="button" disabled={busy||storageBusy||adjustmentDirty||!original?.area} onClick={()=>setRenderVersion(v=>v+1)} className="rounded-lg bg-sky-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{busy?'Generating…':'Generate Poster QR'}</button>
    </div>
    <div className="mt-2 min-w-0 rounded-lg border border-sky-200 bg-white p-2 text-xs text-slate-600">
      <p className="font-bold text-sky-900">Poster for this test / इस टेस्ट का पोस्टर</p>
      <p className="mt-1">किसी भी आकार का PNG/JPG/WebP (10 MB तक) अपलोड करें। केवल QR बदलेगा। बाकी डिजाइन, फोटो, टेक्स्ट और आकार बिल्कुल वही रहेंगे। इस ब्राउज़र में हर टेस्ट का पोस्टर अलग सुरक्षित रहेगा।</p>
      <input type="file" accept="image/png,image/jpeg,image/webp" disabled={storageBusy||busy} className="mt-2 block w-full text-xs" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void uploadOriginal(file);}}/>
      {storageBusy&&<p className="mt-1">Loading / saving poster…</p>}
      {original&&originalUrl&&<div className="mt-2 space-y-2"><p className="break-all font-semibold">{original.name}</p>
        <p>{draftArea?'Adjust the white box and QR separately. Cover the complete old QR, if present.':'QR स्थान अपने आप नहीं मिला। पोस्टर में खाली QR वाले स्थान पर क्लिक करें।'}</p>
        <div className="relative mx-auto w-fit max-w-full">
          <img src={originalUrl} alt="Original uploaded poster; tap QR space" onLoad={e=>setImageDims({w:e.currentTarget.naturalWidth,h:e.currentTarget.naturalHeight})} onClick={placeQR} className="block max-h-[420px] max-w-full cursor-crosshair rounded-lg"/>
          {draftArea&&<PosterAreaOutline area={draftArea} imageUrl={originalUrl} url={url} percent={draftPercent}/>}
        </div>
        {draftArea&&imageDims&&<fieldset disabled={storageBusy||busy} className="space-y-2 rounded-lg border border-purple-200 bg-purple-50 p-3">
          <legend className="px-1 font-bold text-purple-950">Adjustable QR Studio / QR आकार व स्थान</legend>
          <label className="block font-semibold">White box size: {draftArea.size} px<input aria-label="White box size" type="range" min={Math.min(96,draftArea.size,imageDims.w,imageDims.h)} max={Math.min(imageDims.w,imageDims.h)} step={1} value={draftArea.size} onChange={e=>resizeQRBox(Number(e.target.value))} className="block w-full accent-purple-700"/></label>
          <label className="block font-semibold">QR size inside box: {draftPercent}%<input aria-label="QR size inside white box" type="range" min={40} max={100} step={1} value={draftPercent} onChange={e=>setDraftPercent(Number(e.target.value))} className="block w-full accent-purple-700"/></label>
          <div className="grid grid-cols-2 gap-2"><label>Left (px)<input type="number" min={0} max={imageDims.w-draftArea.size} value={draftArea.x} onChange={e=>moveQRBox('x',Number(e.target.value))} className="block w-full rounded border p-2"/></label><label>Top (px)<input type="number" min={0} max={imageDims.h-draftArea.size} value={draftArea.y} onChange={e=>moveQRBox('y',Number(e.target.value))} className="block w-full rounded border p-2"/></label></div>
          <p>Auto Fit keeps the QR square with its required white margin. Use the white box slider to match the poster frame; the original design stays untouched outside that box.</p>
          <div className="flex flex-wrap gap-2"><button type="button" className={actionClass} onClick={()=>setDraftPercent(100)}>Auto Fit QR</button><button type="button" className={actionClass} onClick={()=>{setDraftArea(original.area);setDraftPercent(original.qrPercent??100);}}>Reset</button><button type="button" disabled={!adjustmentDirty} onClick={()=>void applyQR()} className="rounded-lg bg-purple-800 px-3 py-2 font-bold text-white disabled:opacity-50">Apply QR &amp; Generate</button></div>
          {adjustmentDirty&&<p className="font-semibold text-amber-800">Unsaved adjustment — apply before downloading or sharing.</p>}
        </fieldset>}
        <button type="button" disabled={storageBusy||busy} onClick={()=>void removeOriginal()} className="text-xs font-bold text-sky-800 underline disabled:opacity-50">Remove this test’s poster</button>
      </div>}
    </div>
    {poster && posterUrl && !adjustmentDirty && <div className="mt-3 rounded-lg border border-sky-200 bg-white p-3">
      <img src={posterUrl} alt="Branded online test promotion poster" className="mx-auto max-h-[420px] max-w-full rounded-lg object-contain"/>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={()=>void sharePoster()} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">Share Poster + Details</button>
        <a href={posterUrl} download={poster.name} className={actionClass}>Download Poster</a>
      </div>
      <p className="mt-2 text-xs text-slate-600">Share Poster + Details sends both to the device share menu and copies the caption. WhatsApp may ignore shared text; check the caption before sending.</p>
      <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
        <p className="text-xs font-semibold text-slate-800">WhatsApp caption / पूरा टेस्ट संदेश</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={prepareWhatsApp} className={actionClass}>Download Poster + Copy Details</button>
          <button type="button" onClick={()=>void copyCaption().then(ok=>setFeedback(ok?'Caption copied. Paste it with the poster in WhatsApp.':'Select and copy the caption below.'))} className={actionClass}>Copy Caption</button>
          <a href="https://web.whatsapp.com/" target="_blank" rel="noopener noreferrer" className={actionClass}>Open WhatsApp Web</a>
        </div>
        <textarea readOnly aria-label="Full WhatsApp poster caption" value={message} onFocus={e=>e.currentTarget.select()} rows={5} className="block w-full rounded-lg border border-slate-200 bg-white p-2 text-xs"/>
        <p className="text-xs text-slate-600">Desktop: attach the downloaded poster, paste the caption and send. Mobile: if the caption is missing after sharing, paste the copied message.</p>
      </div>
    </div>}
    <details className="mt-2 text-xs text-slate-600"><summary className="cursor-pointer font-semibold">Message preview / संदेश देखें</summary><textarea readOnly aria-label="Share message" value={message} onFocus={e=>e.currentTarget.select()} rows={12} className="mt-2 w-full rounded-lg border border-emerald-200 bg-white p-2 text-xs"/></details>
    {feedback && <p role="status" className="mt-2 text-xs text-emerald-900">{feedback}</p>}
  </div>;
};

const blankQuestion = (): DraftQuestion => ({ question: { en: '', hi: '' }, options: { en: ['', '', '', ''], hi: ['', '', '', ''] }, explanation: { en: '', hi: '' }, marks: 1, category: 'factual' });

export const AdminTestManagement: React.FC = () => {
  const {user}=useAuth();
  const [tests, setTests] = useState<TestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [studioTab,setStudioTab]=useState<'editor'|'document'|'json'|'bank'|'teacher'|'saved'|'preview'>(()=>{const v=new URLSearchParams(window.location.search).get('sub');return ["editor","document","json","bank","teacher","saved","preview"].includes(v||'')?v as 'editor'|'document'|'json'|'bank'|'teacher'|'saved'|'preview':'editor';});
  const [questionIndex,setQuestionIndex]=useState(0);
  const [savedSearch,setSavedSearch]=useState('');
  const [title, setTitle] = useState<Bilingual>({ en: '', hi: '' });
  const [classLevel, setClassLevel] = useState('10');
  const [catalogue,setCatalogue]=useState<CatalogueSelection>({catalogue_program_id:null,catalogue_subject_id:null,catalogue_chapter_id:null});
  const [audience,setAudience]=useState<'school'|'competitive'>('school');
  const [targetExam,setTargetExam]=useState('');
  const publicExams=usePublicExamCatalog();
  const targetOptions=Array.from(new Set([...(publicExams.loading||publicExams.error?[]:activeExamTargets(publicExams.catalog)),...(targetExam?[targetExam]:[])]));
  const [subject, setSubject] = useState('Social Science');
  const slots=testRequiredSlots(subject), subjectLanguage=testSubjectLanguage(subject);
  const [chapter, setChapter] = useState('');
  const [duration, setDuration] = useState(40);
  const [attemptLimit, setAttemptLimit] = useState(1);
  const [questions, setQuestions] = useState<DraftQuestion[]>([blankQuestion()]);
  const [answers, setAnswers] = useState<number[]>([-1]);
  const selectedQuestion=Math.max(0,Math.min(questionIndex,questions.length-1));
  const questionComplete=(q:DraftQuestion,i:number)=>Number.isInteger(answers[i])&&answers[i]>=0&&answers[i]<q.options.en.length&&Number.isFinite(Number(q.marks))&&Number(q.marks)>0&&slots.every(l=>q.question[l].trim()&&q.options[l].every(x=>x.trim()))&&(slots.length!==2||!!q.explanation.en.trim()===!!q.explanation.hi.trim());
  const [editingTestId, setEditingTestId] = useState<string | null>(null);
  const [revisionSourceId, setRevisionSourceId] = useState<string | null>(null);
  const [bulkJson, setBulkJson] = useState('');
  const [bankSets, setBankSets] = useState<BankSet[]>([]);
  const [bankSearch, setBankSearch] = useState('');
  const [bankScope,setBankScope]=useState<'all'|'school'|'competitive'>('all');
  const matchesBank=(x:BankSet)=>(bankScope==='all'||(x.audience_type||'school')===bankScope)&&[x.title?.en,x.title?.hi,x.class_level,x.target_exam,x.subject,x.chapter].join(' ').toLowerCase().includes(bankSearch.toLowerCase());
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
        .select('id,title,class_level,audience_type,target_exam,subject,chapter,catalogue_program_id,catalogue_subject_id,catalogue_chapter_id,duration_minutes,total_marks,attempt_limit,is_published,questions')
        .order('updated_at', { ascending: false });
      if (queryError) throw queryError;
      setTests((data ?? []) as TestRow[]);
    } catch (e) { setError(e instanceof Error ? e.message : 'Tests load नहीं हो पाए।'); }
    finally { setLoading(false); }
  }, []);


  const loadBankSets = useCallback(async () => {
    try {
      const { data, error: bankError } = await requireSupabase().from('question_bank_sets')
        .select('id,title,class_level,subject,chapter,questions,answer_key,updated_at,catalogue_program_id,catalogue_subject_id,catalogue_chapter_id')
        .order('updated_at', { ascending: false }).limit(200);
      if (bankError) throw bankError;
      const school=(data??[]) as BankSet[];
      const competitive=await requireSupabase().from('competitive_question_bank_sets').select('id,title,target_exam,subject,chapter,questions,answer_key,updated_at,catalogue_program_id,catalogue_subject_id,catalogue_chapter_id').order('updated_at',{ascending:false}).limit(200);
      if(competitive.error){setBankSets(school);throw competitive.error;}
      const merged:BankSet[]=[...school,...((competitive.data??[]) as Omit<BankSet,'class_level'|'audience_type'>[]).map(x=>({...x,class_level:'',audience_type:'competitive' as const}))];
      setBankSets(merged.sort((a,b)=>b.updated_at.localeCompare(a.updated_at)));
    } catch (e) { setError(e instanceof Error ? e.message : 'Question Bank लोड नहीं हो सका।'); }
  }, []);

  useEffect(() => { void loadTests(); void loadBankSets(); }, [loadTests, loadBankSets]);

  const saveCurrentToBank = async () => {
    setBankSaving(true); setError(''); setNotice('');
    try {
      if (!title.en.trim() || !title.hi.trim() || !chapter.trim() || !questions.length) throw new Error('दोनों भाषाओं में शीर्षक, अध्याय और प्रश्न आवश्यक हैं।');
      if (answers.length !== questions.length || answers.some((a, i) => !Number.isInteger(a) || a < 0 || a > 3)) throw new Error('हर प्रश्न का सही उत्तर चुनें।');
      if (questions.some(q => !q.question.en.trim() || !q.question.hi.trim() || q.options.en.length !== 4 || q.options.hi.length !== 4 || q.options.en.some(x => !x.trim()) || q.options.hi.some(x => !x.trim()))) throw new Error('हर प्रश्न और चारों विकल्प Hindi तथा English में भरें।');
      if(!subject.trim())throw new Error('Subject required.');
      if(audience==='competitive'&&(!targetExam||publicExams.loading||publicExams.error||!activeExamTargets(publicExams.catalog).includes(targetExam)))throw new Error('Select a currently active competitive exam.');
      const common={title,subject:subject.trim(),chapter:chapter.trim(),questions,answer_key:answers,updated_at:new Date().toISOString(),...catalogue};
      const {error:insertError}=audience==='competitive'?await requireSupabase().from('competitive_question_bank_sets').insert({...common,target_exam:targetExam}):await requireSupabase().from('question_bank_sets').insert({...common,class_level:classLevel});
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
    const nextAudience=set.audience_type||'school';
    if(nextAudience==='competitive'&&(!set.target_exam||publicExams.loading||publicExams.error||!activeExamTargets(publicExams.catalog).includes(set.target_exam))){setError('The bank set exam is not active or could not be verified.');return;}
    if(editingTestId&&(audience!==nextAudience||(nextAudience==='competitive'?targetExam!==set.target_exam:classLevel!==set.class_level))){setError('Select a question set matching the saved test audience and exam/class.');return;}
    if((audience!==nextAudience||(nextAudience==='competitive'?targetExam!==set.target_exam:classLevel!==set.class_level))&&!window.confirm('Switch the draft to the selected question set audience and exam/class?'))return;
    setAudience(nextAudience);setTargetExam(nextAudience==='competitive'?set.target_exam||'':'');if(nextAudience==='school')setClassLevel(set.class_level);setSubject(set.subject);setChapter(set.chapter);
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
    setQuestionIndex(untouchedBlankDraft?0:questions.length);setStudioTab('editor');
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
      setQuestions(imported);setQuestionIndex(0);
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
      setQuestionIndex(0);setStudioTab('editor');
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
    setQuestionIndex(questions.length);
    setQuestions(v => [...v, blankQuestion()]);
    setAnswers(v => [...v, -1]);
  };
  const removeQuestion = (index: number) => {
    // Indices shift after removal, so every prior suggestion becomes stale.
    setAiAnswerSuggestions({});
    setAiReviewStatus('');
    setQuestionIndex(i=>Math.max(0,i>index?i-1:Math.min(i,questions.length-2)));
    setQuestions(v => v.filter((_, i) => i !== index));
    setAnswers(v => v.filter((_, i) => i !== index));
  };

  const saveDraft = async () => {
    setSaving(true); setError(''); setNotice('');
    try {
      if (slots.some(l=>!title[l].trim()) || !chapter.trim() || !questions.length) throw new Error('Required subject-language title, chapter and questions are required.');
      if (!Number.isInteger(duration) || duration < 1 || duration > 600) throw new Error('टेस्ट अवधि 1 से 600 मिनट के बीच रखें।');
      if (!Number.isInteger(attemptLimit) || attemptLimit < 1 || attemptLimit > 20) throw new Error('Attempt limit 1 से 20 के बीच रखें।');
      if (answers.length !== questions.length || answers.some((answer, index) => !Number.isInteger(answer) || answer < 0 || answer >= questions[index].options.en.length)) throw new Error('हर प्रश्न के लिए सही उत्तर का विकल्प चुनना आवश्यक है।');
      const totalMarks = questions.reduce((sum, q) => sum + Number(q.marks || 0), 0);
      if (questions.some(q => !Number.isFinite(Number(q.marks)) || Number(q.marks) <= 0)) throw new Error('हर प्रश्न के अंक शून्य से अधिक होने चाहिए।');
      if (questions.some(q => slots.some(l=>!q.question[l].trim()||q.options[l].some(x=>!x.trim())))) throw new Error('Complete questions and options in required subject languages.');
      if (slots.length===2 && questions.some(q => (!!q.explanation.en.trim() !== !!q.explanation.hi.trim()))) throw new Error('व्याख्या भरने पर Hindi और English दोनों में भरें।');
      if(audience==='competitive'&&!targetExam.trim())throw new Error('Select the target competitive examination.');
      const id = editingTestId || ('test-' + Date.now().toString(36));
      const test = {
        id, title: subjectLanguage?{en:slots.includes('en')?title.en:'',hi:slots.includes('hi')?title.hi:''}:title, class_level: audience==='school'?classLevel:null, audience_type:audience,target_exam:audience==='competitive'?targetExam.trim():null,subject: subject.trim(), chapter: chapter.trim(), ...catalogue,
        duration_minutes: duration, total_marks: totalMarks, attempt_limit: attemptLimit,
        questions: questions.map((q, i) => { const { explanation, ...rest } = q; return { ...rest, id: 'q' + (i + 1), chapter: chapter.trim(), question: subjectLanguage?{en:slots.includes('en')?q.question.en:'',hi:slots.includes('hi')?q.question.hi:''}:q.question, options: subjectLanguage?{en:slots.includes('en')?q.options.en:q.options.hi.map(()=>''),hi:slots.includes('hi')?q.options.hi:q.options.en.map(()=> '')}:q.options, ...(slots.every(l=>explanation[l].trim()) ? { explanation:subjectLanguage?{en:slots.includes('en')?explanation.en:'',hi:slots.includes('hi')?explanation.hi:''}:explanation } : {}), marks: q.marks, category: q.category, type: 'mcq' }; })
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
      setRevisionSourceId(null);setQuestionIndex(0);setStudioTab('saved');
      setTitle({ en: '', hi: '' }); setChapter(''); setCatalogue({catalogue_program_id:null,catalogue_subject_id:null,catalogue_chapter_id:null}); setQuestions([blankQuestion()]); setAnswers([-1]); setEditingTestId(null); setAttemptLimit(1); setAiAnswerSuggestions({}); setAiReviewStatus('');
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
      setRevisionSourceId(row.is_published ? row.id : null);setQuestionIndex(0);setStudioTab('editor');
      setEditingTestId(row.is_published ? 'test-' + crypto.randomUUID() : row.id);
      setAiAnswerSuggestions({}); setAiReviewStatus('');
      setTitle(row.title);
      setClassLevel(row.class_level||'10');setAudience(row.audience_type==='competitive'?'competitive':'school');setTargetExam(row.target_exam||'');setCatalogue({catalogue_program_id:row.catalogue_program_id||null,catalogue_subject_id:row.catalogue_subject_id||null,catalogue_chapter_id:row.catalogue_chapter_id||null});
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
    setRevisionSourceId(null); setEditingTestId(null); setTitle({en:'',hi:''}); setChapter(''); setCatalogue({catalogue_program_id:null,catalogue_subject_id:null,catalogue_chapter_id:null}); setAttemptLimit(1);
    setQuestionIndex(0);setQuestions([blankQuestion()]); setAnswers([-1]); setAiAnswerSuggestions({}); setAiReviewStatus('');
    setNotice('Editing रद्द कर दी गई।');
  };

  const togglePublish = async (test: TestRow) => {
    setSaving(true); setError(''); setNotice('');
    try {
      if(test.audience_type==='competitive'&&!test.is_published&&!window.confirm('Publish this test for '+examTargetLabel(test.target_exam||'Competitive')+' aspirants?'))return;
      const desiredStatus = !test.is_published;
      const { data: published, error: rpcError } = await requireSupabase().rpc('admin_set_test_published', { p_test_id: test.id, p_publish: desiredStatus });
      if (rpcError) throw rpcError;
      if (published !== desiredStatus) throw new Error('Publish status की पुष्टि नहीं हुई। सूची Refresh करके जाँचें।');
      setNotice(!test.is_published ? 'Test प्रकाशित कर दिया गया।' : 'Test Unpublish कर दिया गया।');
      await loadTests();
    } catch (e) { setError(e instanceof Error ? e.message : 'Publish status बदल नहीं पाया।'); }
    finally { setSaving(false); }
  };

  return <div className="ksol-exam-studio min-w-0 space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-extrabold text-blue-950">Online Test Builder</h2><p className="text-[10px] font-semibold uppercase tracking-wider text-sky-700">Academic Exam Studio · Admin only</p></div><button onClick={() => void loadTests()} className="inline-flex items-center gap-2 rounded border border-slate-200 bg-white px-4 py-2 text-sm font-semibold"><RefreshCw className="h-4 w-4"/>Refresh</button></div>
    {error && <p role="alert" className="rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {notice && <p role="status" className="rounded border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <div className="admin-metrics grid grid-cols-2 divide-x divide-white/20 sm:grid-cols-5">{[{label:"Test Library",value:tests.length},{label:"Workspace",value:editingTestId?"Editing":"New Draft"},{label:"Questions",value:questions.length},{label:"Total Marks",value:questions.reduce((n,q)=>n+Number(q.marks||0),0)},{label:"Duration",value:duration+" min"}].map(x=><div key={x.label} className="min-w-0 px-3 py-1.5"><p className="text-[10px] uppercase tracking-wide text-blue-100">{x.label}</p><p className="truncate text-lg font-bold text-white">{x.value}</p></div>)}</div>
    <nav aria-label="Exam studio tools" className="flex flex-wrap border-b border-blue-200 bg-white">{([{id:"editor",label:"Create / Edit Test"},{id:"document",label:"PDF / Word"},{id:"json",label:"JSON Import"},{id:"bank",label:"Question Bank"},{id:"teacher",label:"Teacher Import"},{id:"saved",label:"Saved Tests"}] as const).map(t=><button key={t.id} type="button" aria-pressed={studioTab===t.id} onClick={()=>setStudioTab(t.id)} className={"border-b-2 px-3 py-2 text-xs font-bold "+(studioTab===t.id?"border-blue-600 text-blue-900":"border-transparent text-slate-600 hover:bg-blue-50")}>{t.label}</button>)}</nav>
    <div hidden={studioTab!=="teacher"} className="border-b border-blue-200 bg-white p-2">{user&&<ApprovedTeacherAssessmentImport key={user.id} userId={user.id} disabled={saving||documentImportBusy||aiAssistBusy||!!editingTestId} onImport={(row,exam)=>{setEditingTestId(null);setRevisionSourceId(null);setAudience(exam?'competitive':'school');setTargetExam(exam);setClassLevel(exam?'10':row.class_level);setSubject(row.subject);setTitle(row.payload.title);setChapter(row.payload.chapter);setDuration(row.payload.duration_minutes);setAttemptLimit(1);setQuestions(row.payload.questions);setQuestionIndex(0);setStudioTab('editor');setAnswers(row.payload.answer_key);setAiAnswerSuggestions({});setAiReviewStatus('');setDocumentImportWarnings([]);setDocumentImportFileName('');setError('');setNotice('Approved teacher test loaded into new draft. Complete both languages if needed, verify and Save Draft. Nothing published.');}}/>}</div>
    <section hidden={studioTab!=="document"} className="border-b border-blue-200 bg-white p-3">
      <h3 className="font-extrabold text-slate-900">PDF / Word Smart Import · Review Preview</h3>
      <p className="mt-1 text-sm text-slate-600">PDF या .docx चुनें। Text या scanned PDF (अधिकतम 12 OCR pages) से प्रश्न Draft Form में आएँगे। OCR ब्राउज़र में चलता है; पहली बार भाषा मॉडल इंटरनेट से डाउनलोड हो सकता है। PDF/Word फ़ाइल सर्वर पर नहीं भेजी जाती।</p>
      <label className="mt-3 block text-sm font-semibold text-slate-700">
        Question paper (PDF / DOCX, up to 8 MB)
        <input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={documentImportBusy || !!editingTestId}
          onChange={e => { const selected = e.currentTarget.files?.[0]; e.currentTarget.value = ''; void importQuestionDocument(selected); }}
          className="mt-2 block w-full rounded border border-amber-300 bg-white p-2 text-sm disabled:opacity-50" />
      </label>
      {documentImportBusy && <p role="status" className="mt-2 text-xs text-slate-700">{documentImportStatus || 'फाइल से प्रश्न निकाले जा रहे हैं…'}</p>}
      <button type="button" disabled={!!subjectLanguage || aiAssistBusy || documentImportBusy || !!editingTestId || questions.length === 0}
        onClick={() => void suggestBilingualWithAi()}
        className="mt-3 rounded border border-indigo-300 bg-white px-3 py-1.5 text-sm font-bold text-blue-800 disabled:opacity-50">
        {aiAssistBusy ? 'AI processing…' : 'AI Assist: हिंदी + English + Answer Suggestions'}
      </button>
      <button type="button" onClick={() => void copyFreeBilingualPrompt()} disabled={documentImportBusy || aiAssistBusy || !!editingTestId}
        className="ml-2 mt-3 rounded border border-emerald-300 bg-white px-3 py-1.5 text-sm font-bold text-emerald-800 disabled:opacity-50">
        ₹0 Free ChatGPT JSON Prompt कॉपी करें
      </button>
      <p className="mt-2 text-xs text-slate-700">Free तरीका: PDF/Word चुनें → यह Prompt Copy करें → ChatGPT में Paste करें → मिली JSON को नीचे Bulk Import में Paste करके Load Questions दबाएँ। कोई Paid API या वेबसाइट से AI request नहीं होगी। ChatGPT उपयोग की अपनी limits हो सकती हैं; संवेदनशील सामग्री Paste न करें। अधिकतम 30 प्रश्न प्रति Prompt।</p>
      {aiReviewStatus && <p role="status" className="mt-2 text-xs font-semibold text-blue-800">{aiReviewStatus}</p>}
      {Object.values(aiAnswerSuggestions).some(value => value !== null) && (
        <button type="button" onClick={acceptUnselectedAiAnswers}
          className="ml-2 mt-3 rounded border border-emerald-300 bg-white px-3 py-1.5 text-sm font-bold text-emerald-800">
          Accept reviewed AI answers (empty slots only)
        </button>
      )}
      <p className="mt-2 text-xs text-slate-600">AI Assist में प्रश्न/विकल्प सुरक्षित Admin-only backend को भेजे जाते हैं और वहाँ से configured AI provider को। यह सुविधा Preview में activate होने पर ही चलेगी। अनुमानित उत्तर अपने आप सही उत्तर नहीं बनते।</p>
      {documentImportFileName && <div className="mt-2 flex flex-wrap items-center gap-2"><p role="status" className="text-xs text-emerald-800">Loaded for review: {documentImportFileName} · {questions.length} questions</p><button type="button" onClick={()=>setStudioTab("editor")} className="border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-blue-900">Review in Question Editor →</button></div>}
      {documentImportWarnings.length > 0 && <details className="mt-3 rounded border border-amber-300 bg-white p-3 text-xs"><summary className="cursor-pointer font-bold">Import warnings ({documentImportWarnings.length})</summary><ul className="mt-2 list-disc pl-5">{documentImportWarnings.slice(0, 20).map((w,i)=><li key={i}>{w}</li>)}</ul></details>}
      <p className="mt-2 text-xs text-amber-900">Text-based PDF और DOCX के साथ scanned PDF के लिए सीमित Hindi/English OCR fallback जोड़ा गया है। OCR परिणाम में गलत अक्षर या विकल्प हो सकते हैं; review आवश्यक है। AI translation/answer suggestions server configuration के बाद Preview में उपलब्ध होंगे। जब तक दोनों भाषाओं में प्रश्न और सही उत्तर पूरे नहीं होंगे, Save Draft उन्हें स्वीकार नहीं करेगा।</p>
    </section>

    <section hidden={studioTab!=="json"} className="border-b border-blue-200 bg-white p-3">
      <h3 className="font-extrabold text-slate-900">Bulk Import · MCQ JSON</h3>
      <p className="mt-1 text-sm text-slate-600">किसी भी गैर-खाली सेट के bilingual प्रश्न एक साथ लोड करें। Factual और conceptual का निश्चित अनुपात आवश्यक नहीं है।</p>
      <textarea value={bulkJson} onChange={e=>setBulkJson(e.target.value)} placeholder='{"title":{"en":"Minerals and Energy Resources","hi":"खनिज तथा ऊर्जा संसाधन"},"chapter":"खनिज तथा ऊर्जा संसाधन","questions":[...]}' className="mt-3 min-h-36 w-full rounded border border-sky-200 bg-white p-3 font-mono text-xs"/>
      <button type="button" onClick={importBulkJson} className="mt-3 rounded bg-sky-900 px-3 py-1.5 text-sm font-bold text-white">Load Questions</button>
    </section>

    <section hidden={studioTab!=="bank"} className="border-b border-blue-200 bg-white p-3"><div className="mb-2 flex gap-1" aria-label="Question bank audience">{(["all","school","competitive"] as const).map(v=><button type="button" key={v} aria-pressed={bankScope===v} onClick={()=>setBankScope(v)} className={"border px-2 py-1 text-xs font-bold "+(bankScope===v?"bg-[#195ca5] text-white":"bg-white text-blue-900")}>{v==="all"?"All question sets":v==="school"?"School":"Competitive"}</button>)}</div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-[10px] font-extrabold uppercase tracking-widest text-indigo-700">REUSABLE REPOSITORY</p><h3 className="mt-1 text-lg font-extrabold text-slate-900">Question Bank / प्रश्न बैंक</h3><p className="mt-1 text-xs text-slate-600">Class, Subject और Chapter के अनुसार प्रश्न सेट सेव करें और नए टेस्ट में दोबारा उपयोग करें।</p></div>
        <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-blue-800">{bankSets.length} Sets</span>
      </div>
      <div className="mt-3"><AdminCataloguePicker value={catalogue} onChange={setCatalogue}/></div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" disabled={bankSaving} onClick={() => void saveCurrentToBank()} className="rounded bg-blue-800 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{bankSaving ? 'Saving…' : 'वर्तमान प्रश्नों को Bank में सेव करें'}</button>
        <button type="button" onClick={() => void loadBankSets()} className="rounded border border-indigo-200 bg-white px-3 py-1.5 text-xs font-bold text-blue-800">Refresh Bank</button>
      </div>
      <label className="relative mt-4 block"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400"/><input value={bankSearch} onChange={e => setBankSearch(e.target.value)} placeholder="Search title, class, subject or chapter…" className="w-full rounded border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm"/></label>
      <div className="mt-2 divide-y divide-blue-100 border-y border-blue-200">
        {bankSets.filter(matchesBank).map(set => <div key={set.id} className="flex flex-wrap items-center justify-between gap-2 bg-white px-2 py-1.5"><div className="min-w-0"><p className="text-xs font-bold text-slate-900">{set.title?.hi || set.title?.en}</p><p className="mt-1 text-[11px] text-slate-500">{set.audience_type==='competitive'?examTargetLabel(set.target_exam||'Competitive'):'Class '+set.class_level} · {set.subject} · {set.chapter} · {set.questions.length} प्रश्न</p></div><button type="button" onClick={() => importBankSet(set)} className="rounded border border-indigo-200 px-3 py-2 text-xs font-bold text-blue-800">टेस्ट में जोड़ें</button></div>)}
        {bankSets.length === 0 && <p className="rounded border border-dashed border-slate-300 bg-white p-5 text-center text-xs text-slate-500">अभी Question Bank खाली है। ऊपर वर्तमान प्रश्नों को सेव करें।</p>}
        {bankSets.length > 0 && bankSets.every(x => !matchesBank(x)) && <p className="p-4 text-center text-xs text-slate-500">कोई matching question set नहीं मिला।</p>}
      </div>
      <p className="mt-3 text-[10px] text-slate-500">सुरक्षा: Question Bank admin-only RLS के अंतर्गत है; सही उत्तर Student catalogue में उपलब्ध नहीं होते।</p>
    </section>
    <section hidden={studioTab!=="editor"} className="border border-blue-200 bg-white">
      <h3 className="flex items-center gap-2 border-b border-blue-200 bg-blue-50 px-3 py-2 font-extrabold text-slate-900"><Plus className="h-5 w-5 text-sky-700"/>{revisionSourceId ? 'Edit Published Test · New Revision' : editingTestId ? 'Edit Test Draft' : 'Create New Test'}</h3>
      {revisionSourceId && <p className="mb-4 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Original test remains published. Saving creates a separate draft and publishing it creates a new link and attempt history. पुराने टेस्ट और परिणाम में कोई बदलाव नहीं होगा।</p>}
      <div className="grid min-w-0 lg:grid-cols-[180px_minmax(0,1fr)] xl:grid-cols-[200px_minmax(0,1fr)_160px]">
      <aside className="min-w-0 border-r border-blue-200 bg-[#edf3fa] p-2"><h4 className="-mx-2 -mt-2 mb-2 bg-[#173e70] px-2 py-2 text-xs font-bold text-white">TEST CONFIGURATION</h4><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
        {slots.includes('en')&&<label dir={testContentDirection(subject)} className="text-xs font-semibold text-slate-600">Test Title (English)<input value={title.en} onChange={e=>setTitle(v=>({...v,en:e.target.value}))} className="mt-1 w-full rounded border border-slate-300 p-1.5 text-xs" /></label>}
        {slots.includes('hi')&&<label dir={testContentDirection(subject)} className="text-xs font-semibold text-slate-600">टेस्ट शीर्षक ({subjectLanguage?.name||'Hindi'})<input value={title.hi} onChange={e=>setTitle(v=>({...v,hi:e.target.value}))} className="mt-1 w-full rounded border border-slate-300 p-1.5 text-xs" /></label>}
        <label className="text-xs font-semibold text-slate-600">Test audience<select value={audience} onChange={e=>setAudience(e.target.value as typeof audience)} className="mt-1 w-full rounded border border-slate-300 p-1.5 text-xs"><option value="school">School Student</option><option value="competitive">Competitive Exam Aspirant</option></select></label>
        {audience==='school'?<label className="text-xs font-semibold text-slate-600">Class<select value={classLevel} onChange={e=>setClassLevel(e.target.value)} className="mt-1 w-full rounded border border-slate-300 p-1.5 text-xs">{['6','7','8','9','10','11','12'].map(x=><option key={x} value={x}>Class {x}</option>)}</select></label>:<label className="text-xs font-semibold text-slate-600">Target examination<select value={targetExam} onChange={e=>setTargetExam(e.target.value)} className="mt-1 w-full rounded border border-slate-300 p-1.5 text-xs"><option value="">Select examination</option>{targetOptions.map(x=><option key={x} value={x}>{examTargetLabel(x)}</option>)}</select><span className="mt-1 block text-[10px] text-amber-700">Choose the examination whose aspirants may attempt this test.</span></label>}
        <div className="sm:col-span-2"><AdminCataloguePicker value={catalogue} onChange={setCatalogue}/></div>
         <label className="text-xs font-semibold text-slate-600">Subject<input value={subject} onChange={e=>setSubject(e.target.value)} className="mt-1 w-full rounded border border-slate-300 p-1.5 text-xs" /></label>
        <label className="text-xs font-semibold text-slate-600">Chapter / अध्याय<input value={chapter} onChange={e=>setChapter(e.target.value)} className="mt-1 w-full rounded border border-slate-300 p-1.5 text-xs" /></label>
        <label className="text-xs font-semibold text-slate-600">Duration (minutes)<input type="number" min="1" max="600" value={duration} onChange={e=>setDuration(Number(e.target.value))} className="mt-1 w-full rounded border border-slate-300 p-1.5 text-xs" /></label>
        <label className="text-xs font-semibold text-slate-600">Attempt limit (default: 1)<input type="number" min="1" max="20" value={attemptLimit} onChange={e=>setAttemptLimit(Number(e.target.value))} className="mt-1 w-full rounded border border-slate-300 p-1.5 text-xs" /></label>
      </div></aside>
      <div className="min-w-0"><div className="flex flex-wrap items-center justify-between gap-2 bg-[#dce8f7] px-2 py-1.5 text-xs font-bold text-blue-950"><span>QUESTION EDITOR · {questions.length?selectedQuestion+1:0} / {questions.length}</span><div className="flex gap-2"><button type="button" disabled={selectedQuestion===0} onClick={()=>setQuestionIndex(selectedQuestion-1)} className="border border-blue-200 bg-white px-2 py-1 disabled:opacity-40">‹ Previous</button><button type="button" disabled={selectedQuestion>=questions.length-1} onClick={()=>setQuestionIndex(selectedQuestion+1)} className="border border-blue-200 bg-white px-2 py-1 disabled:opacity-40">Next ›</button></div></div>
        {questions.map((q,i)=>i===selectedQuestion?<div key={i} className="min-w-0 p-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 pb-1"><h4 className="text-sm font-extrabold text-blue-950">Question {i+1}</h4><div className="flex items-center gap-3"><label className="flex items-center gap-2 text-xs font-semibold text-slate-600">Marks / अंक<input type="number" min="0.25" max="100" step="0.25" value={q.marks} onChange={e=>updateQuestion(i,v=>({...v,marks:Number(e.target.value)}))} className="w-20 rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"/></label>{questions.length>1&&<button onClick={()=>removeQuestion(i)} className="text-xs font-semibold text-rose-600"><Trash2 className="mr-1 inline h-3.5 w-3.5"/>Remove</button>}</div></div>
          <div className={"grid gap-2 "+(slots.length===2?"sm:grid-cols-2":"")}>
            {slots.includes('en')&&<label dir={testContentDirection(subject)} className="text-xs font-semibold text-slate-600">Question (English)<textarea value={q.question.en} onChange={e=>updateQuestion(i,v=>({...v,question:{...v.question,en:e.target.value}}))} className="mt-1 min-h-12 w-full rounded border border-slate-300 p-2 text-sm"/></label>}
            {slots.includes('hi')&&<label dir={testContentDirection(subject)} className="text-xs font-semibold text-slate-600">प्रश्न ({subjectLanguage?.name||'Hindi'})<textarea value={q.question.hi} onChange={e=>updateQuestion(i,v=>({...v,question:{...v.question,hi:e.target.value}}))} className="mt-1 min-h-12 w-full rounded border border-slate-300 p-2 text-sm"/></label>}
          </div>
          <div className={"mt-2 grid gap-2 "+(slots.length===2?"sm:grid-cols-2":"")}>
            {slots.includes('en')&&<label dir={testContentDirection(subject)} className="text-xs font-semibold text-slate-600">Explanation (English) · optional<textarea value={q.explanation.en} onChange={e=>updateQuestion(i,v=>({...v,explanation:{...v.explanation,en:e.target.value}}))} className="mt-1 min-h-12 w-full rounded border border-slate-300 bg-white p-2 text-sm"/></label>}
            {slots.includes('hi')&&<label dir={testContentDirection(subject)} className="text-xs font-semibold text-slate-600">व्याख्या ({subjectLanguage?.name||'Hindi'}) · वैकल्पिक<textarea value={q.explanation.hi} onChange={e=>updateQuestion(i,v=>({...v,explanation:{...v.explanation,hi:e.target.value}}))} className="mt-1 min-h-12 w-full rounded border border-slate-300 bg-white p-2 text-sm"/></label>}
          </div>
          {Object.prototype.hasOwnProperty.call(aiAnswerSuggestions, i) && (
            <div className="mb-3 rounded border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900">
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
          <div className="mt-2 divide-y divide-blue-100 border-y border-blue-200"><div className="bg-blue-50 px-2 py-1 text-xs font-bold text-blue-900">ANSWER OPTIONS · Select correct answer</div>
            {q.options.en.map((opt,j)=><div key={j} className={"grid items-end gap-2 px-1 py-1.5 "+(slots.length===2?"sm:grid-cols-[24px_minmax(0,1fr)_minmax(0,1fr)_72px]":"sm:grid-cols-[24px_minmax(0,1fr)_72px]")}><span className="self-center text-xs font-bold text-blue-900">{String.fromCharCode(65+j)}</span>
              {slots.includes('en')&&<label dir={testContentDirection(subject)} className="text-[11px] font-bold text-slate-600">Option {j+1} (English)<input value={opt} onChange={e=>updateQuestion(i,v=>({...v,options:{...v.options,en:v.options.en.map((x,k)=>k===j?e.target.value:x)}}))} className="mt-1 w-full rounded border border-slate-300 p-2 text-sm"/></label>}
              {slots.includes('hi')&&<label dir={testContentDirection(subject)} className="block text-[11px] font-bold text-slate-600">विकल्प {j+1} ({subjectLanguage?.name||'Hindi'})<input value={q.options.hi[j]} onChange={e=>updateQuestion(i,v=>({...v,options:{...v.options,hi:v.options.hi.map((x,k)=>k===j?e.target.value:x)}}))} className="mt-1 w-full rounded border border-slate-300 p-2 text-sm"/></label>}
              <label className="flex items-center gap-1 pb-1 text-[10px] font-semibold text-sky-900"><input type="radio" name={'answer-'+i} checked={answers[i]===j} onChange={()=>setAnswers(v=>v.map((x,k)=>k===i?j:x))}/>Correct</label>
            </div>)}
          </div>
        </div>:null)}
      </div>
      <aside className="min-w-0 border-l border-blue-200 bg-[#edf3fa] p-2 lg:col-span-2 xl:col-span-1"><h4 className="-mx-2 -mt-2 mb-2 bg-[#173e70] px-2 py-2 text-[11px] font-bold text-white">QUESTION NAVIGATOR</h4><div className="grid max-h-[44vh] grid-cols-8 gap-1 overflow-auto sm:grid-cols-12 xl:grid-cols-5">{questions.map((q,i)=><button key={i} type="button" aria-label={"Question "+(i+1)+(questionComplete(q,i)?" complete":" incomplete")} aria-pressed={selectedQuestion===i} onClick={()=>setQuestionIndex(i)} className={"min-h-7 border text-xs font-bold "+(selectedQuestion===i?"border-blue-700 bg-blue-700 text-white":questionComplete(q,i)?"border-emerald-300 bg-emerald-100 text-emerald-900":"border-blue-200 bg-white text-blue-900")}>{i+1}</button>)}</div><p className="my-2 text-[10px] text-slate-600">Blue: selected · Green: complete · White: incomplete</p><button type="button" onClick={addQuestion} className="flex w-full items-center justify-center gap-1 border border-blue-300 bg-white px-2 py-2 text-xs font-bold text-blue-900"><Plus className="h-4 w-4"/>Add Question</button></aside></div>
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 border-t border-blue-200 bg-[#153967] px-2 py-1.5"><p className="text-xs text-blue-100">{questions.length} questions · {questions.reduce((n,q)=>n+Number(q.marks||0),0)} marks · Saves are always Drafts</p><div className="flex flex-wrap gap-2"><button type="button" onClick={()=>setStudioTab("preview")} className="border border-blue-200 bg-white px-3 py-1.5 text-xs font-bold text-blue-900"><Eye className="mr-1 inline h-4 w-4"/>Preview Test</button>{editingTestId && <button type="button" onClick={cancelEdit} className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-700">Cancel Edit</button>}<button disabled={saving} onClick={()=>void saveDraft()} className="inline-flex items-center gap-2 rounded bg-[#327dca] px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50"><Save className="h-4 w-4"/>{saving?'Saving…':revisionSourceId?'Save Revised Draft':editingTestId?'Update Draft':'Save Draft'}</button></div></div>
    </section>
    {studioTab==="preview"&&<section className="border border-blue-200 bg-white"><header className="flex flex-wrap items-center justify-between gap-2 bg-[#173e70] px-3 py-2 text-white"><h3 className="text-sm font-bold">Test Preview · Unsaved draft</h3><button type="button" onClick={()=>setStudioTab("editor")} className="border border-blue-300 bg-blue-50 px-3 py-1 text-xs font-bold text-blue-900">Back to editor</button></header><div className="mx-auto max-w-4xl p-3"><h4 className="text-lg font-bold text-blue-950">{slots.map(l=>title[l]).filter(Boolean).join(" / ")||"Untitled Test"}</h4><p className="mb-2 text-xs text-slate-600">{questions.length} questions · {duration} min · {questions.reduce((n,q)=>n+Number(q.marks||0),0)} marks</p><ol className="divide-y divide-blue-100 border-y border-blue-200">{questions.map((q,i)=><li key={i} className="py-2"><p className="text-xs font-bold text-blue-900">Q{i+1} · {q.marks} marks</p><div className={"grid gap-2 "+(slots.length===2?"sm:grid-cols-2":"")}>{slots.map(l=><div key={l} dir={testContentDirection(subject)} className="text-sm"><p className="mb-1 whitespace-pre-wrap font-semibold">{q.question[l]||"—"}</p>{q.options[l].map((opt,j)=><p key={j} className="whitespace-pre-wrap py-0.5 text-slate-700">{String.fromCharCode(65+j)}. {opt||"—"}</p>)}</div>)}</div><p className="mt-1 text-[10px] font-semibold text-slate-500">{questionComplete(q,i)?"Complete":"Incomplete"} · <button type="button" className="text-blue-800 underline" onClick={()=>{setQuestionIndex(i);setStudioTab("editor");}}>Edit question</button></p></li>)}</ol></div></section>}
    <section hidden={studioTab!=="saved"} className="border-b border-blue-200 bg-white p-2"><div className="mb-2 flex flex-wrap items-center gap-2"><ClipboardList className="h-5 w-5 text-sky-800"/><h3 className="font-extrabold text-slate-900">Saved Tests</h3><input aria-label="Search saved tests" value={savedSearch} onChange={e=>setSavedSearch(e.target.value)} placeholder="Search test, class, subject…" className="ml-auto min-w-0 border border-blue-200 px-2 py-1 text-xs"/></div>
      {loading?<p className="text-sm text-slate-500">Loading tests…</p>:tests.length===0?<p className="rounded bg-slate-50 p-5 text-sm text-slate-500">अभी कोई Test उपलब्ध नहीं है। ऊपर से पहला Draft बनाएँ।</p>:<div className="divide-y divide-blue-100 border-y border-blue-200">{tests.filter(test=>[test.title?.hi,test.title?.en,test.class_level,test.subject,test.chapter,test.target_exam].join(" ").toLowerCase().includes(savedSearch.toLowerCase())).map(test=><div key={test.id} className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5"><div className="min-w-0"><p className="font-bold text-slate-900">{test.title?.hi || test.title?.en || test.id}</p><p className="mt-1 text-xs text-slate-500">{test.audience_type==='competitive'?examTargetLabel(test.target_exam||'Competitive'):'Class '+test.class_level} · {test.subject} · {test.chapter} · {test.questions?.length||0} questions</p><span className={'mt-2 inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold '+(test.is_published?'bg-emerald-50 text-emerald-700':'bg-amber-50 text-amber-700')}>{test.is_published?'Published':'Draft'}</span></div><button type="button" disabled={saving || documentImportBusy || aiAssistBusy} onClick={()=>void editDraft(test)} className="inline-flex items-center gap-2 rounded border border-sky-300 px-3 py-2 text-xs font-bold text-sky-800 disabled:opacity-50">{test.is_published?'Edit Published Test':'Edit Draft'}</button><button disabled={saving} onClick={()=>void togglePublish(test)} className="inline-flex items-center gap-2 rounded border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">{test.is_published?<><EyeOff className="h-4 w-4"/>Unpublish</>:<><Send className="h-4 w-4"/>Publish</>}</button>{test.is_published && <details className="w-full border-t border-blue-100 py-1"><summary className="cursor-pointer text-xs font-bold text-blue-900">Share / QR / Poster</summary><PublishedTestShare test={test}/></details>}</div>)}</div>}
    </section>
    <p className="text-xs leading-5 text-slate-500">सुरक्षा: सही उत्तर अलग private answer-key table में सेव होता है; Student catalogue में सही उत्तर नहीं भेजा जाता। Publish केवल Admin action है। Scanned PDF import में OCR review आवश्यक है।</p>
  </div>;
};
