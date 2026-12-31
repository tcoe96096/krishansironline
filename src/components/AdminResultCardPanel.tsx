import { downloadScoreCardImage, type ScoreCardImageFormat } from '../lib/scoreCardImage';
import React,{useEffect,useRef,useState} from 'react';
import {useAuth} from '../context/AuthContext';
import {getAdminResultCardStatus,transitionResultCard,uploadAndApproveResultCardPdf,isResultCardBackendEnabled,isResultAdminPreparationEnabled,isResultAutomaticGenerationEnabled,generateAndApproveResultCard,getResultPreparationEligibility,type ResultPreparationEligibility,type AdminResultCardStatus,isAutoPreparedReviewEnabled,getAutoPreparedStatus,previewAutoPreparedPdf,approveAutoPreparedPdf,type AutoPreparedStatus,previewAdminIssuedResultPdf,recordVerifiedResultSharing,type ResultSharingAuthorizationKind,isResultManualApprovalEnabled,isResultManualReleaseEnabled} from '../services/resultCardBackend';

type Target={attemptId:string;studentName:string;rollNo:string;classLevel:string;testTitle:string;submitted:boolean};
function ApprovalWorkspace({target,ownerId,onClose}:{target:Target;ownerId:string;onClose:()=>void}){
  const {user}=useAuth();
  const identity=useRef(user?.id);identity.current=user?.id;
  const active=useRef(false);
  const lock=useRef(false);
  const [current,setCurrent]=useState<AdminResultCardStatus|null>(null);
  const [issuedUrl,setIssuedUrl]=useState('');
  const [expanded,setExpanded]=useState(false);
  useEffect(()=>()=>{if(issuedUrl)URL.revokeObjectURL(issuedUrl);},[issuedUrl]);
  useEffect(()=>{
    if(!issuedUrl)return;
    const close=(e:KeyboardEvent)=>{if(e.key==='Escape'){setIssuedUrl('');setExpanded(false);}};
    window.addEventListener('keydown',close);
    return()=>window.removeEventListener('keydown',close);
  },[issuedUrl]);
  const [loaded,setLoaded]=useState(false);
  const [autoStatus,setAutoStatus]=useState<AutoPreparedStatus|null>(null);
  const [reviewedDigest,setReviewedDigest]=useState('');
  const [reviewUrl,setReviewUrl]=useState('');
  const [reviewConfirmed,setReviewConfirmed]=useState(false);
  const autoEnabled=isAutoPreparedReviewEnabled();
  useEffect(()=>()=>{if(reviewUrl)URL.revokeObjectURL(reviewUrl);},[reviewUrl]);
  const [eligibility,setEligibility]=useState<ResultPreparationEligibility|null>(null);
  const [busy,setBusy]=useState(false);
  const [file,setFile]=useState<File|null>(null);
  const [checked,setChecked]=useState(false);
  const [message,setMessage]=useState('');
  const [sharingOpen,setSharingOpen]=useState(false);
  const [sharingKind,setSharingKind]=useState<ResultSharingAuthorizationKind|''>('');
  const [sharingEvidence,setSharingEvidence]=useState('');
  const [sharingConfirmed,setSharingConfirmed]=useState(false);
  const [sharingSaved,setSharingSaved]=useState(false);
  const uploadRetry=useRef<{version:number;file:File;key:string}|null>(null);
  const generationRetry=useRef<{version:number;key:string}|null>(null);
  const transitionRetry=useRef<{version:number;operation:'release'|'revoke';key:string}|null>(null);
  const valid=()=>active.current&&identity.current===ownerId;
  async function reconcile(){
    const [next,eligible,prepared]=await Promise.all([getAdminResultCardStatus(target.attemptId),getResultPreparationEligibility(target.attemptId),autoEnabled?getAutoPreparedStatus(target.attemptId):Promise.resolve(null)]);
    if(!valid())return;
    setIssuedUrl('');setExpanded(false);setSharingOpen(false);setSharingKind('');setSharingEvidence('');setSharingConfirmed(false);setSharingSaved(false);setCurrent(next);setEligibility(eligible);setAutoStatus(prepared);setReviewedDigest('');setReviewUrl('');setReviewConfirmed(false);setLoaded(true);
  }
  async function refresh(){
    if(lock.current||!valid())return;
    lock.current=true;setBusy(true);setLoaded(false);setMessage('');
    try{await reconcile();}
    catch{if(valid()){setCurrent(null);setMessage('Permission or server status unavailable. No action allowed.');}}
    finally{lock.current=false;if(valid())setBusy(false);}
  }
  useEffect(()=>{active.current=true;void refresh();return()=>{active.current=false;};},[]);
  const nextVersion=current?.state==='revoked'?current.version+1:1;
  const awaitingPdf=loaded&&(!current||current.state==='revoked');
  const canUpload=import.meta.env.VITE_RESULT_MANUAL_UPLOAD_ENABLED==='true'&&awaitingPdf;
  const autoInFlight=autoEnabled&&!current&&['queued','claimed','prepared'].includes(autoStatus||'');
  const canReview=autoEnabled&&loaded&&!current&&autoStatus==='prepared'&&eligibility==='eligible';
  const manualApprovalEnabled=isResultManualApprovalEnabled();
  const manualReleaseEnabled=isResultManualReleaseEnabled();
  const canGenerate=awaitingPdf&&!autoInFlight&&eligibility==='eligible'&&isResultAutomaticGenerationEnabled();
  async function enableMaskedSharing(){
    if(!valid()||lock.current||!loaded||current?.state!=='released'||!sharingKind||!sharingConfirmed||!/^[A-Za-z0-9._:-]{8,120}$/.test(sharingEvidence.trim()))return;
    const version=current.version;
    lock.current=true;setBusy(true);setMessage('');
    try{
      await recordVerifiedResultSharing(target.attemptId,version,sharingKind,sharingEvidence.trim());
      if(valid()){setSharingSaved(true);setSharingOpen(false);setSharingEvidence('');setSharingConfirmed(false);setMessage('Verified sharing permission recorded. Scan the existing QR to see the masked name and results.');}
    }catch{if(valid())setMessage('Permission not recorded. Confirm this is a current QR-enabled released report and verify the authorization record.');}
    finally{lock.current=false;if(valid())setBusy(false);}
  }
  async function downloadImage(format:ScoreCardImageFormat){
    if(!valid()||lock.current||!loaded||current?.state!=='released')return;
    const version=current.version;
    lock.current=true;setBusy(true);setMessage('');
    try{
      const pdf=await previewAdminIssuedResultPdf(target.attemptId,version);
      if(valid())await downloadScoreCardImage(pdf,format,'score-card-'+target.attemptId+'-v'+version,valid);
    }catch{if(valid())setMessage('Image download unavailable. Refresh server status or use PDF.');}
    finally{lock.current=false;if(valid())setBusy(false);}
  }
  async function previewIssued(){
    if(!valid()||lock.current||!loaded||current?.state!=='released')return;
    lock.current=true;setBusy(true);setIssuedUrl('');setExpanded(false);setMessage('');
    try{
      const pdf=await previewAdminIssuedResultPdf(target.attemptId,current.version);
      if(valid())setIssuedUrl(URL.createObjectURL(pdf));
    }catch{if(valid())setMessage('Issued PDF preview unavailable. Refresh server status.');}
    finally{lock.current=false;if(valid())setBusy(false);}
  }
  async function previewPrepared(){
    if(!valid()||lock.current||!canReview)return;
    lock.current=true;setBusy(true);setReviewedDigest('');setReviewUrl('');setReviewConfirmed(false);setMessage('');
    try{
      const pdf=await previewAutoPreparedPdf(target.attemptId);
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await pdf.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
      if(valid()){setReviewedDigest(digest);setReviewUrl(URL.createObjectURL(pdf));}
    }catch{if(valid())setMessage('Prepared PDF preview unavailable. Refresh status.');}
    finally{lock.current=false;if(valid())setBusy(false);}
  }
  async function approvePrepared(){
    if(!valid()||lock.current||!canReview||!reviewedDigest||!reviewConfirmed)return;
    if(!window.confirm('Approve the exact reviewed PDF? Student release remains separate.'))return;
    lock.current=true;setBusy(true);setLoaded(false);setMessage('');
    try{await approveAutoPreparedPdf(target.attemptId,reviewedDigest);if(valid()){await reconcile();setMessage('PDF approved. Release is a separate action.');}}
    catch{if(valid())setMessage('Approval not confirmed. Refresh and review the current PDF.');}
    finally{lock.current=false;if(valid())setBusy(false);}
  }
  async function generate(){
    if(!valid()||lock.current||!canGenerate)return;
    if(!window.confirm('Generate and approve the latest five examinations for this student? Release is separate.'))return;
    const version=nextVersion;
    if(!generationRetry.current||generationRetry.current.version!==version)generationRetry.current={version,key:crypto.randomUUID()};
    lock.current=true;setBusy(true);setLoaded(false);setMessage('');
    try{
      await generateAndApproveResultCard(target.attemptId,version,generationRetry.current.key);
      if(!valid())return;
      await reconcile();
      if(valid()){generationRetry.current=null;setMessage('Server status refreshed. Release is a separate action.');}
    }catch{if(valid())setMessage('Generation not confirmed. Refresh server status before taking any further action.');}
    finally{lock.current=false;if(valid())setBusy(false);}
  }
  async function approve(){
    if(!valid()||lock.current||!canUpload||!file||!checked)return;
    if(!window.confirm('Confirm this PDF belongs to the displayed student and test. Approval will not release the PDF.'))return;
    const selected=file,version=nextVersion;
    if(!uploadRetry.current||uploadRetry.current.file!==selected||uploadRetry.current.version!==version)uploadRetry.current={file:selected,version,key:crypto.randomUUID()};
    lock.current=true;setBusy(true);setLoaded(false);setMessage('');
    try{
      await uploadAndApproveResultCardPdf(target.attemptId,version,selected,uploadRetry.current.key);
      if(!valid())return;
      await reconcile();
      if(valid()){setFile(null);setChecked(false);uploadRetry.current=null;setMessage('Server status refreshed after approval. Release is a separate action.');}
    }catch{if(valid())setMessage('Approval not confirmed. Refresh before retrying; do not upload a different PDF.');}
    finally{lock.current=false;if(valid())setBusy(false);}
  }
  async function transition(operation:'release'|'revoke'){
    if(!valid()||lock.current||!loaded||!current||current.state!==(operation==='release'?'approved':'released'))return;
    if(!window.confirm(operation==='release'?'Release this approved version to the displayed student?':'Revoke access to this version? Previously downloaded copies cannot be recalled.'))return;
    const version=current.version;
    if(!transitionRetry.current||transitionRetry.current.version!==version||transitionRetry.current.operation!==operation)transitionRetry.current={version,operation,key:crypto.randomUUID()};
    lock.current=true;setBusy(true);setLoaded(false);setMessage('');
    try{
      await transitionResultCard(target.attemptId,version,operation,transitionRetry.current.key);
      if(!valid())return;
      await reconcile();
      if(valid()){transitionRetry.current=null;setMessage('Server status refreshed after requested transition.');}
    }catch{if(valid())setMessage('Action not confirmed. Refresh current status before retrying.');}
    finally{lock.current=false;if(valid())setBusy(false);}
  }
  return <section className="space-y-3 rounded-2xl border border-sky-200 bg-white p-4">
    <div className="flex flex-wrap justify-between gap-2"><h3 className="font-bold">Cumulative Report Card — Approval and Publication</h3><button type="button" onClick={onClose} disabled={busy} className="text-xs underline">Close</button></div>
    <dl className="grid gap-2 rounded-xl bg-slate-50 p-3 text-sm sm:grid-cols-2"><div><dt>Student</dt><dd className="font-semibold">{target.studentName}</dd></div><div><dt>Roll / Class</dt><dd>{target.rollNo||'—'} / {target.classLevel||'—'}</dd></div><div><dt>Test</dt><dd>{target.testTitle}</dd></div><div className="break-all"><dt>Attempt</dt><dd>{target.attemptId}</dd></div></dl>
    <p className="text-sm">Status: {loaded?(current?current.state+' · v'+current.version:'No approved PDF'):'Not verified'}</p>
    {autoEnabled&&loaded&&!current&&autoStatus&&<p className="rounded-lg bg-slate-50 p-2 text-xs">Automatic PDF: {autoStatus==='claimed'?'Preparing':autoStatus==='prepared'?'Ready for review':autoStatus==='needs_review'?'Needs manual review':autoStatus==='superseded'?'Superseded': 'Queued'}</p>}
    {canReview&&<div className="space-y-2 rounded-xl border border-sky-200 p-3"><button type="button" disabled={busy} onClick={()=>void previewPrepared()} className="rounded-lg border px-3 py-2 text-xs font-semibold">Preview automatically prepared PDF</button>{reviewUrl&&<><iframe title="Private prepared PDF preview" src={reviewUrl} className="h-[480px] w-full rounded border"/>{manualApprovalEnabled&&<><label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={reviewConfirmed} disabled={busy} onChange={e=>setReviewConfirmed(e.target.checked)}/>I reviewed the student identity, examination marks and complete PDF.</label><button type="button" disabled={busy||!reviewConfirmed||!reviewedDigest} onClick={()=>void approvePrepared()} className="rounded-lg bg-sky-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Approve reviewed PDF (exception only)</button></>}</>}</div>}
    {canGenerate&&<button type="button" disabled={busy} onClick={()=>void generate()} className="rounded-lg bg-sky-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Prepare Latest 5 Exam PDF</button>}
    {awaitingPdf&&eligibility!=='eligible'&&<p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{eligibility==='account_ineligible'?'Student account is not active or eligible. Select an active, approved student record.':eligibility==='template_missing'?'Published report card template is required.':eligibility==='record_incomplete'||eligibility==='profile_missing'?'Student or result record is incomplete. Review the original record before preparing a PDF.':'This result is not eligible for PDF preparation.'}</p>}{awaitingPdf&&eligibility==='eligible'&&!canUpload&&!canGenerate&&!autoInFlight&&<p className="text-sm text-slate-600">Automatic report generation is awaiting server activation. Manual PDF upload is disabled.</p>}
    {canUpload&&<div className="space-y-3"><label className="block text-xs font-semibold">Version {nextVersion} · PDF (max 10 MB)<input type="file" accept="application/pdf" disabled={busy} className="mt-2 block max-w-full text-xs" onChange={e=>{setFile(e.target.files?.[0]??null);setChecked(false);uploadRetry.current=null;}}/></label><label className="flex items-start gap-2 text-xs"><input type="checkbox" disabled={busy||!file} checked={checked} onChange={e=>setChecked(e.target.checked)}/>I have checked the complete PDF against this student's identity, test and marks.</label><button type="button" disabled={busy||!file||!checked} onClick={()=>void approve()} className="rounded-lg bg-sky-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Upload and Approve</button></div>}
    {isResultCardBackendEnabled()&&loaded&&current?.state==='approved'&&manualReleaseEnabled&&<button type="button" disabled={busy} onClick={()=>void transition('release')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Release to student (exception only)</button>}
    {isResultCardBackendEnabled()&&loaded&&current?.state==='released'&&<button type="button" disabled={busy||!!issuedUrl} onClick={()=>void previewIssued()} className="rounded-lg border border-sky-300 px-3 py-2 text-xs font-bold text-sky-900 disabled:opacity-40">Preview Score Card</button>}
    {isResultCardBackendEnabled()&&loaded&&current?.state==='released'&&<div className="space-y-2 rounded-lg border border-slate-200 p-3">
      <button type="button" disabled={busy||sharingSaved} onClick={()=>setSharingOpen(v=>!v)} className="text-xs font-bold text-purple-900 underline disabled:opacity-50">{sharingSaved?'Masked QR sharing recorded':'Enable masked QR result sharing / मास्क नाम सत्यापन'}</button>
      {sharingOpen&&<div className="space-y-2">
        <p className="text-xs text-slate-600">Record existing, verified permission for this exact report. Public QR viewers see a masked name, exam and marks; the original PDF stays private. Do not enter personal information in the evidence reference.</p>
        <label className="block text-xs font-semibold">Verified permission from<select value={sharingKind} disabled={busy} onChange={e=>{setSharingKind(e.target.value as ResultSharingAuthorizationKind|'');setSharingConfirmed(false);}} className="mt-1 block w-full rounded border p-2"><option value="">Select verified permission type</option><option value="verified_adult">Adult student (18+)</option><option value="verified_guardian">Verified parent / legal guardian</option></select></label>
        <label className="block text-xs font-semibold">Consent record reference<input value={sharingEvidence} maxLength={120} disabled={busy} onChange={e=>{setSharingEvidence(e.target.value);setSharingConfirmed(false);}} className="mt-1 block w-full rounded border p-2" placeholder="Internal authorization record ID" autoComplete="off"/></label>
        <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={sharingConfirmed} disabled={busy} onChange={e=>setSharingConfirmed(e.target.checked)}/>I verified the actual student or guardian permission for this exact report and the referenced record exists.</label>
        <button type="button" disabled={busy||!sharingKind||!sharingConfirmed||!/^[A-Za-z0-9._:-]{8,120}$/.test(sharingEvidence.trim())} onClick={()=>void enableMaskedSharing()} className="rounded-lg bg-purple-800 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">Save verified permission</button>
      </div>}
    </div>}
    {issuedUrl&&loaded&&current?.state==='released'&&<section aria-label="Official Score Card preview" className={expanded?'fixed inset-0 z-[100] flex flex-col gap-2 bg-white p-3':'space-y-2 rounded-xl border border-sky-200 p-3'}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-bold">Official Score Card · v{current.version}</h4><div className="flex gap-3"><button type="button" onClick={()=>setExpanded(v=>!v)} className="text-xs font-semibold underline">{expanded?'Exit full screen':'Full screen'}</button><button type="button" onClick={()=>{setIssuedUrl('');setExpanded(false);}} className="text-xs font-semibold underline">Close</button></div></div>
      <iframe title="Issued private score card PDF" src={issuedUrl} className={expanded?'min-h-0 w-full flex-1 rounded border':'h-[65vh] w-full rounded border'}/>
      <a href={issuedUrl} download={'score-card-'+target.attemptId+'-v'+current.version+'.pdf'} className="inline-block rounded-lg bg-sky-900 px-4 py-2 text-sm font-bold text-white">Download PDF</a>
      {(['png','jpg'] as const).map(format=><button key={format} type="button" disabled={busy} onClick={()=>void downloadImage(format)} className="inline-block rounded-lg border border-sky-300 px-4 py-2 text-sm font-bold text-sky-900 disabled:opacity-50">Download Ultra HD {format.toUpperCase()}</button>)}
      {busy&&<p role="status" className="text-xs">Preparing image…</p>}
      {message&&<p role="status" className="text-xs">{message}</p>}
    </section>}
    {isResultCardBackendEnabled()&&loaded&&current?.state==='released'&&<button type="button" disabled={busy} onClick={()=>void transition('revoke')} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-800 disabled:opacity-40">Revoke</button>}
    {loaded&&current?.state==='approved'&&!isResultCardBackendEnabled()&&<p className="text-sm text-slate-600">Private PDF prepared and approved. Student publication is not enabled yet.</p>}{message&&<p role="status" className="text-xs text-slate-700">{message}</p>}
    <button type="button" disabled={busy} onClick={()=>void refresh()} className="block text-xs font-semibold underline disabled:opacity-40">{busy?'Checking…':'Refresh server status'}</button>
  </section>;
}
export function AdminResultCardPanel({target,onClose}:{target:Target;onClose:()=>void}){
  const {user}=useAuth();
  if(!isResultAdminPreparationEnabled()||!user?.id||!target.submitted||!target.studentName.trim())return null;
  return <ApprovalWorkspace key={user.id+':'+target.attemptId} target={target} ownerId={user.id} onClose={onClose}/>;
}
