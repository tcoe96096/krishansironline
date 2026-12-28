import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const ui=readFileSync('src/components/GoogleStudentRegistration.tsx','utf8');
const pkg=JSON.parse(readFileSync('package.json','utf8'));
test('OTP signup guidance distinguishes eligible activation from generic failure',()=>{
  assert.match(ui,/legacy school-only email registration path/);
  assert.doesNotMatch(ui,/Eligible accounts are activated after email OTP verification/);
  assert.match(ui,/Check your OTP and details, then try again/);
});
test('local OTP and password validation provides actionable feedback',()=>{
  assert.match(ui,/Enter the 6-digit email OTP/);
  assert.match(ui,/Passwords do not match/);
  assert.match(ui,/maximum 72 bytes/);
});
test('OTP regression command includes backend and UI source tests',()=>{
  assert.match(pkg.scripts['test:email-otp'],/emailOtpInstantApproval\.test\.ts/);
  assert.match(pkg.scripts['test:email-otp'],/emailOtpRegistrationUx\.test\.ts/);
});
