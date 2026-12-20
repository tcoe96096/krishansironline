import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {teacherDashboardSummary} from '../src/lib/teacherDashboardModel';
import {reviewedMaterialDocx} from '../src/lib/reviewedMaterialDocx';
import type {MaterialReview} from '../src/lib/teacherMaterialReviewModel';
import {materialDraftScopes,materialDraftFields,isOwnMaterialDraft} from '../src/lib/teacherMaterialDraftModel';
import {isMaterialReview,isOwnMaterialReview,materialReviewNote,confirmedReviewId} from '../src/lib/teacherMaterialReviewModel';
import type {TeacherSnapshot} from '../src/services/teacherManagement';

const userId='11111111-1111-4111-8111-111111111111';
const approvedProfile:TeacherSnapshot={
  user_id:userId,employee_id:'KSOL-T-ABCDEF123456',display_name:'Example Teacher',
  contact_email:'teacher@example.test',phone:null,experience_years:3,
  status:'approved',revision:4,submitted_at:null,application_reason:null,
  decision_reason:null,reviewed_at:null,requested_scopes:[
    {classLevel:'12',subject:'Political Science',workType:'result.review'},
    {classLevel:'11',subject:'Political Science',workType:'materials.draft'},
  ],
  qualifications:[],
  assignments:[
    {id:'one',class_level:'10',subject:'History',work_type:'materials.draft',status:'active'},
    {id:'two',class_level:'11',subject:'Political Science',work_type:'materials.draft',status:'revoked'},
  ],
  resumes:[],
};

test('dashboard shows employee ID and only active server-approved assignments',()=>{
 const summary=teacherDashboardSummary(approvedProfile,userId);
 assert.equal(summary.status,'approved');
 assert.equal(summary.employeeId,'KSOL-T-ABCDEF123456');
 assert.deepEqual(summary.approvedScopes,[{id:'one',label:'Class 10 · History',workType:'materials.draft',workLabel:'Study Materials · Draft'}]);
 assert.equal(summary.approvedScopes.some(s=>s.label.includes('Political Science')),false,
   'Requested scope does not confer access');
});
test('one teacher can hold multiple distinct approved class/subject/work roles',()=>{
 const multi:TeacherSnapshot={...approvedProfile,
  assignments:[
    {id:'a',class_level:'10',subject:'History',work_type:'materials.draft',status:'active'},
    {id:'b',class_level:'10',subject:'History',work_type:'materials.review',status:'active'},
    {id:'c',class_level:'11',subject:'Political Science',work_type:'assessment.draft',status:'active'},
    {id:'d',class_level:'12',subject:'Political Science',work_type:'result.review',status:'active'},
    {id:'x',class_level:'12',subject:'Hindi',work_type:'result.review',status:'revoked'},
  ],
 };
 const assigned=teacherDashboardSummary(multi,userId).approvedScopes;
 assert.equal(assigned.length,4);
 assert.deepEqual(assigned.map(x=>x.workLabel),[
  'Study Materials · Draft',
  'Study Materials · Review',
  'Assessments · Draft',
  'Results · Review',
 ]);
 assert.equal(assigned.some(x=>x.label.includes('Hindi')),false);
 const suspended=teacherDashboardSummary({...multi,status:'suspended'},userId);
 assert.deepEqual(suspended.approvedScopes,[],'Suspended teachers must not see authorized scopes');
 const another=teacherDashboardSummary({...multi,status:'pending',employee_id:null},userId);
 assert.deepEqual(another.approvedScopes,[],'Self-requested preferences are never approved assignments');
 const dashboard=readFileSync('teacher-beta/TeacherDashboardData.tsx','utf8');
 assert.match(dashboard,/aria-label="Approved teacher work assignments"/);
 assert.match(dashboard,/Approved work: \{scope.workLabel\}/);
});

