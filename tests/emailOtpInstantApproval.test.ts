import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const edge=readFileSync('supabase/functions/ksol-student-email/index.ts','utf8');
const migration=readFileSync('supabase/migrations/20261231180000_ksol_email_otp_instant_auto_approval.sql','utf8');
const governance=readFileSync('src/components/AdminStudentGovernance.tsx','utf8');

test('Email OTP signup enforces mandatory details, category check, and policy-gated v2 finalizer',()=>{
  assert.match(edge,/p\.guardian_authorized\s*!==\s*true/);
  assert.match(edge,/typeof p\.state !== 'string'/);
  assert.match(edge,/typeof p\.district !== 'string'/);
  assert.match(edge,/ksol_registration_categories/);
  assert.match(edge,/ksol_signup_source:\s*'email_otp_v1'/);
  assert.match(edge,/ksol_finalize_verified_email_student_v2/);
  assert.match(edge,/p_mail_event_seq:/);
  assert.match(edge,/approval_status:\s*isApproved \? 'approved' : 'pending'/);
});

test('Auto-approval migration defaults OFF, verifies OTP proof, checks category, and records system audit',()=>{
  assert.match(migration,/email_otp_auto_approval boolean NOT NULL DEFAULT false/);
  assert.match(migration,/ksol_mail\.policy_audit/);
  assert.match(migration,/e\.verified_at IS NOT NULL/);
  assert.match(migration,/e\.consumed_by IS NULL/);
  assert.match(migration,/ksol_is_registration_category_open/);
  assert.match(migration,/'auto_approve'/);
  assert.match(migration,/'system'/);
  assert.match(migration,/'email_otp'/);
  assert.match(migration,/REVOKE ALL ON FUNCTION public\.ksol_finalize_verified_email_student_v2/);
  assert.match(migration,/REVOKE ALL ON FUNCTION public\.ksol_email_auto_approval_control/);
  assert.match(migration,/GRANT EXECUTE ON FUNCTION public\.ksol_email_auto_approval_control\(boolean, text\) TO authenticated/);
});

test('Instant approval preserves account and role protections',()=>{
  assert.match(migration,/u\.email_confirmed_at IS NOT NULL/);
  assert.match(migration,/u\.raw_app_meta_data->>'ksol_signup_source' = 'email_otp_v1'/);
  assert.match(migration,/u\.deleted_at IS NULL/);
  assert.match(migration,/NOT EXISTS \(\s*SELECT 1 FROM public\.user_roles r/);
  assert.match(migration,/u\.raw_user_meta_data->>'mobile_number' = p_mobile/);
  assert.match(migration,/u\.raw_user_meta_data->>'guardian_authorized' = 'true'/);
  assert.match(migration,/v_profile\.approval_status <> 'pending'/);
  assert.match(migration,/COALESCE\(v_profile\.learner_type, 'school'\) <> 'school'/);
});

test('Finalizer failure cleans up orphan profile and Auth user without leaving zombies',()=>{
  assert.match(edge,/if \(finalized\.error \|\| finalized\.data\?\.ok !== true\)/);
  assert.match(edge,/ksol_cleanup_failed_email_signup/);
  assert.match(edge,/await db\.auth\.admin\.deleteUser\(created\.user\.id\)/);
});

test('AdminStudentGovernance replaces static placeholder with live audited policy control',()=>{
  assert.doesNotMatch(governance,/Not active • Backend pending/);
  assert.match(governance,/ksol_email_auto_approval_control/);
  assert.match(governance,/Enable Instant Auto Approval/);
  assert.match(governance,/Disable Instant Auto Approval/);
  assert.match(governance,/Policy change audit/);
  assert.match(governance,/row\.actor_type === 'system' \|\| !row\.actor_id/);
});
