import {usePublicExamCatalog} from './CompetitiveExamPage';
import {activeExamTargets,examTargetLabel} from '../lib/teacherManagementValidation';
import React,{useEffect,useRef,useState} from 'react';
import {ArrowRight,ShieldCheck,Phone,School,Trophy,GraduationCap,BookOpen} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {requireSupabase} from '../lib/supabase';
import {publicHref} from '../data/publicInfo';
import {indiaDistricts} from '../data/indiaDistricts';
import {MailCode,mailCall} from './StudentMail';

export const googleStudentEnabled=import.meta.env.VITE_GOOGLE_STUDENT_REGISTRATION_ENABLED==='true';
const indiaStates=["Andaman and Nicobar Islands","Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chandigarh","Chhattisgarh","Dadra and Nagar Haveli and Daman and Diu","Delhi","Goa","Gujarat","Haryana","Himachal Pradesh","Jammu and Kashmir","Jharkhand","Karnataka","Kerala","Ladakh","Lakshadweep","Madhya Pradesh","Maharashtra","Manipur","Meghalaya","Mizoram","Nagaland","Odisha","Puducherry","Punjab","Rajasthan","Sikkim","Tamil Nadu","Telangana","Tripura","Uttar Pradesh","Uttarakhand","West Bengal"];
const callbackKey='ksol.student-google.callback';
const passwordOwnerKey='ksol.student-google.password-owner';
const onboardingPasswordKey='ksol.student-google.onboarding-password';
export function studentPasswordOnboardingPending(owner?:string){
  try{return !!owner&&sessionStorage.getItem(onboardingPasswordKey)===owner;}catch{return false;}
}
export function studentGoogleCallbackPending(){
  try{return googleStudentEnabled&&sessionStorage.getItem(callbackKey)==='1';}catch{return false;}
}
export function clearStudentGoogleCallback(){
  try{sessionStorage.removeItem(callbackKey);sessionStorage.removeItem(passwordOwnerKey);sessionStorage.removeItem(onboardingPasswordKey);}catch{}
}
export async function startStudentGoogle(passwordOwner?:string){
  if(!googleStudentEnabled)throw new Error('Google student registration is not enabled');
  const base=import.meta.env.BASE_URL.replace(/\/$/,'');
  const redirectTo=new URL(base+'/student-dashboard/',window.location.origin).toString();
  sessionStorage.setItem(callbackKey,'1');
  if(passwordOwner)sessionStorage.setItem(passwordOwnerKey,passwordOwner);else sessionStorage.removeItem(passwordOwnerKey);
  try{
    const {error}=await requireSupabase().auth.signInWithOAuth({provider:'google',options:{redirectTo}});
    if(error)throw error;
  }catch(error){clearStudentGoogleCallback();throw error;}
}

// A verified Google identity must match the actual Auth login email, not a legacy alias.
export function hasGooglePasswordEmail(user:import('@supabase/supabase-js').User|null){
  const email=user?.email?.trim().toLowerCase();
  return !!email&&!!user?.email_confirmed_at&&!email.endsWith('@login.krishansir.online')&&
    user.identities?.some(i=>i.provider==='google'&&
      (i.identity_data?.email_verified===true||i.identity_data?.email_verified==='true')&&
      String(i.identity_data?.email||'').trim().toLowerCase()===email)===true;
}

function GooglePasswordSetup({en,owner,email,onDone,required,initiallyOpen}:{en:boolean;owner:string;email:string;onDone:()=>void;required:boolean;initiallyOpen:boolean}){
  const [open,setOpen]=useState(required||initiallyOpen),[pw,setPw]=useState(''),[repeat,setRepeat]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[show,setShow]=useState(false),[saved,setSaved]=useState(false);
  async function submit(e:React.FormEvent){
    e.preventDefault();
    if(busy||saved)return;
    if(pw.length<8||pw.length>72||!/[A-Za-z]/.test(pw)||!/[0-9]/.test(pw)||new TextEncoder().encode(pw).length>72||pw!==repeat){
      setMessage(en?'Use 8–72 bytes with a letter and a digit; both passwords must match.':'8–72 बाइट का पासवर्ड रखें, अक्षर व अंक हों और दोनों पासवर्ड समान हों।');return;
    }
    setBusy(true);setMessage('');
    try{
      const client=requireSupabase();
      const {data,error}=await client.auth.getUser();
      if(error||data.user?.id!==owner||!hasGooglePasswordEmail(data.user)||data.user.email?.toLowerCase()!==email.toLowerCase())throw Error('Account mismatch');
      const {data:before,error:beforeError}=await client.rpc('ksol_my_password_status');
      if(beforeError||!['password_required','password_ready'].includes(String(before)))throw Error('Password setup not available');
      const {data:updated,error:failure}=await client.auth.updateUser({password:pw});
      if(failure||updated.user?.id!==owner)throw Error('Password update failed');
      setPw('');setRepeat('');setShow(false);
      const {data:status,error:statusError}=await client.rpc('ksol_my_password_status');
      if(statusError||status!=='password_ready'){
        setMessage(en?'Password update was accepted, but confirmation failed. Sign in again to verify the account.':'पासवर्ड अपडेट स्वीकार हुआ, लेकिन पुष्टि नहीं हो सकी। खाते की जाँच के लिए फिर लॉगिन करें।');return;
      }
      setSaved(true);
      onDone();
    }catch{setMessage(en?'Password could not be saved. Sign in again with Google or use email OTP recovery.':'पासवर्ड सेव नहीं हुआ। फिर Google से लॉगिन करें या ईमेल OTP रिकवरी का उपयोग करें।');}
    finally{setBusy(false);}
  }
  const field='mt-1.5 block min-h-[52px] w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-600/20 disabled:bg-slate-50';
  return <section className="space-y-3 rounded-2xl border border-violet-200 bg-white p-4" aria-label={en?'Website password':'वेबसाइट पासवर्ड'}>
    <div className="flex items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-800"><ShieldCheck className="h-6 w-6" aria-hidden="true"/></span><h3 className="text-lg font-extrabold text-violet-950">{en?'Create your website password':'अपना वेबसाइट पासवर्ड बनाएँ'}</h3></div>
    <p className="text-sm text-slate-600">{en?'Use this email and your KSOL password on any device, without signing in to Google. This does not change your Google password.':'किसी भी डिवाइस पर इसी ईमेल और KSOL पासवर्ड से लॉगिन करें। इससे आपका Google पासवर्ड नहीं बदलेगा।'}</p>
    <p className="break-all rounded-lg bg-slate-50 p-2 text-sm font-semibold">{email}</p>
    {saved?<p role="status" className="text-sm font-semibold text-emerald-800">{en?'Password saved. Opening dashboard…':'पासवर्ड सेव हुआ। डैशबोर्ड खुल रहा है…'}</p>:
    <>{open?<form onSubmit={submit} className="space-y-3">
      <label className="block text-sm font-semibold">{en?'New KSOL password':'नया KSOL पासवर्ड'}<input required minLength={8} maxLength={72} autoComplete="new-password" type={show?'text':'password'} className={field} value={pw} disabled={busy} onChange={e=>setPw(e.target.value)}/></label>
      <label className="block text-sm font-semibold">{en?'Confirm password':'पासवर्ड की पुष्टि'}<input required minLength={8} maxLength={72} autoComplete="new-password" type={show?'text':'password'} className={field} value={repeat} disabled={busy} onChange={e=>setRepeat(e.target.value)}/></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={show} onChange={e=>setShow(e.target.checked)}/>{en?'Show password':'पासवर्ड दिखाएँ'}</label>
      <p className="text-xs text-slate-600">{en?'At least 8 characters, including a letter and a number. If you already have a KSOL password, this replaces it.':'कम से कम 8 अक्षर, एक अंग्रेजी अक्षर और एक अंक। पहले से KSOL पासवर्ड होने पर वह बदल जाएगा।'}</p>
      {message&&<p role="alert" className="text-sm text-rose-700">{message}</p>}
      <button disabled={busy} className="w-full rounded-lg bg-violet-800 p-3 font-bold text-white disabled:opacity-50">{busy?(en?'Saving…':'सेव हो रहा है…'):(en?'Save website password':'वेबसाइट पासवर्ड सेव करें')}</button>
    </form>:<button type="button" onClick={()=>setOpen(true)} className="w-full rounded-lg border border-violet-800 p-3 font-bold text-violet-800">{en?'Set or change KSOL password':'KSOL पासवर्ड बनाएँ या बदलें'}</button>}
    {!required&&<button type="button" disabled={busy} onClick={onDone} className="w-full rounded-lg bg-slate-100 p-3 font-semibold">{en?'Continue to dashboard':'डैशबोर्ड पर जाएँ'}</button>}</>}
  </section>;
}