test('missing profile and pending drafts cannot pretend to be approved teachers',()=>{
 const missing=teacherDashboardSummary(null,userId);
 assert.deepEqual({status:missing.status,employeeId:missing.employeeId,approvedScopes:missing.approvedScopes},
  {status:'not_registered',employeeId:null,approvedScopes:[]});
 const draft=teacherDashboardSummary({...approvedProfile,status:'pending',employee_id:null,submitted_at:null},userId);
 assert.equal(draft.status,'draft');
 const pending=teacherDashboardSummary({...approvedProfile,status:'pending',employee_id:null,submitted_at:'2026-11-18T10:00:00Z'},userId);
 assert.equal(pending.status,'pending');
 for(const summary of [draft,pending]){
  assert.equal(summary.employeeId,null);
  assert.deepEqual(summary.approvedScopes,[]);
 }
});
test('rejected and suspended profiles cannot display authorized scopes or issued ID',()=>{
 for(const status of ['rejected','suspended'] as const){
  const summary=teacherDashboardSummary({...approvedProfile,status,employee_id:status==='rejected'?null:approvedProfile.employee_id},userId);
  assert.equal(summary.status,status);
  assert.equal(summary.employeeId,null);
  assert.deepEqual(summary.approvedScopes,[]);
 }
});
test('foreign, invalid or unverified account records fail closed',()=>{
 assert.throws(()=>teacherDashboardSummary(approvedProfile,'22222222-2222-4222-8222-222222222222'),/Invalid teacher profile/);
 assert.throws(()=>teacherDashboardSummary({...approvedProfile,assignments:[{id:'hack'}]},userId),/Invalid teacher profile/);
 assert.throws(()=>teacherDashboardSummary(approvedProfile,''),/Authenticated teacher identity required/);
});
test('dashboard reads its own authenticated record, and preview cannot call backend',()=>{
 const portal=readFileSync('teacher-beta/main.tsx','utf8');
 const view=readFileSync('teacher-beta/TeacherDashboardData.tsx','utf8');
 assert.match(portal,/!demo&&user&&<TeacherDashboardData key=\{user.id\} userId=\{user.id\}\/>/);
 assert.match(view,/teacherCall<unknown>\('teacher_v2_snapshot',\{p_user_id:userId\}\)/);
 assert.match(view,/teacherDashboardSummary\(response,userId\)/);
 assert.match(view,/current=false/);
 assert.doesNotMatch(view,/\.(?:insert|update|delete|upsert|upload)\(/);
 assert.doesNotMatch(view,/teacher_v2_save_application|teacher_v2_set_assignment|teacher_v2_review/);
});

test('dashboard projects personal details, qualifications and resume metadata only for its own verified account',()=>{
 const own={...approvedProfile,qualifications:[{title:'M.A.',institution:'University',year:2020}],
   resumes:[{id:'r1',original_filename:'Teaching CV.pdf',verification_status:'pending'}]};
 const summary=teacherDashboardSummary(own,userId);
 assert.equal(summary.displayName,'Example Teacher');
 assert.equal(summary.contactEmail,'teacher@example.test');
 assert.equal(summary.experienceYears,3);
 assert.deepEqual(summary.qualifications,[{title:'M.A.',institution:'University',year:2020}]);
 assert.deepEqual(summary.resumeRecords,[{id:'r1',filename:'Teaching CV.pdf',status:'pending'}]);
 const noRecord=teacherDashboardSummary(null,userId);
 assert.deepEqual({qualifications:noRecord.qualifications,resumeRecords:noRecord.resumeRecords,contactEmail:noRecord.contactEmail},
   {qualifications:[],resumeRecords:[],contactEmail:null});
 assert.throws(()=>teacherDashboardSummary(own,'22222222-2222-4222-8222-222222222222'),/Invalid teacher profile/);
 const view=readFileSync('teacher-beta/TeacherDashboardData.tsx','utf8');
 assert.match(view,/My Verified Profile/);
 assert.match(view,/Educational Qualifications/);
 assert.match(view,/Resume Records/);
 assert.doesNotMatch(view,/createSignedUrl|download\(|\.upload\(|localStorage/);
});

test('admin directory displays only resume metadata after server-side super-admin verification',()=>{
 const directory=readFileSync('src/components/AdminTeacherDirectoryV2.tsx','utf8');
 assert.match(directory,/teacherCall<boolean>\('is_super_admin'\)/);
 assert.match(directory,/Submitted Resume Records/);
 assert.match(directory,/p\.resumes\.map\(doc=>/);
 assert.match(directory,/doc\.verification_status/);
 assert.doesNotMatch(directory,/createSignedUrl|\.download\(|\.upload\(|localStorage/);
});

test('admin review never preselects applicant-requested permissions',()=>{
 const directory=readFileSync('src/components/AdminTeacherDirectoryV2.tsx','utf8');
 assert.match(directory,/setScopes\(\[\]\); \/\* Never pre-authorize applicant-requested scopes/);
 assert.doesNotMatch(directory,/setScopes\(p\.status==='pending'\?p\.requested_scopes/);
 assert.match(directory,/No class or subject is approved by default/);
 assert.match(directory,/scopes\.length===0/);
 assert.match(directory,/p_verified:false,p_assignments:scopes/);
 assert.match(directory,/Requested: Class/);
 assert.match(directory,/scope\.workType/);
});

test('admin verification must be recorded by a revision-bound server RPC, never a checkbox',()=>{
 const directory=readFileSync('src/components/AdminTeacherDirectoryV2.tsx','utf8');
 assert.match(directory,/teacher_v2_record_identity_verification/);
 assert.match(directory,/teacher_v2_verification_status/);
 assert.match(directory,/p_teacher_user_id:p.user_id,p_profile_revision:p.revision/);
 assert.match(directory,/p_teacher_user_id:teacherId,p_profile_revision:profileRevision/);
 assert.match(directory,/verifiedRevision!==p\.revision/);
 assert.match(directory,/Server verification recorded for revision/);
 assert.match(directory,/recordId!=='string'/);
 assert.match(directory,/p_verified:false,p_assignments:scopes/);
 assert.doesNotMatch(directory,/Identity independently verified<\/label>/);
});


test('admin grant and revoke always identify exact work scope even with optional features disabled',()=>{
 const directory=readFileSync('src/components/AdminTeacherDirectoryV2.tsx','utf8');
 assert.ok(directory.includes('Assign class {s.classLevel} · {s.subject} · {s.workType}'));
 assert.ok(directory.includes('Revoke {a.class_level} · {a.subject} · {a.work_type}'));
 assert.ok(directory.includes('p_work_type:a.work_type,p_action:\'revoke\''));
 assert.ok(directory.includes('if(decisionInFlight.current)return;setSelected(p.user_id)'));
 const dashboard=readFileSync('src/components/TeacherManagementV2.tsx','utf8');
 assert.ok(dashboard.includes('{a.subject} · {a.work_type} · {a.status}'));
});

test('material drafts require independent feature and exact owned active assignment',()=>{
 const caps={registration:true,materials:true};
 const scopes=[{classLevel:'10',subject:'History'}];
 assert.deepEqual(materialDraftScopes(approvedProfile,userId,caps,true),scopes);
 for(const c of [null,{registration:false,materials:true},{registration:true,materials:false},{registration:true,materials:'true'}])assert.deepEqual(materialDraftScopes(approvedProfile,userId,c,true),[]);
 assert.deepEqual(materialDraftScopes(approvedProfile,userId,caps,false),[]);
 assert.deepEqual(materialDraftScopes(approvedProfile,'foreign',caps,true),[]);
 assert.deepEqual(materialDraftScopes({...approvedProfile,status:'suspended'},userId,caps,true),[]);
 assert.deepEqual(materialDraftScopes({...approvedProfile,assignments:[]},userId,caps,true),[]);
 assert.deepEqual(materialDraftScopes({...approvedProfile,assignments:[{...approvedProfile.assignments[0],work_type:'materials.review'}]},userId,caps,true),[]);
 const row={id:'draft',author_id:userId,class_level:'10',subject:'History',chapter:'Chapter',title:'Title',notes:'Notes',created_at:'2026-12-07'};
 assert.equal(isOwnMaterialDraft(row,userId,scopes),true);
 assert.equal(isOwnMaterialDraft({...row,author_id:'foreign'},userId,scopes),false);
 assert.equal(isOwnMaterialDraft({...row,subject:'Political Science'},userId,scopes),false);
 assert.equal(isOwnMaterialDraft({...row,notes:null},userId,scopes),false);
 assert.deepEqual(materialDraftFields(' Chapter ',' Title ','Notes'),{chapter:'Chapter',title:'Title',notes:'Notes'});
 assert.throws(()=>materialDraftFields('','Title',''));
 assert.throws(()=>materialDraftFields('Chapter','Title','x'.repeat(20001)));
});

test('review copies require correct owner and scope and server-confirmed editorial decisions',()=>{
 const row={id:'11111111-1111-4111-8111-111111111112',draft_id:'11111111-1111-4111-8111-111111111113',author_id:userId,class_level:'10',subject:'History',chapter:'Chapter',title:'Title',notes:'Saved copy',status:'pending',submitted_at:'2026-12-07',reviewed_by:null,reviewed_at:null,review_note:null};
 const scopes=[{classLevel:'10',subject:'History'}];
 assert.equal(isOwnMaterialReview(row,userId,scopes),true);
 assert.equal(isOwnMaterialReview(row,'foreign',scopes),false);
 assert.equal(isOwnMaterialReview({...row,subject:'Science'},userId,scopes),false);
 assert.equal(isMaterialReview({...row,status:'approved'}),false);
 const approved={...row,status:'approved',reviewed_by:'11111111-1111-4111-8111-111111111114',reviewed_at:'2026-12-08',review_note:'Reviewed by admin'};
 assert.equal(isMaterialReview(approved),true);
 assert.equal(isMaterialReview({...approved,reviewed_by:userId}),false);
 assert.equal(confirmedReviewId(row.id,row.id),true);
 assert.equal(confirmedReviewId(row.id,row.draft_id),false);
 assert.equal(confirmedReviewId(true),false);
 assert.equal(materialReviewNote('  Reviewed by admin  '),'Reviewed by admin');
 assert.throws(()=>materialReviewNote('short'));
 assert.throws(()=>materialReviewNote('x'.repeat(1001)));
});
test('material review SQL is invoker-based, immutable and separate from publication',()=>{
 const sql=readFileSync('docs/proposed-migrations/teacher_v2_material_review_REVIEW_ONLY.sql','utf8');
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/GRANT UPDATE\(status,reviewed_by,reviewed_at,review_note\)/);
 assert.match(sql,/WHERE status='pending'/);
 assert.match(sql,/d\.notes=teacher_v2_material_reviews\.notes/);
 assert.match(sql,/SECURITY INVOKER/);
 assert.doesNotMatch(sql,/SECURITY DEFINER/);
 assert.match(sql,/author_id<>auth\.uid\(\)/);
 assert.match(sql,/status='pending' AND author_id<>auth\.uid\(\)/);
 assert.doesNotMatch(sql,/GRANT DELETE/);
 assert.doesNotMatch(sql,/INSERT INTO public\.study_materials/);
});

test('approved teacher notes produce a valid readable DOCX with escaped bilingual text',async()=>{
 const row:MaterialReview={id:'11111111-1111-4111-8111-111111111112',draft_id:'11111111-1111-4111-8111-111111111113',author_id:userId,class_level:'10',subject:'History',chapter:'Chapter 1',title:'History & इतिहास',notes:'First <line>\nभारत का इतिहास',status:'approved',submitted_at:'2026-12-07',reviewed_by:'11111111-1111-4111-8111-111111111114',reviewed_at:'2026-12-08',review_note:'Verified by admin'};
 const bytes=reviewedMaterialDocx(row);
 assert.equal(new DataView(bytes.buffer).getUint32(0,true),0x04034b50);
 const mammoth=await import('mammoth');
 const extracted=await mammoth.extractRawText({buffer:Buffer.from(bytes)});
 assert.ok(extracted.value.includes('History & इतिहास'));
 assert.ok(extracted.value.includes('First <line>'));
 assert.ok(extracted.value.includes('भारत का इतिहास'));
 assert.throws(()=>reviewedMaterialDocx({...row,status:'pending'}));
 assert.throws(()=>reviewedMaterialDocx({...row,notes:'  '}));
 const ui=readFileSync('src/components/AdminStudyPresentations.tsx','utf8');
 assert.ok(ui.includes('uploadPresentation(details,file,importedSource?false:autoPublish)'));
 assert.ok(ui.includes('autoAvailable&&!importedSource'));
});
