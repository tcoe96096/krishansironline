import test from 'node:test';
import assert from 'node:assert/strict';
import {validateAssessmentDraft} from '../src/lib/teacherAssessmentDraftModel';
const sample=()=>({title:{en:'Test',hi:''},chapter:'Chapter',duration_minutes:30,questions:[{question:{en:'Question?',hi:''},options:{en:['A','B','C','D'],hi:['','','','']},explanation:{en:'',hi:''},marks:2,category:'factual'}],answer_key:[0]});
test('assessment drafts normalize marks and attempt limit',()=>{const r=validateAssessmentDraft({...sample(),total_marks:100,attempt_limit:9});assert.equal(r.total_marks,2);assert.equal(r.attempt_limit,1);});
test('assessment drafts reject invalid answers and incomplete options',()=>{assert.throws(()=>validateAssessmentDraft({...sample(),answer_key:[4]}));const s=sample();s.questions[0].options.en[1]='';assert.throws(()=>validateAssessmentDraft(s));});
test('assessment drafts reject empty questions and invalid durations',()=>{assert.throws(()=>validateAssessmentDraft({...sample(),questions:[],answer_key:[]}));assert.throws(()=>validateAssessmentDraft({...sample(),duration_minutes:0}));});
