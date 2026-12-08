import {normalizeTeacherAssignments,validateTeacherProfile,validateTeacherQualifications,type TeacherProfileInput,type TeacherQualificationInput,type TeacherAssignmentInput} from '../lib/teacherManagementValidation';
export type TeacherRpc = (name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error:{code?:string;message?:string}|null}>;
export function createTeacherClient(rpc:TeacherRpc){
 const call=async<T>(name:string,args:Record<string,unknown>={}):Promise<T>=>{
  const {data,error}=await rpc(name,args);
  if(error?.code==='40001')throw new Error('Your profile changed. Refresh before saving again.');
  if(error&&['teacher_v2_review','teacher_v2_verification_status','teacher_v2_record_identity_verification'].includes(name)){
   const known:Record<string,string>={
    'Independent Super Admin required':'A different signed-in Super Admin must review this application; self-approval is not allowed.',
    'Application changed; reload before review':'Application changed. Refresh and review the latest submitted revision.',
    'Application is not pending at this revision':'The application is not submitted at the current revision. Refresh or ask the teacher to submit.',
    'Invalid verification metadata':'Enter a case reference and decision reason, each at least 12 characters.',
    'Active verification already exists':'Identity verification already exists. Refresh the review to continue approval.',
    'Independent identity verification record required':'Record identity verification for the current revision first.',
    'Invalid review':'Check the decision reason and permission count (maximum 60).',
    'Teacher approval disabled':'Teacher registration is disabled on the server.',
    'Approval requires at least one verified assignment':'Select at least one available class/exam, subject and task.',
    'Invalid assignment scope or action':'A selected permission is invalid. Remove it and choose a current scope.',
    'Exam archived or unavailable':'A selected exam is archived. Refresh the exam list.',
    'Advanced teacher assignment grants disabled':'Advanced permissions are disabled; choose an available task.',
    'Scoped result analytics grants disabled':'Result review is not enabled.',
    'Active assignment already exists':'A selected assignment already exists. Refresh the teacher record.'
   };
   if(error.message&&Object.prototype.hasOwnProperty.call(known,error.message))throw new Error(known[error.message]);
   if(error.code==='42501')throw new Error('Review permission denied. Verify Super Admin access and application status.');
  }
  if(error)throw new Error(error.code==='PGRST202'?'Teacher v2 backend awaits owner-approved activation.':'Teacher operation denied or unavailable. Refresh and check your access.');
  return data as T;
 };
 const save=async(profile:TeacherProfileInput,qualifications:TeacherQualificationInput[],scopes:TeacherAssignmentInput[],reason:string,submit:boolean,expectedRevision:number|null=null,declaration?:{version:string;truthful:boolean;privacy:boolean;conduct:boolean})=>{
  if(!validateTeacherProfile(profile)||!validateTeacherQualifications(qualifications))throw new Error('Check profile and qualification fields.');
  if(expectedRevision!==null&&(!Number.isSafeInteger(expectedRevision)||expectedRevision<1))throw new Error('Invalid profile revision.');
  if(typeof reason!=='string'||reason.trim().length>1000||/[\x00-\x1f\x7f-\x9f\p{Cf}]/u.test(reason))throw new Error('Invalid application reason.');
  const assignments=normalizeTeacherAssignments(scopes);
  if(submit&&assignments.length===0)throw new Error('Choose at least one teaching scope before submitting.');
  const args={p_profile:profile,p_qualifications:qualifications,p_scopes:assignments,p_reason:reason.trim(),p_expected_revision:expectedRevision};
  if(submit&&declaration&&(!declaration.truthful||!declaration.privacy||!declaration.conduct))throw Error('Accept all required declarations before submitting.');
  const revision=submit&&declaration?await call<number>('teacher_v2_submit_with_declaration',{...args,p_declaration_version:declaration.version,p_truthful:declaration.truthful,p_privacy:declaration.privacy,p_conduct:declaration.conduct}):await call<number>('teacher_v2_save_application',{...args,p_submit:submit});
  if(!Number.isSafeInteger(revision)||revision<1)throw new Error('Profile persistence was not confirmed by the server.');
  return revision;
 };
 return {call,save};
}
