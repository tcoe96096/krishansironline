import {useState,useEffect} from 'react'
import {requireSupabase} from '../lib/supabase'

export async function mailCall(body:Record<string,unknown>){
 const {data,error}=await requireSupabase().functions.invoke('ksol-student-email',{body})
 if(error||!data)throw new Error('Email service unavailable / ईमेल सेवा उपलब्ध नहीं है')
 return data
}
export function useMailStatus(open:boolean){
 const [status,set]=useState<any>(null)
 useEffect(()=>{
  let active=true
  set(null)
  if(open)mailCall({op:'status'}).then(data=>{if(active)set(data)}).catch(()=>{if(active)set({ready:false})})
  return ()=>{active=false}
 },[open])
 return status
}
const field='w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900'
const button='rounded-lg bg-indigo-800 px-3 py-2 text-sm font-bold text-white disabled:opacity-50'
export function MailCode({en,email,code,setCode,status,kind}:any){
 const [wait,count]=useState(0),[note,say]=useState(''),[pending,lock]=useState(false)
 useEffect(()=>{if(wait>0){const id=setTimeout(()=>count(wait-1),1000);return ()=>clearTimeout(id)}},[wait])
 useEffect(()=>{say('');setCode('')},[email,setCode])
 async function send(){
  lock(true);say('');setCode('')
  try{
   const data=await mailCall({op:'send',kind,email})
   if(!data.ok)throw Error()
   count(status.cooldown)
   say(en?'If eligible and within the limit, check your inbox and spam. Valid for '+status.minutes+' minutes.':'पात्रता और सीमा के अनुसार कोड मिलेगा। इनबॉक्स और स्पैम देखें। वैधता '+status.minutes+' मिनट।')
  }catch{say(en?'Check the email or try later.':'ईमेल जाँचें या बाद में प्रयास करें।')}
  finally{lock(false)}
 }
 return <div className="space-y-2">
 <button type="button" className={button} disabled={pending||wait>0||!/^\S+@\S+\.\S+$/.test(email.trim())} onClick={send}>{wait?wait+' s':en?'Send email OTP':'ईमेल OTP भेजें'}</button>
 <p role="status" className="text-xs text-indigo-900">{note}</p>
 <input className={field} aria-label="Email OTP" required autoComplete="one-time-code" inputMode="numeric" maxLength={6} pattern="[0-9]{6}" placeholder={en?'6-digit OTP':'6 अंकों का OTP'} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/>
 </div>
}
export function Recovery({en,status}:any){
 const [email,setEmail]=useState(''),[pw,setPw]=useState(''),[repeat,again]=useState(''),[code,setCode]=useState(''),[note,say]=useState(''),[busy,lock]=useState(false)
 return <details className="my-2 rounded-xl bg-indigo-50 p-3 text-sm text-indigo-950">
 <summary className="cursor-pointer font-bold">{en?'Forgot password?':'पासवर्ड भूल गए?'}</summary>
 {!status?.ready||!status.recovery?<p className="pt-2">{en?'Email recovery is unavailable. Use your linked Google account or contact support.':'ईमेल रिकवरी उपलब्ध नहीं है। जुड़े हुए Google खाते से लॉगिन करें या सहायता लें।'}</p>:
 <form className="mt-2 space-y-2" onSubmit={async e=>{
  e.preventDefault()
  if(pw!==repeat)return say(en?'Passwords do not match.':'पासवर्ड मेल नहीं खाते।')
  if(pw.length<8||new TextEncoder().encode(pw).length>72||!/[A-Za-z]/.test(pw)||!/[0-9]/.test(pw))return say(en?'Use at least 8 characters, a letter and a number, and no more than 72 bytes.':'कम से कम 8 अक्षर, एक अंग्रेजी अक्षर और एक अंक रखें। अधिकतम 72 बाइट।')
  lock(true);say('')
  try{
   const result=await mailCall({kind:'recovery',op:'check',email,password:pw,code})
   if(!result.ok)throw Error()
   setEmail('');setPw('');again('');setCode('')
   say(en?'Password updated. Sign in above.':'पासवर्ड बदल गया। ऊपर लॉगिन करें।')
  }catch{say(en?'Check your code and password. Only active students with a verified email are eligible.':'कोड और पासवर्ड जाँचें। केवल सत्यापित ईमेल वाले सक्रिय विद्यार्थी पात्र हैं।')}
  finally{lock(false)}
 }}>
 <input required type="email" autoComplete="email" placeholder={en?'Verified account email':'खाते का सत्यापित ईमेल'} className={field} value={email} onChange={e=>setEmail(e.target.value)}/>
 <MailCode {...{en,email,code,setCode,status}} kind="recovery"/>
 <p className="text-xs">{en?'Use at least 8 characters, a letter and a digit (maximum 72 bytes).':'कम से कम 8 अक्षर, एक अंग्रेजी अक्षर और एक अंक रखें।'}</p>
 <input type="password" required minLength={8} maxLength={72} pattern="(?=.*[a-zA-Z])(?=.*[0-9]).{8,}" autoComplete="new-password" className={field} value={pw} onChange={e=>setPw(e.target.value)} placeholder={en?'New password':'नया पासवर्ड'}/>
 <input type="password" required minLength={8} maxLength={72} autoComplete="new-password" className={field} value={repeat} onChange={e=>again(e.target.value)} placeholder={en?'Repeat password':'पासवर्ड दोहराएँ'}/>
 <button disabled={busy} className={button}>{en?'Reset password':'पासवर्ड बदलें'}</button>
 <p role="status">{note}</p></form>}
 </details>
}
export function MailAdmin(){
 const [p,set]=useState<any>(null),[msg,say]=useState(''),[busy,lock]=useState(false)
 const status=useMailStatus(true)
 async function load(save=false){
  lock(true)
  try{
   const {data,error}=await requireSupabase().rpc('ksol_mail_control',{p:save?p:null})
   if(error||!data)throw Error()
   set(data);say(save?'Saved':'')
  }catch{say('Unable to load or save settings. Check admin access.')}
  finally{lock(false)}
 }
 useEffect(()=>{void load()},[])
 return <details className="my-2 rounded-xl border border-indigo-200 bg-white p-3 text-sm text-slate-900">
 <summary className="cursor-pointer font-bold text-indigo-900">Email OTP • Registration &amp; password recovery</summary>
 <p role="status">{msg}</p>
 <p className="my-2">{!status?'Checking…':status.ready?'Sender configured • delivery untested until first send':'Setup pending • check BREVO_API_KEY and KSOL_OTP_FROM in Supabase Secrets'}</p>
 {p&&<div className="grid gap-3 sm:grid-cols-2">
 <p className="col-span-full">Last 24h • Reserved {p.used} / {p.cap} · Provider accepted {p.accepted} · Failed {p.failed}</p>
 {['signup','recovery'].map(k=><label key={k}><input type="checkbox" checked={p[k]} onChange={e=>set({...p,[k]:e.target.checked})}/> {k==='signup'?'Email registration':'Forgot password'}</label>)}
 {Object.entries({max_sends:['Per email / 24h',1,5],minutes:['Validity (min)',1,10],cooldown:['Resend (sec)',60,300],cap:['Site limit / 24h',1,300]}).map(([k,[title,min,max]])=><label key={k}>{title} ({min}–{max})<input type="number" className={field} min={min} max={max} value={p[k]} onChange={e=>set({...p,[k]:Number(e.target.value)})}/></label>)}
 <button type="button" className={button} disabled={busy} onClick={()=>load(true)}>Save limits</button>
 <button type="button" disabled={busy} onClick={()=>load()}>Reload</button>
 </div>}</details>
}