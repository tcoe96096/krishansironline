import { requireSupabase } from '../lib/supabase';

/**
 * Result Card Backend integration adapter.
 * OFF by default: enable only after independent restore verification,
 * successful authenticated Preview tests and an approved production release.
 * This never sends PDFs directly from the browser or accesses private tables.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ResultOperation = 'release' | 'revoke';
export type ResultState = 'released' | 'revoked';

export const isResultCardBackendEnabled = (): boolean =>
  import.meta.env.VITE_RESULT_CARD_BACKEND_ENABLED === 'true';

export const isResultAdminPreparationEnabled = (): boolean =>
  isResultCardBackendEnabled() || import.meta.env.VITE_RESULT_PREPARATION_ENABLED === 'true';

export const isResultManualApprovalEnabled = (): boolean =>
  isResultCardBackendEnabled() && import.meta.env.VITE_RESULT_MANUAL_APPROVAL_ENABLED === 'true';

export const isResultManualReleaseEnabled = (): boolean =>
  isResultCardBackendEnabled() && import.meta.env.VITE_RESULT_MANUAL_RELEASE_ENABLED === 'true';

function requireAdminPreparation() {
  if (!isResultAdminPreparationEnabled()) throw new Error('Admin report preparation is disabled.');
}

function requireResultFeature() {
  if (!isResultCardBackendEnabled()) {
    throw new Error('Result Card Backend is not active for this deployment.');
  }
}

function assertVersionedAttempt(attemptId: string, expectedVersion: number) {
  if (!UUID_RE.test(attemptId) || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1) {
    throw new Error('Invalid result attempt or version.');
  }
}

/**
 * Super-admin only; authorization and idempotency are enforced by the RPC.
 * Callers must retain the SAME requestKey when retrying an uncertain response.
 */
export type AdminResultCardStatus =
  { version: number; state: 'approved' | 'released' | 'revoked' };

/** Status is derived only from an authenticated super-admin RPC. */
export async function getAdminResultCardStatus(
  attemptId: string,
): Promise<AdminResultCardStatus | null> {
  requireAdminPreparation();
  if (!UUID_RE.test(attemptId)) throw new Error('Invalid result attempt.');
  const { data, error } = await requireSupabase().rpc('ksol_result_admin_status', {
    p_attempt_id: attemptId,
  });
  if (error) throw new Error('Unable to read Result Card publication status.');
  if (data === null) return null;
  if (typeof data?.version !== 'number' || !Number.isSafeInteger(data.version) ||
      data.version < 1 ||
      (data.state !== 'approved' && data.state !== 'released' && data.state !== 'revoked')) {
    throw new Error('Unexpected Result Card status.');
  }
  return { version: data.version, state: data.state };
}

/**
 * Super-admin upload candidate. The Edge server verifies the user, computes
 * the digest, stores a private immutable PDF and requests approval in SQL.
 * This is not publication; release requires a separate authorized action.
 */
export async function uploadAndApproveResultCardPdf(
  attemptId: string,
  expectedVersion: number,
  pdf: File,
  requestKey: string,
): Promise<{ state: 'approved'; sha256: string; version: number }> {
  requireResultFeature();
  assertVersionedAttempt(attemptId, expectedVersion);
  if (!UUID_RE.test(requestKey) || !(pdf instanceof File) ||
      pdf.type !== 'application/pdf' || pdf.size < 8 || pdf.size > 10485760) {
    throw new Error('Invalid result PDF upload.');
  }
  const body = new FormData();
  body.append('attemptId', attemptId);
  body.append('expectedVersion', String(expectedVersion));
  body.append('requestKey', requestKey);
  body.append('pdf', pdf);
  const { data, error } = await requireSupabase().functions.invoke(
    'ksol-result-pdf-upload',
    { body },
  );
  if (error) throw new Error('Result PDF upload or approval failed.');
  const response = data as { state?: unknown; sha256?: unknown; version?: unknown } | null;
  if (response?.state !== 'approved' ||
      typeof response.sha256 !== 'string' ||
      !/^[0-9a-f]{64}$/.test(response.sha256) ||
      response.version !== expectedVersion) {
    throw new Error('Unexpected PDF approval response.');
  }
  return { state: 'approved', sha256: response.sha256, version: expectedVersion };
}

export async function transitionResultCard(
  attemptId: string,
  expectedVersion: number,
  operation: ResultOperation,
  requestKey: string,
): Promise<ResultState> {
  requireResultFeature();
  assertVersionedAttempt(attemptId, expectedVersion);
  if (!UUID_RE.test(requestKey) || (operation !== 'release' && operation !== 'revoke')) {
    throw new Error('Invalid transition request.');
  }
  const { data, error } = await requireSupabase().rpc('ksol_result_transition', {
    p_attempt_id: attemptId,
    p_expected_version: expectedVersion,
    p_operation: operation,
    p_request_key: requestKey,
  });
  if (error) throw new Error('Result transition was not completed.');
  if (data !== (operation === 'release' ? 'released' : 'revoked')) {
    throw new Error('Unexpected result transition response.');
  }
  return data;
}

