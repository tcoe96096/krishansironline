import React,{useEffect,useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {requireSupabase} from '../lib/supabase';
import {publicHref} from '../data/publicInfo';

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
      if(hasVerifiedGoogle(data.user)){setVerified(true);clearLegacyLink();}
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
      if(hasVerifiedGoogle(data.user)){setVerified(true);setBusy(false);return;}
      sessionStorage.setItem(linkKey,user.id);
      const base=import.meta.env.BASE_URL.replace(/\/$/,'');
      const redirectTo=new URL(base+'/student-dashboard/',window.location.origin).toString();
      const {error:linkError}=await client.auth.linkIdentity({provider:'google',options:{redirectTo,queryParams:{prompt:'select_account'}}});
      if(linkError)throw linkError;
    }catch{clearLegacyLink();setError(en?'Google account could not be linked. If it is already used, contact support.':'Google खाता नहीं जुड़ सका। यदि पहले से उपयोग में है तो सहायता से संपर्क करें।');setBusy(false);}
  };
  // Refresh the current authenticated session after linking, rather than trusting
  // a locally cached identity or changing the student's account identifier.
  const finish=async()=>{
    if(!verified||!eligible||!user||busy)return;
    setBusy(true);setError('');
    try{
      const {data,error:failure}=await requireSupabase().auth.refreshSession();
      if(failure||data.user?.id!==user.id||!hasVerifiedGoogle(data.user))throw new Error('Verification not confirmed');
      const {data:serverVerified,error:statusError}=await requireSupabase().rpc('ksol_my_google_verification');
      if(statusError||serverVerified!==true)throw new Error('Server verification not confirmed');
      clearLegacyLink();onDone();
    }catch{setError(en?'Could not confirm Google verification. Please try again.':'Google सत्यापन की पुष्टि नहीं हो सकी। दोबारा प्रयास करें।');}
    finally{setBusy(false);}
  };
  if(!legacyGoogleVerificationEnabled)return null;
  if(profileLoading||adminLoading)return <p role="status">{en?'Checking student account…':'विद्यार्थी खाते की जाँच हो रही है…'}</p>;
  if(!eligible)return <p role="alert">{en?'An active student account is required. Contact support.':'सक्रिय विद्यार्थी खाता आवश्यक है। सहायता से संपर्क करें।'}</p>;
  return <section className="space-y-4 rounded-xl border bg-white p-5">
    <h3 className="text-lg font-extrabold">{en?'One-time Google account verification':'एक बार Google खाते का सत्यापन'}</h3>
    <p className="text-sm text-slate-600">{en?'Link your own Google account to your existing student account. Your tests, results and learning progress stay with the same account. This does not verify school or mobile identity.':'अपना Google खाता मौजूदा विद्यार्थी खाते से जोड़ें। टेस्ट, परिणाम और अध्ययन प्रगति उसी खाते में रहेंगे। इससे मोबाइल या स्कूल की पहचान सत्यापित नहीं होती।'}</p>
    <p className="text-xs text-slate-500">{en?'If under 18, review the privacy notice with a parent or guardian.':'18 वर्ष से कम होने पर अभिभावक के साथ गोपनीयता सूचना पढ़ें।'} <a className="underline" href={publicHref('privacy-policy')} target="_blank" rel="noopener noreferrer">{en?'Privacy policy':'गोपनीयता नीति'}</a></p>
    {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
    {verified?<button type="button" disabled={busy} onClick={()=>void finish()} className="w-full rounded-lg bg-teal-800 px-4 py-3 font-bold text-white">{en?'Verified · Continue':'सत्यापित · आगे बढ़ें'}</button>:<button type="button" disabled={busy} onClick={()=>void link()} className="w-full rounded-lg bg-teal-800 px-4 py-3 font-bold text-white disabled:opacity-50">{en?'Verify with Google':'Google से सत्यापन करें'}</button>}
    {!legacyGoogleVerificationRequired&&!verified&&<button type="button" onClick={()=>{clearLegacyLink();onDone();}} className="rounded-lg border px-4 py-2">{en?"Verify later":"बाद में सत्यापन करें"}</button>}
    <button type="button" onClick={()=>{clearLegacyLink();void signOut();}} className="rounded-lg border px-4 py-2">{en?'Sign out':'लॉगआउट'}</button>
  </section>;
}
