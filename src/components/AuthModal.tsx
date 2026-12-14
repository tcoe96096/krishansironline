import {Recovery,useMailStatus} from './StudentMail'
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { X, UserRound, LogOut, ShieldCheck, GraduationCap, School, Eye, EyeOff, ArrowRight, BookOpen } from 'lucide-react';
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
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const mail=useMailStatus(isOpen&&configured)
  const en = language === 'en';

  React.useEffect(() => {
    if (isOpen) { setPassword(''); setShowPassword(false); setMode(initialMode); setRegistrationStep(initialMode==='register'?0:1); setError(''); setMessage(''); }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;
  const completingRegistration=googleStudentEnabled&&!!user&&!profile&&!isAdmin&&!legacyCheck&&!legacyLinkPending();
  const compactAuth=completingRegistration||!user||(legacyGoogleVerificationEnabled&&!!user&&(legacyLinkPending()||legacyCheck||(!isAdmin&&profile?.approval_status==='approved'&&profile.account_status==='active'&&!profile.deleted_at&&!hasVerifiedGoogle(user))));

  const googleLogin=async()=>{setBusy(true);setError('');try{try{const report=/^#report-([a-f0-9]{64})$/.exec(window.location.hash);if(/^\/results\/?$/.test(window.location.pathname)&&report)sessionStorage.setItem('ksol.pending-private-report',JSON.stringify({token:report[1],expires:Date.now()+15*60*1000}));else sessionStorage.removeItem('ksol.pending-private-report');}catch{/* Sign-in remains available. */}await startStudentGoogle();}catch{setError(en?'Google sign-in unavailable. Try again.':'Google लॉगिन उपलब्ध नहीं है। फिर प्रयास करें।');setBusy(false);}};
  const switchMode = (nextMode: 'login' | 'register') => {
    if(busy)return;
    setMode(nextMode);
    setPassword('');setShowPassword(false);
    setRegistrationStep(nextMode==='register'?0:1);
    setError('');
    setMessage('');
  };

  const nextRegistrationStep = () => {
    setError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier.trim())) {
      setError(en?'Enter a valid email address.':'मान्य ईमेल पता दर्ज करें।');return;
    }
    if(!mail?.ready||!mail?.signup){setError(en?'Email registration unavailable.':'ईमेल पंजीकरण उपलब्ध नहीं है।');return;}
    setRegistrationStep(1);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if(busy)return;
    setError('');
    setMessage('');
    if (mode === 'register') { nextRegistrationStep(); return; }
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
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : (en ? 'Something went wrong.' : 'कुछ त्रुटि हुई।'));
    } finally {
      setBusy(false);
    }
  };

  const inputClass = 'w-full min-w-0 min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-500 focus:border-violet-600 focus:ring-2 focus:ring-violet-600/10 sm:rounded-xl sm:px-3.5 sm:py-2.5';
  const labelClass = 'mb-1 block text-xs font-semibold text-slate-800';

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
                    <input id="ksol-signup-email" type="email" required autoComplete="email" className={inputClass} value={identifier} onChange={e=>{setIdentifier(e.target.value);}} placeholder={en?'Enter your email address':'अपना ईमेल दर्ज करें'}/>
                    <button type="submit" disabled={!configured||busy||!mail?.ready||!mail?.signup} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-violet-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{en?'Continue with email':'ईमेल से आगे बढ़ें'}<ArrowRight className="h-4 w-4"/></button>
                    {(!mail?.ready||!mail?.signup)&&<p role="status" className="text-xs text-slate-600">{!mail?(en?'Checking email service…':'ईमेल सेवा की जाँच…'):(en?'Email registration is unavailable. Use Google if available.':'ईमेल पंजीकरण उपलब्ध नहीं है। उपलब्ध होने पर Google का उपयोग करें।')}</p>}
                  </form>
                ) : mail?.ready && mail?.signup && (mail.unified_signup!==true || import.meta.env.VITE_UNIVERSAL_LEARNER_REGISTRATION_ENABLED==='true') ? (
                  <GoogleStudentRegistration key={'email-registration:'+identifier.trim().toLowerCase()} en={en} onDone={()=>{switchMode('login');}} emailRegistration={{email:identifier.trim().toLowerCase(),status:mail,onBack:()=>{setRegistrationStep(0);setError('');},onCreated:()=>{switchMode('login');setMessage(en?'Account created. Sign in with your email and password to check your registration status.':'खाता बन गया है। पंजीकरण की वास्तविक स्थिति देखने के लिए ईमेल और पासवर्ड से लॉगिन करें।');}}}/>
                ) : <p role="status" className="p-2 text-sm">{!mail?(en?'Loading…':'लोड हो रहा है…'):(en?'Email registration is unavailable. Go back to use Google if available.':'ईमेल पंजीकरण उपलब्ध नहीं है। उपलब्ध होने पर Google के लिए वापस जाएँ।')} <button type="button" className="font-bold text-violet-800 underline" onClick={()=>setRegistrationStep(0)}>{en?'Back':'वापस'}</button></p>}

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
