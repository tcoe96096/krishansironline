import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(path:string)=>readFileSync(path,'utf8');
const migration=(name:string)=>read('supabase/migrations/'+name);

test('Universal catalogue is additive and supports all approved programme families',()=>{
  const sql=migration('20261220090000_universal_academic_catalogue_foundation.sql');
  for(const table of ['academic_catalogue_categories','academic_catalogue_programs','academic_catalogue_subjects','academic_catalogue_chapters']){
    assert.ok(sql.includes('create table if not exists public.'+table));
    assert.ok(sql.includes('alter table public.'+table+' enable row level security'));
  }
  for(const kind of ['class','course','degree','exam','training','custom'])assert.ok(sql.includes("'"+kind+"'"));
  assert.doesNotMatch(sql,/DROP TABLE|TRUNCATE|DELETE FROM/i);
});

test('Multiple programme requests cannot self-activate or duplicate a live enrollment',()=>{
  const sql=migration('20261220170000_student_programme_enrollments.sql');
  assert.match(sql,/student_programme_enrollments_one_live_pair/);
  assert.match(sql,/enrollment_status = 'pending'/);
  assert.match(sql,/student_id = \(select auth\.uid\(\)\)/);
  assert.doesNotMatch(sql,/create policy[^;]+for update to authenticated/i);
  assert.match(sql,/public\.is_admin\(\)/);
});

test('Catalogue-linked tests require eligible active enrollment while legacy tests remain readable',()=>{
  const sql=migration('20261220190000_student_catalogue_test_access.sql');
  assert.match(sql,/catalogue_program_id is null/i);
  assert.match(sql,/student_account_is_eligible/i);
  assert.match(sql,/student_programme_enrollments/i);
  assert.match(sql,/enrollment_status = 'active'/i);
  assert.match(sql,/security_invoker\s*=\s*true/i);
  assert.match(sql,/start_test_attempt/i);
});

test('Study media and mock series are programme-gated at database and storage layers',()=>{
  const sql=migration('20261220200000_student_catalogue_media_access.sql');
  for(const table of ['ksol_presentations','ksol_study_video_links','mock_test_series']){
    assert.match(sql,new RegExp('alter table public\\.'+table+'[\\s\\S]*?catalogue_program_id','i'));
  }
  assert.match(sql,/Published ready presentations/);
  assert.match(sql,/Published educational videos/);
  assert.match(sql,/Students read published mock series/);
  assert.match(sql,/Published rendered slide access/);
  assert.match(sql,/Explicitly enabled original download/);
  assert.match(sql,/allow_download/);
  assert.match(sql,/enrollment_status = 'active'/i);
  assert.doesNotMatch(sql,/DROP TABLE|TRUNCATE|DELETE FROM/i);
});

test('Admin and learner surfaces keep multi-enrollment separate from legacy profile identity',()=>{
  const admin=read('src/components/AdminStudentEnrollments.tsx');
  const learner=read('src/components/StudentProgrammeSwitcher.tsx');
  const dashboard=read('src/components/StudentDashboard.tsx');
  assert.match(admin,/student_programme_enrollments/);
  assert.match(admin,/enrollment_status/);
  assert.match(learner,/student_programme_enrollments/);
  assert.match(learner,/enrollment_status/);
  assert.match(learner,/pending/);
  assert.match(dashboard,/StudentProgrammeSwitcher/);
  assert.doesNotMatch(migration('20261220170000_student_programme_enrollments.sql'),/alter table public\.student_profiles/i);
});

test('Catalogue IDs are connected to tests, question banks, presentations, videos and mock series',()=>{
  const questions=migration('20261220113000_universal_catalogue_question_bank_links.sql');
  const tests=migration('20261220143000_tests_universal_catalogue_rpc.sql');
  const presentations=read('src/services/presentationService.ts');
  const video=read('src/components/StudyVideoLinks.tsx');
  const series=read('src/components/AdminMockTestSeries.tsx');
  assert.match(questions,/question_bank_sets[\s\S]*catalogue_program_id/);
  assert.match(questions,/competitive_question_bank_sets[\s\S]*catalogue_program_id/);
  assert.match(tests,/admin_save_test/);
  assert.match(presentations,/catalogue_program_id/);
  assert.match(video,/AdminCataloguePicker/);
  assert.match(series,/AdminCataloguePicker/);
});

test('Student programme selection scopes study materials, mock series and published test summaries',()=>{
  const learner=read('src/components/StudentProgrammeSwitcher.tsx');
  const dashboard=read('src/components/StudentDashboard.tsx');
  const library=read('src/components/PresentationLibrary.tsx');
  const mock=read('src/components/StudentMockTestSeries.tsx');
  const service=read('src/services/testService.ts');
  const access=migration('20261220190000_student_catalogue_test_access.sql');
  assert.match(learner,/selectedProgrammeId/);
  assert.match(learner,/onSelectProgramme/);
  assert.match(dashboard,/catalogue_program_id===selectedProgrammeId/);
  assert.match(dashboard,/catalogueProgramId=\{selectedProgrammeId/);
  assert.match(library,/items\.filter\(p=>p\.catalogue_program_id===catalogueProgramId\)/);
  assert.match(mock,/eq\('catalogue_program_id',catalogueProgramId\)/);
  assert.match(mock,/rows\.filter\(series=>catalogueProgramId\?series\.catalogue_program_id===catalogueProgramId:series\.class_level===classLevel\)/);
  assert.match(service,/catalogue_program_id,catalogue_subject_id,catalogue_chapter_id/);
  assert.match(access,/catalogue_program_id,\s*catalogue_subject_id,\s*catalogue_chapter_id/);
});

test('Catalogue access uses one server-side predicate and rejects stale programme or learner activations',()=>{
  const sql=migration('20261220210000_student_catalogue_access_lifecycle_guard.sql');
  assert.match(sql,/student_has_active_programme_access/);
  assert.match(sql,/p\.status = 'published'/);
  assert.match(sql,/e\.enrollment_status = 'active'/);
  assert.match(sql,/public\.student_account_is_eligible/);
  assert.match(sql,/student_programme_enrollment_activation_guard/);
  assert.match(sql,/new\.reviewed_by is distinct from/);
  assert.match(sql,/Only an approved, active, non-deleted student can be activated/);
  assert.match(sql,/Only a published programme can be activated/);
  assert.match(sql,/public\.student_has_active_programme_access\(v_test\.catalogue_program_id\)/);
  for(const policy of ['Published ready presentations','Published educational videos','Students read published mock series','Published rendered slide access','Explicitly enabled original download','Explicitly enabled PDF or Word original download']){
    assert.ok(sql.includes(policy), 'Missing guarded policy: '+policy);
  }
  assert.match(sql,/catalogue_program_id is null/);
  assert.doesNotMatch(sql,/DROP TABLE|TRUNCATE|DELETE FROM/i);
});
