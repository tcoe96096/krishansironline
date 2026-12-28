/**
 * Review-only universal learner profile validator.
 * No database or OTP side effects. Server must supply trusted policy and validate again.
 */
const categories = new Set(['school','competitive','higher','general']);
const forbidden = /[@/\\\u0000-\u001f\u007f]/;
const mobilePattern = /^\+91[6-9][0-9]{9}$/;
const clean = (value, max = 160) => typeof value === 'string' ? value.trim().slice(0,max) : '';
const safeText = (value, max = 160) => {
  const v = typeof value === 'string' ? value.trim() : '';
  return v.length > 0 && v.length <= max && !forbidden.test(v);
};

export function validateUniversalProfile(input, policy) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !policy || typeof policy !== 'object') return {ok:false, errors:['invalid_input']};
  const p=input;
  const errors=[];
  const category=p.learner_type;
  const enabled=Array.isArray(policy.enabledCategories)?policy.enabledCategories:[];
  if (p.schema_version !== 2) errors.push('invalid_schema');
  if (!categories.has(category) || !enabled.includes(category)) errors.push('category_unavailable');
  if (!safeText(p.full_name,160)) errors.push('invalid_name');
  if (p.terms_accepted !== true) errors.push('terms_required');
  if (typeof p.mobile_number !== 'string' || !mobilePattern.test(p.mobile_number)) errors.push('invalid_mobile');
  if (!['guardian','adult_self'].includes(p.contact_kind)) errors.push('invalid_contact_kind');
  if (p.contact_kind==='guardian' && p.guardian_authorized!==true) errors.push('guardian_authorization_required');
  if (p.contact_kind==='adult_self' && p.guardian_authorized!==false) errors.push('invalid_guardian_flag');
  if (category==='school' && p.contact_kind!=='guardian') errors.push('school_guardian_required');
  if (!safeText(p.state,80) || !safeText(p.district,80) || !['village','town','city'].includes(p.area_type) || !safeText(p.locality_name,160)) errors.push('invalid_location');
  const allowedExams=Array.isArray(policy.allowedExams)?policy.allowedExams:[];
  const exams=p.target_exams==null?[]:p.target_exams;
  if (!Array.isArray(exams) || exams.length>11 || new Set(exams).size!==exams.length || exams.some(x=>typeof x!=='string'||!allowedExams.includes(x))) errors.push('invalid_exams');
  if (Array.isArray(exams)&&exams.length>0&&!enabled.includes('competitive')) errors.push('exam_category_unavailable');
  if (category==='competitive'&&Array.isArray(exams)&&exams.length===0) errors.push('exam_required');
  for (const key of ['student_class','roll_no','school_name','education_board','course','institution_name','learning_interest']) {
    if (p[key]!=null && typeof p[key]!=='string') errors.push('invalid_'+key+'_type');
  }
  const schoolClass=typeof p.student_class==='string'?p.student_class:'';
  const schoolRoll=typeof p.roll_no==='string'?p.roll_no.trim():'';
  const schoolName=typeof p.school_name==='string'?p.school_name.trim():'';
  const board=typeof p.education_board==='string'?p.education_board.trim():'';
  const course=typeof p.course==='string'?p.course.trim():'';
  const institution=typeof p.institution_name==='string'?p.institution_name.trim():'';
  const interest=typeof p.learning_interest==='string'?p.learning_interest.trim():'';
  if (category==='school') {
    const classes=Array.isArray(policy.schoolClasses)?policy.schoolClasses:[];
    if (!classes.includes(schoolClass)) errors.push('invalid_school_class');
    for(const [key,v] of [['roll',schoolRoll],['school',schoolName]]) {
      if(v&&!safeText(v,160)) errors.push('invalid_'+key);
      if(policy.requireSchoolIdentity===true&&!v) errors.push(key+'_required');
    }
  } else if (p.student_class!=null || p.roll_no!=null || p.school_name!=null || p.education_board!=null) errors.push('unexpected_school_fields');
  if (category==='higher') {
    if(!safeText(course,160)) errors.push('course_required');
    if(institution&&!safeText(institution,160)) errors.push('invalid_institution');
  } else if(p.course!=null || p.institution_name!=null) errors.push('unexpected_higher_fields');
  if(category==='general') {
    if(interest&&!safeText(interest,160)) errors.push('invalid_interest');
  } else if(p.learning_interest!=null) errors.push('unexpected_interest');
  if(board&&!safeText(board,160)) errors.push('invalid_board');
  if(p.whatsapp_consent!=null&&typeof p.whatsapp_consent!=='boolean') errors.push('invalid_whatsapp_consent');
  if(errors.length) return {ok:false,errors:[...new Set(errors)]};
  return {ok:true,errors:[],profile:{
    schema_version:2,full_name:clean(p.full_name),learner_type:category,
    student_class:category==='school'?schoolClass:null,roll_no:category==='school'?schoolRoll||null:null,school_name:category==='school'?schoolName||null:null,
    education_board:category==='school'?board||null:null,target_exams:exams,course:category==='higher'?course:null,institution_name:category==='higher'?institution||null:null,learning_interest:category==='general'?interest||null:null,
    mobile_number:p.mobile_number,contact_kind:p.contact_kind,guardian_authorized:p.guardian_authorized,terms_accepted:true,whatsapp_consent:p.whatsapp_consent===true,
    country:'India',state:clean(p.state),district:clean(p.district),area_type:p.area_type,locality_name:clean(p.locality_name)
  }};
}
