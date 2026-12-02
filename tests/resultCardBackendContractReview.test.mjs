import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

// Pure fail-closed contract model. No DB connection and no production claims.
const permit = (x) => Boolean(
  x && typeof x === 'object' && !Array.isArray(x) &&
  x.authenticated === true && x.active === true && x.eligible === true && x.owns === true &&
  x.released === true && x.revoked === false && x.withdrawn === false &&
  Number.isSafeInteger(x.requestedVersion) && x.requestedVersion > 0 &&
  Number.isSafeInteger(x.currentVersion) && x.currentVersion > 0 &&
  x.requestedVersion === x.currentVersion && x.objectPrivate === true &&
  x.sessionValid === true
);
const base = Object.freeze({
  authenticated:true, active:true, eligible:true, owns:true,
  released:true, revoked:false, withdrawn:false,
  requestedVersion:3, currentVersion:3, objectPrivate:true,
  sessionValid:true
});
test('only a current, owned, released, non-revoked private result is accessible', () => {
  assert.equal(permit(base), true);
});
for (const [field, value] of Object.entries({
  authenticated:false, active:false, eligible:false, owns:false,
  released:false, revoked:true, withdrawn:true,
  requestedVersion:2, objectPrivate:false, sessionValid:false
})) {
  test('fail closed when '+field+'='+value, () => {
    assert.equal(permit({...base,[field]:value}), false);
  });
}
test('untrusted client role cannot override access decision', () => {
  assert.equal(permit({...base,owns:false,clientRole:'super_admin'}), false);
});
test('teacher assignment never grants student download implicitly', () => {
  assert.equal(permit({...base,owns:false,teacherAssigned:true}), false);
});
test('revocation overrides previously valid access on every new request', () => {
  assert.equal(permit(base),true);
  assert.equal(permit({...base,revoked:true}),false);
});
const transition = (input) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return 'DENY';
  const {actorAuthorized, expectedVersion, actualVersion, state, action} = input;
  if (actorAuthorized !== true ||
      !Number.isSafeInteger(expectedVersion) || expectedVersion <= 0 ||
      !Number.isSafeInteger(actualVersion) || actualVersion <= 0 ||
      expectedVersion !== actualVersion) return 'DENY';
  if (action==='release' && state==='approved') return 'released';
  if (action==='revoke' && state==='released') return 'revoked';
  return 'DENY';
};
test('release and revoke require authorized actor and matching version', () => {
  assert.equal(transition({actorAuthorized:true,expectedVersion:2,actualVersion:2,state:'approved',action:'release'}),'released');
  assert.equal(transition({actorAuthorized:true,expectedVersion:2,actualVersion:2,state:'released',action:'revoke'}),'revoked');
  assert.equal(transition({actorAuthorized:false,expectedVersion:2,actualVersion:2,state:'approved',action:'release'}),'DENY');
  assert.equal(transition({actorAuthorized:true,expectedVersion:1,actualVersion:2,state:'approved',action:'release'}),'DENY');
});
// Pure model: validate replay identity and digest BEFORE any deduplication.
// The database implementation must additionally enforce unique(actor,action,key)
// under concurrent transactions; this function cannot prove database atomicity.
const validActor = (x) => typeof x === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
const validDigest = (x) => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
const validKey = (x) => typeof x === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
const replay = (prior, actor, action, key, digest) => {
  if (!validActor(actor) || !['release','revoke'].includes(action) ||
      !validKey(key) || !validDigest(digest)) return 'DENY_INVALID';
  if (!prior) return 'NEW';
  if (!validActor(prior.actor) || !['release','revoke'].includes(prior.action) ||
      !validKey(prior.key) || !validDigest(prior.digest)) return 'DENY_INVALID';
  if (prior.actor===actor && prior.action===action && prior.key===key)
    return prior.digest===digest ? 'SAME_OUTCOME' : 'DENY_CONFLICT';
  return 'NEW';
};
const actor='11111111-1111-4111-8111-111111111111';
const key='22222222-2222-4222-8222-222222222222';
const digestA='a'.repeat(64);
const digestB='b'.repeat(64);
test('idempotency replay is scoped to actor, action, key and digest', () => {
  const p={actor,action:'release',key,digest:digestA};
  assert.equal(replay(p,actor,'release',key,digestA),'SAME_OUTCOME');
  assert.equal(replay(p,actor,'release',key,digestB),'DENY_CONFLICT');
  assert.equal(replay(p,actor,'revoke',key,digestA),'NEW');
  assert.equal(replay(p,'33333333-3333-4333-8333-333333333333','release',key,digestA),'NEW');
});
test('idempotency rejects absent or malformed identity, action, key and digest', () => {
  assert.equal(replay(null,actor,'release',key,digestA),'NEW');
  for (const value of [undefined,null,'',{},'not-a-uuid']) {
    assert.equal(replay(null,value,'release',key,digestA),'DENY_INVALID');
    assert.equal(replay(null,actor,'release',value,digestA),'DENY_INVALID');
  }
  for (const value of [undefined,null,'',0,'xyz','a'.repeat(63)]) {
    assert.equal(replay(null,actor,'release',key,value),'DENY_INVALID');
  }
  for (const action of [undefined,null,'', 'approve', 'RELEASE']) {
    assert.equal(replay(null,actor,action,key,digestA),'DENY_INVALID');
  }
  assert.equal(replay({actor,action:'release',key,digest:undefined},actor,'release',key,digestA),'DENY_INVALID');
});
test('reject ambiguous identity/version and stale access', () => {
  for (const field of ['requestedVersion','currentVersion']) {
    assert.equal(permit({...base,[field]:undefined}),false);
    assert.equal(permit({...base,[field]:Number.MAX_SAFE_INTEGER+1}),false);
  }
  assert.equal(permit({...base,owns:false,clientStudentId:'victim'}),false);
  assert.equal(permit({...base,sessionValid:false,owns:true}),false);
});

