import React,{useEffect,useState} from 'react';
import {GraduationCap,ClipboardCheck,LogIn,LayoutDashboard,LogOut,ShieldCheck,ArrowRight,UserRound,BookOpen,FileCheck,ContactRound,Bell,Layers,LifeBuoy,CheckCircle2,ArrowLeft} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {useLanguage} from '../context/LanguageContext';
import {requireSupabase} from '../lib/supabase';
import {teacherBetaEnabled,teacherPhotoUiEnabled} from '../lib/teacherBetaFlags';
import {TeacherPrivatePhotoV2} from './TeacherPrivatePhotoV2';
import {TeacherFacultyERP} from './TeacherFacultyERP';
import {TeacherManagementV2} from './TeacherManagementV2';
import {TeacherIdVerification} from './TeacherIdVerification';
type TeacherArea='teacher'|'teacherRegistration'|'teacherLogin'|'teacherDashboard';
const teacherCallback=(target:TeacherArea)=>{
 const base=import.meta.env.BASE_URL||'/';
 if(!base.startsWith('/')||base.startsWith('//')||/[?#\\\\%\x00-\x1f\x7f]/.test(base)||base.split('/').some(s=>s==='..'||s==='.'))throw new Error('Invalid website base path.');
 const cleanBase=base.endsWith('/')?base:base+'/';
 const route=target==='teacherRegistration'?'teacher-registration/':'teacher-dashboard/';
 return new URL(cleanBase+route,window.location.origin).toString();
};


const verifyPattern=/^KSOL-T-[A-F0-9]{12}$/;
const verifyKey='ksol.faculty.verify.return';
const button='inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-300 disabled:opacity-50';

function FacultyFacilities({en}:{en:boolean}){
 const tr=(a:string,b:string)=>en?a:b;
 const [artReady,setArtReady]=useState(false),[artFailed,setArtFailed]=useState(false);
 const facilities=[
 {Icon:BookOpen,title:tr('Digital study materials','डिजिटल अध्ययन सामग्री'),description:tr('Create notes and learning resources','नोट्स एवं शैक्षणिक संसाधन तैयार करें')},
 {Icon:ClipboardCheck,title:tr('Online assessment','ऑनलाइन मूल्यांकन'),description:tr('Create and submit test drafts','टेस्ट ड्राफ्ट बनाएं और भेजें')},
 {Icon:Layers,title:tr('Academic assignments','शैक्षणिक कार्य'),description:tr('Class, subject & exam permissions','कक्षा, विषय एवं परीक्षा अधिकार')},
 {Icon:ContactRound,title:tr('Digital faculty ID','डिजिटल शिक्षक पहचान'),description:tr('Standard ID with secure verification','मानक ID एवं सुरक्षित सत्यापन')},
 {Icon:FileCheck,title:tr('Review workflow','समीक्षा व्यवस्था'),description:tr('Track submitted academic work','भेजे गए कार्य की स्थिति देखें')},
 {Icon:UserRound,title:tr('Faculty profile','शिक्षक प्रोफाइल'),description:tr('Qualifications and approved record','योग्यता एवं स्वीकृत रिकॉर्ड')}
 ];
 return <section className="min-w-0" aria-label="Faculty facilities showcase">
 {!artFailed&&<figure className={artReady?"relative overflow-hidden rounded-2xl border border-white/10 shadow-[0_22px_65px_rgba(14,4,29,.38)]":"hidden"}><img src={import.meta.env.BASE_URL+"faculty-gateway-ad.webp"} alt={tr("KSOL faculty promotional illustration: digital study materials, online assessment, academic assignments, faculty registration, employee ID and notifications.","KSOL शिक्षक सुविधाओं का चित्र: अध्ययन सामग्री, ऑनलाइन मूल्यांकन, शैक्षणिक कार्य, पंजीकरण, कर्मचारी ID और सूचनाएँ।")} width={1083} height={750} className="block h-auto w-full" decoding="async" onLoad={()=>setArtReady(true)} onError={()=>setArtFailed(true)}/><figcaption className="bg-[#26113f]/95 px-3 py-2 text-center text-[10px] text-violet-100 sm:text-xs">{tr("Illustrative AI-generated faculty and sample ID · Facilities subject to approval and assigned permissions.","AI निर्मित सांकेतिक शिक्षक एवं नमूना ID · सुविधाएँ स्वीकृति और आवंटित अधिकारों के अनुसार।")}</figcaption></figure>}
 {!artReady&&<>
 <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-orange-200">{tr('Faculty Gateway','शिक्षक प्रवेश द्वार')}</p>
 <h2 className="mt-2 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl xl:text-5xl">{tr('A Smarter Academic','आधुनिक शैक्षणिक')}<span className="mt-1 block text-orange-200">{tr('Portal for Faculty','शिक्षकों के लिए पोर्टल')}</span></h2>
 <p className="mt-3 max-w-xl text-sm leading-relaxed text-violet-100 sm:text-base">{tr('Discover digital tools for approved KSOL faculty — from academic content to verified professional identity.','स्वीकृत KSOL शिक्षकों के लिए शैक्षणिक सामग्री से लेकर डिजिटल पहचान तक आधुनिक सुविधाएँ।')}</p>
 <div className="relative mx-auto mt-5 max-w-2xl px-2 pb-4 pt-2 sm:px-5" style={{perspective:'1200px'}}>
 <div aria-hidden="true" className="absolute inset-x-5 bottom-0 h-12 rounded-[50%] bg-black/35 blur-xl"/>
 <div className="relative rounded-2xl border border-violet-300/40 bg-gradient-to-br from-[#8e6fc3] via-[#42216d] to-[#201035] p-2 shadow-[0_18px_0_#25133e,0_28px_45px_#140b28] sm:p-3" style={{transform:'rotateX(7deg) rotateY(-5deg)',transformOrigin:'center'}}>
  <div className="rounded-xl border border-white/15 bg-[#24123e] p-3 sm:p-4">
   <div className="mb-3 flex items-center justify-between gap-2"><div className="flex items-center gap-2 text-white"><div className="grid h-9 w-9 place-items-center rounded-lg bg-white/10"><GraduationCap className="h-5 w-5 text-orange-200"/></div><div><p className="text-xs font-extrabold tracking-wide">KSOL FACULTY</p><p className="text-[10px] text-violet-200">{tr('Academic Management System','शैक्षणिक प्रबंधन प्रणाली')}</p></div></div><span className="flex gap-1" aria-hidden="true">{[0,1,2].map(i=><i key={i} className="h-1.5 w-1.5 rounded-full bg-violet-300/60"/>)}</span></div>
   <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">{facilities.map(({Icon,title,description})=><article key={title} className="min-w-0 rounded-xl border border-white/15 bg-gradient-to-br from-white/15 to-white/5 p-2.5 shadow-[0_4px_0_#180d2c] sm:p-3"><div className="mb-2 grid h-8 w-8 place-items-center rounded-lg border border-orange-200/30 bg-orange-200/15 text-orange-200 shadow-inner"><Icon className="h-4 w-4"/></div><h3 className="text-xs font-bold leading-tight text-white sm:text-sm">{title}</h3><p className="mt-1 text-[10px] leading-snug text-violet-100 sm:text-xs">{description}</p></article>)}</div>
   <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200/20 bg-emerald-200/10 px-3 py-2 text-xs text-emerald-100"><ShieldCheck className="h-4 w-4 shrink-0"/>{tr('Access subject to administrator approval and individual permissions.','सुविधाएँ Admin की स्वीकृति और व्यक्तिगत अधिकारों के अनुसार उपलब्ध हैं।')}</div>
  </div>
 </div>
 </div>
 </>}
 </section>;
}

export function TeacherSiteWorkspace({section,onNavigate,siteLogo}:{section:TeacherArea;onNavigate:(page:string)=>void;siteLogo?:string|null}){
 const {user,loading,configured,signOut}=useAuth();
 const {language,setLanguage}=useLanguage();const en=language==='en';const tr=(a:string,b:string)=>en?a:b;
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[showVerify,setShowVerify]=useState(false),[showHelp,setShowHelp]=useState(false);
 const active=teacherBetaEnabled;
 const registering=section==='teacherRegistration';
 const queryId=new URLSearchParams(window.location.search).get('verify')||'';
 const verifyRoute=section==='teacher'&&verifyPattern.test(queryId);
 // Restore a scanned reference only in this tab after OAuth. Never use it as authorization.
 useEffect(()=>{
  if(loading||!user||!active)return;
  if(section==='teacherDashboard'){
   try{const pending=sessionStorage.getItem(verifyKey);if(pending&&verifyPattern.test(pending)){sessionStorage.removeItem(verifyKey);window.location.replace(import.meta.env.BASE_URL+'teacher/?verify='+encodeURIComponent(pending));return;}}catch{}
  }
  if(!registering&&!verifyRoute&&section!=='teacherDashboard')onNavigate('teacherDashboard');
 },[loading,user?.id,active,section,registering,verifyRoute,onNavigate]);
 const signIn=async(target:TeacherArea)=>{
  if(!active||!configured||busy)return;
  setBusy(true);setError('');
  try{
   try{if(verifyRoute)sessionStorage.setItem(verifyKey,queryId);else sessionStorage.removeItem(verifyKey);}catch{}
   const {error:failure}=await requireSupabase().auth.signInWithOAuth({provider:'google',options:{redirectTo:teacherCallback(target)}});
   if(failure)throw failure;
  }catch(e){setError(e instanceof Error?e.message:'Teacher Login could not start.');}finally{setBusy(false);}
 };
 const exit=async()=>{try{await signOut();onNavigate('teacherLogin');}catch{setError(tr('Sign out failed.','लॉगआउट नहीं हो सका।'));}};
 if(active&&!loading&&user&&!registering&&!verifyRoute)return <TeacherFacultyERP key={user.id} userId={user.id} siteLogo={siteLogo} onNavigate={onNavigate} onSignOut={exit}/>;
 const registrationForm=registering&&active&&!loading&&!!user;
 // The campaign gateway is public-facing only. Keep the existing signed-in registration workspace separate.
 if(registrationForm&&user)return <div className="mx-auto flex min-h-[100dvh] w-full flex-col bg-[#f7f5fc] text-slate-800" aria-label="Teacher registration workspace">
 <header className="flex flex-wrap items-center justify-between gap-2 bg-[#29154d] px-3 py-3 text-white sm:px-5"><div className="flex min-w-0 items-center gap-3">{siteLogo?<img className="h-10 w-10 shrink-0 rounded-lg bg-white object-contain p-1" src={siteLogo} alt="KSOL logo"/>:<GraduationCap className="h-9 w-9 shrink-0 text-violet-200"/>}<div><p className="text-sm font-extrabold tracking-wider sm:text-base">KSOL FACULTY</p><p className="text-xs text-violet-200">{tr('Academic enrollment & access','शैक्षणिक पंजीकरण एवं प्रवेश')}</p></div></div><button type="button" onClick={()=>onNavigate('teacherDashboard')} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-bold hover:bg-white/20"><span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-orange-300 bg-[#482078] shadow-md [&>div]:!h-full [&>div]:!w-full [&>div]:!rounded-full [&>div]:!border-0 [&>div>span]:!text-[8px]">{teacherPhotoUiEnabled?<TeacherPrivatePhotoV2 key={user.id} canUpload={false} compact/>:<UserRound className="h-5 w-5"/>}</span><span className="text-left"><span className="block text-xs font-bold">{tr('Faculty account','शिक्षक खाता')}</span><span className="block text-[10px] text-violet-100">{tr('My dashboard','मेरा डैशबोर्ड')}</span></span></button></header>
 <div className="grid min-w-0 flex-1 items-stretch lg:grid-cols-[210px_minmax(0,1fr)]"><nav className="flex gap-1 overflow-x-auto bg-[#382064] p-2 text-white lg:flex-col" aria-label="Authenticated registration navigation"><button type="button" aria-current="page" className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-[#b94b08] px-3 py-2 text-sm font-semibold"><ClipboardCheck className="h-5 w-5"/>{tr('Registration','पंजीकरण')}</button><button type="button" onClick={()=>onNavigate('teacherDashboard')} className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold hover:bg-white/10"><LayoutDashboard className="h-5 w-5"/>{tr('Dashboard','डैशबोर्ड')}</button><button type="button" onClick={()=>void exit()} className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-white/10"><LogOut className="h-5 w-5"/>{tr('Sign out','लॉगआउट')}</button></nav>
 <main className="min-w-0 space-y-3 p-3 sm:p-4 lg:p-5"><h1 className="text-xl font-extrabold text-[#29154d]">{tr('Teacher Registration','शिक्षक पंजीकरण')}</h1>{error&&<p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}<section aria-label="Teacher registration page"><TeacherManagementV2 key={user.id}/></section></main></div>
 </div>;
 return <div className="relative flex min-h-[100dvh] w-full flex-col overflow-hidden bg-[#2c0d52] text-white" aria-label="Teacher portal">
 <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_42%_30%,#8138b2_0%,transparent_48%),radial-gradient(ellipse_at_100%_100%,#b64c13_0%,transparent_26%),linear-gradient(135deg,#391165,#250b46_65%,#54187c)]"/>
 <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-fuchsia-300/40 bg-[#30104e]/80 px-4 py-3 shadow-[0_4px_22px_rgba(192,83,255,.22)] sm:px-8">
  <div className="flex min-w-0 items-center gap-3"><img className="h-14 w-14 shrink-0 rounded-full border-2 border-violet-300 bg-white object-contain sm:h-20 sm:w-20" src={siteLogo||import.meta.env.BASE_URL+"images/krishan-sir-approved-logo.webp"} alt="KSOL logo"/><div><p className="text-lg font-extrabold tracking-wide sm:text-3xl">KSOL <span className="text-orange-300">FACULTY</span></p><p className="text-xs text-violet-100 sm:text-base">{tr('Academic ERP & Faculty Portal','शैक्षणिक ERP एवं शिक्षक पोर्टल')}</p></div></div>
  <div className="flex items-center gap-2"><div className="flex rounded-lg border border-white/20 bg-white/5 p-1" role="group" aria-label="Faculty language">{(['en','hi'] as const).map(code=><button key={code} type="button" aria-pressed={language===code} onClick={()=>setLanguage(code)} className={'rounded-md px-2 py-1.5 text-xs font-bold '+(language===code?'bg-orange-200 text-[#29154d]':'text-violet-100 hover:bg-white/10')}>{code==='en'?'English':'हिन्दी'}</button>)}</div><button type="button" onClick={()=>setShowHelp(v=>!v)} aria-expanded={showHelp} className="inline-flex items-center gap-2 rounded-full border border-white/40 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 sm:text-sm"><LifeBuoy className="h-4 w-4"/>{tr("Help & Support","सहायता")}</button>{verifyRoute&&active&&!loading&&user&&<span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-orange-300 bg-[#482078] shadow-md [&>div]:!h-full [&>div]:!w-full [&>div]:!rounded-full [&>div]:!border-0 [&>div>span]:!text-[8px]">{teacherPhotoUiEnabled?<TeacherPrivatePhotoV2 key={user.id} canUpload={false} compact/>:<UserRound className="h-5 w-5"/>}</span>}{verifyRoute?<button type="button" onClick={()=>onNavigate(user?'teacherDashboard':'teacherLogin')} className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold"><ArrowLeft className="h-4 w-4"/>{tr('Back','वापस')}</button>:null}</div>
 </header>
 {showHelp&&<div className="relative z-10 mx-4 mt-3 rounded-xl border border-violet-300/40 bg-[#351350] p-3 text-sm sm:mx-8">{tr("For registration or access issues, contact the KSOL administration through the official support page.","पंजीकरण या लॉगिन की समस्या के लिए आधिकारिक सहायता पृष्ठ से संपर्क करें।")} <a className="font-bold text-orange-200 underline" href={import.meta.env.BASE_URL+"support/"} target="_blank" rel="noopener noreferrer">{tr("Open support","सहायता खोलें")}</a></div>}
 {verifyRoute&&user&&!loading&&active?<div className="relative mx-auto w-full max-w-2xl flex-1 p-4 sm:p-8 text-slate-900"><TeacherIdVerification key={user.id} userId={user.id} initialId={queryId}/></div>:<div className="relative mx-auto grid w-full max-w-[1600px] flex-1 items-center gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)] lg:gap-5 lg:px-8 lg:py-5">
  <div className="order-2 lg:order-1"><FacultyFacilities en={en}/></div>
  <section className="order-1 mx-auto w-full max-w-[480px] lg:order-2" aria-label="Teacher authentication">
   <div className="rounded-[2rem] border-2 border-fuchsia-200/80 bg-gradient-to-br from-[#a66ac0]/50 via-[#44205f]/90 to-[#79529d]/70 p-5 shadow-[inset_0_0_30px_rgba(255,200,255,.24),0_0_28px_rgba(222,125,255,.42),0_20px_60px_rgba(12,5,30,.45)] backdrop-blur-xl sm:p-7">
    <div className="mx-auto grid h-20 w-20 place-items-center"><ShieldCheck className="h-16 w-16 text-orange-200" strokeWidth={1.6}/></div>
    <h1 className="mt-2 text-center text-2xl font-extrabold sm:text-3xl">{registering?tr('Join Our Faculty','शिक्षक पंजीकरण'):verifyRoute?tr('Verify Faculty ID','शिक्षक ID सत्यापन'):(en?<>Welcome to KSOL <span className="text-orange-300">Faculty</span></>:<>KSOL <span className="text-orange-300">Faculty</span> में स्वागत है</>)}</h1>
    <p className="mt-3 text-center text-sm leading-relaxed text-violet-100">{registering?tr('Sign in to begin your faculty application.','आवेदन शुरू करने के लिए लॉगिन करें।'):verifyRoute?tr('Sign in to check the current employee record.','वर्तमान कर्मचारी रिकॉर्ड की पुष्टि के लिए लॉगिन करें।'):tr('Faculty Login Gateway','शिक्षक लॉगिन गेटवे')}</p>
    <div className="mt-6">{loading?<p role="status" className="text-center text-sm text-violet-100">{tr('Checking session…','सत्र जाँचा जा रहा है…')}</p>:!active?<p role="status" className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">{tr('Faculty access is currently unavailable.','शिक्षक प्रवेश अभी उपलब्ध नहीं है।')}</p>:<button type="button" disabled={busy||!configured} onClick={()=>void signIn(registering?'teacherRegistration':'teacherDashboard')} className={button+' rounded-full border border-white bg-white text-[#29154d] shadow-lg hover:bg-violet-50'}><ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true"/>{busy?tr('Connecting…','जुड़ रहा है…'):tr('Continue with Google','Google से जारी रखें')}</button>}</div>
    {error&&<p role="alert" className="mt-3 rounded-lg bg-rose-100 p-3 text-sm text-rose-900">{error}</p>}
    {!registering&&!verifyRoute?<div className="mt-3"><button type="button" onClick={()=>onNavigate('teacherRegistration')} className={button+' rounded-full border border-orange-200 bg-gradient-to-b from-amber-300 to-orange-500 text-[#321148] shadow-lg hover:brightness-110'}><UserRound className="h-5 w-5 shrink-0"/>{tr('Apply for Faculty Registration','शिक्षक पंजीकरण के लिए आवेदन')}</button></div>:<button type="button" onClick={()=>onNavigate('teacherLogin')} className="mt-4 w-full text-center text-sm font-semibold text-orange-200">{tr('Back to faculty sign in','शिक्षक लॉगिन पर वापस जाएँ')}</button>}
    {!registering&&!verifyRoute&&<div className="mt-3 text-center"><button type="button" onClick={()=>setShowVerify(v=>!v)} aria-expanded={showVerify} className={button+' rounded-full border border-white/70 bg-white/5 text-white hover:bg-white/15'}><ContactRound className="h-5 w-5 shrink-0"/>{tr('Employee ID Verification','कर्मचारी ID सत्यापन')}</button>{showVerify&&<div className="mt-3 text-left text-slate-900"><TeacherIdVerification key={user?.id||'guest'} userId={user?.id} loading={loading} onLogin={()=>void signIn('teacherDashboard')}/></div>}</div>}
    <div className="mt-5 grid grid-cols-3 divide-x divide-white/20 border-t border-white/20 pt-4 text-center text-xs text-violet-100">{[{Icon:ShieldCheck,label:tr("Secure Access","सुरक्षित प्रवेश")},{Icon:CheckCircle2,label:tr("Admin Approval","Admin स्वीकृति")},{Icon:ContactRound,label:tr("Verified Identity","सत्यापित पहचान")}].map(({Icon,label})=><div key={label} className="flex flex-col items-center gap-2 px-1"><Icon className="h-6 w-6 text-orange-200"/><span>{label}</span></div>)}</div>
   </div>

  </section>
 </div>}
 <div className="relative border-t border-orange-300/70 bg-[#2b104e]/90 px-4 py-3 text-center text-xs font-medium text-violet-100 sm:text-sm"><GraduationCap className="mr-2 inline h-5 w-5 text-orange-300"/>© Krishan Sir Online Learning (KSOL)<GraduationCap className="ml-2 inline h-5 w-5 text-orange-300"/></div>
 </div>;
}
