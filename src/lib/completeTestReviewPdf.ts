import {getPublishedWebsiteConfig,resolveSiteLogo} from '../services/siteConfigService';
import {resolvePublicContact} from '../data/publicContact';
import {testRequiredSlots,testContentDirection} from './testSubjectLanguage';

type Lang='en'|'hi';
type Pair={en?:string;hi?:string};
type Options={en?:string[];hi?:string[]};
export type ReviewQuestion={question:Pair;options:Options;explanation:Pair|null;selected:number|null;correct:number;marks?:number};
export type CompleteTestReview={attempt_id:string;student_id:string;student_name:string;title:Pair;subject:string;class_level:string;target_exam:string|null;attempt_number:number;submitted_at:string;score:number;total_marks:number;questions:ReviewQuestion[]};
const text=(v:unknown)=>typeof v==='string'?v.trim():'';
export function validateCompleteReview(v:any,attemptId:string,ownerId:string):CompleteTestReview{
 if(!v||v.attempt_id!==attemptId||v.student_id!==ownerId||!Array.isArray(v.questions)||!v.questions.length||v.questions.length>1000||typeof v.student_name!=='string'||!Number.isFinite(Number(v.score))||!Number.isFinite(Number(v.total_marks))||!Number.isFinite(Date.parse(v.submitted_at)))throw Error('Review data could not be verified.');
 const slots=testRequiredSlots(v.subject);
 for(const q of v.questions){
  if(!q||!q.question||!q.options||!Number.isInteger(q.correct)||q.correct<0||(q.selected!=null&&(!Number.isInteger(q.selected)||q.selected<0)))throw Error('Question review is incomplete.');
  for(const slot of slots){
   const options=q.options[slot];
   if(!text(q.question[slot])||!Array.isArray(options)||!options.length||!options.every((o:unknown)=>typeof o==='string')||q.correct>=options.length||(q.selected!=null&&q.selected>=options.length))throw Error('Original question content is incomplete.');
  }
 }
 return v as CompleteTestReview;
}
const W=1240,H=1754,LEFT=72,RIGHT=W-72,TOP=230,BOTTOM=H-166;
const encoder=new TextEncoder();
const enc=(s:string)=>encoder.encode(s);
function makePdf(pages:Uint8Array[]):Blob{
 const parts:Uint8Array[]=[];let length=0;const offsets:number[]=[0];
 const append=(b:Uint8Array|string)=>{const data=typeof b==='string'?enc(b):b;parts.push(data);length+=data.byteLength;};
 const obj=(id:number,head:string,body?:Uint8Array)=>{offsets[id]=length;append(id+' 0 obj\n'+head);if(body){append('\nstream\n');append(body);append('\nendstream');}append('\nendobj\n');};
 append('%PDF-1.4\n');
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 pages.forEach((image,i)=>{
  const p=3+i*3,c=p+1,img=p+2;
  obj(p,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 '+img+' 0 R >> >> /Contents '+c+' 0 R >>');
  const stream=enc('q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ');
  obj(c,'<< /Length '+stream.length+' >>',stream);
  obj(img,'<< /Type /XObject /Subtype /Image /Width '+W+' /Height '+H+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+image.length+' >>',image);
 });
 const xref=length;append('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');for(let i=1;i<offsets.length;i++)append(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 append('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(parts.map(p=>p.slice().buffer as ArrayBuffer),{type:'application/pdf'});
}
function image(src:string):Promise<HTMLImageElement>{return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Official logo could not be loaded.'));img.src=src;});}
const jpeg=(canvas:HTMLCanvasElement)=>new Promise<Uint8Array>((resolve,reject)=>canvas.toBlob(blob=>{if(!blob)reject(Error('PDF page could not be rendered.'));else void blob.arrayBuffer().then(b=>resolve(new Uint8Array(b)),reject);},'image/jpeg',0.92));
export async function generateCompleteTestPdf(review:CompleteTestReview,language:Lang,onProgress?:(done:number,total:number)=>void,stillActive:()=>boolean=()=>true):Promise<Blob>{
 const ensureActive=()=>{if(!stillActive())throw Error('PDF generation cancelled.');};
 ensureActive();
 const config=await getPublishedWebsiteConfig();
 const logo=await image(resolveSiteLogo(config));
 const contact=resolvePublicContact(config?.header);
 await document.fonts?.ready;
 ensureActive();
 const en=language==='en',slots=testRequiredSlots(review.subject),rtl=testContentDirection(review.subject)==='rtl';
 const tr=(a:string,b:string)=>en?a:b;
 const title=slots.map(slot=>text(review.title?.[slot])).filter(Boolean).filter((v,i,all)=>all.indexOf(v)===i).join(' / ')||review.subject;
 const answered=review.questions.filter(q=>q.selected!=null).length,correct=review.questions.filter(q=>q.selected===q.correct).length;
 const pages:Uint8Array[]=[];
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('PDF renderer unavailable.');
 let y=TOP,page=0,currentQuestion=0;
 const font=(size:number,bold=false)=>{ctx.font=(bold?'700 ':'400 ')+size+'px "Noto Sans Devanagari","Noto Sans",Arial,sans-serif';};
 function drawLogo(x:number,y:number,w:number,h:number){const ratio=Math.min(w/logo.naturalWidth,h/logo.naturalHeight),dw=logo.naturalWidth*ratio,dh=logo.naturalHeight*ratio;ctx!.drawImage(logo,x+(w-dw)/2,y+(h-dh)/2,dw,dh);}
 function fit(value:string,max:number,size:number,bold=false){font(size,bold);while(size>14&&ctx!.measureText(value).width>max)font(--size,bold);ctx!.fillText(value,LEFT,fitBaseline,max);}
 let fitBaseline=0;
 function start(){
  page++;ctx!.fillStyle='#fff';ctx!.fillRect(0,0,W,H);
  ctx!.save();ctx!.globalAlpha=.075;drawLogo(335,580,570,570);ctx!.restore();
  const gradient=ctx!.createLinearGradient(0,0,W,0);gradient.addColorStop(0,'#172554');gradient.addColorStop(.55,'#4338ca');gradient.addColorStop(1,'#0e7490');
  ctx!.fillStyle=gradient;ctx!.fillRect(0,0,W,144);ctx!.fillStyle='#fff';ctx!.fillRect(LEFT,24,94,94);drawLogo(LEFT+5,29,84,84);
  ctx!.direction='ltr';ctx!.textAlign='left';ctx!.fillStyle='#fff';font(31,true);ctx!.fillText('KRISHAN SIR ONLINE LEARNING',LEFT+116,58);
  font(24,true);ctx!.fillText(tr('COMPLETE TEST REVIEW','सम्पूर्ण टेस्ट उत्तर एवं समाधान'),LEFT+116,92);
  ctx!.fillStyle='#c2410c';ctx!.fillRect(0,144,W,7);
  ctx!.fillStyle='#172554';font(22,true);fitBaseline=181;fit(review.student_name+'  |  '+(review.target_exam||review.class_level)+'  |  '+review.subject,RIGHT-LEFT,22,true);
  fitBaseline=211;fit(title,RIGHT-LEFT,20);
  ctx!.fillStyle='#172554';ctx!.fillRect(0,H-140,W,140);ctx!.fillStyle='#fbbf24';font(23,true);ctx!.fillText('KRISHANSIR.ONLINE  •  FREE ONLINE EDUCATION',LEFT,H-106);
  ctx!.fillStyle='#fff';font(20);ctx!.fillText(tr('Online tests • Study material • Current affairs','ऑनलाइन टेस्ट • अध्ययन सामग्री • करेंट अफेयर्स'),LEFT,H-76);
  fitBaseline=H-48;fit(en?contact.contactAddressEn:contact.contactAddressHi,RIGHT-LEFT,20);fitBaseline=H-20;fit(contact.contactEmail,RIGHT-LEFT-110,19);ctx!.textAlign='right';ctx!.fillText(String(page),RIGHT,H-20);ctx!.textAlign='left';
  y=TOP;
 }
 async function next(continuation=false){ensureActive();pages.push(await jpeg(canvas));ensureActive();start();if(continuation&&currentQuestion){font(20,true);ctx!.fillStyle='#4338ca';ctx!.fillText('Q'+currentQuestion+' · '+tr('continued','जारी'),LEFT,y+20);y+=34;}}
 const wrap=(value:string,max:number,size:number,bold:boolean)=>{
  font(size,bold);const out:string[]=[];
  for(const paragraph of value.split(/\r?\n/)){
   // Keep intentional spacing in short headings and summary lines; wrap only when necessary.
   if(ctx!.measureText(paragraph).width<=max){out.push(paragraph);continue;}
   let line='';for(const word of paragraph.split(/\s+/).filter(Boolean)){
    const candidate=line?line+' '+word:word;
    if(ctx!.measureText(candidate).width<=max){line=candidate;continue;}
    if(line){out.push(line);line='';}
    if(ctx!.measureText(word).width<=max){line=word;continue;}
    let part='';for(const ch of Array.from(word)){if(part&&ctx!.measureText(part+ch).width>max){out.push(part);part=ch;}else part+=ch;}line=part;
   }
   out.push(line);
  }return out;
 };
 async function block(value:string,color='#172033',size=25,bold=false,indent=0,dir:'ltr'|'rtl'='ltr'){
  const lines=wrap(value,RIGHT-LEFT-indent,size,bold),step=Math.ceil(size*1.45);
  for(const line of lines){if(y+step>BOTTOM)await next(true);font(size,bold);ctx!.fillStyle=color;ctx!.direction=dir;ctx!.textAlign=dir==='rtl'?'right':'left';ctx!.fillText(line,dir==='rtl'?RIGHT-indent:LEFT+indent,y+size);y+=step;}
  ctx!.direction='ltr';ctx!.textAlign='left';
 }
 try{
 start();
 await block(title,'#172554',29,true);
 await block(tr('Student: ','विद्यार्थी: ')+review.student_name+'  |  '+tr('Attempt: ','प्रयास: ')+review.attempt_number,'#334155',23);
 await block(tr('Submitted: ','जमा करने का समय: ')+new Date(review.submitted_at).toLocaleString(en?'en-IN':'hi-IN',{timeZone:'Asia/Kolkata'}),'#334155',22);
 await block(tr('Score: ','प्राप्तांक: ')+review.score+'/'+review.total_marks+'   |   '+tr('Questions: ','प्रश्न: ')+review.questions.length,'#172554',25,true);
 await block(tr('Answered: ','उत्तर दिए: ')+answered+'  |  '+tr('Correct: ','सही: ')+correct+'  |  '+tr('Incorrect: ','गलत: ')+(answered-correct)+'  |  '+tr('Skipped: ','छोड़े: ')+(review.questions.length-answered),'#0e7490',23,true);
 y+=18;
 for(let i=0;i<review.questions.length;i++){
  ensureActive();const q=review.questions[i];currentQuestion=i+1;
  // Mixed-language exams may store a language-only question in both slots.
  // Keep distinct translations, but never render identical text twice.
  const distinct=(values:string[])=>[...new Set(values.filter(Boolean))];
  const questionLines=distinct(slots.map(slot=>text(q.question[slot])));
  const optionLabels=(index:number)=>distinct(slots.map(slot=>text(q.options[slot]?.[index]))).join(' / ');
  const optionText=(index:number)=>String.fromCharCode(65+index)+'. '+optionLabels(index);
  const explanationLines:string[]=[];
  const seenExplanations=new Set<string>();
  for(const slot of slots){
   const e=text(q.explanation?.[slot]);
   if(seenExplanations.has(e))continue;
   seenExplanations.add(e);
   const label=e&&slots.length>1&&slots.every(other=>text(q.explanation?.[other])===e)?tr('Explanation: ','व्याख्या: '):slot==='en'?'Explanation: ':'व्याख्या: ';
   explanationLines.push(label+(e||tr('Not provided in the original test.','मूल टेस्ट में उपलब्ध नहीं है।')));
  }
  const estimates:[string,number,boolean,number][]=[];
  const addEstimate=(value:string,size:number,bold=false,indent=0)=>estimates.push([value,size,bold,indent]);
  addEstimate('Q'+currentQuestion+' · '+tr('INCORRECT','अनुत्तरित'),23,true);
  for(const line of questionLines)addEstimate(line,25,true);
  for(let j=0;j<q.options[slots[0]]!.length;j++)addEstimate(optionText(j),23,j===q.correct||j===q.selected,18);
  const answerEstimate=(index:number|null)=>index==null?tr('Not attempted','उत्तर नहीं दिया'):optionText(index);
  addEstimate(tr('Your answer: ','आपका उत्तर: ')+answerEstimate(q.selected),23,true);
  addEstimate(tr('Correct answer: ','सही उत्तर: ')+answerEstimate(q.correct),23,true);
  for(const line of explanationLines)addEstimate(line,23);
  const estimated=28+estimates.reduce((sum,[v,size,bold,indent])=>sum+wrap(v,RIGHT-LEFT-indent,size,bold).length*Math.ceil(size*1.45),0);
  if(y+145>BOTTOM||(estimated<=BOTTOM-TOP&&y+estimated>BOTTOM))await next();
  ctx!.strokeStyle='#cbd5e1';ctx!.lineWidth=2;ctx!.beginPath();ctx!.moveTo(LEFT,y);ctx!.lineTo(RIGHT,y);ctx!.stroke();y+=10;
  const status=q.selected==null?tr('UNANSWERED','अनुत्तरित'):q.selected===q.correct?tr('CORRECT','सही'):tr('INCORRECT','गलत');
  const tone=q.selected==null?'#475569':q.selected===q.correct?'#047857':'#b91c1c';
  await block('Q'+(i+1)+'  ·  '+status,tone,23,true);
  for(const line of questionLines)await block(line,'#172033',25,true,0,rtl?'rtl':'ltr');
  const optionCount=q.options[slots[0]]!.length;
  for(let j=0;j<optionCount;j++){
   await block(optionText(j),j===q.correct?'#047857':j===q.selected?'#b91c1c':'#334155',23,j===q.correct||j===q.selected,18,rtl?'rtl':'ltr');
  }
  await block(tr('Your answer: ','आपका उत्तर: ')+(q.selected==null?tr('Not attempted','उत्तर नहीं दिया'):optionText(q.selected)),tone,23,true,0,rtl?'rtl':'ltr');
  await block(tr('Correct answer: ','सही उत्तर: ')+optionText(q.correct),'#047857',23,true,0,rtl?'rtl':'ltr');
  for(const line of explanationLines)await block(line,'#334155',23,false,0,rtl?'rtl':'ltr');
  y+=18;onProgress?.(i+1,review.questions.length);
 }
 ensureActive();pages.push(await jpeg(canvas));ensureActive();return makePdf(pages);
 }finally{canvas.width=1;canvas.height=1;}
}