test('fail closed on absent, invalid or ambiguous version identifiers', () => {
  const invalid = [undefined, null, NaN, Infinity, -1, 0, '3', 3.5, {}, []];
  for (const value of invalid) {
    assert.equal(permit({...base,requestedVersion:value,currentVersion:value}), false, String(value));
    assert.equal(transition({actorAuthorized:true,expectedVersion:value,actualVersion:value,state:'approved',action:'release'}),'DENY',String(value));
  }
  assert.equal(permit({...base,requestedVersion:undefined,currentVersion:undefined}), false);
});
test('fail closed on missing or untrusted publisher authorization', () => {
  for (const actorAuthorized of [undefined,null,0,1,'true',false]) {
    assert.equal(transition({actorAuthorized,expectedVersion:3,actualVersion:3,state:'approved',action:'release'}),'DENY');
  }
});

/**
 * Canonical ledger replay must bind target and version as well as the digest.
 * This remains a pure model; it cannot prove database locks or isolation.
 */
const strictReplay = (prior, request) => {
  if (!request || !validActor(request.actor) ||
      !['release','revoke'].includes(request.action) ||
      !validKey(request.key) || !validKey(request.attemptId) || !validKey(request.resultId) ||
      !validKey(request.recipientId) || !validDigest(request.objectDigest) ||
      !Number.isSafeInteger(request.expectedVersion) ||
      request.expectedVersion <= 0 || !validDigest(request.digest)) {
    return 'DENY_INVALID';
  }
  if (!prior) return 'NEW';
  if (!validActor(prior.actor) || !['release','revoke'].includes(prior.action) ||
      !validKey(prior.key) || !validKey(prior.attemptId) || !validKey(prior.resultId) ||
      !validKey(prior.recipientId) || !validDigest(prior.objectDigest) ||
      !Number.isSafeInteger(prior.expectedVersion) ||
      prior.expectedVersion <= 0 || !validDigest(prior.digest)) {
    return 'DENY_INVALID';
  }
  if (prior.actor !== request.actor || prior.action !== request.action ||
      prior.key !== request.key) return 'NEW';
  return prior.digest === request.digest &&
    prior.attemptId === request.attemptId &&
    prior.resultId === request.resultId &&
    prior.recipientId === request.recipientId &&
    prior.objectDigest === request.objectDigest &&
    prior.expectedVersion === request.expectedVersion
    ? 'SAME_OUTCOME' : 'DENY_CONFLICT';
};
test('replay never accepts same digest with changed attempt or version', () => {
  const p = {
    actor, action:'release', key,
    attemptId:'44444444-4444-4444-8444-444444444444',
    resultId:'77777777-7777-4777-8777-777777777777', recipientId:'66666666-6666-4666-8666-666666666666', objectDigest:digestA,
    expectedVersion:3, digest:digestA
  };
  assert.equal(strictReplay(p,{...p}), 'SAME_OUTCOME');
  for (const field of ['resultId','recipientId','objectDigest']) {
    const changed = field === 'objectDigest' ? digestB : actor;
    assert.equal(strictReplay(p,{...p,[field]:changed}), 'DENY_CONFLICT');
    for (const invalid of [undefined,null,'',{},'invalid']) {
      assert.equal(strictReplay(p,{...p,[field]:invalid}), 'DENY_INVALID');
      assert.equal(strictReplay({...p,[field]:invalid},p), 'DENY_INVALID');
    }
  }
  assert.equal(strictReplay(p,{...p,attemptId:'55555555-5555-4555-8555-555555555555'}), 'DENY_CONFLICT');
  assert.equal(strictReplay(p,{...p,expectedVersion:4}), 'DENY_CONFLICT');
  assert.equal(strictReplay(p,{...p,digest:digestB}), 'DENY_CONFLICT');
  assert.equal(strictReplay(p,{...p,attemptId:undefined}), 'DENY_INVALID');
  assert.equal(strictReplay(p,{...p,expectedVersion:undefined}), 'DENY_INVALID');
  assert.equal(strictReplay(p,{...p,expectedVersion:0}), 'DENY_INVALID');
  assert.equal(strictReplay({...p,expectedVersion:undefined},p), 'DENY_INVALID');
});

