import {MailCode,Recovery,mailCall,useMailStatus} from './StudentMail'
import {normalizeIndianMobile} from '../lib/supabase'
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { X, UserRound, LogOut, ShieldCheck, GraduationCap, School, Eye, EyeOff, ArrowLeft, ArrowRight, CheckCircle2, MapPin, LockKeyhole, BookOpen } from 'lucide-react';
const StudentDashboard=React.lazy(()=>import('./StudentDashboard').then(m=>({default:m.StudentDashboard})));
import { publicHref } from '../data/publicInfo';
import {requireSupabase} from '../lib/supabase';
import {LegacyStudentGoogleVerification,legacyGoogleVerificationEnabled,legacyLinkPending,clearLegacyLink,hasVerifiedGoogle} from './LegacyStudentGoogleVerification';
import {GoogleMark} from './GoogleMark';
import {GoogleStudentRegistration,googleStudentEnabled,startStudentGoogle,clearStudentGoogleCallback,studentGoogleCallbackPending,studentPasswordOnboardingPending} from './GoogleStudentRegistration';

type AuthModalProps = { isOpen: boolean; initialMode?: 'login' | 'register'; onClose: (outcome?: 'success' | 'cancel') => void };

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, initialMode = 'login', onClose }) => {
  const { language } = useLanguage();
  const { user, profile, profileLoading, configured, isAdmin, adminLoading, loading, signInWithMobile, signOut } = useAuth();
  const [legacyCheck,setLegacyCheck]=useState(false);
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [registrationStep, setRegistrationStep] = useState(initialMode==='register'?0:1);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [studentName, setStudentName] = useState('');
  const [studentClass, setStudentClass] = useState<'6' | '7' | '8' | '9' | '10' | '11' | '12'>('10');
  const [classMenuOpen, setClassMenuOpen] = useState(false);
  const [rollNo, setRollNo] = useState('');
  const [schoolName, setSchoolName] = useState('Govt Girls High School, Dhanger');
  const [otherSchool, setOtherSchool] = useState('');
  const [country, setCountry] = useState('India');
  const [state, setState] = useState('Haryana');
  const [district, setDistrict] = useState('');
  const [areaType, setAreaType] = useState<'' | 'village' | 'city' | 'town'>('');
  const [localityName, setLocalityName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const mail=useMailStatus(isOpen&&configured)
  const [code,setCode]=useState('')
  const [mobile,setMobile]=useState('')
  const [guardianAuthorized,setGuardianAuthorized]=useState(false)
  const en = language === 'en';

  React.useEffect(() => {
    if (isOpen) { setPassword(''); setConfirmPassword(''); setShowPassword(false); setShowConfirmPassword(false); setCode(''); setMobile(''); setGuardianAuthorized(false); setMode(initialMode); setRegistrationStep(initialMode==='register'?0:1); setError(''); setMessage(''); }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;
  const completingRegistration=googleStudentEnabled&&!!user&&!profile&&!isAdmin&&!legacyCheck&&!legacyLinkPending();
  const compactAuth=completingRegistration||!user||(legacyGoogleVerificationEnabled&&!!user&&(legacyLinkPending()||legacyCheck||(!isAdmin&&profile?.approval_status==='approved'&&profile.account_status==='active'&&!profile.deleted_at&&!hasVerifiedGoogle(user))));

  const googleLogin=async()=>{setBusy(true);setError('');try{try{const report=/^#report-([a-f0-9]{64})$/.exec(window.location.hash);if(/^\/results\/?$/.test(window.location.pathname)&&report)sessionStorage.setItem('ksol.pending-private-report',JSON.stringify({token:report[1],expires:Date.now()+15*60*1000}));else sessionStorage.removeItem('ksol.pending-private-report');}catch{/* Sign-in remains available. */}await startStudentGoogle();}catch{setError(en?'Google sign-in unavailable. Try again.':'Google लॉगिन उपलब्ध नहीं है। फिर प्रयास करें।');setBusy(false);}};
  const switchMode = (nextMode: 'login' | 'register') => {
    if(busy)return;
    setMode(nextMode);
    setCode('');setPassword('');setConfirmPassword('');setShowPassword(false);setShowConfirmPassword(false);
    setRegistrationStep(nextMode==='register'?0:1);
    setError('');
    setMessage('');
  };

  const nextRegistrationStep = () => {
    setError('');
    if (registrationStep === 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier.trim())) {
      setError(en?'Enter a valid email address.':'मान्य ईमेल पता दर्ज करें।');return;
    }
    if (registrationStep === 1) {
      if (!studentName.trim() || !rollNo.trim() || (schoolName === 'Other' && !otherSchool.trim())) {
        setError(en ? 'Please complete your name, roll number and school details.' : 'कृपया नाम, रोल नंबर और विद्यालय का विवरण भरें।');
        return;
      }
    }
    if (registrationStep === 2) {
      if (!country.trim() || !state.trim() || !district.trim() || !areaType || !localityName.trim() || localityName.trim().length>160 || /[@/\u0000-\u001f\u007f]/.test(localityName)) {
        setError(en ? 'Select state, district, area type and locality name.' : 'राज्य, जिला, क्षेत्र का प्रकार और स्थान का नाम भरें।');
        return;
      }
      if (pinCode && !/^\d{6}$/.test(pinCode)) {
        setError(en ? 'PIN Code must contain 6 digits.' : 'PIN Code में 6 अंक होने चाहिए।');
        return;
      }
    }
    setRegistrationStep(step => Math.min(3, step + 1));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if(busy)return;
    setError('');
    setMessage('');
    if (mode === 'register') {
      if (registrationStep < 3) {
        nextRegistrationStep();
        return;
      }
      if (!['village','town','city'].includes(areaType)||!localityName.trim()||localityName.trim().length>160||/[@/\u0000-\u001f\u007f]/.test(localityName)) {setError(en?'Select area type and enter the locality name.':'क्षेत्र चुनें और उसका नाम दर्ज करें।');return;}
      if (!identifier.trim()) {
        setError(en ? 'Enter your email ID.' : 'Email ID दर्ज करें।');
        return;
      }
      if (!/^[6-9][0-9]{9}$/.test(mobile)||!guardianAuthorized) {
        setError(en?'Enter an authorized guardian’s 10-digit Indian mobile number.':'अधिकृत अभिभावक का 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें और सहमति दें।');return;
      }
      if (password.length < 8) {
        setError(en ? 'Password must be at least 8 characters.' : 'पासवर्ड कम-से-कम 8 अक्षरों का होना चाहिए।');
        return;
      }
      if (!/^[0-9]{6}$/.test(code)) {
        setError(en?'Enter the six-digit email OTP.':'ईमेल का छह अंकों वाला OTP दर्ज करें।');return;
      }
      if (password !== confirmPassword) {
        setError(en ? 'Passwords do not match.' : 'दोनों पासवर्ड मेल नहीं खाते।');
        return;
      }
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithMobile(identifier, password);
        if(legacyGoogleVerificationEnabled){
          // Optional rollout: a verification-service error must not lock out a valid student.
          try{
            const client=requireSupabase();
            const {data,error:identityError}=await client.auth.getUser();
            if(!identityError&&data.user&&!hasVerifiedGoogle(data.user)){
              const {data:ownProfile,error:profileError}=await client.from('student_profiles').select('user_id,approval_status,account_status,deleted_at').eq('user_id',data.user.id).maybeSingle();
              const {data:staff,error:staffError}=await client.from('user_roles').select('role').eq('user_id',data.user.id).in('role',['admin','super_admin','teacher']).limit(1).maybeSingle();
              if(!profileError&&!staffError&&!staff&&ownProfile?.approval_status==='approved'&&ownProfile.account_status==='active'&&!ownProfile.deleted_at){setLegacyCheck(true);return;}
            }
          }catch{/* Existing successful sign-in remains usable during optional rollout. */}
        }
        onClose('success');
      } else {
        if(mail?.ready){
          if(!mail.signup||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password)||new TextEncoder().encode(password).length>72)throw Error(en?'Use a letter and a number, with a maximum of 72 bytes.':'पासवर्ड में अंग्रेजी अक्षर और अंक रखें। अधिकतम 72 बाइट।')
          const result=await mailCall({op:'check',kind:'signup',email:identifier,code,password,profile:{
            mobile_number:normalizeIndianMobile(mobile),guardian_authorized:guardianAuthorized,full_name:studentName,student_class:studentClass,roll_no:rollNo,
            school_name:schoolName==='Other'?otherSchool:schoolName,country,state,district,area_type:areaType,locality_name:localityName,pin_code:pinCode
          }})
          if(!result.ok)throw Error(en?'Check your OTP and details, or sign in if already registered.':'OTP और विवरण जाँचें। खाता पहले से है तो लॉगिन करें।')
          setCode('')
          setMessage(result.approved===true
            ? (en?'Registration approved. Sign in with your email and password.':'पंजीकरण स्वीकृत। ईमेल और पासवर्ड से लॉगिन करें।')
            : (en?'Account created. Approval is pending; sign in after approval.':'खाता बन गया है। स्वीकृति लंबित है; स्वीकृति के बाद लॉगिन करें।'));
        }else throw Error(en?"Registration unavailable":"पंजीकरण उपलब्ध नहीं है")
        setMode('login');
        setRegistrationStep(1);
        setPassword('');
        setConfirmPassword('');
        setMobile('');setGuardianAuthorized(false);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : (en ? 'Something went wrong.' : 'कुछ त्रुटि हुई।'));
    } finally {
      setBusy(false);
    }
  };

  const inputClass = 'w-full min-w-0 min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-500 focus:border-violet-600 focus:ring-2 focus:ring-violet-600/10 sm:rounded-xl sm:px-3.5 sm:py-2.5';
  const labelClass = 'mb-1 block text-xs font-semibold text-slate-800';
  const stepTitles = en ? ['Personal & Academic', 'Location Details', 'Account Security'] : ['व्यक्तिगत व शैक्षणिक', 'स्थान विवरण', 'खाता सुरक्षा'];

  return (
    <div className={"fixed inset-0 z-[70] flex items-center justify-center bg-violet-950/65 backdrop-blur-md "+(compactAuth?"p-2 sm:p-4":"p-0 sm:p-4")} role="dialog" aria-modal="true" aria-label={en ? 'Student account' : 'विद्यार्थी खाता'}>
      <div className={"relative flex w-full flex-col overflow-hidden bg-white shadow-2xl sm:min-h-0 sm:max-h-[92dvh] sm:flex-row sm:rounded-[1.5rem] "+(compactAuth?"max-h-[calc(100dvh-1rem)] min-h-0 rounded-2xl sm:max-h-[92dvh] "+(completingRegistration||(!user&&mode==='register'&&registrationStep>0)?"max-w-[640px]":"max-w-[440px]")+"":"min-h-[100dvh] max-h-[100dvh] sm:max-h-[92dvh] max-w-6xl")}>
        <button onClick={() => {if(studentPasswordOnboardingPending(user?.id)){void signOut().then(()=>{clearStudentGoogleCallback();onClose('cancel');}).catch(()=>setError(en?'Sign out failed. Please try again.':'लॉगआउट नहीं हुआ। फिर प्रयास करें।'));return;}clearStudentGoogleCallback();onClose('cancel');}} className={"absolute right-3 top-3 z-30 rounded-full p-2.5 ring-1 transition "+(compactAuth?"bg-white/15 text-white ring-white/40 hover:bg-white/25":"bg-white/15 text-white ring-white/30 hover:bg-white/25")} aria-label="Close"><X className="h-5 w-5" /></button>

        {!user && !compactAuth && <aside className="relative hidden w-[30%] shrink-0 flex-col justify-between overflow-hidden bg-gradient-to-br from-[#4c1d95] via-[#5b21b6] to-[#7c3aed] p-6 text-white lg:flex">
          <div className="absolute -right-20 -top-16 h-64 w-64 rounded-full border-[36px] border-white/5" />
          <div className="absolute -bottom-24 -left-20 h-72 w-72 rounded-full border-[42px] border-white/5" />
          <div className="relative">
            <div className="mb-7 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25"><GraduationCap className="h-8 w-8" /></div>
            <p className="text-[10px] font-bold uppercase tracking-[.22em] text-violet-200">KRISHAN SIR • ONLINE LEARNING</p>
            <h2 className="mt-4 text-3xl font-black leading-tight">{mode === 'login' ? (en ? 'Welcome back!' : 'वापसी पर स्वागत है!') : (en ? 'Start your learning journey' : 'अपनी सीखने की यात्रा शुरू करें')}</h2>
            <p className="mt-4 text-sm leading-6 text-blue-100">{en ? 'Learn with clarity. Practice with purpose. Improve every day.' : 'समझ के साथ सीखें। अभ्यास करें। हर दिन बेहतर बनें।'}</p>
            <div className="mt-8 space-y-4 text-sm text-blue-50">
              <div className="flex items-center gap-3"><BookOpen className="h-5 w-5 text-violet-200" />{en ? 'Class-wise study resources' : 'कक्षा के अनुसार अध्ययन सामग्री'}</div>
              <div className="flex items-center gap-3"><GraduationCap className="h-5 w-5 text-violet-200" />{en ? 'Online tests and practice' : 'ऑनलाइन टेस्ट और अभ्यास'}</div>
              <div className="flex items-center gap-3"><ShieldCheck className="h-5 w-5 text-violet-200" />{en ? 'Secure student account' : 'सुरक्षित विद्यार्थी खाता'}</div>
            </div>
          </div>
          <p className="relative text-xs text-blue-200">Learn • Practice • Improve • Succeed</p>
        </aside>}

        <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#faf7ff]">
          {compactAuth?<header data-testid="ksol-compact-registration-header" className="shrink-0 border-b-2 border-orange-400 bg-gradient-to-r from-violet-950 to-violet-800 px-3 py-2.5 pr-14 text-white sm:px-4 sm:pr-14">
            <div className="flex items-center gap-3"><img src={import.meta.env.BASE_URL+'images/ksol-round.png'} alt="KSOL" className="h-10 w-10 shrink-0 rounded-full bg-white object-contain ring-2 ring-orange-400"/><div className="min-w-0"><p className="text-[10px] font-bold tracking-wide !text-orange-200">KRISHAN SIR ONLINE LEARNING</p><h2 className="mt-0.5 text-lg font-bold leading-tight !text-white">{completingRegistration?(en?'Create Your Account':'अपना खाता बनाएँ'):user?(en?'Verify Your Account':'खाता सत्यापित करें'):mode==='login'?(en?'Student Login':'विद्यार्थी लॉगिन'):(en?'Create Your Account':'अपना खाता बनाएँ')}</h2></div></div>
          </header>:<header className="shrink-0 bg-gradient-to-r from-violet-800 to-violet-600 px-4 pb-4 pt-4 pr-16 text-white sm:px-7 sm:pb-5 sm:pt-5 sm:pr-16">
            <div className={"flex items-center gap-3 "+(completingRegistration?"":"sm:hidden")}>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><GraduationCap className="h-6 w-6" /></div>
              <div><p className="text-[9px] font-bold tracking-[.18em] text-violet-100">KRISHAN SIR</p><p className="text-sm font-extrabold">ONLINE LEARNING</p></div>
            </div>
            <p className="mt-3 text-xs font-bold uppercase tracking-[.16em] text-violet-200">{completingRegistration ? (en ? 'ACCOUNT REGISTRATION' : 'खाता पंजीकरण') : user ? (en ? 'Student Portal' : 'विद्यार्थी पोर्टल') : (en ? 'Your learning space' : 'आपका अध्ययन पोर्टल')}</p>
            <h2 className="mt-1 text-[26px] font-bold leading-tight !text-white">{completingRegistration ? (en ? 'Create Your Account' : 'अपना खाता बनाएँ') : user ? (en ? 'Student Dashboard' : 'विद्यार्थी डैशबोर्ड') : mode === 'login' ? (en ? 'Sign in to continue' : 'लॉगिन करके आगे बढ़ें') : (en ? 'Create student account' : 'विद्यार्थी खाता बनाएँ')}</h2>
            <p className="mt-1 text-sm leading-relaxed !text-blue-100">{completingRegistration ? (en ? 'Learn • Practice • Achieve' : 'सीखें • अभ्यास करें • आगे बढ़ें') : user ? (en ? 'Your learning, progress and results in one place.' : 'आपकी पढ़ाई, प्रगति और परिणाम एक ही जगह।') : mode === 'login' ? (en ? 'Access your classes, tests and learning progress.' : 'अपनी कक्षाओं, टेस्ट और अध्ययन प्रगति तक पहुँचें।') : (en ? 'A few simple steps to set up your account.' : 'अपना खाता बनाने के लिए कुछ आसान चरण।')}</p>
          </header>}

          <div className={"min-h-0 overflow-y-auto overscroll-contain "+(compactAuth?"flex-auto bg-gradient-to-b from-violet-50/80 to-white p-2.5 sm:p-4":"flex-1 px-3 pb-4 pt-3 sm:px-6 sm:pb-5 sm:pt-3")}>
            {!configured && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{en ? 'Supabase environment variables are not configured for this deployment yet.' : 'इस deployment में Supabase environment variables अभी configure नहीं हैं।'}</p>}

            {legacyGoogleVerificationEnabled&&(legacyLinkPending()||legacyCheck)&&(loading||profileLoading||adminLoading)? <p role="status">{en?'Checking student account…':'विद्यार्थी खाते की जाँच हो रही है…'}</p> : legacyGoogleVerificationEnabled&&user&&(legacyLinkPending()||legacyCheck||(!isAdmin&&profile?.approval_status==='approved'&&profile.account_status==='active'&&!profile.deleted_at&&!hasVerifiedGoogle(user))) ? <LegacyStudentGoogleVerification en={en} onDone={()=>{clearLegacyLink();setLegacyCheck(false);onClose('success');}}/> : googleStudentEnabled&&studentGoogleCallbackPending()&&loading ? <p role="status">{en?'Checking sign-in…':'लॉगिन की जाँच हो रही है…'}</p> : googleStudentEnabled&&user&&(!profile||studentGoogleCallbackPending()) ? <GoogleStudentRegistration en={en} onDone={()=>{clearStudentGoogleCallback();onClose('success');}}/> : user ? (
              <div className="space-y-5">
                {adminLoading ? <p className="rounded-xl bg-slate-100 p-3 text-xs text-slate-500">Admin role जाँचा जा रहा है…</p> : isAdmin ? <p className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">Admin access verified / एडमिन अनुमति सत्यापित</p> : null}
                <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-violet-700">{en ? 'Your learning overview' : 'आपकी पढ़ाई का संक्षिप्त विवरण'}</p><h3 className="mt-1 text-lg font-extrabold text-slate-900">{en ? 'Keep learning, keep improving!' : 'सीखते रहें, आगे बढ़ते रहें!'}</h3><p className="mt-1 text-sm text-slate-500">{en ? 'Your tests, progress and results in one place.' : 'आपके टेस्ट, प्रगति और परिणाम एक ही स्थान पर।'}</p></div><div className="inline-flex w-fit items-center gap-2 rounded-xl border border-sky-100 bg-white px-3 py-2 text-xs font-semibold text-sky-900 shadow-sm"><School className="h-4 w-4" />{profile?.school_name || (en ? 'Student Portal' : 'विद्यार्थी पोर्टल')}</div></div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5"><React.Suspense fallback={<p role="status" className="sr-only">{en?'Loading dashboard…':'डैशबोर्ड लोड हो रहा है…'}</p>}><StudentDashboard /></React.Suspense></div>
                <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-slate-500"><ShieldCheck className="mr-1 inline h-4 w-4 text-emerald-700" />{en ? 'Your student session is secure.' : 'आपका विद्यार्थी सत्र सुरक्षित है।'}</p><button onClick={async () => { await signOut(); setMessage(en ? 'Signed out.' : 'लॉगआउट हो गया।'); }} className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-sm font-bold text-rose-700 transition hover:bg-rose-50"><LogOut className="h-4 w-4" />{en ? 'Sign out' : 'लॉगआउट'}</button></div>
              </div>
            ) : (
              <div className="mx-auto w-full max-w-3xl">
                <div className="mb-3 rounded-xl border border-violet-100 bg-violet-50 p-1">
                  <div className="grid grid-cols-2 gap-1">
                    <button type="button" onClick={() => switchMode('login')} className={`min-h-11 rounded-lg px-3 py-2 text-sm font-bold transition ${mode === 'login' ? 'bg-[#4c1d95] text-white shadow' : 'text-slate-500 hover:bg-slate-50'}`}>{en ? 'Student Login' : 'विद्यार्थी लॉगिन'}</button>
                    <button type="button" onClick={() => switchMode('register')} className={`min-h-11 rounded-lg px-3 py-2 text-sm font-bold transition ${mode === 'register' ? 'bg-[#4c1d95] text-white shadow' : 'text-slate-500 hover:bg-slate-50'}`}>{en ? 'New Registration' : 'नया पंजीकरण'}</button>
                  </div>
                </div>

                {mode === 'login' ? (
                  <div className="rounded-xl border border-violet-100 bg-white p-3 shadow-sm sm:p-4"><form id="ksol-password-login" aria-busy={busy} onSubmit={handleSubmit}>
                    <div className="mb-3 flex flex-col items-center gap-1.5 text-center"><div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-50 text-violet-700"><UserRound className="h-6 w-6" /></div><div><h3 className="text-xl font-extrabold text-slate-900">{en ? 'Welcome back!' : 'वापसी पर स्वागत है!'}</h3><p className="text-xs text-slate-500">{en ? 'Enter your account details below.' : 'नीचे अपने खाते का विवरण भरें।'}</p></div></div>
                    <label htmlFor="ksol-login-identifier" className={labelClass}>{en ? 'Mobile Number / Email ID' : 'मोबाइल नंबर / Email ID'}</label>
                    <input id="ksol-login-identifier" required type="text" autoComplete="username" value={identifier} onChange={e=>setIdentifier(e.target.value)} placeholder={en ? 'Enter mobile number or email' : 'मोबाइल नंबर या Email ID लिखें'} className={inputClass} />
                    <label htmlFor="ksol-login-password" className={`${labelClass} mt-3`}>{en ? 'Password' : 'पासवर्ड'}</label>
                    <div className="relative"><input id="ksol-login-password" required type={showPassword ? 'text' : 'password'} minLength={8} autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder={en ? 'Enter your password' : 'अपना पासवर्ड लिखें'} className={inputClass + ' pr-12'} /><button type="button" onClick={()=>setShowPassword(value=>!value)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-3 text-slate-500">{showPassword ? <EyeOff className="h-4 w-4"/> : <Eye className="h-4 w-4"/>}</button></div>
</form><div id="ksol-login-recovery" className="[&>details]:!my-1 [&>details]:!bg-transparent [&>details]:!p-0 [&>details]:!text-violet-800 [&>details>summary]:!list-none [&>details>summary]:!text-right [&>details>summary]:!text-xs [&>details>summary]:!py-2 [&>details>summary]:!underline-offset-4 [&>details>summary]:hover:underline [&>details[open]>form]:rounded-lg [&>details[open]>form]:bg-violet-50 [&>details[open]>form]:p-3"><Recovery en={en} status={mail} initialEmail={identifier} onRecovered={email=>{setIdentifier(email);setPassword('');setShowPassword(false);setError('');setMessage(en?'Password updated. Sign in with your new password.':'पासवर्ड बदल गया। नए पासवर्ड से लॉगिन करें।');}}/></div>
                    <button type="submit" form="ksol-password-login" disabled={!configured || busy} className="mt-1 min-h-11 w-full rounded-xl bg-gradient-to-r from-[#4c1d95] to-[#7c3aed] px-4 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-violet-900/10 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">{busy ? (en ? 'Please wait…' : 'कृपया प्रतीक्षा करें…') : (en ? 'Sign in' : 'लॉगिन करें')}</button>
                  </div>
                ) : registrationStep===0 ? (
                  <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-violet-100 bg-white p-4 sm:p-5">
                    <div className="text-center"><h3 className="text-xl font-extrabold text-violet-950">{en?'Create account':'अपना खाता बनाएँ'}</h3><p className="mt-1 text-sm text-slate-600">{en?'Start your free learning journey':'अपनी निःशुल्क अध्ययन यात्रा शुरू करें'}</p></div>
                    <p className="text-xs leading-relaxed text-slate-600">{en?'If under 18, review registration with a parent or guardian before entering personal information.':'18 वर्ष से कम आयु में व्यक्तिगत जानकारी भरने से पहले अभिभावक के साथ पंजीकरण की समीक्षा करें।'}</p>
                    <label className={labelClass} htmlFor="ksol-signup-email">{en?'Email address':'ईमेल पता'}</label>
                    <input id="ksol-signup-email" type="email" required autoComplete="email" className={inputClass} value={identifier} onChange={e=>{setIdentifier(e.target.value);setCode('');}} placeholder={en?'Enter your email address':'अपना ईमेल दर्ज करें'}/>
                    <button type="submit" disabled={!configured||busy||!mail?.ready||!mail?.signup} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{en?'Continue with email':'ईमेल से आगे बढ़ें'}<ArrowRight className="h-4 w-4"/></button>
                    {(!mail?.ready||!mail?.signup)&&<p role="status" className="text-xs text-slate-600">{!mail?(en?'Checking email service…':'ईमेल सेवा की जाँच…'):(en?'Email registration is unavailable. Use Google if available.':'ईमेल पंजीकरण उपलब्ध नहीं है। उपलब्ध होने पर Google का उपयोग करें।')}</p>}
                  </form>
                ) : mail?.unified_signup===true && mail?.ready && mail?.signup && import.meta.env.VITE_UNIVERSAL_LEARNER_REGISTRATION_ENABLED==='true' ? (
                  <GoogleStudentRegistration key={'email-registration:'+identifier.trim().toLowerCase()} en={en} onDone={()=>{switchMode('login');}} emailRegistration={{email:identifier.trim().toLowerCase(),status:mail,onBack:()=>{setRegistrationStep(0);setError('');},onCreated:approved=>{switchMode('login');setMessage(approved?(en?'Registration approved. Sign in with your email and password.':'पंजीकरण स्वीकृत। ईमेल और पासवर्ड से लॉगिन करें।'):(en?'Registration submitted. Approval is pending.':'पंजीकरण जमा हो गया है। स्वीकृति लंबित है।'));}}}/>
                ) : !mail?.signup || !mail.ready ? <p className="p-2 text-sm">{!mail?(en?'Loading…':'लोड हो रहा है…'):en?'Email registration unavailable.':'ईमेल पंजीकरण उपलब्ध नहीं है।'}</p> : (
                  <form aria-busy={busy} onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_12px_36px_-24px_rgba(15,45,80,.35)] sm:p-6">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div><h3 className="font-extrabold text-slate-900">{stepTitles[registrationStep - 1]}</h3><p className="mt-1 text-xs text-slate-500">{en ? `Step ${registrationStep} of 3` : `चरण ${registrationStep} / 3`}</p></div>
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-700">{registrationStep === 1 ? <UserRound className="h-5 w-5"/> : registrationStep === 2 ? <MapPin className="h-5 w-5"/> : <LockKeyhole className="h-5 w-5"/>}</div>
                    </div>
                    <div className="mb-4">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        {stepTitles.map((title, index) => <div key={title} className={`flex min-w-0 items-center gap-1.5 text-[10px] font-bold sm:text-xs ${registrationStep >= index + 1 ? 'text-violet-700' : 'text-slate-400'}`}><span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${registrationStep > index + 1 ? 'bg-violet-600 text-white' : registrationStep === index + 1 ? 'bg-[#4c1d95] text-white' : 'bg-slate-100 text-slate-400'}`}>{registrationStep > index + 1 ? <CheckCircle2 className="h-4 w-4"/> : index + 1}</span><span className="hidden truncate sm:inline">{title}</span></div>)}
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-[#4c1d95] to-violet-500 transition-all duration-300" style={{ width: `${registrationStep / 3 * 100}%` }} /></div>
                    </div>

                    <aside className="mb-3 rounded-lg border border-violet-200 bg-violet-50 p-3 text-xs leading-relaxed text-violet-950">
                      <p>{en?'Before entering personal data, read the privacy notice and terms. If under 18, review these with your parent or guardian.':'व्यक्तिगत जानकारी भरने से पहले गोपनीयता सूचना और नियम पढ़ें। 18 वर्ष से कम आयु में अभिभावक के साथ इन्हें पढ़ें।'}</p>
                      <div className="mt-2 flex flex-wrap gap-3 font-semibold">
                        <a href={publicHref('privacy-policy')} target="_blank" rel="noopener noreferrer" className="underline">{en?'Privacy Policy':'गोपनीयता नीति'}</a>
                        <a href={publicHref('terms-and-conditions')} target="_blank" rel="noopener noreferrer" className="underline">{en?'Terms & Conditions':'नियम एवं शर्तें'}</a>
                        <a href={publicHref('child-safety')} target="_blank" rel="noopener noreferrer" className="underline">{en?'Child Safety':'बाल सुरक्षा'}</a>
                      </div>
                    </aside>
                    {registrationStep === 1 && <div className="space-y-3">
                      <div><label className={labelClass}>{en ? 'Student full name' : 'विद्यार्थी का पूरा नाम'}</label><input required value={studentName} onChange={e=>setStudentName(e.target.value)} placeholder={en ? 'Enter full name' : 'पूरा नाम लिखें'} className={inputClass} autoComplete="name" /></div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div><label className={labelClass}>{en ? 'Class' : 'कक्षा'}</label><div className="relative"><button type="button" aria-haspopup="listbox" aria-expanded={classMenuOpen} onClick={() => setClassMenuOpen(open => !open)} className={inputClass + ' flex items-center justify-between text-left'}><span>{en ? `Class ${studentClass}` : `कक्षा ${studentClass}`}</span><span className="text-slate-500">▾</span></button>{classMenuOpen && <div role="listbox" aria-label={en ? 'Select class' : 'कक्षा चुनें'} className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">{(['6','7','8','9','10','11','12'] as const).map(grade => <button key={grade} type="button" role="option" aria-selected={studentClass === grade} onClick={() => { setStudentClass(grade); setClassMenuOpen(false); }} className={`w-full rounded-lg px-3 py-3 text-left text-sm ${studentClass === grade ? 'bg-violet-50 font-bold text-violet-800' : 'text-slate-700 hover:bg-slate-50'}`}>{en ? `Class ${grade}` : `कक्षा ${grade}`}</button>)}</div>}</div></div>
                        <div><label className={labelClass}>{en ? 'Roll number' : 'रोल नंबर'}</label><input required value={rollNo} onChange={e=>setRollNo(e.target.value)} placeholder={en ? 'Enter roll number' : 'रोल नंबर लिखें'} className={inputClass} /></div>
                      </div>
                      <div><label className={labelClass}>{en ? 'School name' : 'विद्यालय का नाम'}</label><select value={schoolName} onChange={e=>setSchoolName(e.target.value)} className={inputClass}><option value="Govt Girls High School, Dhanger">Govt Girls High School, Dhanger</option><option value="Other">{en ? 'Other school' : 'अन्य विद्यालय'}</option></select>{schoolName === 'Other' && <input required value={otherSchool} onChange={e=>setOtherSchool(e.target.value)} placeholder={en ? 'Enter school name' : 'विद्यालय का नाम लिखें'} className={inputClass + ' mt-3'} />}</div>
                    </div>}

                    {registrationStep === 2 && <div className="space-y-3">
                      <div className="rounded-xl bg-violet-50 px-3 py-2 text-xs text-violet-800"><MapPin className="mr-1 inline h-4 w-4"/> {en ? 'Your location helps organize relevant learning resources.' : 'आपका स्थान सही अध्ययन सामग्री व्यवस्थित करने में सहायता करता है।'}</div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <div><label className={labelClass}>{en ? 'Country' : 'देश'}</label><input required value={country} onChange={e=>setCountry(e.target.value)} placeholder="India" className={inputClass} /></div>
                        <div><label className={labelClass}>{en ? 'State' : 'राज्य'}</label><input required value={state} onChange={e=>setState(e.target.value)} placeholder="Haryana" className={inputClass} /></div>
                        <div><label className={labelClass}>{en ? 'District' : 'जिला'}</label><input required value={district} onChange={e=>setDistrict(e.target.value)} placeholder={en ? 'Enter district' : 'जिला लिखें'} className={inputClass} /></div>
                        <div><label className={labelClass}>{en ? 'Area type' : 'क्षेत्र का प्रकार'}</label><select required value={areaType} onChange={e=>{setAreaType(e.target.value as typeof areaType);setLocalityName('');}} className={inputClass}><option value="">{en?'Select area type':'क्षेत्र चुनें'}</option><option value="village">{en?'Village':'गाँव'}</option><option value="town">{en?'Town':'कस्बा'}</option><option value="city">{en?'City':'शहर'}</option></select></div>
                      </div>
                      {areaType&&<div className="sm:col-span-2 xl:col-span-3"><label className={labelClass} htmlFor="ksol-locality-name">{areaType==='village'?(en?'Village name':'गाँव का नाम'):areaType==='town'?(en?'Town name':'कस्बे का नाम'):(en?'City name':'शहर का नाम')} *</label><input id="ksol-locality-name" required maxLength={160} value={localityName} onChange={e=>setLocalityName(e.target.value)} placeholder={en?'Enter locality name only':'केवल स्थान का नाम लिखें'} className={inputClass}/></div>}
                      <div className="sm:col-span-2 xl:col-span-1"><label className={labelClass}>{en ? 'PIN Code (optional)' : 'पिन कोड (वैकल्पिक)'}</label><input value={pinCode} onChange={e=>setPinCode(e.target.value.replace(/\D/g,'').slice(0,6))} inputMode="numeric" pattern="[0-9]{6}" placeholder="6-digit PIN Code" className={inputClass} /></div>
                    </div>}

                    {registrationStep === 3 && <div className="space-y-3">
                      <div className="space-y-2">
                        <label className={labelClass}>{en?'Email for login and recovery':'लॉगिन और रिकवरी का ईमेल'}
                        <input required type="email" autoComplete="email" value={identifier} onChange={e=>{setIdentifier(e.target.value);setCode('');}} disabled={busy} className={inputClass}/></label>
                        <label className={labelClass}>{en?'Mobile number (+91) — required':'मोबाइल नंबर (+91) — अनिवार्य'}
                        <input required type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} pattern="[6-9][0-9]{9}" value={mobile} onChange={e=>{setMobile(e.target.value.replace(/\D/g,'').slice(0,10));setGuardianAuthorized(false);}} className={inputClass}/></label>
                        <p className="text-xs text-slate-600">{en?'Enter your parent or guardian’s mobile number with their knowledge and permission.':'माता-पिता या अभिभावक की जानकारी और अनुमति से उनका मोबाइल नंबर दर्ज करें।'}</p>
                        <label className="flex items-start gap-2 text-xs text-slate-700"><input required type="checkbox" checked={guardianAuthorized} onChange={e=>setGuardianAuthorized(e.target.checked)}/>{en?'I confirm that I am the authorized adult owner of this number, permit essential account contact and accept the privacy policy and terms.':'मैं नंबर का अधिकृत वयस्क स्वामी हूँ और आवश्यक खाता संपर्क, गोपनीयता नीति एवं नियम स्वीकार करता/करती हूँ।'}</label>
                        <fieldset disabled={busy}><MailCode en={en} email={identifier} code={code} setCode={setCode} status={mail} kind="signup"/></fieldset>
                      </div>
                      <div><label className={labelClass}>{en ? 'Create password' : 'पासवर्ड बनाएँ'}</label><div className="relative"><input required type={showPassword ? 'text' : 'password'} minLength={8} maxLength={72} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder={en ? 'At least 8 characters' : 'कम-से-कम 8 अक्षर'} className={inputClass + ' pr-12'} /><button type="button" onClick={()=>setShowPassword(value=>!value)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-3 text-slate-500">{showPassword ? <EyeOff className="h-4 w-4"/> : <Eye className="h-4 w-4"/>}</button></div></div>
                      <div><label className={labelClass}>{en ? 'Confirm password' : 'पासवर्ड की पुष्टि करें'}</label><div className="relative"><input required type={showConfirmPassword ? 'text' : 'password'} minLength={8} maxLength={72} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder={en ? 'Re-enter password' : 'पासवर्ड दोबारा लिखें'} className={inputClass + ' pr-12'} /><button type="button" onClick={()=>setShowConfirmPassword(value=>!value)} aria-label={showConfirmPassword ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-3 text-slate-500">{showConfirmPassword ? <EyeOff className="h-4 w-4"/> : <Eye className="h-4 w-4"/>}</button></div></div>
                    </div>}

                    <div className="mt-4 flex gap-2 sm:mt-3">
                      {registrationStep > 0 && <button type="button" disabled={busy} onClick={()=>{setError('');setRegistrationStep(step=>step-1);}} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"><ArrowLeft className="h-4 w-4"/>{en ? 'Back' : 'वापस'}</button>}
                      {registrationStep < 3 ? <button type="button" onClick={nextRegistrationStep} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#4c1d95] to-[#7c3aed] px-4 py-3 text-sm font-extrabold text-white shadow-lg shadow-violet-900/10 hover:brightness-110">{en ? 'Continue' : 'आगे बढ़ें'}<ArrowRight className="h-4 w-4"/></button> : <button type="submit" disabled={!configured || busy || code.length!==6} className="flex-1 rounded-xl bg-gradient-to-r from-[#4c1d95] to-[#7c3aed] px-4 py-3 text-sm font-extrabold text-white shadow-lg shadow-violet-900/10 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">{busy ? (en ? 'Creating account…' : 'खाता बनाया जा रहा है…') : (en ? 'Create student account' : 'विद्यार्थी खाता बनाएँ')}</button>}
                    </div>
                  </form>
                )}
                {googleStudentEnabled&&(mode==='login'||registrationStep===0)&&<section aria-label={en?'Google account':'Google खाता'} data-testid="ksol-google-student-entry" className="mt-2 space-y-2">
                  <div className="flex items-center gap-3 text-xs font-bold text-slate-600"><span className="h-px flex-1 bg-violet-200"/>{en?'OR':'या'}<span className="h-px flex-1 bg-violet-200"/></div>
                  <button type="button" disabled={!configured||busy} onClick={()=>void googleLogin()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-400 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-violet-50 disabled:opacity-50"><GoogleMark className="h-5 w-5 shrink-0"/>{mode==='register'?(en?'Register with Google':'Google से पंजीकरण करें'):(en?'Continue with Google':'Google से लॉगिन करें')}</button>
                  {mode==='login'&&<p className="text-center text-xs leading-relaxed text-slate-600">{en?'Existing mobile accounts: sign in with your password first to link Google.':'पुराने मोबाइल खाते: Google जोड़ने के लिए पहले पासवर्ड से लॉगिन करें।'}</p>}
                </section>}
                {(mode==='login'||registrationStep===0)&&<div className="mt-3 space-y-2 text-center">
                  <p className="text-sm text-slate-600">{mode==='login'?(en?"Don't have an account?":'खाता नहीं है?'):(en?'Already registered?':'पहले से पंजीकृत हैं?')} <button type="button" disabled={busy} onClick={()=>switchMode(mode==='login'?'register':'login')} className="font-bold text-orange-700 hover:underline">{mode==='login'?(en?'Create account':'नया खाता बनाएँ'):(en?'Sign in':'लॉगिन करें')}</button></p>
                  <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 border-t border-violet-100 pt-3 text-xs text-slate-600"><a href={publicHref('privacy-policy')} target="_blank" rel="noopener noreferrer" className="hover:underline">{en?'Privacy policy':'गोपनीयता नीति'}</a><a href={publicHref('terms-and-conditions')} target="_blank" rel="noopener noreferrer" className="hover:underline">{en?'Terms':'नियम'}</a><a href={publicHref('child-safety')} target="_blank" rel="noopener noreferrer" className="hover:underline">{en?'Child safety':'बाल सुरक्षा'}</a></div>
                </div>}
              </div>
            )}

            {error && <p role="alert" className="mx-auto mt-4 max-w-2xl rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
            {message && <p role="status" className="mx-auto mt-4 max-w-2xl rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
            <p className={"mx-auto flex max-w-2xl items-start gap-2 text-xs leading-relaxed text-slate-600 "+(completingRegistration?"mt-2 px-2":"mt-2 border-t border-violet-100 pt-2")}><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-violet-700" />{completingRegistration?(en?'Session stored on this device. Data access is controlled by database security policies.':'सत्र इस डिवाइस पर सुरक्षित है। डेटा की पहुँच सुरक्षा नियमों से नियंत्रित है।'):(en ? 'Secure account • Private student data' : 'सुरक्षित खाता • विद्यार्थी डेटा की गोपनीयता')}</p>
          </div>
        </main>
      </div>
    </div>
  );
};
