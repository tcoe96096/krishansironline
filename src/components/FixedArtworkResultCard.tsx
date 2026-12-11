import {ResultWatermarkLayer} from './ResultWatermarkLayer';
import React,{useEffect,useRef,useState} from 'react';
import QRCode from 'qrcode';
import {getResultLogo,getResultBrandAsset,defaultResultLogo} from '../services/resultCardLogo';
import type {StudentProfile} from '../context/AuthContext';
import type {TestAttempt} from '../services/testService';
import {publicHref} from '../data/publicInfo';

const artwork=import.meta.env.BASE_URL+'images/ksol-result-report-template-final.png';
type Props={studentId:string;profile:StudentProfile;email?:string;phone?:string;attempts:TestAttempt[];testTitle:(id:string)=>string;resultCategory?:string};
const safe=(value:unknown)=>typeof value==='string'&&value.trim()?value.trim():'—';
const valid=(a:TestAttempt)=>a.status==='submitted'&&a.score!==null&&a.total_marks!==null&&Number.isFinite(a.score)&&Number.isFinite(a.total_marks)&&a.total_marks>0&&a.score>=0&&a.score<=a.total_marks;
const text=(value:unknown,x:number,y:number,width:number,size=24,center=false,weight=600)=>{
 const s=safe(String(value??''));
 return <text x={center?x+width/2:x} y={y} fill="#11134f" fontFamily="Arial, Noto Sans Devanagari, sans-serif" fontWeight={weight} fontSize={size} textAnchor={center?'middle':'start'} {...(s.length*size*.63>width?{textLength:width,lengthAdjust:'spacingAndGlyphs'}:{})}><title>{s}</title>{s}</text>;
};
// Code 128 set C: decimal digit pairs, weighted modulo-103 checksum, stop and quiet zones.
// Reference uses the first 64 bits of the newest attempt ID on the page; it is not a public verification credential.
const code128Patterns='BaBbBb BbBaBb BbBbBa AbAbBc AbAcBb AcAbBb AbBbAc AbBcAb AcBbAb BbAbAc BbAcAb BcAbAb AaBbCb AbBaCb AbBbCa AaCbBb AbCaBb AbCbBa BbCbAa BbAaCb BbAbCa BaCbAb BbCaAb CaBaCa CaAbBb CbAaBb CbAbBa CaBbAb CbBaAb CbBbAa BaBaBc BaBcBa BcBaBa AaAcBc AcAaBc AcAcBa AaBcAc AcBaAc AcBcAa BaAcAc BcAaAc BcAcAa AaBaCc AaBcCa AcBaCa AaCaBc AaCcBa AcCaBa CaCaBa BaAcCa BcAaCa BaCaAc BaCcAa BaCaCa CaAaBc CaAcBa CcAaBa CaBaAc CaBcAa CcBaAa CaDaAa BbAdAa DcAaAa AaAbBd AaAdBb AbAaBd AbAdBa AdAaBb AdAbBa AaBbAd AaBdAb AbBaAd AbBdAa AdBaAb AdBbAa BdAbAa BbAaAd DaCaAa BdAaAb AcDaAa AaAbDb AbAaDb AbAbDa AaDbAb AbDaAb AbDbAa DaAbAb DbAaAb DbAbAa BaBaDa BaDaBa DaBaBa AaAaDc AaAcDa AcAaDa AaDaAc AaDcAa DaAaAc DaAcAa AaCaDa AaDaCa CaAaDa DaAaCa BaAdAb BaAbAd BaAbCb BcCaAaB'.split(' ');
function reportReference(id:string):string {
 const hex=id.replace(/-/g,'').slice(0,16);
 if(!/^[0-9a-f]{16}$/i.test(hex))return '';
 return parseInt(hex.slice(0,8),16).toString().padStart(10,'0')+parseInt(hex.slice(8),16).toString().padStart(10,'0');
}
function Barcode({reference}:{reference:string}){
 if(!/^\d{20}$/.test(reference))return null;
 const pairs=reference.match(/\d{2}/g)!.map(Number);
 const check=(105+pairs.reduce((sum,pair,i)=>sum+pair*(i+1),0))%103;
 const symbols=[105,...pairs,check,106];
 const widths=symbols.flatMap(symbol=>Array.from(code128Patterns[symbol],c=>c.toUpperCase().charCodeAt(0)-64));
 const modules=widths.reduce((a,b)=>a+b,0)+20;
 let x=10;
 return <g><title>Code 128 report reference {reference}</title><rect x={601} y={1275} width={168} height={45} fill="white"/>
 <svg x={601} y={1275} width={168} height={45} viewBox={'0 0 '+modules+' 45'} preserveAspectRatio="none" shapeRendering="crispEdges">
 {widths.map((w,i)=>{const at=x;x+=w;return i%2===0?<rect key={i} x={at} y={0} width={w} height={45} fill="#000"/>:null;})}</svg>
 {text(reference,604,1334,162,12,true,700)}</g>;
}