// A SHA-256 digest in this contract is canonical lowercase hex, not a
// case-insensitive string. Mixed-case digests cannot bypass ledger matching.
test('canonical SHA-256 rejects uppercase, mixed-case and whitespace', () => {
  for (const invalid of ['A'.repeat(64), 'a'.repeat(63)+'B',
    ' '+digestA, digestA+' ', '0x'+digestA]) {
    assert.equal(replay(null,actor,'release',key,invalid),'DENY_INVALID');
    assert.equal(strictReplay(null,{
      actor,action:'release',key,
      attemptId:'44444444-4444-4444-8444-444444444444',
    resultId:'77777777-7777-4777-8777-777777777777', recipientId:'66666666-6666-4666-8666-666666666666', objectDigest:digestA,
      expectedVersion:3,digest:invalid
    }),'DENY_INVALID');
  }
});

// Untrusted JSON truthiness (e.g. 'false' and 1) must never grant access.
test('fail closed on non-boolean access predicates', () => {
  for (const field of ['authenticated','active','eligible','owns','released','objectPrivate','sessionValid']) {
    for (const value of [1,'true','false',{},[]]) {
      assert.equal(permit({...base,[field]:value}),false,`${field}=${String(value)}`);
    }
  }
  for (const field of ['revoked','withdrawn']) {
    for (const value of [undefined,null,0,'', 'false',{},[]]) {
      assert.equal(permit({...base,[field]:value}),false,`${field}=${String(value)}`);
    }
  }
});


// Canonical result-to-attempt identity remains UNVERIFIED in the live catalogs.
// This synthetic guard deliberately denies absent, ambiguous or cross-recipient
// mappings; it does not assume result_record.id === test_attempts.id.
const canonicalBinding = (input) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  const {authenticatedRecipient, attemptId, resultId, matches, version, objectDigest, objectPrivate} = input;
  return Boolean(
  typeof authenticatedRecipient === 'string' && validKey(authenticatedRecipient) &&
  typeof attemptId === 'string' && validKey(attemptId) &&
  typeof resultId === 'string' && validKey(resultId) &&
  Array.isArray(matches) && matches.length === 1 &&
  matches[0]?.attemptId === attemptId &&
  matches[0]?.resultId === resultId &&
  matches[0]?.recipientId === authenticatedRecipient &&
  matches[0]?.version === version &&
  matches[0]?.objectDigest === objectDigest &&
  Number.isSafeInteger(version) && version > 0 &&
  validDigest(objectDigest) && objectPrivate === true);
};

