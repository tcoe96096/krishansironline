/**
 * Review-only pure state decisions. Caller must persist each decision under
 * SELECT FOR UPDATE / equivalent atomic transaction. Never call with client-owned state.
 * No OTP comparison, auth creation, or database writes occur in this module.
 */
const denied = () => ({ok:false, code:'unavailable'});
const same = (a,b) => typeof a === 'string' && a.length > 0 && a === b;
const validTime = x => Number.isFinite(x);

export function decideProofVerification(row, command) {
  if (!row || !command || !validTime(command.now) ||
      !validTime(row.expiresAt) || row.state !== 'issued' ||
      !same(row.id,command.proofId) || !same(row.emailKey,command.emailKey) ||
      row.purpose !== 'universal_signup_v2' || command.purpose !== row.purpose ||
      !Number.isInteger(row.attempts) || row.attempts < 0 || row.attempts >= 5 ||
      typeof command.macMatches !== 'boolean') return denied();
  if (command.now >= row.expiresAt)
    return {ok:false,code:'unavailable',patch:{state:'expired'}};
  if (!command.macMatches) {
    const attempts=row.attempts+1;
    return {ok:false,code:'unavailable',patch:{attempts,state:attempts===5?'revoked':'issued'}};
  }
  return {ok:true,patch:{state:'verified',verifiedAt:command.now}};
}

export function decideProofClaim(row, command) {
  if (!row || !command || !validTime(command.now) ||
      !validTime(row.expiresAt) || !same(row.id,command.proofId) ||
      !same(row.emailKey,command.emailKey) || !same(row.requestKey,command.requestKey) ||
      typeof command.ownerUid !== 'string' || !command.ownerUid ||
      typeof command.profileDigest !== 'string' || !/^[0-9a-f]{64}$/.test(command.profileDigest) ||
      !validTime(row.verifiedAt) || row.purpose !== 'universal_signup_v2') return denied();
  // Completed or claimed retries are valid only for exactly the same owner and profile.
  if (row.state === 'claimed' || row.state === 'completed') {
    if (!same(row.ownerUid,command.ownerUid) || !same(row.profileDigest,command.profileDigest)) return denied();
    return {ok:true,retry:true,completed:row.state==='completed'};
  }
  if (row.state !== 'verified' || command.now >= row.expiresAt) return denied();
  return {ok:true,retry:false,completed:false,patch:{state:'claimed',ownerUid:command.ownerUid,profileDigest:command.profileDigest,claimedAt:command.now}};
}

export function decideProofCompletion(row, command) {
  if (!row || !command || !validTime(command.now) ||
      !same(row.id,command.proofId) || !same(row.ownerUid,command.ownerUid) ||
      !same(row.requestKey,command.requestKey) || !same(row.profileDigest,command.profileDigest) ||
      !/^[0-9a-f]{64}$/.test(command.profileDigest) ||
      !validTime(row.claimedAt) || row.purpose !== 'universal_signup_v2') return denied();
  if (row.state==='completed') return {ok:true,retry:true};
  if (row.state!=='claimed') return denied();
  return {ok:true,retry:false,patch:{state:'completed',completedAt:command.now}};
}
