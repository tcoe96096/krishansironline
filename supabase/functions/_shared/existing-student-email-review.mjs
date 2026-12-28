/**
 * Review-only existing student email verification adapter.
 * Not an Edge endpoint. Never accept owner UID or destination email from a client.
 * Injected dependencies must derive owner from a validated session and atomically
 * consume a purpose-specific proof in trusted storage.
 */
const PURPOSE='existing_student_email_v1';
const fail=()=>({ok:false,code:'verification_unavailable'});
const uidOk=x=>typeof x==='string' && x.length>0 && x.length<=128;
const emailOk=x=>typeof x==='string' && x.length<=254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x);
const codeOk=x=>typeof x==='string' && /^\d{6}$/.test(x);
const requestOk=x=>typeof x==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const eligible=s=>s && s.kind==='student' && s.accountStatus==='active' && s.approvalStatus==='approved' && s.deleted!==true;
async function owner(deps,session) {
  const auth=await deps.resolveSession(session);
  if (!auth || auth.authenticated!==true || !uidOk(auth.uid) || auth.recentAuth!==true) return null;
  const s=await deps.loadStudent(auth.uid);
  if (!eligible(s) || s.uid!==auth.uid || !emailOk(s.email) || s.emailVerifiedByAuth!==true) return null;
  return {uid:auth.uid,email:s.email.trim().toLowerCase(),verified:s.ksolEmailVerified===true};
}
function dependencies(d,names) {return d && names.every(n=>typeof d[n]==='function');}
export async function beginExistingEmailVerification(input,deps) {
  if (!input || !requestOk(input.requestId) || !dependencies(deps,['resolveSession','loadStudent','issueProof','sendEmail'])) return fail();
  try {
    const current=await owner(deps,input.session);
    if (!current) return fail();
    // Durable KSOL verification, not merely Auth email confirmation, ends the flow.
    if (current.verified) return {ok:true,alreadyVerified:true};
    const proof=await deps.issueProof({ownerUid:current.uid,email:current.email,purpose:PURPOSE,requestId:input.requestId});
    if (!proof || proof.ok!==true || proof.ownerUid!==current.uid || proof.email!==current.email || proof.purpose!==PURPOSE || proof.requestId!==input.requestId) return fail();
    // Delivery is idempotent per request ID; adapter must not expose code in response.
    const sent=await deps.sendEmail({ownerUid:current.uid,email:current.email,purpose:PURPOSE,requestId:input.requestId});
    if (!sent || sent.ok!==true) return fail();
    return {ok:true};
  } catch {return fail();}
}
export async function completeExistingEmailVerification(input,deps) {
  if (!input || !requestOk(input.requestId) || !codeOk(input.code) ||
      !dependencies(deps,['resolveSession','loadStudent','consumeProofAndMarkVerified'])) return fail();
  try {
    const current=await owner(deps,input.session);
    if (!current) return fail();
    if (current.verified) return {ok:true,alreadyVerified:true};
    // Single database transaction must verify MAC, expiry, purpose, owner,
    // destination and request, consume proof, and record verification on same UID.
    const result=await deps.consumeProofAndMarkVerified({ownerUid:current.uid,email:current.email,purpose:PURPOSE,requestId:input.requestId,code:input.code});
    if (!result || result.ok!==true || result.ownerUid!==current.uid || result.purpose!==PURPOSE) return fail();
    return {ok:true,alreadyVerified:result.alreadyVerified===true};
  } catch {return fail();}
}
