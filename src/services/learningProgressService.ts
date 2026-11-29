import { requireSupabase } from '../lib/supabase';

export interface StudentLearningProgress {
  id: string;
  student_id: string;
  material_id: string;
  class_level: string;
  subject: string;
  chapter_title: string;
  progress_percent: number;
  last_position: Record<string, unknown>;
  last_opened_at: string;
  completed_at: string | null;
  updated_at: string;
}

/** Reads only the signed-in student's learning history; RLS is the authority. */
async function verifiedStudentId(expected?:string):Promise<string>{
  const {data,error}=await requireSupabase().auth.getUser();
  if(error||!data.user||(expected&&data.user.id!==expected))throw new Error('Student session changed.');
  return data.user.id;
}
export async function getMyLearningProgress(): Promise<StudentLearningProgress[]> {
  const studentId=await verifiedStudentId();
  const { data, error } = await requireSupabase()
    .from('student_learning_progress')
    .select('id, student_id, material_id, class_level, subject, chapter_title, progress_percent, last_position, last_opened_at, completed_at, updated_at')
    .eq('student_id',studentId)
    .order('last_opened_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as StudentLearningProgress[];
}

/** Reads the signed-in student's saved position for one material. */
export async function getMyLearningProgressForMaterial(materialId: string,expectedStudentId?:string): Promise<StudentLearningProgress | null> {
  const studentId=await verifiedStudentId(expectedStudentId);
  const { data, error } = await requireSupabase()
    .from('student_learning_progress')
    .select('id, student_id, material_id, class_level, subject, chapter_title, progress_percent, last_position, last_opened_at, completed_at, updated_at')
    .eq('student_id',studentId)
    .eq('material_id', materialId)
    .maybeSingle();
  if (error) throw error;
  return (data ?? null) as StudentLearningProgress | null;
}

/** Upserts a student's position for a material without exposing another student's records. */
export async function saveMyLearningProgress(input: {
  materialId: string;
  classLevel: string;
  subject: string;
  chapterTitle: string;
  progressPercent: number;
  lastPosition?: Record<string, unknown>;
  expectedStudentId?:string;
}): Promise<void> {
  const studentId=await verifiedStudentId(input.expectedStudentId);

  const progressPercent = Math.max(0, Math.min(100, Math.round(input.progressPercent)));
  const { error } = await requireSupabase()
    .from('student_learning_progress')
    .upsert({
      student_id: studentId,
      material_id: input.materialId,
      class_level: input.classLevel,
      subject: input.subject,
      chapter_title: input.chapterTitle,
      progress_percent: progressPercent,
      last_position: input.lastPosition ?? {},
    }, { onConflict: 'student_id,material_id' });
  if (error) throw error;
}
