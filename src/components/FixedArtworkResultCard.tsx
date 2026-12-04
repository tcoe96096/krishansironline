import React,{useEffect,useState} from 'react';
import QRCode from 'qrcode';
import type {StudentProfile} from '../context/AuthContext';
import type {TestAttempt} from '../services/testService';
import {publicHref} from '../data/publicInfo';

const artwork=import.meta.env.BASE_URL+'images/ksol-result-report-template.png';
type Props={studentId:string;profile:StudentProfile;email?:string;phone?:string;attempts:TestAttempt[];testTitle:(id:string)=>string};
const safe=(value:unknown)=>typeof value==='string'&&value.trim()?value.trim():'—';
const valid=(a:TestAttempt)=>a.status==='submitted'&&a.score!==null&&a.total_marks!==null&&Number.isFinite(a.score)&&Number.isFinite(a.total_marks)&&a.total_marks>0&&a.score>=0&&a.score<=a.total_marks;
const text=(value:unknown,x:number,y:number,width:number,size=24,center=false,weight=600)=>{
 const s=safe(String(value??''));
 return <text x={center?x+width/2:x} y={y} fill="#11134f" fontFamily="Arial, Noto Sans Devanagari, sans-serif" fontWeight={weight} fontSize={size} textAnchor={center?'middle':'start'} {...(s.length*size*.63>width?{textLength:width,lengthAdjust:'spacingAndGlyphs'}:{})}><title>{s}</title>{s}</text>;
};
/** Private account overview, not an official PDF or public verification endpoint. */
export function FixedArtworkResultCard({studentId,profile,email,phone,attempts,testTitle}:Props){
 const [ready,setReady]=useState(false);
 const [qr,setQr]=useState('');
 useEffect(()=>{
  let live=true;const img=new Image();
  img.onload=()=>{if(live&&img.naturalWidth===1086&&img.naturalHeight===1448)setReady(true);};
  img.onerror=()=>{if(live)setReady(false);};img.src=artwork;
  void QRCode.toDataURL(new URL(publicHref('results'),window.location.origin).href,{errorCorrectionLevel:'M',margin:4,width:240}).then(value=>{if(live)setQr(value);}).catch(()=>{});
  return()=>{live=false;};
 },[]);
 if(!ready||profile.user_id!==studentId)return null;
 const rows=attempts.filter(a=>a.student_id===studentId&&valid(a));
 if(!rows.length)return null;
 const score=rows.reduce((n,a)=>n+Number(a.score),0),max=rows.reduce((n,a)=>n+Number(a.total_marks),0);
 const alias=/^student\.(\d+)@login\.krishansir\.online$/i.exec(email??'');
 const contactEmail=alias?'—':safe(email);
 const contactPhone=safe(phone||alias?.[1]);
 const course=profile.learner_type==='competitive'?profile.target_exam:profile.class_level?'Class '+profile.class_level:profile.course;
 const school=profile.learner_type&&profile.learner_type!=='school'?'—':safe(profile.school_name);
 const pages=Array.from({length:Math.ceil(rows.length/3)},(_,i)=>rows.slice(i*3,i*3+3));
 return <section className="mb-5 space-y-4" aria-label="Private result report card">
 <p className="text-xs text-slate-600">Personal results overview • Official released PDFs remain available separately.</p>
 {pages.map((page,p)=><figure key={page[0].id} className="mx-auto max-w-3xl">
 <svg viewBox="0 0 1056 1408" width="100%" role="img" aria-label={'Private results report, page '+(p+1)+' of '+pages.length} xmlns="http://www.w3.org/2000/svg">
 <image href={artwork} width="1056" height="1408" preserveAspectRatio="none"/>
 {text('STUDENT RECORD',840,254,175,19,true,800)}
 {text(profile.student_name,112,328,250,29)}
 {text(course,480,328,225,25)}{text(profile.roll_no,820,328,195,25)}
 {text(contactPhone,106,393,149,23)}{text(contactEmail,348,393,245,22)}
 {text(profile.state,675,393,130,24)}{text(profile.district,889,393,125,24)}
 {text(school,112,455,890,25)}
 {page.map((a,i)=><g key={a.id}>{text(p*3+i+1,35,608+i*37,85,24,true)}{text(testTitle(a.test_id),140,608+i*37,315,23)}
 {text(a.total_marks,466,608+i*37,160,24,true)}{text(a.score,635,608+i*37,190,25,true)}
 {text((100*Number(a.score)/Number(a.total_marks)).toFixed(1)+'%',835,608+i*37,190,24,true)}</g>)}
 {text(rows.length,163,792,175,49)}{text(score+' / '+max,493,792,180,45)}{text((100*score/max).toFixed(1)+'%',826,792,190,45)}
 {text('Keep learning and practising.',243,1151,770,23)}
 {qr&&<image href={qr} x="296" y="1188" width="108" height="108"/>}
 {text('Scan to open',446,1222,123,17)}{text('private results',446,1245,123,17)}{text('Login required',446,1266,123,15)}
 {text('Roll / Reference',610,1235,154,17,true)}{text(profile.roll_no||'—',610,1263,154,18,true)}
 </svg><figcaption className="text-center text-xs text-slate-600">Page {p+1} / {pages.length} • Totals cover all listed submitted attempts.</figcaption></figure>)}
 </section>;
}
