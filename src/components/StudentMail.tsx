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
 const [until,setUntil]=useState(0),[now,setNow]=useState(Date.now),[note,say]=useState(''),[pending,lock]=useState(false)
 const [requestedEmails,setRequestedEmails]=useState<string[]>([])
 const [noticeType,setNoticeType]=useState<'success'|'warning'|'error'>('success')
 const [requestHistory,setRequestHistory]=useState<Record<string,number[]>>({})
 const [siteBlocked,setSiteBlocked]=useState(false)
 const normalized=String(email??'').trim().toLowerCase()
 const requested=kind==='recovery'&&requestedEmails.includes(normalized)
 const wait=Math.max(0,Math.ceil((until-now)/1000))
 const available=!!status?.ready&&!!status?.[kind]
 const dailyLimit=Math.max(1,Math.min(5,Number(status?.max_sends)||5))
 const siteLimit=kind==='recovery'&&(siteBlocked||status?.site_limit_reached===true)
 const limitText=en?'The website’s 24-hour OTP quota has been reached. Try again later.':'वेबसाइट की 24 घंटे की OTP सीमा पूरी हो गई है। बाद में प्रयास करें।'
 useEffect(()=>{if(!until)return;const update=()=>setNow(Date.now());update();const id=window.setInterval(update,1000);return()=>window.clearInterval(id)},[until])
 useEffect(()=>{if(until&&now>=until)setUntil(0)},[until,now])
 useEffect(()=>{say('');setCode('')},[normalized,kind,setCode])
 async function send(){
  if(pending||wait>0||!available||siteLimit||!/^\S+@\S+\.\S+$/.test(normalized))return
  lock(true);say('');setCode('')
  if(kind==='recovery')setRequestedEmails(previous=>previous.includes(normalized)?previous:[...previous,normalized])
  const cooldown=Math.max(60,Math.min(300,Number(status.cooldown)||60))
  const start=Date.now();setNow(start);setUntil(start+cooldown*1000)
  try{
   const data=await mailCall({op:'send',kind,email:normalized})
   if(kind==='recovery'&&data.reason==='site_limit_reached'){setSiteBlocked(true);setNoticeType('warning');say(limitText);return}
   if(!data.ok)throw Error()
   if(kind==='recovery'){
    const recent=[...(requestHistory[normalized]??[]).filter(t=>t>Date.now()-86400000),Date.now()]
    setRequestHistory(previous=>({...previous,[normalized]:recent}))
    if(recent.length>=dailyLimit){setNoticeType('warning');say(en?'OTP request submitted. You have made '+dailyLimit+' requests in this session; the daily limit may have been reached. Check your inbox or spam.':'OTP अनुरोध दर्ज हुआ। इस सत्र में '+dailyLimit+' अनुरोध हो चुके हैं; दैनिक सीमा पूरी हो सकती है। इनबॉक्स या स्पैम देखें।')}
    else {setNoticeType('success');say(en?'OTP request successful. If eligible, check your registered email (including Spam) for the code. Valid for '+status.minutes+' minutes.':'OTP अनुरोध सफल। पात्र होने पर अपने पंजीकृत ईमेल का इनबॉक्स या स्पैम देखें। वैधता '+status.minutes+' मिनट।')}
   }else {setNoticeType('success');say(en?'If eligible and within the limit, check the inbox and spam of the requested email. The code is valid for '+status.minutes+' minutes.':'पात्रता और सीमा के अनुसार भेजे गए ईमेल का इनबॉक्स व स्पैम देखें। कोड की वैधता '+status.minutes+' मिनट है।')}
  }catch{setNoticeType('error');say(en?'Email request could not be confirmed. Please try again after the countdown.':'ईमेल अनुरोध की पुष्टि नहीं हो सकी। समय पूरा होने के बाद फिर प्रयास करें।')}
  finally{lock(false)}
 }
 return <div className="space-y-2">
 <button type="button" className={button} disabled={!available||pending||wait>0||siteLimit||!/^\S+@\S+\.\S+$/.test(normalized)} onClick={send}>{pending?(en?'Requesting OTP…':'OTP अनुरोध…'):wait?(en?'Resend in '+wait+' s':wait+' सेकंड बाद पुनः भेजें'):requested?(en?'Resend email OTP':'ईमेल OTP पुनः भेजें'):(en?'Send email OTP':'ईमेल OTP भेजें')}</button>
 {(note||siteLimit)&&<p role="status" aria-live="polite" className={'rounded-lg border p-2 text-xs font-medium '+(siteLimit||noticeType==='warning'?'border-amber-300 bg-amber-50 text-amber-950':noticeType==='error'?'border-red-200 bg-red-50 text-red-900':'border-emerald-200 bg-emerald-50 text-emerald-900')}>{siteLimit?limitText:note}</p>}
 {kind==='recovery'&&!siteLimit&&<p className="text-xs text-slate-600">{en?'Maximum '+dailyLimit+' OTP requests per email in 24 hours. If the limit is reached, try again after the 24-hour window.':'प्रति ईमेल 24 घंटे में अधिकतम '+dailyLimit+' OTP अनुरोध। सीमा पूरी होने पर 24 घंटे की अवधि के बाद प्रयास करें।'}</p>}
 <input className={field} aria-label="Email OTP" required autoComplete="one-time-code" inputMode="numeric" maxLength={6} pattern="[0-9]{6}" placeholder={en?'6-digit OTP':'6 अंकों का OTP'} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/>
 </div>
}
export function Recovery({en,status,initialEmail,onRecovered}: {en:boolean;status:any;initialEmail?:string;onRecovered?:(email:string)=>void}){
 const [email,setEmail]=useState(''),[pw,setPw]=useState(''),[repeat,again]=useState(''),[code,setCode]=useState(''),[note,say]=useState(''),[busy,lock]=useState(false),[showPassword,setShowPassword]=useState(false)
 const [expanded,setExpanded]=useState(false)
 const [recoverySucceeded,setRecoverySucceeded]=useState(false)
 function toggle(open:boolean){setExpanded(open);setRecoverySucceeded(false);if(open&&!email&&/^\S+@\S+\.\S+$/.test(initialEmail?.trim()??''))setEmail(initialEmail!.trim());if(!open){setPw('');again('');setCode('');say('');setShowPassword(false)}}
 return <details onToggle={e=>toggle(e.currentTarget.open)} className="my-2 rounded-xl bg-indigo-50 p-3 text-sm text-indigo-950">
 <summary className="cursor-pointer font-bold">{en?'Forgot password?':'पासवर्ड भूल गए?'}</summary>
 {!status?<p role="status" className="pt-2">{en?'Checking email service…':'ईमेल सेवा की जाँच हो रही है…'}</p>:!status.ready||!status.recovery?<p className="pt-2">{en?'Email recovery is unavailable. Use your linked Google account or contact support.':'ईमेल रिकवरी उपलब्ध नहीं है। जुड़े हुए Google खाते से लॉगिन करें या सहायता लें।'}</p>:
 <form className="mt-2 space-y-2" onSubmit={async e=>{
  e.preventDefault()
  if(busy||!expanded)return
  setRecoverySucceeded(false)
  if(pw!==repeat)return say(en?'Passwords do not match.':'पासवर्ड मेल नहीं खाते।')
  if(pw.length<8||new TextEncoder().encode(pw).length>72||!/[A-Za-z]/.test(pw)||!/[0-9]/.test(pw))return say(en?'Use at least 8 characters, a letter and a number, and no more than 72 bytes.':'कम से कम 8 अक्षर, एक अंग्रेजी अक्षर और एक अंक रखें। अधिकतम 72 बाइट।')
  lock(true);say('')
  try{
   const verifiedEmail=email.trim()
   const result=await mailCall({kind:'recovery',op:'check',email:verifiedEmail,password:pw,code})
   if(!result.ok)throw Error()
   setPw('');again('');setCode('');setShowPassword(false);onRecovered?.(verifiedEmail)
   setRecoverySucceeded(true)
   say(en?'OTP verified successfully. Your password has been reset. Sign in with your new password.':'OTP का सफलतापूर्वक सत्यापन हुआ। आपका पासवर्ड बदल दिया गया है। नए पासवर्ड से लॉगिन करें।')
  }catch{say(en?'Check your code and password. Only active students with a verified email are eligible.':'कोड और पासवर्ड जाँचें। केवल सत्यापित ईमेल वाले सक्रिय विद्यार्थी पात्र हैं।')}
  finally{lock(false)}
 }}>
 <fieldset disabled={busy} className="space-y-2">
 <input required type="email" autoComplete="email" placeholder={en?'Verified account email':'खाते का सत्यापित ईमेल'} className={field} value={email} onChange={e=>setEmail(e.target.value)}/>
 <MailCode {...{en,email,code,setCode,status}} kind="recovery"/>
 <p className="text-xs">{en?'Use at least 8 characters, a letter and a digit (maximum 72 bytes).':'कम से कम 8 अक्षर, एक अंग्रेजी अक्षर और एक अंक रखें।'}</p>
 <input type={showPassword?"text":"password"} required minLength={8} maxLength={72} pattern="(?=.*[a-zA-Z])(?=.*[0-9]).{8,}" autoComplete="new-password" className={field} value={pw} onChange={e=>setPw(e.target.value)} placeholder={en?'New password':'नया पासवर्ड'}/>
 <input type={showPassword?"text":"password"} required minLength={8} maxLength={72} autoComplete="new-password" className={field} value={repeat} onChange={e=>again(e.target.value)} placeholder={en?'Repeat password':'पासवर्ड दोहराएँ'}/>
 <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={showPassword} onChange={e=>setShowPassword(e.target.checked)}/>{en?'Show passwords':'पासवर्ड दिखाएँ'}</label>
 </fieldset>
 <button disabled={busy||code.length!==6} className={button}>{busy?(en?'Updating…':'बदला जा रहा है…'):(en?'Reset password':'पासवर्ड बदलें')}</button>
 {note&&<p role="status" aria-live="polite" className={'rounded-lg border p-3 text-sm font-medium '+(recoverySucceeded?'border-emerald-200 bg-emerald-50 text-emerald-900':'border-red-200 bg-red-50 text-red-900')}>{note}</p>}</form>}
 </details>
}
export function MailAdmin(){
 const [p,set]=useState<any>(null),[health,setHealth]=useState<any>(null),[msg,say]=useState(''),[busy,lock]=useState(false)
 const [open,setOpen]=useState(false),[checkedAt,setCheckedAt]=useState<number|null>(null),[stale,setStale]=useState(false)
 const [status,setStatus]=useState<any>(null)
 const [deviceBusy,setDeviceBusy]=useState(false),[deviceMessage,setDeviceMessage]=useState('')
 const deviceSupported=typeof window!=='undefined'&&window.isSecureContext&&'serviceWorker' in navigator&&'Notification' in window
 const pushKey=String(import.meta.env.VITE_KSOL_ADMIN_PUSH_PUBLIC_KEY??'').trim()
 const pushReady=deviceSupported&&'PushManager' in window&&/^[A-Za-z0-9_-]{87}$/.test(pushKey)
 async function managePush(enable:boolean){
  if(!deviceSupported||deviceBusy||enable&&!pushReady)return
  setDeviceBusy(true);setDeviceMessage('')
  try{
   const db=requireSupabase()
   const {data:admin,error:adminError}=await db.rpc('is_admin')
   if(adminError||admin!==true)throw Error('Admin access required')
   const scope='/admin/',script='/admin/ksol-otp-sw.js'
   const existing=await navigator.serviceWorker.getRegistration(scope)
   if(existing&&(existing.active||existing.waiting||existing.installing)&&!(existing.active||existing.waiting||existing.installing)?.scriptURL.endsWith(script))throw Error('Different admin service worker')
   if(!enable){
    const subscription=await existing?.pushManager.getSubscription()
    if(subscription){
     const {error}=await db.from('ksol_admin_push_devices').delete().eq('endpoint',subscription.endpoint)
     if(error)throw error
     if(!await subscription.unsubscribe())throw Error('Browser unsubscribe failed')
    }
    setDeviceMessage('Background alerts disabled for this browser.');return
   }
   if(Notification.permission!=='granted'){setDeviceMessage('Use Test device notification first to grant browser permission.');return}
   const registration=await navigator.serviceWorker.register(script,{scope})
   if(!registration.active){setDeviceMessage('Notification worker installing. Try again once the local notification test works.');return}
   let subscription=await registration.pushManager.getSubscription()
   let created=false
   if(!subscription){
    const key=Uint8Array.from(atob(pushKey.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0))
    if(key.length!==65||key[0]!==4)throw Error('Invalid push key')
    subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})
    created=true
   }
   try{
    const j=subscription.toJSON()
    const p256dh=j.keys?.p256dh,authKey=j.keys?.auth
    if(!p256dh||!authKey)throw Error('Missing subscription keys')
    const {data:rows,error:readError}=await db.from('ksol_admin_push_devices').select('endpoint').eq('endpoint',subscription.endpoint).limit(1)
    if(readError)throw readError
    if(!rows?.length){
     const {error}=await db.from('ksol_admin_push_devices').insert({endpoint:subscription.endpoint,p256dh:p256dh.replace(/=+$/,''),auth_key:authKey.replace(/=+$/,'')})
     if(error)throw error
    }
   }catch(error){if(created)await subscription.unsubscribe().catch(()=>false);throw error}
   setDeviceMessage('Device registered. Background delivery requires the server sender to be configured and verified.')
  }catch{setDeviceMessage('Unable to change device registration. Check admin access, browser support and configuration.')}
  finally{setDeviceBusy(false)}
 }
 async function testDeviceNotification(){
  if(!deviceSupported||deviceBusy)return
  setDeviceBusy(true);setDeviceMessage('')
  try{
   const permission=await Notification.requestPermission()
   if(permission!=='granted'){setDeviceMessage('Notification permission was not granted. You can change it in browser settings.');return}
   const scope='/admin/',script='/admin/ksol-otp-sw.js'
   const existing=await navigator.serviceWorker.getRegistration(scope)
   if(existing&&(existing.active||existing.waiting||existing.installing)&&!(existing.active||existing.waiting||existing.installing)?.scriptURL.endsWith(script))throw Error('A different admin service worker already exists')
   const registration=await navigator.serviceWorker.register(script,{scope})
   if(!registration.active){
    const candidate=registration.installing||registration.waiting
    if(!candidate)throw Error('Worker unavailable')
    const activeWorker:ServiceWorker=candidate
    await new Promise<void>((resolve,reject)=>{
     const timeout=window.setTimeout(()=>{activeWorker.removeEventListener('statechange',change);reject(Error('Worker activation timed out'))},10000)
     function change(){if(activeWorker.state==='activated'||activeWorker.state==='redundant'){window.clearTimeout(timeout);activeWorker.removeEventListener('statechange',change);activeWorker.state==='activated'?resolve():reject(Error('Worker unavailable'))}}
     activeWorker.addEventListener('statechange',change);change()
    })
   }
   await registration.showNotification('KSOL • Notification test',{body:'Your browser can display admin notifications. Background OTP alerts are not connected yet.',tag:'ksol-admin-otp-test'})
   setDeviceMessage('Test notification requested. Background server push is not active.')
  }catch{setDeviceMessage('Device notification test failed. Check browser support and permissions.')}
  finally{setDeviceBusy(false)}
 }
 async function load(save=false){
  lock(true)
  try{
   const {data,error}=await requireSupabase().rpc('ksol_mail_control',{p:save?p:null})
   if(error||!data)throw Error()
   set(data);setHealth(data);setCheckedAt(Date.now());setStale(false);say(save?'Settings saved':'')
  }catch{setStale(true);say('Unable to load or save settings. Check admin access.')}
  finally{lock(false)}
 }
 useEffect(()=>{
  if(!open)return
  let active=true
  const refresh=async()=>{
   try{
    const [{data,error},service]=await Promise.all([
     requireSupabase().rpc('ksol_mail_control',{p:null}),
     mailCall({op:'status'}).catch(()=>({ready:false}))
    ])
    if(error||!data)throw Error()
    if(!active)return
    setHealth(data);setStatus(service);set((previous:any)=>previous??data);setCheckedAt(Date.now());setStale(false)
   }catch{if(active)setStale(true)}
  }
  void refresh()
  const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void refresh()},60000)
  return ()=>{active=false;window.clearInterval(timer)}
 },[open])
 const used=Number(health?.used??0),cap=Number(health?.cap??0),accepted=Number(health?.accepted??0),failed=Number(health?.failed??0)
 const remaining=Math.max(0,cap-used),pct=cap>0?Math.min(100,Math.round(100*used/cap)):0
 const pending=Math.max(0,used-accepted-failed)
 const valid=!!p&&[['max_sends',1,5],['minutes',1,10],['cooldown',60,300],['cap',1,300]].every(([k,min,max])=>Number.isInteger(p[String(k)])&&p[String(k)]>=Number(min)&&p[String(k)]<=Number(max))
 return <details onToggle={e=>setOpen(e.currentTarget.open)} className="my-2 rounded-xl border border-indigo-200 bg-white p-3 text-sm text-slate-900">
 <summary className="cursor-pointer font-bold text-indigo-900">Email OTP • Registration &amp; password recovery</summary>
 <div className="mt-3 space-y-3">
 <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-indigo-950">OTP Service Health</h3><span className="text-xs text-slate-600">{checkedAt?'Last checked '+new Date(checkedAt).toLocaleTimeString('en-IN'):'Checking…'} · Auto refresh: 60s while open</span></div>
 <p role="status">{!status?'Checking sender configuration…':status.ready?'Sender configured • provider acceptance shown below':'Service unavailable or sender configuration incomplete. Check Supabase Edge Function and mail secrets.'}</p>
 {status&&<div className="rounded-lg border border-slate-200 bg-white p-2 text-xs leading-relaxed text-slate-800"><strong>Unified Email Registration: </strong>{status.ready&&status.signup&&status.unified_signup===true&&import.meta.env.VITE_UNIVERSAL_LEARNER_REGISTRATION_ENABLED==='true'?'Backend reports unified signup enabled; verify a real registration before release sign-off.':'Not active — the email flow still uses its existing registration form when available.'}</div>}
 {stale&&<p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-amber-950">Could not refresh health. Displayed statistics may be out of date.</p>}
 {health&&<>
 <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
 {Object.entries({'Requests (24h)':used,'Provider accepted':accepted,'Failed':failed,'Remaining quota':remaining}).map(([label,value])=><div key={label} className="rounded-lg border border-indigo-100 bg-slate-50 p-3"><div className="text-xs text-slate-600">{label}</div><div className="mt-1 text-xl font-bold tabular-nums">{value}</div></div>)}
 </div>
 <div><div className="flex justify-between text-xs"><span>Rolling 24-hour site quota</span><span>{used} / {cap} ({pct}%)</span></div><div role="progressbar" aria-label="Daily email quota used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200"><div style={{width:pct+'%'}} className="h-full rounded-full bg-indigo-600"/></div></div>
 {failed>0&&<div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950"><strong>{failed} failed email request(s) in the last 24 hours.</strong><p>Review Edge Function logs for provider errors, including HTTP 401. Historical failures may remain visible after service recovery.</p></div>}
 {pct>=80&&<p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-2">Email quota {pct>=100?'exhausted':'nearly exhausted'}. Requests are rate-limited to protect the free plan.</p>}
 <p className="text-xs text-slate-600">Pending / other: {pending}. Provider acceptance is not proof of inbox delivery. No student email, OTP, or password is shown.</p>
 </>}
 <div className="flex flex-wrap gap-2"><a className="text-indigo-800 underline" href="https://supabase.com/dashboard/project/vsqwlkqqsxcehvdsdbna/functions" target="_blank" rel="noreferrer">Edge Function logs</a><a className="text-indigo-800 underline" href="https://app.brevo.com/" target="_blank" rel="noreferrer">Brevo dashboard</a></div>
 <section className="rounded-lg border border-indigo-100 p-3 space-y-2"><h4 className="font-semibold">Device notifications</h4><p className="text-xs text-slate-600">Local notification test and optional browser registration. Server delivery must be configured and verified separately.</p><button type="button" className={button} disabled={!deviceSupported||deviceBusy} onClick={()=>void testDeviceNotification()}>{deviceBusy?'Testing…':'Test device notification'}</button><div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={!pushReady||deviceBusy} onClick={()=>void managePush(true)}>Register this device</button><button type="button" className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50" disabled={!deviceSupported||deviceBusy} onClick={()=>void managePush(false)}>Disable device alerts</button></div>{!pushReady&&<p className="text-xs text-slate-600">Background registration unavailable: browser support or public push configuration missing.</p>}{!deviceSupported&&<p className="text-xs text-slate-600">This browser does not support the required notification features.</p>}{deviceMessage&&<p role="status" className="text-xs">{deviceMessage}</p>}</section>
 <p role="status">{msg}</p>
 {p&&<div className="grid gap-3 sm:grid-cols-2">
 {['signup','recovery'].map(k=><label key={k}><input type="checkbox" checked={p[k]} onChange={e=>set({...p,[k]:e.target.checked})}/> {k==='signup'?'Email registration':'Forgot password'}</label>)}
 {Object.entries({max_sends:['Per email / 24h',1,5],minutes:['Validity (min)',1,10],cooldown:['Resend (sec)',60,300],cap:['Site limit / 24h',1,300]}).map(([k,[title,min,max]])=><label key={k}>{title} ({min}–{max})<input type="number" className={field} min={min} max={max} value={p[k]} onChange={e=>set({...p,[k]:Number(e.target.value)})}/></label>)}
 <button type="button" className={button} disabled={busy||!valid} onClick={()=>load(true)}>Save limits</button>
 <button type="button" disabled={busy} onClick={()=>load()}>Reload settings</button>
 </div>}
 </div></details>
}
