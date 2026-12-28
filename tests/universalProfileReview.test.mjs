import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateUniversalProfile as validate} from '../supabase/functions/_shared/universal-profile-review.mjs';
const policy={enabledCategories:['school','competitive','higher','general'],schoolClasses:['6','7','8','9','10','11','12'],allowedExams:['CTET','HTET'],requireSchoolIdentity:false};
const base={schema_version:2,full_name:'Test Learner',learner_type:'general',mobile_number:'+919876543210',contact_kind:'adult_self',guardian_authorized:false,terms_accepted:true,whatsapp_consent:false,state:'Haryana',district:'Fatehabad',area_type:'town',locality_name:'Test locality'};
const school={...base,learner_type:'school',student_class:'9',roll_no:null,school_name:null,education_board:null,contact_kind:'guardian',guardian_authorized:true};
test('all four learner categories accept their own valid fields',()=>{
 for(const p of [base,school,{...base,learner_type:'competitive',target_exams:['HTET']},{...base,learner_type:'higher',course:'BA'}]) assert.equal(validate(p,policy).ok,true);
});
test('non-school learners need no class or school fields',()=>{
 assert.equal(validate({...base,learner_type:'competitive',target_exams:['CTET']},policy).ok,true);
 assert.equal(validate({...base,learner_type:'higher',course:'MA'},policy).ok,true);
});
test('school class and guardian are enforced independently',()=>{
 assert.equal(validate({...school,student_class:'13'},policy).ok,false);
 assert.equal(validate({...school,contact_kind:'adult_self',guardian_authorized:false},policy).ok,false);
});
test('configured school identity policy is respected',()=>{
 assert.equal(validate(school,{...policy,requireSchoolIdentity:true}).ok,false);
 assert.equal(validate({...school,school_name:'Test School',roll_no:'123'}, {...policy,requireSchoolIdentity:true}).ok,true);
});
test('disabled categories and invalid or duplicate exams fail closed',()=>{
 assert.equal(validate(base,{...policy,enabledCategories:[]}).ok,false);
 assert.equal(validate({...base,learner_type:'competitive',target_exams:['CTET','CTET']},policy).ok,false);
 assert.equal(validate({...base,learner_type:'competitive',target_exams:['unknown']},policy).ok,false);
 assert.equal(validate({...base,target_exams:['CTET']},{...policy,enabledCategories:['general']}).ok,false);
});
test('consent, contact and locality cannot be bypassed',()=>{
 for(const p of [{...base,terms_accepted:false},{...base,mobile_number:'123'},{...base,contact_kind:'guardian',guardian_authorized:false},{...base,locality_name:'test@example.com'},{...base,whatsapp_consent:'true'}]) assert.equal(validate(p,policy).ok,false);
});
test('invalid schema and category-specific field leakage are rejected',()=>{
 assert.equal(validate({...base,schema_version:1},policy).ok,false);
 assert.equal(validate({...base,student_class:'9'},policy).ok,false);
 assert.equal(validate({...school,course:'BA'},policy).ok,false);
 assert.equal(validate({...base,learner_type:'higher',course:'BA',learning_interest:'history'},policy).ok,false);
});
test('untrusted optional types are not silently accepted',()=>{
 for(const p of [{...base,target_exams:'CTET'},{...base,course:42},{...base,learning_interest:{x:1}},{...school,school_name:123},{...base,education_board:false}]) assert.equal(validate(p,policy).ok,false);
});
test('normalized output strips unknown fields and preserves optional consent',()=>{
 const result=validate({...base,full_name:' Test Learner ',unknown:'ignored'},policy);
 assert.equal(result.ok,true);
 assert.equal(result.profile.full_name,'Test Learner');
 assert.equal(result.profile.unknown,undefined);
 assert.equal(result.profile.whatsapp_consent,false);
});

test('mobile must be an actual string, not a coercible object',()=>{
 const value={toString:()=>'+919876543210'};
 const result=validate({...base,mobile_number:value},policy);
 assert.equal(result.ok,false);
 assert.ok(result.errors.includes('invalid_mobile'));
});
