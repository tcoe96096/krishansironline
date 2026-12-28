import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const auth=await readFile(new URL('../src/components/AuthModal.tsx',import.meta.url),'utf8');
test('routine password login does not initiate verification',()=>{
 const start=auth.indexOf('const handleSubmit');
 const end=auth.indexOf("const inputClass",start);
 assert.ok(start>=0&&end>start);
 const block=auth.slice(start,end);
 assert.match(block,/await signInWithMobile\(identifier, password\)/);
 assert.match(block,/onClose\('success'\)/);
 assert.doesNotMatch(block,/setLegacyCheck|issueProof|sendEmail|beginExistingEmailVerification|setLegacyLink/);
});
test('legacy Google linking remains explicit and not based on missing Google identity',()=>{
 assert.match(auth,/legacyGoogleVerificationEnabled&&user&&legacyLinkPending\(\)/);
 assert.doesNotMatch(auth,/!hasVerifiedGoogle\(user\)/);
});
test('forgot password remains separately available',()=>{
 assert.match(auth,/<Recovery en=\{en\}/);
});