/** Private account overview, not an official PDF or public verification endpoint. */
export function FixedArtworkResultCard({studentId,profile,email,phone,attempts,testTitle,resultCategory}:Props){
 const reportRef=useRef<HTMLElement>(null);
 const [printBusy,setPrintBusy]=useState(false);
 const [printStatus,setPrintStatus]=useState('');
 const printReport=async()=>{
  if(printBusy||!reportRef.current||profile.user_id!==studentId)return;
  setPrintBusy(true);setPrintStatus('');
  let frame:HTMLIFrameElement|null=null;
  try{
   const source=reportRef.current;
   const [mainAsset,rightAsset,mentorAsset,academicAsset]=await Promise.all([getResultLogo(),getResultBrandAsset('right_logo'),getResultBrandAsset('signature'),getResultBrandAsset('academic_signature')]);
   const publishedLogo=mainAsset??defaultResultLogo;
   const logoImage=new Image();logoImage.src=publishedLogo;await logoImage.decode();
   const response=await fetch(artwork,{credentials:'same-origin'});
   if(!response.ok)throw new Error('Artwork unavailable');
   const blob=await response.blob();
   const embedded=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(blob);});
   if(!source.isConnected||reportRef.current!==source)return;
   const cards=Array.from(source.querySelectorAll('figure > svg')).map(svg=>{
    const copy=svg.cloneNode(true) as SVGElement;
    copy.querySelector('image')?.setAttribute('href',embedded);
    const mainLogo=copy.querySelector('[data-result-main-logo]');
    if(!mainLogo)throw new Error('Main logo unavailable');
    mainLogo.setAttribute('href',publishedLogo);
    copy.querySelector('[data-result-right-logo]')?.setAttribute('href',rightAsset??publishedLogo);
    for(const [slot,asset] of [['signature',mentorAsset],['academic_signature',academicAsset]] as const){
     const node=copy.querySelector('[data-result-signature="'+slot+'"]');
     if(node){if(asset){node.setAttribute('href',asset);node.setAttribute('visibility','visible');}else{node.removeAttribute('href');node.setAttribute('visibility','hidden');}}
    }
    return copy;
   });
   if(!cards.length)throw new Error('No report pages');
   frame=document.createElement('iframe');
   frame.title='Private KSOL report print';
   frame.style.cssText='position:fixed;width:1px;height:1px;left:-10000px;top:0;border:0';
   document.body.appendChild(frame);
   const doc=frame.contentDocument,win=frame.contentWindow;
   if(!doc||!win)throw new Error('Print unavailable');
   doc.title='KSOL Personal Result Report';
   const style=doc.createElement('style');
   style.textContent='@page{size:A4 portrait;margin:6mm}body{margin:0;font-family:Arial,sans-serif}section{break-after:page;page-break-after:always;text-align:center}section:last-child{break-after:auto;page-break-after:auto}svg{width:100%;height:auto;max-height:274mm;display:block}p{font-size:9pt;margin:2mm 0;color:#444}';
   doc.head.appendChild(style);
   for(const card of cards){const page=doc.createElement('section');page.appendChild(doc.importNode(card,true));const note=doc.createElement('p');note.textContent='Personal results overview — not an official issued PDF.';page.appendChild(note);doc.body.appendChild(page);}
   const cleanup=()=>frame?.remove();
   win.addEventListener('afterprint',cleanup,{once:true});
   win.focus();win.print();
   setPrintStatus('Choose Save as PDF in the print dialog.');
  }catch{frame?.remove();setPrintStatus('Could not open print. Please retry.');}
  finally{setPrintBusy(false);}
 };
 const [ready,setReady]=useState(false);
 const [qr,setQr]=useState('');
 const [logo,setLogo]=useState<string>(defaultResultLogo);
 const [logoLoaded,setLogoLoaded]=useState(false);
 const [rightLogo,setRightLogo]=useState<string|null>(null);
 const [signature,setSignature]=useState<string|null>(null);
 const [academicSignature,setAcademicSignature]=useState<string|null>(null);
 const [watermark,setWatermark]=useState<string|null>(null);
 useEffect(()=>{
  let live=true;const img=new Image();
  img.onload=()=>{if(live&&img.naturalWidth===1086&&img.naturalHeight===1514)setReady(true);};
  img.onerror=()=>{if(live)setReady(false);};img.src=artwork;
  void QRCode.toDataURL(new URL(publicHref('results'),window.location.origin).href,{errorCorrectionLevel:'M',margin:4,width:240}).then(value=>{if(live)setQr(value);}).catch(()=>{});
  let refreshing=false;
  const refreshBranding=async()=>{
   if(!live||refreshing||document.visibilityState==='hidden')return;
   refreshing=true;
   try{
    const results=await Promise.allSettled([getResultLogo(),getResultBrandAsset('right_logo'),getResultBrandAsset('signature'),getResultBrandAsset('watermark'),getResultBrandAsset('academic_signature')]);
    if(!live)return;
    if(results[0].status==='fulfilled'){setLogo(results[0].value??defaultResultLogo);setLogoLoaded(true);}
    if(results[1].status==='fulfilled')setRightLogo(results[1].value);
    if(results[2].status==='fulfilled')setSignature(results[2].value);
    if(results[3].status==='fulfilled')setWatermark(results[3].value);
    if(results[4].status==='fulfilled')setAcademicSignature(results[4].value);
   }finally{refreshing=false;}
  };
  void refreshBranding();
  const refresh=()=>{void refreshBranding();};
  window.addEventListener('focus',refresh);
  window.addEventListener('pageshow',refresh);
  document.addEventListener('visibilitychange',refresh);
  const refreshTimer=window.setInterval(refresh,15000);
  return()=>{live=false;window.clearInterval(refreshTimer);window.removeEventListener('focus',refresh);window.removeEventListener('pageshow',refresh);document.removeEventListener('visibilitychange',refresh);};
 },[studentId]);
 if(!ready||profile.user_id!==studentId)return null;
 const rows=attempts.filter(a=>a.student_id===studentId&&valid(a)).sort((a,b)=>(Date.parse(b.submitted_at||b.started_at)||0)-(Date.parse(a.submitted_at||a.started_at)||0)||a.id.localeCompare(b.id)).slice(0,5);
 if(!rows.length)return null;
 const score=rows.reduce((n,a)=>n+Number(a.score),0),max=rows.reduce((n,a)=>n+Number(a.total_marks),0);
 const alias=/^student\.(\d+)@login\.krishansir\.online$/i.exec(email??'');
 const contactEmail=alias?'—':safe(email);
 const contactPhone=safe(phone||alias?.[1]);
 const course=resultCategory||(profile.learner_type==='competitive'?profile.target_exam:profile.class_level?'Class '+profile.class_level:profile.course);
 const school=profile.learner_type&&profile.learner_type!=='school'?'—':safe(profile.school_name);
 const pages=Array.from({length:Math.ceil(rows.length/5)},(_,i)=>rows.slice(i*5,i*5+5));
 return <section ref={reportRef} className="mb-5 space-y-4" aria-label="Private result report card">
 <p className="text-xs text-slate-600">Personal results overview • Official released PDFs remain available separately.</p><button type="button" disabled={printBusy||!logoLoaded||!logo} onClick={()=>void printReport()} className="rounded-lg bg-sky-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{printBusy?"Preparing…":"Print / Save report as PDF"}</button>{!logoLoaded&&<p role="status" className="text-xs text-slate-600">Checking latest published logo…</p>}{logoLoaded&&!logo&&<p role="status" className="text-xs text-slate-600">Main report logo not published.</p>}{printStatus&&<p role="status" className="text-xs text-slate-600">{printStatus}</p>}
 {pages.map((page,p)=><figure key={page[0].id} className="mx-auto max-w-3xl">
 <svg viewBox="0 0 1056 1472" width="100%" role="img" aria-label={'Private results report, page '+(p+1)+' of '+pages.length} xmlns="http://www.w3.org/2000/svg">
 <image href={artwork} width="1056" height="1472" preserveAspectRatio="none"/>
 <ResultWatermarkLayer watermark={watermark}/>
 <g><defs><clipPath id={'report-logo-'+page[0].id}><circle cx="136" cy="108" r="99"/></clipPath></defs><circle cx="136" cy="108" r="101" fill="#fff" stroke="#eab308" strokeWidth="3"/>{logo?<image data-result-main-logo="true" href={logo} x="37" y="9" width="198" height="198" preserveAspectRatio="xMidYMid meet" clipPath={'url(#report-logo-'+page[0].id+')'}/>:<text x="136" y="115" textAnchor="middle" fontSize="24" fill="#123e65">KSOL</text>}</g>
 {<g><circle cx="970" cy="174" r="40" fill="white" stroke="#eab308" strokeWidth="2"/><defs><clipPath id={'right-logo-'+page[0].id}><circle cx="970" cy="174" r="38"/></clipPath></defs><image data-result-right-logo="true" href={rightLogo??logo} x="932" y="136" width="76" height="76" preserveAspectRatio="xMidYMid meet" clipPath={'url(#right-logo-'+page[0].id+')'}/></g>}
 {([[50,academicSignature,'academic_signature'],[819,signature,'signature']] as const).map(([x,value,slot])=><g key={String(slot)}><rect x={Number(x)} y="1239" width="194" height="75" fill="white"/><image data-result-signature={String(slot)} href={value??undefined} visibility={value?'visible':'hidden'} x={Number(x)} y="1239" width="194" height="70" preserveAspectRatio="xMidYMid meet"/><line x1={Number(x)} x2={Number(x)+194} y1="1312" y2="1312" stroke="#526078"/></g>)}
 {text('STUDENT RECORD',840,254,175,19,true,800)}
 {text(profile.student_name,112,328,250,29)}
 {text(course,480,328,225,25)}{text(profile.roll_no,820,328,195,25)}
 {text(contactPhone,106,393,149,23)}{text(contactEmail,348,393,245,22)}
 {text(profile.state,675,393,130,24)}{text(profile.district,889,393,125,24)}
 {text(school,112,455,890,25)}
 {page.map((a,i)=><g key={a.id}>{text(p*5+i+1,35,602+i*30,85,20,true)}{text(testTitle(a.test_id),140,602+i*30,315,20)}
 {text(a.total_marks,466,602+i*30,160,20,true)}{text(a.score,635,602+i*30,190,20,true)}
 {text((100*Number(a.score)/Number(a.total_marks)).toFixed(1)+'%',835,602+i*30,190,20,true)}</g>)}
 {text(rows.length,163,828,175,49)}{text(score+' / '+max,493,828,180,45)}{text((100*score/max).toFixed(1)+'%',826,828,190,45)}
 {text('Keep learning and practising.',243,1215,770,23)}
 {qr&&<image href={qr} x="296" y="1252" width="108" height="108"/>}
 {qr&&<g>{text('Scan to open',446,1286,123,17)}{text('private results',446,1309,123,17)}{text('Login required',446,1330,123,15)}</g>}
 <Barcode reference={reportReference(page[0].id)}/>
 </svg><figcaption className="text-center text-xs text-slate-600">Page {p+1} / {pages.length} • Latest five submitted examinations • Totals cover only the examinations shown.</figcaption></figure>)}
 </section>;
}
