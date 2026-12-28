/**
 * Universal signup orchestration candidate. Not wired to any deployed Edge function.
 * Dependencies are injected so the security boundaries can be tested independently.
 * The OTP verifier must atomically consume a purpose-bound proof and return its owner.
 * The account finalizer must be transactional and idempotent on the auth UID.
 */
import { validateUniversalProfile } from './universal-profile-review.mjs';

const genericFailure = () => ({ok:false, code:'signup_unavailable'});
const validEmail = x => typeof x === 'string' && x.length <= 254 &&
  /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(x) &&
  !x.endsWith('@login.krishansir.online');
const encoder = new TextEncoder();

export async function completeUniversalSignup(input, deps) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return genericFailure();
  if (!deps || typeof deps.loadPolicy !== 'function' ||
      typeof deps.consumeSignupProof !== 'function' ||
      typeof deps.createAccount !== 'function' ||
      typeof deps.finalizeProfile !== 'function') return genericFailure();
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!validEmail(email) || typeof input.password !== 'string' ||
      input.password.length < 8 || encoder.encode(input.password).length > 72 ||
      !/[a-z]/i.test(input.password) || !/[0-9]/.test(input.password) ||
      typeof input.code !== 'string' || !/^\d{6}$/.test(input.code)) return genericFailure();
  try {
    const policy = await deps.loadPolicy();
    const checked = validateUniversalProfile(input.profile, policy);
    if (!checked.ok) return {ok:false, code:'invalid_profile', fields:checked.errors};
    // The proof verifier, not the client, selects the verified address.
    // Never reuse the legacy signup or recovery OTP purpose.
    const proof = await deps.consumeSignupProof({email, code:input.code, purpose:'universal_signup_v2'});
    if (!proof || proof.verified !== true || proof.purpose !== 'universal_signup_v2' ||
        proof.email !== email || typeof proof.proofId !== 'string' || !proof.proofId) return genericFailure();
    const account = await deps.createAccount({email, password:input.password, proofId:proof.proofId});
    if (!account || typeof account.id !== 'string' || !account.id || account.email !== email) return genericFailure();
    // No automatic deletion of auth users on a transient finalization failure.\n    // Durable retry and pending-account reconciliation are NOT implemented here.\n    // A production adapter must satisfy the transaction contract before this can be wired.
    const result = await deps.finalizeProfile({studentId:account.id, email, proofId:proof.proofId, profile:checked.profile});
    if (!result || result.ok !== true || result.studentId !== account.id) return genericFailure();
    return {ok:true, approved:result.approved===true};
  } catch {
    return genericFailure();
  }
}
