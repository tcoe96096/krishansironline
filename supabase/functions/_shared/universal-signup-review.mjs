/**
 * Universal signup orchestration candidate. Not wired to any deployed Edge function.
 * Dependencies are injected so the security boundaries can be tested independently.
 * A single trusted adapter must own the transaction and idempotent retry.
 * This module does not implement that adapter and must not be deployed as an endpoint.
 */
import { validateUniversalProfile } from './universal-profile-review.mjs';

const genericFailure = () => ({ok:false, code:'signup_unavailable'});
const validEmail = x => typeof x === 'string' && x.length <= 254 &&
  /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(x) &&
  !x.endsWith('@login.krishansir.online');
const encoder = new TextEncoder();

export async function completeUniversalSignup(input, deps) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return genericFailure();
  // Fail closed until the caller provides one transaction-backed signup adapter.
  // The old three-step proof/account/profile interface is intentionally rejected.
  if (!deps || typeof deps.loadPolicy !== 'function' ||
      typeof deps.commitSignup !== 'function') return genericFailure();
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!validEmail(email) || typeof input.password !== 'string' ||
      input.password.length < 8 || encoder.encode(input.password).length > 72 ||
      !/[a-z]/i.test(input.password) || !/[0-9]/.test(input.password) ||
      typeof input.code !== 'string' || !/^\d{6}$/.test(input.code)) return genericFailure();
  try {
    const policy = await deps.loadPolicy();
    const checked = validateUniversalProfile(input.profile, policy);
    if (!checked.ok) return {ok:false, code:'invalid_profile', fields:checked.errors};
    // This is an internal server adapter only. It must atomically verify the OTP,
    // reserve its proof, create the new account, finalize its profile and record
    // the result; a retry may return the same UID, never an email-matched account.
    const result = await deps.commitSignup({
      email, password:input.password, code:input.code,
      purpose:'universal_signup_v2', profile:checked.profile
    });
    if (!result || result.ok !== true || result.purpose !== 'universal_signup_v2' ||
        result.email !== email || typeof result.studentId !== 'string' ||
        !result.studentId || typeof result.approved !== 'boolean') return genericFailure();
    return {ok:true, approved:result.approved};
  } catch {
    return genericFailure();
  }
}
