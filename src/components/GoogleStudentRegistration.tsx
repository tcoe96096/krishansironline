import React,{useEffect,useState} from 'react';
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
  const [category,setCategory]=useState<'school'|'competitive'|'higher'|'general'>('school');
  const [exam,setExam]=useState(''),[board,setBoard]=useState(''),[course,setCourse]=useState(''),[institution,setInstitution]=useState(''),[interest,setInterest]=useState('');
  const universalEnabled=import.meta.env.VITE_UNIVERSAL_LEARNER_REGISTRATION_ENABLED==='true';
  const [consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [enabledCategories,setEnabledCategories]=useState<string[]>([]);
  const [categoryLoading,setCategoryLoading]=useState(true);
  const [categoryError,setCategoryError]=useState(false);
  const [categoryRefresh,setCategoryRefresh]=useState(0);
  useEffect(()=>{
    if(!universalEnabled||!user?.id||profileLoading||profile)return;
    let cancelled=false;
    setCategoryLoading(true);setCategoryError(false);
    void (async()=>{
      try{
        const {data,error}=await requireSupabase().rpc('ksol_registration_categories');
        if(error||!Array.isArray(data))throw error||new Error('Invalid settings');
        if(cancelled)return;
        const enabled=data.filter(row=>row.enabled===true).map(row=>String(row.category));
        setEnabledCategories(enabled);
        setCategory(current=>enabled.includes(current)?current:'school');
      }catch{if(!cancelled){setEnabledCategories([]);setCategoryError(true);}}
      finally{if(!cancelled)setCategoryLoading(false);}
    })();
    return()=>{cancelled=true;};
  },[universalEnabled,user?.id,profileLoading,profile?.user_id,categoryRefresh]);
  if(!googleStudentEnabled||!user)return null;
  const verifiedGoogle=user.identities?.some(i=>i.provider==='google'&&(i.identity_data?.email_verified===true||i.identity_data?.email_verified==='true'))===true;
  const eligible=profile?.approval_status==='approved'&&profile?.account_status==='active'&&!profile?.deleted_at;
  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();if(busy||!consent||profile||isAdmin||adminLoading||profileLoading||!verifiedGoogle||(universalEnabled&&(categoryLoading||categoryError||!enabledCategories.includes(category))))return;
    setBusy(true);setError('');
    try{
      const client=requireSupabase();
      const {error:failure}=universalEnabled
        ? await client.rpc('ksol_register_google_learner',{p_name:name.trim(),p_category:category,p_class:category==='school'?grade:null,p_roll:category==='school'?roll.trim():null,p_school:category==='school'?school.trim():null,p_exam:exam.trim()||null,p_board:board.trim()||null,p_course:course.trim()||null,p_institution:institution.trim()||null,p_interest:interest.trim()||null,p_consent:consent})
        : await client.rpc('ksol_register_google_student',{p_name:name.trim(),p_class:grade,p_roll:roll.trim(),p_school:school.trim(),p_consent:consent});
      if(failure)throw failure;
      await refreshProfile();clearStudentGoogleCallback();onDone();
    }catch{setError(en?'Registration could not be completed. Please contact support.':'पंजीकरण पूरा नहीं हो सका। कृपया सहायता से संपर्क करें।');}
    finally{setBusy(false);}
  };
  const input='w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
  if(profileLoading||adminLoading)return <p role="status">{en?'Checking account…':'खाते की जाँच हो रही है…'}</p>;
  if(eligible&&!isAdmin)return <button type="button" onClick={()=>{clearStudentGoogleCallback();onDone();}} className="rounded-lg bg-teal-800 px-4 py-3 font-bold text-white">{en?'Open Student Dashboard':'विद्यार्थी डैशबोर्ड खोलें'}</button>;
  if(profile||isAdmin||!verifiedGoogle)return <div className="space-y-3"><p role="alert">{en?'This account is not eligible for new student registration. Use the appropriate portal or contact support.':'यह खाता नए विद्यार्थी पंजीकरण के लिए पात्र नहीं है। संबंधित पोर्टल या सहायता से संपर्क करें।'}</p><button type="button" onClick={()=>{clearStudentGoogleCallback();void signOut();}} className="rounded-lg border px-4 py-2">{en?'Sign out':'लॉगआउट'}</button></div>;
  if(universalEnabled&&categoryLoading)return <p role="status">{en?'Loading registration categories…':'पंजीकरण श्रेणियाँ लोड हो रही हैं…'}</p>;
  if(universalEnabled&&categoryError)return <div role="alert" className="space-y-2"><p>{en?'Registration settings could not be loaded.':'पंजीकरण सेटिंग लोड नहीं हो सकी।'}</p><button type="button" className="rounded-lg border px-4 py-2" onClick={()=>setCategoryRefresh(x=>x+1)}>{en?'Retry':'दोबारा प्रयास करें'}</button></div>;
  return <form onSubmit={submit} className="space-y-3 rounded-xl border bg-white p-4">
    <h3 className="text-lg font-bold">{en?'Complete your student profile':'विद्यार्थी प्रोफाइल पूरी करें'}</h3>
    <p className="text-xs text-slate-600">{en?'Google verifies your account, not your school identity. Enter only your own details.':'Google आपके खाते की पुष्टि करता है, स्कूल की पहचान की नहीं। केवल अपना विवरण भरें।'}</p>
    <label className="block text-sm">{en?'Student name':'विद्यार्थी का नाम'}<input className={input} required maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>
    {universalEnabled&&<label className="block text-sm">{en?'Learning category':'अध्ययन श्रेणी'}<select className={input} value={category} onChange={e=>setCategory(e.target.value as typeof category)}><option value="school">{en?'School Student (Classes 6–12)':'स्कूली विद्यार्थी (कक्षा 6–12)'}</option><option value="competitive">{en?'Competitive Exam Aspirant':'प्रतियोगी परीक्षा अभ्यर्थी'}</option>{enabledCategories.includes('higher')&&<option value="higher">{en?'College / University Student':'कॉलेज / विश्वविद्यालय विद्यार्थी'}</option>}{enabledCategories.includes('general')&&<option value="general">{en?'General Learner':'सामान्य शिक्षार्थी'}</option>}</select></label>}
    {(!universalEnabled||category==='school')&&<>
    <label className="block text-sm">{en?'Class':'कक्षा'}<select className={input} value={grade} onChange={e=>setGrade(e.target.value)}>{['6','7','8','9','10','11','12'].map(g=><option key={g}>{g}</option>)}</select></label>
    <label className="block text-sm">{en?(universalEnabled?'Roll number (optional)':'Roll number'):(universalEnabled?'रोल नंबर (वैकल्पिक)':'रोल नंबर')}<input className={input} required={!universalEnabled} maxLength={40} value={roll} onChange={e=>setRoll(e.target.value)}/></label>
    <label className="block text-sm">{en?(universalEnabled?'School (optional)':'School'):(universalEnabled?'विद्यालय (वैकल्पिक)':'विद्यालय')}<input className={input} required={!universalEnabled} maxLength={160} value={school} onChange={e=>setSchool(e.target.value)}/></label>
    {universalEnabled&&<label className="block text-sm">{en?'Education board (optional)':'शिक्षा बोर्ड (वैकल्पिक)'}<select className={input} value={board} onChange={e=>setBoard(e.target.value)}><option value="">—</option>{['HBSE','CBSE','ICSE','NIOS','Other'].map(x=><option key={x}>{x}</option>)}</select></label>}</>}
    {universalEnabled&&category==='competitive'&&<label className="block text-sm">{en?'Target examination':'लक्षित परीक्षा'}<select required className={input} value={exam} onChange={e=>setExam(e.target.value)}><option value="">—</option>{['UPSC','HPSC','SSC','UGC NET / JRF','HTET','CTET','Haryana CET','Teaching Recruitment','Banking','Railway','Other'].map(x=><option key={x}>{x}</option>)}</select></label>}
    {universalEnabled&&category==='higher'&&<><label className="block text-sm">{en?'Course':'पाठ्यक्रम'}<input required maxLength={120} className={input} value={course} onChange={e=>setCourse(e.target.value)}/></label><label className="block text-sm">{en?'College / University (optional)':'कॉलेज / विश्वविद्यालय (वैकल्पिक)'}<input maxLength={160} className={input} value={institution} onChange={e=>setInstitution(e.target.value)}/></label></>}
    {universalEnabled&&category==='general'&&<label className="block text-sm">{en?'Learning interest (optional)':'अध्ययन रुचि (वैकल्पिक)'}<input maxLength={160} className={input} value={interest} onChange={e=>setInterest(e.target.value)}/></label>}
    <p className="text-xs"><a className="underline" href={publicHref('privacy-policy')} target="_blank" rel="noopener noreferrer">{en?'Privacy policy':'गोपनीयता नीति'}</a> · <a className="underline" href={publicHref('terms-and-conditions')} target="_blank" rel="noopener noreferrer">{en?'Terms':'नियम'}</a></p>
    <label className="flex gap-2 text-xs"><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/>{en?'I have reviewed the privacy notice and terms. If under 18, I have reviewed them with my parent or guardian.':'मैंने गोपनीयता सूचना और नियम पढ़े हैं। 18 वर्ष से कम होने पर अभिभावक के साथ पढ़े हैं।'}</label>
    {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
    <button disabled={busy||!consent} className="w-full rounded-lg bg-teal-800 px-4 py-3 font-bold text-white disabled:opacity-50">{busy?(en?'Submitting…':'जमा हो रहा है…'):(en?'Complete registration':'पंजीकरण पूरा करें')}</button>
  </form>;
}