type EmailRegistration = {email:string;status:any;onBack:()=>void;onCreated:(approved:boolean)=>void};
export function GoogleStudentRegistration({en,onDone,emailRegistration}:{en:boolean;onDone:()=>void;emailRegistration?:EmailRegistration}){
  const emailMode=!!emailRegistration;
  // Reuse the same form with the existing school-only email service, without changing server authorization.
  const legacyEmail=emailMode&&emailRegistration?.status?.unified_signup!==true;
  const [emailCode,setEmailCode]=useState(''),[emailPassword,setEmailPassword]=useState(''),[emailRepeat,setEmailRepeat]=useState(''),[emailShow,setEmailShow]=useState(false);
  const {user,profile,profileLoading,isAdmin,adminLoading,refreshProfile,signOut}=useAuth();
  const [name,setName]=useState(''),[grade,setGrade]=useState('10'),[roll,setRoll]=useState(''),[school,setSchool]=useState('');
  const [state,setState]=useState(''),[district,setDistrict]=useState('');
  const [areaType,setAreaType]=useState('');
  const [localityName,setLocalityName]=useState('');
  const [examsOpen,setExamsOpen]=useState(false);
  const [districtMode,setDistrictMode]=useState<'list'|'other'>('list');
  useEffect(()=>{setState('');setDistrict('');setDistrictMode('list');setAreaType('');setLocalityName('');setExamsOpen(false);},[user?.id]);
  const regionValid=!!state&&!!district.trim()&&(district.trim().length<=80&&!(emailMode?/[@/\\\u0000-\u001f\u007f]/:/[0-9@/\\\u0000-\u001f\u007f]/).test(district));
  const [education,setEducation]=useState('');
  const [exams,setExams]=useState<string[]>([]),[board,setBoard]=useState(''),[course,setCourse]=useState(''),[institution,setInstitution]=useState(''),[interest,setInterest]=useState('');
  const publicExams=usePublicExamCatalog();
  const examOptions=publicExams.loading||publicExams.error?[]:activeExamTargets(publicExams.catalog);
  const universalEnabled=emailMode||import.meta.env.VITE_UNIVERSAL_LEARNER_REGISTRATION_ENABLED==='true';
  const category: 'school'|'competitive'|'higher'|'general'=!universalEnabled||education==='school'?'school':education==='higher'?'higher':exams.length?'competitive':'general';
  const areaValid=['village','town','city'].includes(areaType)&&!!localityName.trim()&&localityName.trim().length<=160&&!/[@/\u0000-\u001f\u007f]/.test(localityName);
  const [newlyRegistered,setNewlyRegistered]=useState(false);
  const [consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [whatsappConsent,setWhatsappConsent]=useState(false),[mobile,setMobile]=useState(''),[contactKind,setContactKind]=useState<'guardian'|'adult_self'|''>('');
  const effectiveContactKind=category==='school'?'guardian':contactKind;
  const authorizedContact=consent;
  const contactValid=!universalEnabled||(/^[6-9][0-9]{9}$/.test(mobile)&&!!effectiveContactKind);
  const acceptedTerms=consent;
  useEffect(()=>{setWhatsappConsent(false);setMobile('');setContactKind('');setConsent(false);},[user?.id,category]);
  const [enabledCategories,setEnabledCategories]=useState<string[]>([]);
  const [categoryLoading,setCategoryLoading]=useState(true);
  const [categoryError,setCategoryError]=useState(false);
  const [categoryRefresh,setCategoryRefresh]=useState(0);
  const [step,setStep]=useState(1);
  const formRef=useRef<HTMLFormElement>(null);
  // Conservative height threshold; never clip fields or disable accessible overflow.
  const singleQuery='(min-height: 1000px) and (min-width: 640px)';
  const [singlePage,setSinglePage]=useState(()=>typeof window!=='undefined'&&window.matchMedia(singleQuery).matches);
  useEffect(()=>{
    const media=window.matchMedia(singleQuery);
    const update=()=>{setSinglePage(media.matches);if(!media.matches)setStep(1);};
    media.addEventListener('change',update);
    return()=>media.removeEventListener('change',update);
  },[]);
  const showProfile=singlePage||step===1,showContact=singlePage||step===2;
  useEffect(()=>{setStep(1);setExams([]);},[user?.id]);
  useEffect(()=>{
    if(!universalEnabled||(!emailMode&&(!user?.id||profileLoading||profile)))return;
    let cancelled=false;
    setCategoryLoading(true);setCategoryError(false);
    void (async()=>{
      try{
        const {data,error}=await requireSupabase().rpc('ksol_registration_categories');
        if(error||!Array.isArray(data))throw error||new Error('Invalid settings');
        if(cancelled)return;
        const enabled=data.filter(row=>row.enabled===true&&(!legacyEmail||row.category==='school')).map(row=>String(row.category));
        setEnabledCategories(enabled);
        setEducation(current=>current&&enabled.includes(current)?current:'');
      }catch{if(!cancelled){setEnabledCategories([]);setCategoryError(true);}}
      finally{if(!cancelled)setCategoryLoading(false);}
    })();
    return()=>{cancelled=true;};
  },[universalEnabled,emailMode,legacyEmail,user?.id,profileLoading,profile?.user_id,categoryRefresh]);
  const [passwordCheck,setPasswordCheck]=useState<{owner:string;status:string}|null>(null);
  const [passwordRetry,setPasswordRetry]=useState(0);
  const approvedOwner=profile?.approval_status==='approved'&&profile.account_status==='active'&&!profile.deleted_at?profile.user_id:null;
  useEffect(()=>{
    let active=true;
    if(!googleStudentEnabled||!user?.id||approvedOwner!==user.id||isAdmin||adminLoading||profileLoading)return;
    const owner=user.id;
    setPasswordCheck(null);
    void (async()=>{
      try{
        const {data,error}=await requireSupabase().rpc('ksol_my_password_status');
        if(error||!['password_ready','password_required','legacy_login','unavailable'].includes(String(data)))throw Error('Password status unavailable');
        if(active)setPasswordCheck({owner,status:String(data)});
      }catch{if(active)setPasswordCheck({owner,status:'error'});}
    })();
    return()=>{active=false;};
  },[user?.id,approvedOwner,isAdmin,adminLoading,profileLoading,passwordRetry]);
  let passwordOwner:string|null=null;
  try{passwordOwner=sessionStorage.getItem(passwordOwnerKey);}catch{}
  const passwordStatus=passwordCheck&&passwordCheck.owner===user?.id?passwordCheck.status:null;
  const onboardingRequired=newlyRegistered||studentPasswordOnboardingPending(user?.id);
  const directDashboard=googleStudentEnabled&&!emailMode&&!!user?.id&&approvedOwner===user.id&&!isAdmin&&!adminLoading&&!profileLoading&&!passwordOwner&&(
    passwordStatus==='password_ready'||(!onboardingRequired&&!hasGooglePasswordEmail(user))
  );
  const completedOwner=useRef<string|null>(null);
  useEffect(()=>{
    if(!directDashboard||!user?.id||completedOwner.current===user.id)return;
    completedOwner.current=user.id;
    clearStudentGoogleCallback();
    onDone();
  },[directDashboard,user?.id,onDone]);
  if(directDashboard)return <p role="status" className="sr-only">{en?'Opening dashboard…':'डैशबोर्ड खुल रहा है…'}</p>;
  if(!emailMode&&(!googleStudentEnabled||!user))return null;
  if(emailMode&&user)return <p role="alert">{en?'Sign out before creating another account.':'दूसरा खाता बनाने से पहले लॉगआउट करें।'}</p>;
  const verifiedGoogle=user?.identities?.some(i=>i.provider==='google'&&(i.identity_data?.email_verified===true||i.identity_data?.email_verified==='true'))===true;
  const eligible=profile?.approval_status==='approved'&&profile?.account_status==='active'&&!profile?.deleted_at;
  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();if(!singlePage&&step!==2)return;
    if(busy||!valid||!acceptedTerms||!contactValid||(universalEnabled&&(!regionValid||!areaValid))||(!emailMode&&(profile||isAdmin||adminLoading||profileLoading||!verifiedGoogle))||(universalEnabled&&(categoryLoading||categoryError||!enabledCategories.includes(category))))return;
    setBusy(true);setError('');
    try{
      if(emailRegistration){
        if(!emailRegistration.status?.ready||!emailRegistration.status?.signup||!/^\d{6}$/.test(emailCode)||emailPassword!==emailRepeat||emailPassword.length<8||new TextEncoder().encode(emailPassword).length>72||!/[A-Za-z]/.test(emailPassword)||!/[0-9]/.test(emailPassword))throw Error('Check email OTP and password');
        const result=await mailCall({op:'check',kind:'signup',email:emailRegistration.email,code:emailCode,password:emailPassword,profile:legacyEmail?{full_name:name.trim(),student_class:grade,roll_no:roll.trim(),school_name:school.trim(),mobile_number:'+91'+mobile,guardian_authorized:authorizedContact,country:'India',state,district:district.trim(),area_type:areaType,locality_name:localityName.trim()}:{schema_version:2,full_name:name.trim(),learner_type:category,student_class:category==='school'?grade:null,roll_no:category==='school'?roll.trim():null,school_name:category==='school'?school.trim():null,target_exams:exams,education_board:board.trim()||null,course:course.trim()||null,institution_name:institution.trim()||null,learning_interest:interest.trim()||null,mobile_number:'+91'+mobile,contact_kind:effectiveContactKind,guardian_authorized:effectiveContactKind==='guardian'&&authorizedContact,terms_accepted:acceptedTerms,whatsapp_consent:whatsappConsent,country:'India',state,district:district.trim(),area_type:areaType,locality_name:localityName.trim()}});
        if(!result.ok||(!legacyEmail&&result.unified_signup!==true))throw Error('Registration unavailable');
        setEmailPassword('');setEmailRepeat('');setEmailCode('');emailRegistration.onCreated(result.approved===true);return;
      }
      const client=requireSupabase();
      const {error:failure}=universalEnabled
        ? await client.rpc('ksol_register_google_learner_locality',{p_name:name.trim(),p_category:category,p_class:category==='school'?grade:null,p_roll:category==='school'?roll.trim():null,p_school:category==='school'?school.trim():null,p_exams:exams,p_board:board.trim()||null,p_course:course.trim()||null,p_institution:institution.trim()||null,p_interest:interest.trim()||null,p_consent:acceptedTerms,p_mobile:'+91'+mobile,p_contact_kind:effectiveContactKind,p_whatsapp_consent:whatsappConsent,p_adult_authorized:authorizedContact,p_state:state||null,p_district:district.trim()||null,p_area_type:areaType,p_locality_name:localityName.trim()})
        : await client.rpc('ksol_register_google_student',{p_name:name.trim(),p_class:grade,p_roll:roll.trim(),p_school:school.trim(),p_consent:consent});
      if(failure)throw failure;
      try{sessionStorage.setItem(onboardingPasswordKey,user!.id);}catch{}
      setNewlyRegistered(true);await refreshProfile();
    }catch{setError(en?'Registration could not be completed. Please contact support.':'पंजीकरण पूरा नहीं हो सका। कृपया सहायता से संपर्क करें।');}
    finally{setBusy(false);}
  };
  const input='mt-1.5 block min-h-[52px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-normal text-slate-900 outline-none transition placeholder:text-slate-500 focus:border-violet-600 focus:ring-2 focus:ring-violet-600/20 disabled:bg-slate-50 disabled:text-slate-500';
  if(!emailMode&&(profileLoading||adminLoading))return <p role="status">{en?'Checking account…':'खाते की जाँच हो रही है…'}</p>;
  const finish=()=>{clearStudentGoogleCallback();onDone();};
  if(!emailMode&&passwordOwner&&passwordOwner!==user?.id)return <div className="space-y-3"><p role="alert">{en?'You signed in to a different account. No password was changed. Sign out and use the original Google account.':'आपने अलग खाते से लॉगिन किया है। कोई पासवर्ड नहीं बदला गया। लॉगआउट करके मूल Google खाते से लॉगिन करें।'}</p><button type="button" onClick={()=>{clearStudentGoogleCallback();void signOut();}} className="rounded-lg border px-4 py-2">{en?'Sign out':'लॉगआउट'}</button></div>;
  if(!emailMode&&user&&eligible&&!isAdmin&&hasGooglePasswordEmail(user)){
    if(!passwordStatus)return <p role="status">{en?'Checking website password status…':'वेबसाइट पासवर्ड की स्थिति जाँची जा रही है…'}</p>;
    if(passwordStatus==='error'||passwordStatus==='unavailable'||passwordStatus==='legacy_login')return <div className="space-y-3"><p role="alert">{en?'Password status could not be confirmed. Retry or continue using Google.':'पासवर्ड की स्थिति की पुष्टि नहीं हुई। दोबारा प्रयास करें या Google से आगे बढ़ें।'}</p><button type="button" onClick={()=>setPasswordRetry(x=>x+1)} className="rounded-lg bg-violet-800 p-3 font-bold text-white">{en?'Retry':'दोबारा प्रयास करें'}</button><button type="button" onClick={onboardingRequired?()=>{clearStudentGoogleCallback();void signOut();}:finish} className="rounded-lg border p-3">{onboardingRequired?(en?'Sign out':'लॉगआउट'):(en?'Continue with Google':'Google से आगे बढ़ें')}</button></div>;
    if(passwordStatus==='password_ready'&&!passwordOwner)return <p role="status" className="sr-only">{en?'Opening dashboard…':'डैशबोर्ड खुल रहा है…'}</p>;
    return <GooglePasswordSetup key={user.id} en={en} owner={user.id} email={user.email!} required={onboardingRequired&&passwordStatus==='password_required'} initiallyOpen={true} onDone={finish}/>;
  }
  if(!emailMode&&eligible&&!isAdmin)return <div className="space-y-3"><p className="text-sm text-slate-600">{en?'Your linked Google address differs from your account login email. Keep using your existing sign-in method; contact support if you need to change it.':'आपके Google ईमेल और खाते के लॉगिन ईमेल में अंतर है। अपना मौजूदा लॉगिन उपयोग करें; बदलाव के लिए सहायता से संपर्क करें।'}</p><button type="button" onClick={finish} className="rounded-lg bg-violet-800 px-4 py-3 font-bold text-white">{en?'Open Student Dashboard':'विद्यार्थी डैशबोर्ड खोलें'}</button></div>;
  // Explain existing lifecycle restrictions without changing authorization or offering re-registration.
  if(!emailMode&&profile&&!isAdmin&&!adminLoading&&(profile.approval_status==='rejected'||profile.account_status==='suspended'||profile.account_status==='deleted'||profile.deleted_at)){
    const suspended=profile.account_status==='suspended';
    const deleted=profile.account_status==='deleted'||!!profile.deleted_at;
    const heading=suspended?(en?'Account suspended':'खाता निलंबित है'):deleted?(en?'Account unavailable':'खाता उपलब्ध नहीं है'):(en?'Registration not approved':'पंजीकरण स्वीकृत नहीं हुआ');
    const detail=suspended?(en?'Access is restricted. Contact support for assistance.':'खाते की पहुँच सीमित है। सहायता के लिए संपर्क करें।'):deleted?(en?'This account is no longer available. Contact support if you need help.':'यह खाता अब उपलब्ध नहीं है। सहायता के लिए संपर्क करें।'):(en?'This registration was not approved. Contact support for clarification.':'यह पंजीकरण स्वीकृत नहीं हुआ। जानकारी के लिए सहायता से संपर्क करें।');
    return <section role="alert" className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950 sm:p-5"><div className="flex items-center gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white"><ShieldCheck className="h-6 w-6" aria-hidden="true"/></span><h3 className="text-lg font-extrabold">{heading}</h3></div><p className="text-sm leading-relaxed">{detail}</p><button type="button" onClick={()=>{clearStudentGoogleCallback();void signOut();}} className="min-h-[48px] w-full rounded-xl border border-amber-800 bg-white px-4 font-bold text-amber-950">{en?'Sign out':'लॉगआउट'}</button></section>;
  }
  if(!emailMode&&(profile||isAdmin||!verifiedGoogle))return <div className="space-y-3"><p role="alert">{en?'This account is not eligible for new student registration. Use the appropriate portal or contact support.':'यह खाता नए विद्यार्थी पंजीकरण के लिए पात्र नहीं है। संबंधित पोर्टल या सहायता से संपर्क करें।'}</p><button type="button" onClick={()=>{clearStudentGoogleCallback();void signOut();}} className="rounded-lg border px-4 py-2">{en?'Sign out':'लॉगआउट'}</button></div>;
  if(universalEnabled&&categoryLoading)return <p role="status" className="rounded-xl bg-violet-50 p-4 text-sm text-violet-900">{en?'Loading registration categories…':'पंजीकरण श्रेणियाँ लोड हो रही हैं…'}</p>;
  if(universalEnabled&&categoryError)return <div role="alert" className="space-y-2"><p>{en?'Registration settings could not be loaded.':'पंजीकरण सेटिंग लोड नहीं हो सकी।'}</p><button type="button" className="rounded-lg border px-4 py-2" onClick={()=>setCategoryRefresh(x=>x+1)}>{en?'Retry':'दोबारा प्रयास करें'}</button></div>;
  const categories=[
    {id:'school',icon:School,title:en?'School Student':'स्कूली विद्यार्थी',description:en?'Classes 6–12':'कक्षा 6–12'},
    {id:'competitive',icon:Trophy,title:en?'Competitive Exams':'प्रतियोगी परीक्षाएँ',description:en?'UPSC, SSC, HPSC & more':'UPSC, SSC, HPSC आदि'},
    {id:'higher',icon:GraduationCap,title:en?'College / University':'कॉलेज / विश्वविद्यालय',description:en?'Higher education':'उच्च शिक्षा'},
    {id:'general',icon:BookOpen,title:en?'General Learner':'सामान्य शिक्षार्थी',description:en?'Explore your interests':'रुचि के अनुसार अध्ययन'}
  ] as const;
  const field='block min-w-0 text-sm font-semibold leading-snug text-violet-950';
  const schoolMode=!universalEnabled||category==='school';
  const valid=!!name.trim()&&(!legacyEmail||(category==='school'&&!!roll.trim()&&!!school.trim()))&&(!universalEnabled?!!roll.trim()&&!!school.trim():enabledCategories.includes(category)&&(category!=='competitive'||exams.length>0)&&exams.length<=11&&exams.every(x=>examOptions.includes(x))&&(exams.length===0||enabledCategories.includes('competitive'))&&(category!=='higher'||!!course.trim()));
  const stepOneValid=valid&&(!universalEnabled||(regionValid&&areaValid));
  const next=()=>{if(!stepOneValid)return;setError('');setStep(2);formRef.current?.scrollIntoView({block:'start'});};
  const back=()=>{setError('');setStep(1);formRef.current?.scrollIntoView({block:'start'});};
  return <form ref={formRef} data-testid="ksol-learner-registration" data-layout={singlePage?"single-page":"two-step"} aria-busy={busy} onSubmit={submit} className="mx-auto w-full max-w-[640px] space-y-4 rounded-2xl border border-violet-100 bg-white p-4 sm:p-5 text-[#4c1d95]">
    <div className="space-y-2 border-b border-violet-100 pb-3"><div className="flex items-center justify-between gap-2"><h3 className="text-xl font-extrabold text-violet-950">{singlePage?(en?'Complete your profile':'अपनी प्रोफाइल पूरी करें'):step===1?(en?'Learning profile':'अध्ययन प्रोफाइल'):(en?'Contact & consent':'संपर्क और सहमति')}</h3>{!singlePage&&<span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-bold text-orange-800">{step}/2</span>}</div>{!singlePage&&<div className="grid grid-cols-2 gap-2" aria-label={en?'Registration progress':'पंजीकरण प्रगति'}><span className={'h-1.5 rounded-full '+(step>=1?'bg-violet-600':'bg-violet-100')}/><span className={'h-1.5 rounded-full '+(step===2?'bg-violet-600':'bg-violet-100')}/><span className={'text-xs '+(step===1?'font-bold text-violet-800':'text-slate-500')} aria-current={step===1?'step':undefined}>{en?'1. Profile':'1. प्रोफाइल'}</span><span className={'text-xs '+(step===2?'font-bold text-violet-800':'text-slate-500')} aria-current={step===2?'step':undefined}>{en?'2. Contact & consent':'2. संपर्क व सहमति'}</span></div>}<p className="text-xs text-slate-600">{en?'Required fields are marked with *':'* चिह्नित विवरण अनिवार्य हैं।'}</p></div>
    {legacyEmail&&<p role="status" className="rounded-lg bg-violet-50 p-2 text-xs text-violet-900">{en?'Email registration currently supports school classes 6–12 and requires approval. For competitive registration, go back and choose Google if available.':'ईमेल पंजीकरण अभी कक्षा 6–12 के लिए है और स्वीकृति आवश्यक है। प्रतियोगी पंजीकरण के लिए वापस जाकर उपलब्ध होने पर Google चुनें।'}</p>}
    {showProfile&&<>
    <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-3">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-white">{emailMode?<ShieldCheck className="h-4 w-4 text-violet-700"/>:<ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true"/>}</span>
      <div className="min-w-0"><p className="flex items-center gap-1 text-[13px] font-bold text-emerald-900"><ShieldCheck className="h-4 w-4"/>{emailMode?(en?'Email registration — OTP required':'ईमेल पंजीकरण — OTP आवश्यक'):(en?'Google account verified':'Google खाता सत्यापित')}</p><p className="text-xs text-slate-700">{en?'School identity is not verified. Enter your own details.':'विद्यालय पहचान सत्यापित नहीं है। अपना विवरण भरें।'}</p></div>
    </div>
    <label className={field}>{en?'Full name':'पूरा नाम'} <span aria-hidden="true" className="text-rose-600">*</span><input className={input} required maxLength={120} autoComplete="name" placeholder={en?'Enter your full name':'अपना पूरा नाम दर्ज करें'} value={name} onChange={e=>setName(e.target.value)}/></label>
    {universalEnabled&&<label className={field}>{en?'Current education / class':'वर्तमान शिक्षा / कक्षा'}<select className={input} value={education==='school'?grade:education==='higher'?course:''} onChange={e=>{const v=e.target.value;setConsent(false);setError('');if(['6','7','8','9','10','11','12'].includes(v)){setEducation('school');setGrade(v);}else if(['Graduation','Post Graduation'].includes(v)){setEducation('higher');setCourse(v);}else{setEducation('');}}}><option value="">{legacyEmail?(en?'Select class (required)':'कक्षा चुनें (अनिवार्य)'):(en?'Not applicable / select class':'लागू नहीं / कक्षा चुनें')}</option>{enabledCategories.includes('school')&&['6','7','8','9','10','11','12'].map(g=><option key={g} value={g}>{en?'Class ':'कक्षा '}{g}</option>)}{enabledCategories.includes('higher')&&<><option value="Graduation">{en?'Graduation':'स्नातक'}</option><option value="Post Graduation">{en?'Post Graduation':'स्नातकोत्तर'}</option></>}</select></label>}
    {schoolMode&&<div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
      {!universalEnabled&&<label className={field}>{en?'Class':'कक्षा'} *<select className={input} value={grade} onChange={e=>setGrade(e.target.value)}>{['6','7','8','9','10','11','12'].map(g=><option key={g} value={g}>{en?'Class ':'कक्षा '}{g}</option>)}</select></label>}
      {universalEnabled&&!legacyEmail&&<label className={field}>{en?'Education board (optional)':'शिक्षा बोर्ड (वैकल्पिक)'}<select className={input} value={board} onChange={e=>setBoard(e.target.value)}><option value="">{en?'Select board':'बोर्ड चुनें'}</option>{['HBSE','CBSE','ICSE','NIOS','Other'].map(x=><option key={x}>{x}</option>)}</select></label>}
      <label className={field}>{en?(universalEnabled&&!legacyEmail?'School (optional)':'School *'):(universalEnabled&&!legacyEmail?'विद्यालय (वैकल्पिक)':'विद्यालय *')}<input className={input} required={!universalEnabled||legacyEmail} maxLength={160} placeholder={en?'Enter school name':'विद्यालय का नाम'} value={school} onChange={e=>setSchool(e.target.value)}/></label>
      <label className={field}>{en?(universalEnabled&&!legacyEmail?'Roll number (optional)':'Roll number *'):(universalEnabled&&!legacyEmail?'रोल नंबर (वैकल्पिक)':'रोल नंबर *')}<input className={input} required={!universalEnabled||legacyEmail} maxLength={40} placeholder={en?'Enter roll number':'रोल नंबर दर्ज करें'} value={roll} onChange={e=>setRoll(e.target.value)}/></label>
    </div>}
    {universalEnabled&&enabledCategories.includes('competitive')&&<div className="min-w-0 rounded-xl border border-violet-200 p-3"><button type="button" aria-expanded={examsOpen} onClick={()=>setExamsOpen(x=>!x)} className="flex min-h-10 w-full items-center justify-between gap-2 text-left text-sm font-semibold text-violet-950"><span>{en?'Target examinations (optional)':'लक्षित परीक्षाएँ (वैकल्पिक)'}</span><span>{exams.length} · {examsOpen?'▲':'▼'}</span></button>{examsOpen&&<fieldset className="min-w-0 space-y-2"><div className="flex items-center justify-between gap-2 text-xs text-slate-600"><span>{en?'Choose one or more':'एक या अधिक परीक्षाएँ चुनें'}</span><span aria-live="polite" className="font-semibold text-violet-800">{exams.length} {en?'selected':'चयनित'}</span></div><div className="mt-1.5 grid grid-cols-2 gap-1 min-[400px]:grid-cols-3">{examOptions.map(x=><label key={x} className={'flex min-h-10 min-w-0 cursor-pointer items-center gap-1 rounded-lg border px-1.5 py-1 text-xs font-medium leading-tight text-slate-900 '+(exams.includes(x)?'border-violet-600 bg-violet-50':'border-slate-200 bg-white')}><input type="checkbox" className="h-4 w-4 shrink-0 accent-violet-800" checked={exams.includes(x)} onChange={e=>{setExams(current=>e.target.checked?(current.length<11?[...current,x]:current):current.filter(item=>item!==x));setError('');}}/><span className="break-words">{examTargetLabel(x)}</span></label>)}</div>{(publicExams.loading||publicExams.error)&&<p role="status" className="text-xs text-slate-600">{en?'Exam list loading or unavailable. Refresh if needed.':'परीक्षा सूची लोड हो रही है या उपलब्ध नहीं है।'}</p>}<p className="text-xs leading-relaxed text-slate-600">{en?'The first selected exam is your primary exam. All selected exams appear in your test catalogue.':'पहली चुनी गई परीक्षा मुख्य परीक्षा होगी। सभी चयनित परीक्षाओं के टेस्ट उपलब्ध होंगे।'}</p></fieldset>}</div>}
    {universalEnabled&&category==='higher'&&<div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><label className={field}>{en?'Course / level':'पाठ्यक्रम / स्तर'}<input readOnly className={input} value={course}/></label><label className={field}>{en?'College / University (optional)':'कॉलेज / विश्वविद्यालय (वैकल्पिक)'}<input maxLength={160} className={input} value={institution} onChange={e=>setInstitution(e.target.value)}/></label></div>}
    {universalEnabled&&category==='general'&&enabledCategories.includes('general')&&<label className={field}>{en?'Learning interest (optional)':'अध्ययन रुचि (वैकल्पिक)'}<input maxLength={160} className={input} value={interest} onChange={e=>setInterest(e.target.value)}/></label>}
    {universalEnabled&&<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <label className={field}>{en?'State / UT':'राज्य / केंद्रशासित प्रदेश'} <span className="text-rose-600">*</span><select required className={input} value={state} onChange={e=>{setState(e.target.value);setDistrict('');setDistrictMode('list');}}><option value="">{en?'Select state / UT':'राज्य चुनें'}</option>{indiaStates.map(x=><option key={x} value={x}>{x}</option>)}</select></label>
      <label className={field}>{en?'District':'जिला'} <span className="text-rose-600">*</span><select required className={input} disabled={!state} value={district&&!(indiaDistricts[state]||[]).includes(district)?'__other':districtMode==='other'?'__other':district} onChange={e=>{setDistrictMode(e.target.value==='__other'?'other':'list');setDistrict(e.target.value==='__other'?'':e.target.value);}}><option value="">{en?'Select district':'जिला चुनें'}</option>{(indiaDistricts[state]||[]).map(x=><option key={x} value={x}>{x}</option>)}<option value="__other">{en?'Other / not listed':'अन्य / सूची में नहीं'}</option></select>{districtMode==='other'&&<input required className={input} maxLength={80} value={district} onChange={e=>setDistrict(e.target.value)} placeholder={en?'District name only':'केवल जिले का नाम'}/>}</label>
      <label className={field}>{en?'Area type':'क्षेत्र का प्रकार'} <span className="text-rose-600">*</span><select required className={input} value={areaType} onChange={e=>{setAreaType(e.target.value);setLocalityName('');}}><option value="">{en?'Select village / town / city':'गाँव / कस्बा / शहर चुनें'}</option><option value="village">{en?'Village':'गाँव'}</option><option value="town">{en?'Town':'कस्बा'}</option><option value="city">{en?'City':'शहर'}</option></select></label>
      {areaType&&<label className={field}>{areaType==='village'?(en?'Village name':'गाँव का नाम'):areaType==='town'?(en?'Town name':'कस्बे का नाम'):(en?'City name':'शहर का नाम')} <span className="text-rose-600">*</span><input required maxLength={160} className={input} value={localityName} onChange={e=>setLocalityName(e.target.value)} placeholder={en?'Enter locality name only':'केवल स्थान का नाम लिखें'}/></label>}
      <p className="text-xs text-slate-600 sm:col-span-2">{en?'For regional study resources. No street address or GPS location is needed.':'क्षेत्रीय अध्ययन सामग्री के लिए। पूरा पता या GPS स्थान आवश्यक नहीं है।'}</p>
      {!enabledCategories.includes(category)&&<p role="status" className="text-xs text-violet-800 sm:col-span-2">{legacyEmail?(en?'Select your current class to continue.':'आगे बढ़ने के लिए अपनी कक्षा चुनें।'):(en?'Select your current class or at least one target exam to continue.':'आगे बढ़ने के लिए अपनी कक्षा या कम से कम एक परीक्षा चुनें।')}</p>}
      {district.trim()&&!regionValid&&<p role="alert" className="text-xs text-rose-700 sm:col-span-2">{en?'Enter a valid district name only.':'केवल जिले का मान्य नाम लिखें।'}</p>}
    </div>}

    </>}
    {showContact&&<>
    {!singlePage&&<div className="rounded-lg bg-slate-50 px-2 py-1.5 text-xs leading-snug"><p className="font-bold text-slate-900">{name}</p><p className="text-slate-700">{en?'Learning profile':'अध्ययन प्रोफाइल'}{category==='school'?' · '+(en?'Class ':'कक्षा ')+grade:category==='higher'?' · '+course:''}{exams.length?' · '+exams.join(', '):''}</p></div>}
    {universalEnabled&&<fieldset className="space-y-1.5 rounded-xl border border-violet-200 bg-white p-3">
      <legend className="px-1 text-sm font-bold text-[#4c1d95]">{en?'Required educational contact':'आवश्यक शैक्षणिक संपर्क'}</legend>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <label className={field}>{emailMode?(en?'Registration email':'पंजीकरण ईमेल'):(en?'Verified Google email':'सत्यापित Google ईमेल')} <input className={input+' bg-slate-50'} readOnly value={emailRegistration?.email||user?.email||''} type="email"/></label>
      <label className={field}>{en?'Mobile number':'मोबाइल नंबर'} <span className="text-rose-600">*</span><div className="mt-1 flex items-center gap-2"><span className="flex items-center gap-1 rounded-lg bg-violet-100 px-2 py-2.5 text-sm font-bold text-[#4c1d95]"><Phone className="h-4 w-4" aria-hidden="true"/>+91</span><input type="tel" inputMode="numeric" autoComplete="off" required pattern="[6-9][0-9]{9}" maxLength={10} className={input.replace('mt-0.5 ','')} value={mobile} onChange={e=>{setMobile(e.target.value.replace(/\D/g,'').slice(0,10));setConsent(false);setWhatsappConsent(false);}} placeholder={en?'10-digit number':'10 अंकों का नंबर'}/></div></label>
      </div>
      {category!=='school'&&<fieldset className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-800"><legend className="sr-only">{en?'Number owner':'नंबर का स्वामी'}</legend><label className="flex items-center gap-1.5"><input type="radio" name="ksol-contact-owner" required checked={contactKind==='adult_self'} onChange={()=>{setContactKind('adult_self');setConsent(false);setWhatsappConsent(false);}}/>{en?'My number (18+)':'मेरा नंबर (18+)'}</label><label className="flex items-center gap-1.5"><input type="radio" name="ksol-contact-owner" required checked={contactKind==='guardian'} onChange={()=>{setContactKind('guardian');setConsent(false);setWhatsappConsent(false);}}/>{en?'Parent / guardian':'अभिभावक'}</label></fieldset>}
      <p className="text-xs text-slate-600">{en?'Students under 18 must enter their parent or guardian’s mobile number.':'18 वर्ष से कम आयु के विद्यार्थी माता-पिता या अभिभावक का मोबाइल नंबर दर्ज करें।'}</p>
    </fieldset>}
    {universalEnabled&&!legacyEmail&&<label className="flex min-w-0 cursor-pointer items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2">
      <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#128c7e] text-white"><svg viewBox="0 0 24 24" fill="none" className="h-6 w-6"><path d="M4 20l1.1-4.1A8.8 8.8 0 1 1 8.2 19L4 20Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><path d="M8.2 7.9c.3-.3.8-.2 1 .2l1 2.1c.1.3 0 .5-.5 1 .7 1.4 1.6 2.3 3.2 2.9.4-.5.7-.9 1-.8l2.1 1c.4.2.4.6.2 1-.6 1.1-1.5 1.3-2.6 1-3.4-1-6.2-3.8-6.4-6.6 0-.8.3-1.4 1-1.8Z" fill="currentColor"/></svg></span>
      <span className="min-w-0 flex-1 text-xs leading-snug text-emerald-950"><span className="block text-sm font-bold">{en?'WhatsApp updates (optional)':'WhatsApp अपडेट (वैकल्पिक)'}</span>{en?'I agree to study and exam invitations. Group members may see my number; opt out in settings.':'अध्ययन व परीक्षा आमंत्रण के लिए सहमत हूँ। समूह में नंबर दिख सकता है; सेटिंग्स से बंद करें।'}</span>
      <input type="checkbox" checked={whatsappConsent} disabled={!contactValid} onChange={e=>setWhatsappConsent(e.target.checked)} className="h-5 w-5 shrink-0 accent-emerald-700"/>
    </label>}
    {emailRegistration&&<fieldset disabled={busy} className="space-y-2 rounded-xl border border-violet-200 p-3"><legend className="px-1 text-sm font-bold text-violet-950">{en?'Email OTP & KSOL password':'ईमेल OTP और KSOL पासवर्ड'}</legend><MailCode en={en} email={emailRegistration.email} code={emailCode} setCode={setEmailCode} status={emailRegistration.status} kind="signup"/><label className={field}>{en?'Create password':'पासवर्ड बनाएँ'} *<input required type={emailShow?'text':'password'} autoComplete="new-password" minLength={8} maxLength={72} className={input} value={emailPassword} onChange={e=>setEmailPassword(e.target.value)}/></label><label className={field}>{en?'Confirm password':'पासवर्ड की पुष्टि'} *<input required type={emailShow?'text':'password'} autoComplete="new-password" minLength={8} maxLength={72} className={input} value={emailRepeat} onChange={e=>setEmailRepeat(e.target.value)}/></label><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={emailShow} onChange={e=>setEmailShow(e.target.checked)}/>{en?'Show passwords':'पासवर्ड दिखाएँ'}</label><p className="text-xs text-slate-600">{en?'8 or more characters including a letter and a number.':'कम से कम 8 अक्षर, एक अंग्रेजी अक्षर और एक अंक।'}</p></fieldset>}
    <div className="space-y-1.5 border-t border-slate-200 pt-1.5">
      <p className="text-[13px] font-semibold leading-relaxed text-violet-800"><a className="underline underline-offset-2" href={publicHref('privacy-policy')} target="_blank" rel="noopener noreferrer">{en?'Privacy policy':'गोपनीयता नीति'}</a> · <a className="underline underline-offset-2" href={publicHref('terms-and-conditions')} target="_blank" rel="noopener noreferrer">{en?'Terms':'नियम'}</a> · <a className="underline underline-offset-2" href={publicHref('child-safety')} target="_blank" rel="noopener noreferrer">{en?'Child safety':'बाल सुरक्षा'}</a></p>
      <label className="flex cursor-pointer items-start gap-2 text-xs leading-snug text-slate-700"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-violet-800" required checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>{universalEnabled?(en?'I confirm that I am the authorized adult owner of this number, permit essential account contact and accept the privacy policy and terms.':'मैं नंबर का अधिकृत वयस्क स्वामी हूँ और आवश्यक खाता संपर्क, गोपनीयता नीति एवं नियम स्वीकार करता/करती हूँ।'):(en?'I accept the privacy policy and terms, with my guardian if under 18.':'मैं गोपनीयता नीति व नियम स्वीकार करता/करती हूँ; नाबालिग होने पर अभिभावक के साथ।')}</span></label>
    </div>
    </>}
    {error&&<p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    <div className="flex items-center gap-2">
    {emailRegistration&&(singlePage||step===1)&&<button type="button" disabled={busy} onClick={emailRegistration.onBack} className="min-h-[48px] rounded-xl border border-slate-300 px-4 text-sm font-bold">{en?'Back':'पीछे'}</button>}
    {!singlePage&&step>1&&<button type="button" disabled={busy} onClick={back} className="min-h-[48px] shrink-0 rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700">{en?'Back':'पीछे'}</button>}
    {!singlePage&&step===1?<button type="button" disabled={!stepOneValid} onClick={next} className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-800 to-violet-600 px-4 py-2.5 text-base font-bold text-white disabled:opacity-60">{en?'Continue':'आगे बढ़ें'}<ArrowRight className="h-5 w-5" aria-hidden="true"/></button>:<button type="submit" disabled={busy||!acceptedTerms||!valid||!contactValid||(universalEnabled&&(!regionValid||!areaValid))||(emailMode&&(emailCode.length!==6||emailPassword.length<8||emailPassword!==emailRepeat))} className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-800 to-violet-600 px-4 py-3 text-base font-bold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60">{busy?(en?'Submitting…':'जमा हो रहा है…'):(en?'Complete registration':'पंजीकरण पूरा करें')}<ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true"/></button>}
    </div>
  </form>;
}
