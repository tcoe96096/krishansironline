import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(p:string)=>readFileSync(p,'utf8');

test('Teacher Dashboard shows photo only when server-gated UI feature is enabled',()=>{
 const dashboard=read('src/components/TeacherSiteWorkspace.tsx');
 const dedicatedDashboard=read('teacher-beta/TeacherDashboardData.tsx');
 assert.match(dashboard,/teacherPhotoUiEnabled/);
 assert.match(dedicatedDashboard,/summary\.employeeId&&summary\.status==='approved'/);
 assert.match(dedicatedDashboard,/teacherPhotoUiEnabled&&<TeacherPrivatePhotoV2 canUpload=\{false\} compact\/>/);
 const photoComponent=read('src/components/TeacherPrivatePhotoV2.tsx');
 assert.match(photoComponent,/readOwnTeacherPhoto\(\)/);
 assert.match(photoComponent,/URL\.revokeObjectURL/);
 assert.doesNotMatch(photoComponent,/getPublicUrl|createSignedUrl|localStorage/);
 const privatePhoto=read('src/services/teacherPrivatePhoto.ts');
 assert.match(privatePhoto,/teacher_v2_beta_capabilities/);
 assert.match(privatePhoto,/teacher_v2_snapshot/);
 assert.match(privatePhoto,/privateTeacherPhotoPath\(id\)/);
 assert.doesNotMatch(privatePhoto,/getPublicUrl|createSignedUrl|localStorage/);
});

test('Teacher admin reviews photo privately through trusted RLS, not public links',()=>{
 const admin=read('src/components/AdminTeacherDirectoryV2.tsx');
 const review=read('src/components/TeacherReviewPrivatePhoto.tsx');
 const sql=read('docs/proposed-migrations/teacher_v2_private_photo_admin_review_REVIEW_ONLY.sql');
 assert.match(admin,/teacherPhotoUiEnabled&&<TeacherReviewPrivatePhoto teacherUserId=\{p.user_id\}\/>/);
 const download=read('src/services/driveFiles.ts');
 const photoPolicy=read('src/lib/teacherPhotoStoragePolicy.ts');
 const handler=read('supabase/functions/ksol-drive-files/index.ts');
 const ledger=read('supabase/migrations/20261228124405_ksol_drive_files.sql');
 assert.match(review,/downloadPrivateFile\(TEACHER_PHOTO_BUCKET,privateTeacherPhotoPath\(teacherUserId\),TEACHER_PHOTO_MIME\)/);
 assert.match(photoPolicy,/TEACHER_PHOTO_BUCKET='teacher-profile-photos-private'/);
 assert.match(photoPolicy,/authenticatedUserId\.toLowerCase\(\)\+'\/profile\.webp'/);
 assert.match(download,/client\.storage\.from\(bucket\)\.download\(path\)/);
 assert.match(handler,/client\.rpc\('ksol_drive_readable_v1',\{p_bucket:bucket,p_path:path\}\)/);
 assert.doesNotMatch(handler,/admin\.rpc\('ksol_drive_readable_v1'/);
 assert.match(ledger,/function public\.ksol_drive_readable_v1\([^)]*\)\s+returns jsonb language sql stable security invoker[\s\S]*?from storage\.objects\s+where auth\.uid\(\) is not null and bucket_id=p_bucket and name=p_path/);
 assert.doesNotMatch(download,/createSignedUrl|getPublicUrl|localStorage|service_role|\.list\(/i);
 assert.match(review,/URL\.revokeObjectURL/);
 assert.doesNotMatch(review,/createSignedUrl|getPublicUrl|list\(/);
 assert.match(sql,/CREATE POLICY teacher_v2_photo_super_admin_review/);
 assert.match(sql,/private\.teacher_v2_superadmin_photo_read_allowed\(\)/);
 assert.match(sql,/public\.is_super_admin\(\)/);
 assert.match(sql,/private\.teacher_v2_feature_enabled\('profile_photos'\)/);
 assert.doesNotMatch(sql,/FOR UPDATE TO authenticated|FOR DELETE TO authenticated/);
});

test('Resume intake is never automatically a verified document',()=>{
 const service=read('src/services/teacherPrivateResume.ts');
 const sql=read('docs/proposed-migrations/teacher_v2_private_resume_storage_REVIEW_ONLY.sql');
 const schema=read('docs/proposed-migrations/teacher_management_v2_schema_REVIEW_ONLY.sql');
 assert.match(service,/teacher_v2_resume_reserve/);
 assert.match(service,/teacher_v2_resume_finalize/);
 assert.match(sql,/upload_state='reserved'/);
 assert.match(schema,/verification_status text NOT NULL DEFAULT 'pending'/);
 assert.doesNotMatch(sql,/CREATE POLICY .+ FOR DELETE/);
});
