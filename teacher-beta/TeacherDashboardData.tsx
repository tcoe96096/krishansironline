import React,{useCallback,useEffect,useState} from 'react';
import {BadgeCheck,BookOpen,BriefcaseBusiness,FileCheck,GraduationCap,Mail,Phone,Printer,RefreshCw,ShieldCheck,UserRound} from 'lucide-react';
import {teacherCall} from '../src/services/teacherManagement';
import {teacherDashboardSummary,type TeacherDashboardSummary} from '../src/lib/teacherDashboardModel';
import {TeacherPrivatePhotoV2} from '../src/components/TeacherPrivatePhotoV2';
import {teacherPhotoUiEnabled} from '../src/lib/teacherBetaFlags';
import {TeacherResumeScanSummary} from '../src/components/TeacherResumeScanSummary';
import {TeacherEmployeeBarcode,TeacherEmployeeQRCode} from '../src/components/TeacherEmployeeBarcode';
import {readTeacherIdAssets,type TeacherIdAssets} from '../src/services/teacherIdCardAssets';

/** Print a body-level copy, outside the clipped ERP layout. No public links or extra data fetch. */
function printEmployeeCard(){
 const cards=[document.getElementById('ksol-teacher-employee-card'),document.getElementById('ksol-teacher-employee-card-back')];
 if(cards.some(card=>!card))throw Error('Card sides not available');
 document.getElementById('ksol-employee-print-sheet')?.remove();
 document.getElementById('ksol-employee-print-style')?.remove();
 const sheet=document.createElement('div');sheet.id='ksol-employee-print-sheet';
 for(const card of cards){if(!card)continue;if(Array.from(card.querySelectorAll('img')).some(img=>!img.complete)){throw new Error('Images are still loading');}const copy=card.cloneNode(true) as HTMLElement;copy.removeAttribute('id');copy.querySelectorAll('button,style,[data-no-print]').forEach(node=>node.remove());sheet.appendChild(copy);}
 const style=document.createElement('style');style.id='ksol-employee-print-style';
 style.textContent=`
 #ksol-employee-print-sheet{display:none}
 @media print{
 @page{size:A4 portrait;margin:12mm}
 html:has(#ksol-employee-print-sheet),body:has(> #ksol-employee-print-sheet){height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important;position:static!important;margin:0!important;padding:0!important;background:white!important;transform:none!important}
 body:has(> #ksol-employee-print-sheet)>:not(#ksol-employee-print-sheet){display:none!important}
 #ksol-employee-print-sheet{display:block!important;position:static!important;width:100%!important;height:auto!important;overflow:visible!important;padding:0!important;margin:0!important;visibility:visible!important}
 #ksol-employee-print-sheet>section{box-sizing:border-box!important;position:relative!important;width:85.60mm!important;max-width:85.60mm!important;min-height:53.98mm!important;height:53.98mm!important;max-height:53.98mm!important;aspect-ratio:85.60 / 53.98!important;container-type:inline-size!important;margin:0 auto!important;overflow:hidden!important;break-inside:avoid!important;page-break-inside:avoid!important;box-shadow:none!important;border-radius:3.18mm!important;background:white!important;color:#29154d!important;print-color-adjust:exact!important;-webkit-print-color-adjust:exact!important}
 #ksol-employee-print-sheet>section+section{margin-top:6mm!important}
 #ksol-employee-print-sheet>section *{visibility:visible!important;print-color-adjust:exact!important;-webkit-print-color-adjust:exact!important}
 #ksol-employee-print-sheet [data-card-decoration]{display:none!important}
 }
 `;
 document.head.appendChild(style);document.body.appendChild(sheet);
 const clean=()=>{sheet.remove();style.remove();window.removeEventListener('afterprint',clean);};
 window.addEventListener('afterprint',clean,{once:true});
 try{window.print();}catch(err){clean();throw err;}
}

/** Own-profile dashboard projection. Browser read-only: no role claims,
 * storage writes, grants, publication or implicit permissions.
 * The server RPC must enforce auth.uid() matching the requested user ID.
 */