test('canonical binding fails closed on missing, ambiguous or cross-recipient result mapping', () => {
  const recipientId='66666666-6666-4666-8666-666666666666';
  const attemptId='44444444-4444-4444-8444-444444444444';
  const resultId='77777777-7777-4777-8777-777777777777';
  const match={recipientId,attemptId,resultId,version:3,objectDigest:digestA};
  const good={authenticatedRecipient:recipientId,attemptId,resultId,matches:[match],version:3,objectDigest:digestA,objectPrivate:true};
  assert.equal(canonicalBinding(good),true);
  for (const changes of [
    {matches:[]}, {matches:[match,match]}, {matches:undefined},
    {matches:[{...match,recipientId:actor}]},
    {matches:[{...match,resultId:attemptId}]},
    {matches:[{...match,version:2}]},
    {matches:[{...match,objectDigest:digestB}]},
    {objectDigest:digestB},
    {authenticatedRecipient:actor},
    {objectDigest:undefined}, {objectDigest:'A'.repeat(64)},
    {objectPrivate:'true'}, {version:undefined}
  ]) assert.equal(canonicalBinding({...good,...changes}),false,JSON.stringify(changes));
});

// Invalid envelope must be rejected as a decision, never crash the caller.
test('canonical binding denies malformed input envelopes without throwing', () => {
  for (const value of [undefined, null, false, 0, '', [], 'string']) {
    assert.doesNotThrow(() => canonicalBinding(value));
    assert.equal(canonicalBinding(value), false);
  }
  assert.equal(canonicalBinding({}), false);
  assert.equal(canonicalBinding({matches:[null]}), false);
});

// Invalid access/transition envelopes must fail closed, never throw.
test('access and release/revoke deny malformed envelopes', () => {
  for (const value of [undefined, null, false, 0, '', [], 'invalid']) {
    assert.doesNotThrow(() => permit(value));
    assert.equal(permit(value), false);
    assert.doesNotThrow(() => transition(value));
    assert.equal(transition(value), 'DENY');
  }
  assert.equal(permit({}), false);
  assert.equal(transition({}), 'DENY');
});


 // Static safety gate: review SQL must never contain executable lines.
test('both review-only SQL proposals contain only line comments or whitespace', () => {
  for (const name of ['result-card-release-revoke-atomic-SQL-CANDIDATE-REVIEW_ONLY.sql','result-card-rpc-rls-REVIEW_ONLY.sql']) {
    const source = readFileSync(new URL('../docs/results/'+name, import.meta.url), 'utf8');
    assert.ok(source.trim().length > 0, name);
    for (const [i,line] of source.split(/\r?\n/).entries()) {
      assert.ok(/^\s*(?:--.*)?$/.test(line), name+': executable line '+(i+1));
    }
  }
});

// Current authorization is mandatory even for a previously committed replay.
// Synthetic only: these flags represent trusted server decisions, not request JSON.
const authorizedReplay = (prior, request, context) => {
  if (!context || context.sessionValid !== true ||
      context.publisherAuthorized !== true || context.targetInScope !== true ||
      context.actor !== request?.actor) return 'DENY_AUTH';
  return strictReplay(prior, request);
};
test('historical replay cannot bypass current publisher authorization or scope', () => {
  const request = {actor, action:'release', key,
    attemptId:'44444444-4444-4444-8444-444444444444',
    resultId:'77777777-7777-4777-8777-777777777777',
    recipientId:'66666666-6666-4666-8666-666666666666',
    objectDigest:digestA, expectedVersion:3, digest:digestA};
  const context = {actor, sessionValid:true, publisherAuthorized:true, targetInScope:true};
  assert.equal(authorizedReplay(request, request, context), 'SAME_OUTCOME');
  assert.equal(authorizedReplay(null, request, context), 'NEW');
  for (const field of ['sessionValid','publisherAuthorized','targetInScope']) {
    for (const value of [false, null, undefined, 'true', 1]) {
      assert.equal(authorizedReplay(request, request, {...context,[field]:value}), 'DENY_AUTH');
      assert.equal(authorizedReplay(null, request, {...context,[field]:value}), 'DENY_AUTH');
    }
  }
  assert.equal(authorizedReplay(request, request, {...context,actor:key}), 'DENY_AUTH');
  assert.equal(authorizedReplay(request, request, null), 'DENY_AUTH');
  assert.equal(authorizedReplay(request, {...request,objectDigest:digestB}, context), 'DENY_CONFLICT');
});