/**
 * Returns the signed-in student's current published result version.
 * No teacher/admin or other-student record is returned by this RPC.
 * Null means unavailable or not yet published.
 */
export async function getMyReleasedResultCardVersion(
  attemptId: string,
): Promise<number | null> {
  requireResultFeature();
  if (!UUID_RE.test(attemptId)) throw new Error('Invalid result attempt.');
  const { data, error } = await requireSupabase().rpc(
    'ksol_my_released_result_version',
    { p_attempt_id: attemptId },
  );
  if (error) throw new Error('Unable to verify result publication.');
  if (data === null) return null;
  if (!Number.isSafeInteger(data) || data < 1) {
    throw new Error('Invalid released result version.');
  }
  return data;
}

/**
 * Fetches the student's current authorized private PDF as bytes.
 * The server rechecks exact ownership and release state on every request,
 * returning no reusable signed Storage URL. Do not persist the Blob.
 */
export async function getMyResultCardPdfDownload(
  attemptId: string,
  expectedVersion: number,
): Promise<Blob> {
  requireResultFeature();
  assertVersionedAttempt(attemptId, expectedVersion);
  const { data, error } = await requireSupabase().functions.invoke(
    'ksol-result-pdf-download',
    { body: { attemptId, expectedVersion } },
  );
  if (error || !(data instanceof Blob) ||
      data.type !== 'application/pdf' ||
      data.size < 8 || data.size > 10485760) {
    throw new Error('Result download could not be authorized.');
  }
  if (await data.slice(0, 5).text() !== '%PDF-') {
    throw new Error('Invalid Result Card PDF response.');
  }
  return data;
}

/** Independent opt-in; both client and server must be enabled. */
export const isResultAutomaticGenerationEnabled=():boolean =>
  isResultAdminPreparationEnabled() && (import.meta.env.VITE_RESULT_PREPARATION_ENABLED==='true' || import.meta.env.VITE_RESULT_AUTOMATIC_GENERATION_ENABLED==='true');

export async function generateAndApproveResultCard(attemptId:string,expectedVersion:number,requestKey:string):Promise<AdminResultCardStatus>{
  requireAdminPreparation();
  if(!isResultAutomaticGenerationEnabled())throw new Error('Automatic PDF generation is disabled.');
  assertVersionedAttempt(attemptId,expectedVersion);
  if(!UUID_RE.test(requestKey)||expectedVersion>2147483647)throw new Error('Invalid generation request.');
  const {data,error}=await requireSupabase().functions.invoke('ksol-result-pdf-generate',{body:{attemptId,expectedVersion,requestKey}});
  if(error||data?.state!=='approved'||data.version!==expectedVersion)throw new Error('Generation not confirmed.');
  return {state:'approved',version:expectedVersion};
}

export type ResultPreparationEligibility='eligible'|'not_submitted'|'profile_missing'|'account_ineligible'|'record_incomplete'|'template_missing'|'not_available';
export async function getResultPreparationEligibility(attemptId:string):Promise<ResultPreparationEligibility>{
  requireAdminPreparation();
  if(!UUID_RE.test(attemptId))throw new Error('Invalid result attempt.');
  const {data,error}=await requireSupabase().rpc('ksol_result_preparation_eligibility',{p_attempt_id:attemptId});
  if(error||!['eligible','not_submitted','profile_missing','account_ineligible','record_incomplete','template_missing','not_available'].includes(data))throw new Error('Eligibility not confirmed.');
  return data as ResultPreparationEligibility;
}

/** Recipient-only verification: hash the selected PDF locally; send only the
 * reference, current released version and digest. No PDF bytes are uploaded. */
export async function verifyMyResultCardBarcode(
  reference: string, expectedVersion: number, pdf: Blob,
): Promise<boolean> {
  requireResultFeature();
  if (!/^\d{20}$/.test(reference) ||
      !Number.isSafeInteger(expectedVersion) || expectedVersion < 1 || expectedVersion > 2147483647 ||
      !(pdf instanceof Blob) || pdf.size < 8 || pdf.size > 10485760 ||
      await pdf.slice(0,5).text() !== '%PDF-') {
    throw new Error('Invalid barcode or PDF.');
  }
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await pdf.arrayBuffer())),
    b => b.toString(16).padStart(2,'0')).join('');
  const {data,error} = await requireSupabase().rpc('ksol_verify_my_result_barcode',{
    p_reference:reference,p_expected_version:expectedVersion,p_pdf_sha256:digest,
  });
  if(error || typeof data !== 'boolean')throw new Error('Barcode verification unavailable.');
  return data;
}