export function TeacherDashboardData({userId,siteLogo,view='all'}:{userId:string;siteLogo?:string|null;view?:'all'|'profile'|'id'}) {
  const [summary,setSummary]=useState<TeacherDashboardSummary|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [printError,setPrintError]=useState('');
  const [cardAssets,setCardAssets]=useState<TeacherIdAssets|null>(null);
  const [assetError,setAssetError]=useState(false);
  const [reload,setReload]=useState(0);
  useEffect(()=>{let active=true;setCardAssets(null);setAssetError(false);if(view!=='profile'&&summary?.status==='approved'&&summary.employeeId)void readTeacherIdAssets().then(v=>{if(active)setCardAssets(v);}).catch(()=>{if(active)setAssetError(true);});return()=>{active=false;};},[userId,view,summary,reload]);
  const retry=useCallback(()=>setReload(i=>i+1),[]);
  useEffect(()=>()=>{document.getElementById('ksol-employee-print-sheet')?.remove();document.getElementById('ksol-employee-print-style')?.remove();},[userId,view]);
  useEffect(()=>{
    let current=true;
    setSummary(null);setError('');setLoading(true);
    void teacherCall<unknown>('teacher_v2_snapshot',{p_user_id:userId})
      .then(response=>{
        if(current)setSummary(teacherDashboardSummary(response,userId));
      })
      .catch(()=>{
        if(current)setError('Unable to verify your teacher profile. Please retry.');
      })
      .finally(()=>{if(current)setLoading(false);});
    return ()=>{current=false;};
  },[userId,reload]);
  const panel="min-w-0 rounded-xl border border-violet-100 bg-white p-4 shadow-sm";
  const sectionTitle="flex items-center gap-2 text-sm font-extrabold text-[#382064]";
  return <section aria-label="Teacher verified profile details" className="min-w-0 rounded-2xl border border-violet-100 bg-[#f8f7fc] p-3 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-violet-700">Faculty services</p><h3 className="mt-1 text-xl font-extrabold text-[#29154d]">{view==='id'?'Digital Employee ID':view==='profile'?'My Verified Profile':'My Verified Profile & Teaching Assignments'}</h3></div>
      <button type="button" onClick={retry} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-[#382064] disabled:opacity-50"><RefreshCw className={'h-4 w-4 '+(loading?'motion-safe:animate-spin':'')}/>Refresh Profile</button>
    </div>
    {loading&&<p role="status" className="mt-4 text-sm text-slate-600">Checking your teacher record…</p>}
    {!loading&&error&&<p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{error} No teacher assignments are being displayed.</p>}
    {!loading&&summary&&!error&&<div className="mt-3 space-y-3">
      {view!=='id'&&<div className="relative overflow-hidden rounded-2xl bg-[#29154d] text-white">
        <div className="h-1 bg-[#ed8a35]"/>
        <div className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
          {teacherPhotoUiEnabled&&<TeacherPrivatePhotoV2 canUpload={false} compact/>}
          <div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-widest text-violet-200">KSOL FACULTY · ACADEMIC PROFILE</p><h4 className="mt-1 break-words text-xl font-extrabold sm:text-2xl">{summary.displayName||'Teacher'}</h4><p role="status" className="mt-1 flex items-center gap-1.5 text-sm text-violet-100">{summary.status==='approved'&&<BadgeCheck className="h-4 w-4 shrink-0 text-emerald-300"/>}{summary.statusLabel}</p></div>
          <div className="min-w-0 rounded-lg border border-white/20 bg-white/10 px-3 py-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-violet-200">Employee ID</p><p className="mt-1 break-all font-mono text-sm font-bold">{summary.employeeId||'Not issued'}</p></div>
        </div>
        <div className="grid grid-cols-3 divide-x divide-white/15 border-t border-white/15 bg-white/5 text-center">
          {[['Qualifications',summary.qualifications.length],['Active assignments',summary.approvedScopes.length],['Verified resumes',summary.resumeRecords.filter(r=>r.status==='verified').length]].map(([label,value])=><div key={label} className="min-w-0 px-1 py-3"><p className="text-lg font-bold tabular-nums">{value}</p><p className="mt-0.5 text-[10px] text-violet-200 sm:text-xs">{label}</p></div>)}
        </div>
      </div>}
      {view!=='profile'&&summary.employeeId&&summary.status==='approved'&&<div className="rounded-2xl border border-violet-100 bg-white p-3 sm:p-5">
        <section id="ksol-teacher-employee-card" aria-label="Digital Employee ID" className="ksol-id-card relative mx-auto w-full max-w-[540px] overflow-hidden rounded-[3.7%] border border-violet-200 bg-white text-[#29154d] shadow-lg" style={{aspectRatio:'85.60 / 53.98',containerType:'inline-size'}}>
          <div className="absolute inset-0 flex flex-col">
            <div className="flex h-[20%] shrink-0 items-center gap-[2cqw] bg-[#29154d] px-[3.5cqw] text-white">
              {siteLogo&&<img key={siteLogo} src={siteLogo} alt="KSOL logo" className="h-[9cqw] w-[9cqw] shrink-0 rounded-full bg-white object-contain p-[0.6cqw]" onError={event=>{event.currentTarget.style.display="none";}}/>}
              <div className="min-w-0 flex-1"><p className="font-extrabold leading-tight" style={{fontSize:'3.2cqw'}}>KRISHAN SIR ONLINE LEARNING</p><p className="mt-[0.4cqw] font-semibold uppercase tracking-wide text-violet-200" style={{fontSize:'1.9cqw'}}>Faculty identity card</p></div>
              <ShieldCheck aria-hidden="true" className="h-[5.5cqw] w-[5.5cqw] shrink-0 text-[#f2a45e]"/>
            </div>
            <div className="h-[1.6%] shrink-0 bg-[#ed8a35]"/>
            <div className="grid min-h-0 flex-1 grid-cols-[23%_1fr] items-center gap-[2cqw] px-[3.5cqw] py-[1.3cqw]">
              <div className="flex min-w-0 items-center justify-center rounded-[1.5cqw] border border-violet-200 bg-violet-50 [&>div]:!h-[21cqw] [&>div]:!w-[16cqw] [&>div]:!rounded-[1.2cqw]">{teacherPhotoUiEnabled&&<TeacherPrivatePhotoV2 canUpload={false} compact/>}</div>
              <div className="min-w-0">
                <p className="font-semibold uppercase tracking-wide text-slate-500" style={{fontSize:'1.9cqw'}}>Name of faculty</p>
                <p className="break-words font-extrabold leading-tight [overflow-wrap:anywhere]" style={{fontSize:summary.displayName&&summary.displayName.length>65?'2.05cqw':summary.displayName&&summary.displayName.length>35?'2.7cqw':'3.6cqw'}}>{summary.displayName||'Teacher'}</p>
                <p className="mt-[1.2cqw] font-semibold uppercase tracking-wide text-slate-500" style={{fontSize:'1.9cqw'}}>Employee ID</p>
                <p className="break-all font-mono font-extrabold leading-tight text-[#57318e]" style={{fontSize:'2.7cqw'}}>{summary.employeeId}</p>
                <p className="mt-[0.7cqw] truncate text-slate-700" style={{fontSize:'2.2cqw'}}>{cardAssets?.subjects.length?cardAssets.subjects.join(" · "):"Teaching faculty"}</p>
                <p className="truncate text-slate-700" style={{fontSize:'2.1cqw'}}>{summary.qualifications.map(q=>q.title).join(" · ")||"Qualification not recorded"}</p>
                <p className="mt-[0.6cqw] flex items-center gap-[0.8cqw] font-bold text-emerald-800" style={{fontSize:'2.2cqw'}}><BadgeCheck className="h-[3cqw] w-[3cqw] shrink-0"/>Approved faculty</p>
              </div>

            </div>
            <div className="h-[22%] shrink-0 px-[10cqw] pb-[1cqw]"><TeacherEmployeeBarcode employeeId={summary.employeeId} compact/></div>
            <div className="flex h-[10%] shrink-0 items-center justify-between gap-[1cqw] bg-[#29154d] px-[3.5cqw] font-semibold text-violet-100" style={{fontSize:'2cqw'}}><span>Issued by KSOL · Subject to current approval</span><span className="shrink-0">krishansir.online</span></div>
          </div>
        </section>
        <p data-no-print className="mb-2 mt-4 text-center text-xs font-bold uppercase tracking-widest text-violet-700">Back side</p>
        <section id="ksol-teacher-employee-card-back" aria-label="Faculty ID back side" className="ksol-id-card relative mx-auto w-full max-w-[540px] overflow-hidden rounded-[3.7%] border border-violet-200 bg-white text-[#29154d] shadow-lg" style={{aspectRatio:'85.60 / 53.98',containerType:'inline-size'}}>
          <div className="absolute inset-0 flex flex-col">
            <div className="flex h-[17%] shrink-0 items-center justify-center bg-[#29154d] text-white"><p className="font-extrabold uppercase tracking-widest" style={{fontSize:'3cqw'}}>Faculty verification &amp; card information</p></div>
            <div className="h-[1.6%] shrink-0 bg-[#ed8a35]"/>
            <div className="grid min-h-0 flex-1 grid-cols-[32%_1fr] gap-[3cqw] px-[3.5cqw] py-[2cqw]">
              <div className="flex min-w-0 flex-col justify-center"><TeacherEmployeeQRCode employeeId={summary.employeeId}/><p className="mt-[1cqw] text-center leading-tight text-slate-600" style={{fontSize:'1.8cqw'}}>Scan and sign in to verify</p></div>
              <div className="min-w-0">
                <p className="font-bold text-violet-900" style={{fontSize:'2.3cqw'}}>Card information</p>
                <p className="mt-[0.6cqw] text-slate-700" style={{fontSize:'2.1cqw'}}>Approval date: {cardAssets?.approved_at?new Date(cardAssets.approved_at).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'}):'Not recorded'}</p>
                <p className="text-slate-700" style={{fontSize:'2.1cqw'}}>Validity: Subject to current approval</p>
                <div className="mt-[1cqw] border-t border-violet-100 pt-[1cqw] text-slate-600" style={{fontSize:'2cqw',lineHeight:1.35}}>Non-transferable · Authorized KSOL faculty only.<br/>Report loss to the administration.</div>
                <div className="mt-[1cqw] grid grid-cols-2 items-end gap-[2cqw] text-center">
                  <div>{cardAssets?.stamp?<img src={cardAssets.stamp} alt="Official KSOL stamp" className="mx-auto h-[12cqw] w-full object-contain"/>:<div className="flex h-[12cqw] items-center justify-center text-slate-500" style={{fontSize:'1.9cqw'}}>Not uploaded</div>}<p className="border-t border-violet-100 font-semibold" style={{fontSize:'1.9cqw'}}>Official stamp</p></div>
                  <div>{cardAssets?.signature?<img src={cardAssets.signature} alt="Authorized KSOL signature" className="mx-auto h-[12cqw] w-full object-contain"/>:<div className="flex h-[12cqw] items-center justify-center text-slate-500" style={{fontSize:'1.9cqw'}}>Not uploaded</div>}<p className="border-t border-violet-100 font-semibold" style={{fontSize:'1.9cqw'}}>Authorized signatory</p></div>
                </div>
              </div>
            </div>
            <div className="flex h-[10%] shrink-0 items-center justify-center bg-[#29154d] font-semibold text-white" style={{fontSize:'2.1cqw'}}>KRISHAN SIR ONLINE LEARNING · krishansir.online</div>
          </div>
        </section>
        {assetError&&<p data-no-print role="alert" className="mt-2 text-center text-xs text-rose-700">Official branding could not be loaded. Refresh before printing.</p>}
        <div data-no-print className="mt-4 flex flex-wrap items-center justify-center gap-2"><button type="button" disabled={!cardAssets||assetError} className="inline-flex items-center gap-2 rounded-lg bg-[#57318e] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#43256e] disabled:opacity-50" onClick={()=>{setPrintError('');try{printEmployeeCard();}catch{setPrintError('Print is unavailable or the photo is still loading. Please try again.');}}}><Printer className="h-4 w-4"/>Print / Save as PDF</button></div>
        {printError&&<p data-no-print role="alert" className="mt-2 text-center text-xs text-rose-700">{printError}</p>}
        <p data-no-print className="mt-3 text-center text-xs text-slate-500">Front and back on one A4 sheet · CR80 / ID-1 · 85.60 × 53.98 mm each · Print at 100% / Actual size, with browser headers and footers off. Linear code contains the employee ID; QR opens secure verification. Sign in with authorized access. This is not a government-issued identity document.</p>
      </div>}
      {view==='id'&&(!summary.employeeId||summary.status!=='approved')&&<p role="status" className="rounded-xl border border-violet-100 bg-white p-4 text-sm text-slate-600">No active employee card is available.</p>}
      {view!=='id'&&<div className="grid items-start gap-3 lg:grid-cols-2">
        <section aria-label="My verified account details" className={panel}><h4 className={sectionTitle}><UserRound className="h-5 w-5 text-violet-700"/>Personal &amp; Contact Details</h4><dl className="mt-3 grid gap-2 sm:grid-cols-2">
        {([{label:'Full name',value:summary.displayName,Icon:UserRound},{label:'Contact email',value:summary.contactEmail,Icon:Mail},{label:'Phone',value:summary.phone,Icon:Phone},{label:'Experience',value:summary.experienceYears===null?null:summary.experienceYears+' years',Icon:BriefcaseBusiness}]).map(({label,value,Icon})=><div key={label} className="min-w-0 rounded-lg bg-[#f8f7fc] p-3"><dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-500"><Icon className="h-3.5 w-3.5 shrink-0 text-violet-700"/>{label}</dt><dd className="mt-1 break-words text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">{value||'Not provided'}</dd></div>)}</dl></section>
        <section aria-label="My qualifications" className={panel}><h4 className={sectionTitle}><GraduationCap className="h-5 w-5 text-violet-700"/>Educational Qualifications</h4>{summary.qualifications.length===0?<p className="mt-3 text-sm text-slate-600">No qualifications saved.</p>:<ul className="mt-3 space-y-2">{summary.qualifications.map((q,i)=><li key={i} className="flex items-center gap-3 rounded-lg border border-violet-100 p-3"><div className="rounded-lg bg-violet-50 p-2 text-violet-700"><GraduationCap className="h-5 w-5"/></div><div className="min-w-0 flex-1"><p className="break-words text-sm font-bold text-violet-950">{q.title}</p><p className="break-words text-xs text-slate-600">{q.institution}</p></div><span className="shrink-0 rounded-md bg-violet-50 px-2 py-1 text-xs font-semibold text-violet-800">{q.year}</span></li>)}</ul>}</section>
        <section aria-label="My resume records" className={panel+" lg:col-span-2"}><h4 className={sectionTitle}><FileCheck className="h-5 w-5 text-violet-700"/>Documents &amp; Verification</h4>{summary.resumeRecords.length===0?<p className="mt-3 text-sm text-slate-600">No resume on record.</p>:<ul className="mt-3 space-y-2">{summary.resumeRecords.map(r=><li key={r.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-violet-100 p-3"><FileCheck className="h-5 w-5 shrink-0 text-violet-700"/><span className="min-w-0 flex-1 break-all text-sm font-semibold text-slate-800">{r.filename}</span><span className={"rounded-full px-2 py-1 text-xs font-semibold "+(r.status==="verified"?"bg-emerald-50 text-emerald-800":r.status==="rejected"?"bg-rose-50 text-rose-800":"bg-amber-50 text-amber-800")}>Verification: {r.status}</span></li>)}</ul>}{summary.resumeRecords.length>0&&<details className="mt-3 rounded-lg border border-violet-100 bg-[#f8f7fc] p-3"><summary className="cursor-pointer text-xs font-bold text-violet-900">View document security and scan records</summary><div className="mt-3"><TeacherResumeScanSummary teacherUserId={userId}/></div></details>}<p className="mt-3 text-xs text-slate-500">Private records are read-only in this workspace.</p></section>
      </div>}
      {view==='all'&&<section className={panel}><h4 className={sectionTitle}><BookOpen className="h-5 w-5 text-violet-700"/>Approved Class / Subject Assignments</h4>{summary.approvedScopes.length===0?<p role="status" className="mt-3 text-sm text-slate-600">No active approved assignments.</p>:<ul aria-label="Approved teacher work assignments" className="mt-3 grid gap-2 sm:grid-cols-2">{summary.approvedScopes.map(scope=><li key={scope.id} className="rounded-lg border border-violet-100 bg-violet-50/40 p-3"><p className="text-sm font-bold text-indigo-950">{scope.label}</p><p className="mt-1 text-xs text-violet-700">Approved work: {scope.workLabel}</p></li>)}</ul>}<p className="mt-3 text-xs text-slate-500">Only server-confirmed active permissions are displayed.</p></section>}
    </div>}
  </section>;
}
