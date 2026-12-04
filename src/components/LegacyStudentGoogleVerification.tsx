import React,{useEffect,useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {requireSupabase} from '../lib/supabase';
import {publicHref} from '../data/publicInfo';
import {ShieldCheck,Phone} from 'lucide-react';
import {GoogleMark} from './GoogleMark';

export const legacyGoogleVerificationEnabled=import.meta.env.VITE_LEGACY_STUDENT_GOOGLE_VERIFICATION_ENABLED==='true';
// Enforcement remains independent of the optional linking rollout.
export const legacyGoogleVerificationRequired=legacyGoogleVerificationEnabled&&import.meta.env.VITE_LEGACY_STUDENT_GOOGLE_VERIFICATION_REQUIRED==='true';
const linkKey='ksol.student-google-link.owner';
export function legacyLinkPending(){
  try{return legacyGoogleVerificationEnabled&&Boolean(sessionStorage.getItem(linkKey));}catch{return false;}
}
export function clearLegacyLink(){
  try{sessionStorage.removeItem(linkKey);}catch{}
}
export function hasVerifiedGoogle(user:{identities?:Array<{provider:string;identity_data?:Record<string,unknown>}>}|null|undefined){
  return user?.identities?.some(i=>i.provider==='google'&&(i.identity_data?.email_verified===true||i.identity_data?.email_verified==='true'))===true;
}
export function LegacyStudentGoogleVerification({en,onDone}:{en:boolean;onDone:()=>void}){
  const {user,profile,profileLoading,isAdmin,adminLoading,signOut}=useAuth();
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[verified,setVerified]=useState(false);
  const [whatsappChoice,setWhatsappChoice]=useState(false),[mobile,setMobile]=useState(''),[contactKind,setContactKind]=useState<'guardian'|'adult_self'|''>('');
  const [existingConsent,setExistingConsent]=useState<'checking'|'yes'|'no'|'unavailable'>('checking');
  const schoolMode=!profile?.learner_type||profile.learner_type==='school';
  const contactValid=/^[6-9][0-9]{9}$/.test(mobile)&&!!contactKind&&(!schoolMode||contactKind==='guardian');
  useEffect(()=>{setWhatsappChoice(false);setMobile('');setContactKind('');setExistingConsent('checking');},[user?.id]);
  useEffect(()=>{
    if(!verified||!user)return;
    let live=true;setExistingConsent('checking');
    void Promise.resolve(requireSupabase().rpc('ksol_whatsapp_contact_status',{p_student_id:user.id})).then(({data,error})=>{
      if(live)setExistingConsent(error?'unavailable':Array.isArray(data)&&data.some(x=>x.opted_in===true)?'yes':'no');
    }).catch(()=>{if(live)setExistingConsent('unavailable');});
    return()=>{live=false;};
  },[verified,user?.id]);
  const eligible=!!user&&profile?.user_id===user.id&&profile.approval_status==='approved'&&profile.account_status==='active'&&!profile.deleted_at&&!isAdmin&&!adminLoading&&!profileLoading;
  useEffect(()=>{
    let live=true;
    setVerified(false);
    if(!eligible||!user)return;
    const owner=user.id;
    void requireSupabase().auth.getUser().then(({data,error:failure})=>{
      if(!live)return;
      const expected=sessionStorage.getItem(linkKey);
      if(failure||data.user?.id!==owner||(expected&&expected!==owner)){
        setError(en?'Account verification failed. Sign out and sign in again.':'खाते की पुष्टि नहीं हुई। दोबारा लॉगिन करें।');return;
      }
      if(hasVerifiedGoogle(data.user)){sessionStorage.setItem(linkKey,owner);setVerified(true);}
      else if(expected){clearLegacyLink();setError(en?'Google linking was not completed. Please try again.':'Google खाता नहीं जुड़ा। फिर प्रयास करें।');}
    }).catch(()=>{if(live)setError(en?'Could not verify the account.':'खाते की पुष्टि नहीं हो सकी।');});
    return()=>{live=false;};
  },[eligible,user?.id,en]);
  const link=async()=>{
    if(!eligible||!user||busy)return;
    setBusy(true);setError('');
    try{
      const client=requireSupabase();
      const {data,error:failure}=await client.auth.getUser();
      if(failure||data.user?.id!==user.id)throw new Error('Account changed');
      if(hasVerifiedGoogle(data.user)){sessionStorage.setItem(linkKey,user.id);setVerified(true);setBusy(false);return;}
      sessionStorage.setItem(linkKey,user.id);
      const base=import.meta.env.BASE_URL.replace(/\/$/,'');
      const redirectTo=new URL(base+'/student-dashboard/',window.location.origin).toString();
      const {error:linkError}=await client.auth.linkIdentity({provider:'google',options:{redirectTo,queryParams:{prompt:'select_account'}}});
      if(linkError)throw linkError;
    }catch{clearLegacyLink();setError(en?'Google account could not be linked. If it is already used, contact support.':'Google खाता नहीं जुड़ सका। यदि पहले से उपयोग में है तो सहायता से संपर्क करें।');setBusy(false);}
  };
  // Refresh the current authenticated session after linking, rather than trusting
  // a locally cached identity or changing the student's account identifier.
  const finish=async(saveWhatsapp=false)=>{
    if(!verified||!eligible||!user||busy||(saveWhatsapp&&(!whatsappChoice||!contactValid||existingConsent!=='no')))return;
    setBusy(true);setError('');
    try{
      const {data,error:failure}=await requireSupabase().auth.refreshSession();
      if(failure||data.user?.id!==user.id||!hasVerifiedGoogle(data.user))throw new Error('Verification not confirmed');
      const {data:serverVerified,error:statusError}=await requireSupabase().rpc('ksol_my_google_verification');
      if(statusError||serverVerified!==true)throw new Error('Server verification not confirmed');
      if(saveWhatsapp){
        const {error:contactError}=await requireSupabase().rpc('ksol_set_my_whatsapp_contact',{p_mobile:'+91'+mobile,p_kind:contactKind,p_consent:true});
        if(contactError){setError(en?'Could not save optional WhatsApp consent. Retry or continue without WhatsApp.':'वैकल्पिक WhatsApp सहमति सेव नहीं हुई। फिर प्रयास करें या WhatsApp के बिना आगे बढ़ें।');return;}
      }
      await Promise.resolve(requireSupabase().rpc('ksol_dismiss_my_whatsapp_prompt')).catch(()=>{});
      clearLegacyLink();onDone();
    }catch{setError(en?'Could not confirm Google verification. Please try again.':'Google सत्यापन की पुष्टि नहीं हो सकी। दोबारा प्रयास करें।');}
    finally{setBusy(false);}
  };
  if(!legacyGoogleVerificationEnabled)return null;
  if(profileLoading||adminLoading)return <p role="status">{en?'Checking student account…':'विद्यार्थी खाते की जाँच हो रही है…'}</p>;
  if(!eligible)return <p role="alert">{en?'An active student account is required. Contact support.':'सक्रिय विद्यार्थी खाता आवश्यक है। सहायता से संपर्क करें।'}</p>;
  return <section className="mx-auto max-w-[660px] space-y-2 rounded-xl border border-sky-200 bg-gradient-to-b from-white to-[#f3f8fd] p-3 text-[#102b50]">
    <div className="grid grid-cols-2 gap-1.5 text-xs font-bold">{(en?['Google verification','Optional consent']:['Google सत्यापन','वैकल्पिक सहमति']).map((label,i)=><div key={i} aria-current={(verified?1:0)===i?'step':undefined} className={'flex items-center gap-1.5 rounded-lg px-2 py-1.5 '+((verified?1:0)===i?'bg-teal-100 text-teal-900':'bg-slate-100 text-slate-600')}><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white text-teal-800">{i+1}</span>{label}</div>)}</div><h3 className="flex items-center gap-2 text-base font-bold"><GoogleMark className="h-6 w-6 shrink-0"/>{en?'One-time Google account verification':'एक बार Google खाते का सत्यापन'}</h3>
    <p className="text-sm text-slate-600">{en?'Link your own Google account to your existing student account. Your tests, results and learning progress stay with the same account. This does not verify school or mobile identity.':'अपना Google खाता मौजूदा विद्यार्थी खाते से जोड़ें। टेस्ट, परिणाम और अध्ययन प्रगति उसी खाते में रहेंगे। इससे मोबाइल या स्कूल की पहचान सत्यापित नहीं होती।'}</p>
    <p className="text-xs text-slate-500">{en?'If under 18, review the privacy notice with a parent or guardian.':'18 वर्ष से कम होने पर अभिभावक के साथ गोपनीयता सूचना पढ़ें।'} <a className="underline" href={publicHref('privacy-policy')} target="_blank" rel="noopener noreferrer">{en?'Privacy policy':'गोपनीयता नीति'}</a></p>
    {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
    {verified?<><div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-2.5 text-sm font-bold text-emerald-800"><ShieldCheck className="h-5 w-5" aria-hidden="true"/>{en?'Google account verified':'Google खाता सत्यापित'}</div>
    <fieldset className="space-y-1.5 rounded-lg border border-emerald-200 bg-[#effcf3] p-2"><legend className="sr-only">{en?'Optional WhatsApp consent':'वैकल्पिक WhatsApp सहमति'}</legend>
      <div className="flex items-center gap-2"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#128c7e] text-white" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" className="h-6 w-6"><path d="M4 20l1.1-4.1A8.8 8.8 0 1 1 8.2 19L4 20Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><path d="M8.2 7.9c.3-.3.8-.2 1 .2l1 2.1c.1.3 0 .5-.5 1 .7 1.4 1.6 2.3 3.2 2.9.4-.5.7-.9 1-.8l2.1 1c.4.2.4.6.2 1-.6 1.1-1.5 1.3-2.6 1-3.4-1-6.2-3.8-6.4-6.6 0-.8.3-1.4 1-1.8Z" fill="currentColor"/></svg></span><div><p className="font-bold text-[#075e36]">{en?'WhatsApp Study Group Updates':'WhatsApp अध्ययन समूह अपडेट'}</p><p className="text-xs text-slate-700">{en?'Optional · Independent of Google verification':'वैकल्पिक · Google सत्यापन से अलग'}</p></div></div>
      {existingConsent==='checking'?<p role="status" className="text-xs text-slate-600">{en?'Checking existing preference…':'मौजूदा सहमति की जाँच…'}</p>:existingConsent==='yes'?<p className="text-sm text-emerald-800">{en?'You already opted in. Manage or withdraw consent in your dashboard.':'सहमति पहले से दर्ज है। डैशबोर्ड से उसे वापस ले सकते हैं।'}</p>:existingConsent==='unavailable'?<p className="text-xs text-slate-600">{en?'Could not check consent status. You can continue without changing it.':'सहमति की स्थिति नहीं मिल सकी। बिना बदलाव के आगे बढ़ें।'}</p>:<>
      <label className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-white p-2 text-[13px]"><input type="checkbox" disabled={busy} checked={whatsappChoice} onChange={e=>{setWhatsappChoice(e.target.checked);if(!e.target.checked){setMobile('');setContactKind('');}}} className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700"/><span>{en?'I am the adult owner or parent/guardian and agree to receive educational WhatsApp invitations at my own number.':'मैं इस नंबर का वयस्क स्वामी या अभिभावक हूँ और अपने नंबर पर शैक्षणिक WhatsApp आमंत्रण के लिए सहमत हूँ।'}</span></label>
      {whatsappChoice&&<div className="flex flex-col gap-1.5"><label className="text-sm font-semibold">{en?'Number belongs to':'नंबर का स्वामी'}<select disabled={busy} className="mt-1 w-full rounded-lg border border-emerald-200 bg-white p-2 text-base" value={contactKind} onChange={e=>setContactKind(e.target.value as typeof contactKind)}><option value="">{en?'Choose owner':'स्वामी चुनें'}</option><option value="guardian">{en?'Parent / guardian':'अभिभावक'}</option>{!schoolMode&&<option value="adult_self">{en?'My own number (18+)':'मेरा नंबर (18+)'}</option>}</select></label><label className="text-sm font-semibold">{en?'Adult contact number':'वयस्क संपर्क नंबर'}<div className="mt-1 flex items-center gap-2"><span className="flex items-center gap-1 rounded-lg bg-emerald-100 p-2"><Phone className="h-4 w-4"/>+91</span><input disabled={busy} type="tel" inputMode="numeric" autoComplete="off" maxLength={10} pattern="[6-9][0-9]{9}" value={mobile} onChange={e=>setMobile(e.target.value.replace(/\D/g,'').slice(0,10))} className="min-w-0 flex-1 rounded-lg border border-emerald-200 bg-white p-2 text-base" placeholder="10 digits"/></div></label></div>}
      <p className="text-xs leading-relaxed text-slate-600">{en?'Do not enter a child’s number. No OTP verification or automatic group joining. Members may see numbers. You can withdraw consent later.':'बच्चे का नंबर दर्ज न करें। OTP सत्यापन या स्वतः समूह में जोड़ना नहीं होगा। समूह में नंबर दिखाई दे सकते हैं। सहमति बाद में वापस ले सकते हैं।'}</p></>}
    </fieldset>
    {existingConsent==='no'&&whatsappChoice&&<button type="button" disabled={busy||!contactValid} onClick={()=>void finish(true)} className="w-full rounded-xl bg-teal-800 px-4 py-2.5 font-bold text-white disabled:opacity-50">{en?'Save consent & continue':'सहमति सेव करके आगे बढ़ें'}</button>}
    <button type="button" disabled={busy} onClick={()=>void finish(false)} className={'w-full rounded-lg px-3 py-2 text-sm font-bold '+(whatsappChoice?'border border-teal-700 text-teal-800':'bg-teal-800 text-white')}>{existingConsent==='yes'?(en?'Continue':'आगे बढ़ें'):(en?'Continue without WhatsApp':'WhatsApp के बिना आगे बढ़ें')}</button></>:<button type="button" disabled={busy} onClick={()=>void link()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-50"><GoogleMark className="h-5 w-5 shrink-0"/>{en?'Verify with Google':'Google से सत्यापन करें'}</button>}
    {!legacyGoogleVerificationRequired&&!verified&&<button type="button" onClick={()=>{clearLegacyLink();onDone();}} className="rounded-lg border px-4 py-2">{en?"Verify later":"बाद में सत्यापन करें"}</button>}
    <button type="button" onClick={()=>{clearLegacyLink();void signOut();}} className="rounded-lg border px-4 py-2">{en?'Sign out':'लॉगआउट'}</button>
  </section>;
}