export type AutoPreparedStatus='queued'|'claimed'|'prepared'|'needs_review'|'superseded';
export const isAutoPreparedReviewEnabled=():boolean =>
  isResultCardBackendEnabled() && import.meta.env.VITE_RESULT_AUTO_PREPARED_REVIEW_ENABLED==='true';

function requireAutoReview(attemptId:string){
  if(!isAutoPreparedReviewEnabled()||!UUID_RE.test(attemptId))throw new Error('Automatic preparation review is unavailable.');
}

export async function getAutoPreparedStatus(attemptId:string):Promise<AutoPreparedStatus|null>{
  requireAutoReview(attemptId);
  const {data,error}=await requireSupabase().rpc('ksol_admin_prepared_result_status',{p_attempt_id:attemptId});
  if(error || (data!==null&&!['queued','claimed','prepared','needs_review','superseded'].includes(data)))throw new Error('Automatic preparation status unavailable.');
  return data as AutoPreparedStatus|null;
}

export async function previewAutoPreparedPdf(attemptId:string):Promise<Blob>{
  requireAutoReview(attemptId);
  const {data,error}=await requireSupabase().functions.invoke('ksol-result-prepared-review',{body:{attemptId,operation:'preview'}});
  if(error||!(data instanceof Blob)||data.type!=='application/pdf'||data.size<8||data.size>10485760||await data.slice(0,5).text()!=='%PDF-')throw new Error('Prepared PDF could not be verified.');
  return data;
}

export async function approveAutoPreparedPdf(attemptId:string,expectedDigest:string):Promise<AdminResultCardStatus>{
  requireAutoReview(attemptId);
  if(!/^[a-f0-9]{64}$/.test(expectedDigest))throw new Error('Preview verification required.');
  const {data,error}=await requireSupabase().functions.invoke('ksol-result-prepared-review',{body:{attemptId,operation:'approve',expectedDigest}});
  if(error||data?.state!=='approved'||data.version!==1)throw new Error('Prepared PDF approval not confirmed.');
  return {state:'approved',version:1};
}

/** Retrieves the exact released PDF through the separately authorized admin proxy. */
export async function previewAdminIssuedResultPdf(attemptId:string,expectedVersion:number):Promise<Blob>{
  requireResultFeature();
  assertVersionedAttempt(attemptId,expectedVersion);
  const {data,error}=await requireSupabase().functions.invoke('ksol-admin-issued-pdf',{body:{attemptId,expectedVersion}});
  if(error||!(data instanceof Blob)||data.type!=='application/pdf'||data.size<8||data.size>10485760||await data.slice(0,5).text()!=='%PDF-')throw new Error('Issued PDF preview unavailable.');
  return data;
}

/** Per-report sharing controls, separate from private PDF download. */
export type ResultPublicSharingStatus='unavailable'|'disabled'|'authorized'|'withdrawn';
export async function getMyResultPublicSharingStatus(attemptId:string):Promise<ResultPublicSharingStatus>{
  requireResultFeature();
  if(!UUID_RE.test(attemptId))throw new Error('Invalid result attempt.');
  const {data,error}=await requireSupabase().rpc('ksol_my_result_public_sharing_status',{p_attempt_id:attemptId});
  if(error||!['unavailable','disabled','authorized','withdrawn'].includes(data))throw new Error('Sharing status unavailable.');
  return data as ResultPublicSharingStatus;
}
export async function withdrawMyResultPublicSharing(attemptId:string):Promise<void>{
  requireResultFeature();
  if(!UUID_RE.test(attemptId))throw new Error('Invalid result attempt.');
  const {data,error}=await requireSupabase().rpc('ksol_my_withdraw_result_public_sharing',{p_attempt_id:attemptId});
  if(error||data!==true)throw new Error('Withdrawal not confirmed.');
}

/** Record only separately verified adult/guardian permission for this exact issued report. */
export type ResultSharingAuthorizationKind='verified_adult'|'verified_guardian';
export async function recordVerifiedResultSharing(attemptId:string,version:number,kind:ResultSharingAuthorizationKind,evidence:string):Promise<void>{
  requireResultFeature();
  assertVersionedAttempt(attemptId,version);
  if(!['verified_adult','verified_guardian'].includes(kind)||!/^[A-Za-z0-9._:-]{8,120}$/.test(evidence))throw new Error('Verified evidence reference required.');
  const {data,error}=await requireSupabase().rpc('ksol_admin_record_verified_result_sharing',{
    p_attempt_id:attemptId,p_expected_version:version,p_kind:kind,p_evidence:evidence
  });
  if(error||data!==true)throw new Error('Sharing authorization not recorded.');
}
