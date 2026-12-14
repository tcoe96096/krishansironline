import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const edge=readFileSync('supabase/functions/ksol-student-email/index.ts','utf8');
const finalizer=readFileSync('supabase/migrations/20261213131758_ksol_verified_email_student_finalize.sql','utf8');

test('Email OTP signup requires guardian authorization and an eligible school profile',()=>{
  assert.match(edge,/p\.guardian_authorized\s*!==\s*true/);
  assert.match(edge,/ksol_signup_source:\s*'email_otp_v1'/);
  assert.match(edge,/ksol_finalize_verified_email_student/);
  assert.match(edge,/approved:\s*true/);
  assert.match(finalizer,/v_profile\.approval_status<> 'pending'/);
  assert.match(finalizer,/v_profile\.learner_type<>'school'/);
});

test('Instant approval preserves account and role protections',()=>{
  assert.match(finalizer,/u\.email_confirmed_at is not null/);
  assert.match(finalizer,/u\.raw_app_meta_data->>'ksol_signup_source'='email_otp_v1'/);
  assert.match(finalizer,/u\.deleted_at is null/);
  assert.match(finalizer,/not exists\(select 1 from public\.user_roles r/);
  assert.match(finalizer,/u\.raw_user_meta_data->>'mobile_number'=p_mobile/);
  assert.match(finalizer,/u\.raw_user_meta_data->>'guardian_authorized'='true'/);
});

test('Finalizer failure does not leave an orphaned OTP account',()=>{
  assert.match(edge,/if \(finalized\.error \|\| finalized\.data !== true\)/);
  assert.match(edge,/await db\.auth\.admin\.deleteUser\(created\.user\.id\)/);
});
