import React,{useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {requireSupabase} from '../lib/supabase';
import {publicHref} from '../data/publicInfo';

export const googleStudentEnabled=import.meta.env.VITE_GOOGLE_STUDENT_REGISTRATION_ENABLED==='true';
const callbackKey='ksol.student-google.callback';
export function studentGoogleCallbackPending(){
  try{return googleStudentEnabled&&sessionStorage.getItem(callbackKey)==='1';}catch{return false;}
}
export function clearStudentGoogleCallback(){
  try{sessionStorage.removeItem(callbackKey);}catch{}
}
export async function startStudentGoogle(){
  if(!googleStudentEnabled)throw new Error('Google student registration is not enabled');
  const base=import.meta.env.BASE_URL.replace(/\/$/,'');
  const redirectTo=new URL(base+'/student-dashboard/',window.location.origin).toString();
  sessionStorage.setItem(callbackKey,'1');
  try{
    const {error}=await requireSupabase().auth.signInWithOAuth({provider:'google',options:{redirectTo}});
    if(error)throw error;
  }catch(error){clearStudentGoogleCallback();throw error;}
}

export function GoogleStudentRegistration({en,onDone}:{en:boolean;onDone:()=>void}){
  const {user,profile,profileLoading,isAdmin,adminLoading,refreshProfile,signOut}=useAuth();
  const [name,setName]=useState(''),[grade,setGrade]=useState('10'),[roll,setRoll]=useState(''),[school,setSchool]=useState('');
  const [consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  if(!googleStudentEnabled||!user)return null;
  const verifiedGoogle=user.identities?.some(i=>i.provider==='google'&&(i.identity_data?.email_verified===true||i.identity_data?.email_verified==='true'))===true;
  const eligible=profile?.approval_status==='approved'&&profile?.account_status==='active'&&!profile?.deleted_at;
  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();if(busy||!consent||profile||isAdmin||adminLoading||profileLoading||!verifiedGoogle)return;
    setBusy(true);setError('');
    try{
      const {error:failure}=await requireSupabase().rpc('ksol_register_google_student',{p_name:name.trim(),p_class:grade,p_roll:roll.trim(),p_school:school.trim(),p_consent:consent});
      if(failure)throw failure;
      await refreshProfile();clearStudentGoogleCallback();onDone();
    }catch{setError(en?'Registration could not be completed. Please contact support.':'पंजीकरण पूरा नहीं हो सका। कृपया सहायता से संपर्क करें।');}
    finally{setBusy(false);}
  };
  const input='w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
  if(profileLoading||adminLoading)return <p role="status">{en?'Checking account…':'खाते की जाँच हो रही है…'}</p>;
  if(eligible&&!isAdmin)return <button type="button" onClick={()=>{clearStudentGoogleCallback();onDone();}} className="rounded-lg bg-teal-800 px-4 py-3 font-bold text-white">{en?'Open Student Dashboard':'विद्यार्थी डैशबोर्ड खोलें'}</button>;
  if(profile||isAdmin||!verifiedGoogle)return <div className="space-y-3"><p role="alert">{en?'This account is not eligible for new student registration. Use the appropriate portal or contact support.':'यह खाता नए विद्यार्थी पंजीकरण के लिए पात्र नहीं है। संबंधित पोर्टल या सहायता से संपर्क करें।'}</p><button type="button" onClick={()=>{clearStudentGoogleCallback();void signOut();}} className="rounded-lg border px-4 py-2">{en?'Sign out':'लॉगआउट'}</button></div>;
  return <form onSubmit={submit} className="space-y-3 rounded-xl border bg-white p-4">
    <h3 className="text-lg font-bold">{en?'Complete your student profile':'विद्यार्थी प्रोफाइल पूरी करें'}</h3>
    <p className="text-xs text-slate-600">{en?'Google verifies your account, not your school identity. Enter only your own details.':'Google आपके खाते की पुष्टि करता है, स्कूल की पहचान की नहीं। केवल अपना विवरण भरें।'}</p>
    <label className="block text-sm">{en?'Student name':'विद्यार्थी का नाम'}<input className={input} required maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>
    <label className="block text-sm">{en?'Class':'कक्षा'}<select className={input} value={grade} onChange={e=>setGrade(e.target.value)}>{['6','7','8','9','10','11','12'].map(g=><option key={g}>{g}</option>)}</select></label>
    <label className="block text-sm">{en?'Roll number':'रोल नंबर'}<input className={input} required maxLength={40} value={roll} onChange={e=>setRoll(e.target.value)}/></label>
    <label className="block text-sm">{en?'School':'विद्यालय'}<input className={input} required maxLength={160} value={school} onChange={e=>setSchool(e.target.value)}/></label>
    <p className="text-xs"><a className="underline" href={publicHref('privacy-policy')} target="_blank" rel="noopener noreferrer">{en?'Privacy policy':'गोपनीयता नीति'}</a> · <a className="underline" href={publicHref('terms-and-conditions')} target="_blank" rel="noopener noreferrer">{en?'Terms':'नियम'}</a></p>
    <label className="flex gap-2 text-xs"><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/>{en?'I have reviewed the privacy notice and terms. If under 18, I have reviewed them with my parent or guardian.':'मैंने गोपनीयता सूचना और नियम पढ़े हैं। 18 वर्ष से कम होने पर अभिभावक के साथ पढ़े हैं।'}</label>
    {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
    <button disabled={busy||!consent} className="w-full rounded-lg bg-teal-800 px-4 py-3 font-bold text-white disabled:opacity-50">{busy?(en?'Submitting…':'जमा हो रहा है…'):(en?'Complete registration':'पंजीकरण पूरा करें')}</button>
  </form>;
}
