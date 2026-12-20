import {usePublicExamCatalog} from './CompetitiveExamPage';
import {activeExamTargets,examTargetLabel} from '../lib/teacherManagementValidation';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, AlertCircle, ArrowUpRight, BookOpen, CalendarDays, ChevronDown,
  ClipboardList, Download, Eye, GraduationCap, Loader2, MapPin, Pencil,
  RefreshCw, Save, Search, Trophy, Users, X, Trash2,
} from 'lucide-react';
import { requireSupabase } from '../lib/supabase';
import { AdminProAnalytics } from './AdminProAnalytics';
import { AdminStudentGovernance } from './AdminStudentGovernance';
import { AdminStudentEnrollments } from './AdminStudentEnrollments';

type StudentRecord = {
  learner_type?: string;
  target_exam?: string|null;
  additional_target_exams?: string[];
  course?: string|null;
  education_board?: string|null;
  institution_name?: string|null;
  learning_interest?: string|null;
  user_id: string;
  google_verified?: boolean;
  same_name_count?: number;
  student_name: string;
  class_level: string;
  roll_no: string;
  school_name: string;
  created_at: string;
  updated_at?: string;
  account_status?: 'active'|'suspended'|'deleted';
  approval_status?: 'pending'|'approved'|'rejected';
  purge_after?: string|null;
  country?: string | null;
  state?: string | null;
  district?: string | null;
  area_type?: string | null;
  locality_name?: string | null;
  pin_code?: string | null;
};

type TestAttempt = {
  id: string;
  student_id: string;
  test_id: string;
  attempt_number: number;
  status: 'in_progress' | 'submitted' | 'expired';
  started_at: string;
  submitted_at: string | null;
  score: number | null;
  total_marks: number | null;
  percentage: number | null;
  correct_count: number | null;
  attempted_count: number | null;
};

type TestInfo = {
  id: string;
  title: { en?: string; hi?: string } | string;
  class_level: string;
  subject: string;
  chapter: string;
};

type LearningProgress = {
  id: string;
  material_id: string;
  class_level: string;
  subject: string;
  chapter_title: string;
  progress_percent: number;
  last_opened_at: string;
  completed_at: string | null;
};

type ProfileForm = {
  target_exam:string;
  course:string;
  education_board:string;
  institution_name:string;
  learning_interest:string;
  student_name: string;
  class_level: string;
  roll_no: string;
  school_name: string;
  country: string;
  state: string;
  district: string;
  area_type: string;
  locality_name: string;
  pin_code: string;
};

type DetailTab = 'overview' | 'enrollments' | 'tests' | 'learning';

const PAGE_SIZE = 50;
const learnerLabel=(s:StudentRecord)=>({school:'School Student',competitive:'Competitive Aspirant',higher:'College / University',general:'General Learner'}[s.learner_type||'school']||'Learner');
const CLASSES = ['6', '7', '8', '9', '10', '11', '12'];

const dateLabel = (value?: string | null) => value
  ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  : '—';

const profileToForm = (student: StudentRecord): ProfileForm => ({
  student_name: student.student_name || '',
  target_exam:student.target_exam||'',course:student.course||'',education_board:student.education_board||'',institution_name:student.institution_name||'',learning_interest:student.learning_interest||'',
  class_level: student.class_level || '6',
  roll_no: student.roll_no || '',
  school_name: student.school_name || '',
  country: student.country || 'India',
  state: student.state || '',
  district: student.district || '',
  area_type: student.area_type || '',
  locality_name: student.locality_name || '',
  pin_code: student.pin_code || '',
});

const testTitle = (test?: TestInfo) => {
  if (!test) return 'टेस्ट विवरण उपलब्ध नहीं';
  return typeof test.title === 'string' ? test.title : test.title.hi || test.title.en || test.id;
};

const csvCell = (value: unknown) => {
  const raw=String(value ?? '');
  // Spreadsheet applications may evaluate formulas even in quoted CSV cells.
  const safe=/^[\s\u0000-\u001f]*[=+\-@]/.test(raw)||/^[\t\r\n]/.test(raw)?"'"+raw:raw;
  return '"'+safe.replace(/"/g,'""')+'"';
};


// Minimal standards-based XLSX: inline text cells preserve phone numbers and prevent formula execution.
const buildContactWorkbook = (rows: unknown[][]): Blob => {
  const enc = new TextEncoder();
  const xml = (value: unknown) => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const col = (i: number) => { let n=i+1, result=''; while(n){n--;result=String.fromCharCode(65+n%26)+result;n=Math.floor(n/26);}return result; };
  const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>'+rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>'<c r="'+col(j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData><autoFilter ref="A1:'+col(rows[0].length-1)+rows.length+'"/></worksheet>';
  const entries: [string,string][] = [
    ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
    ['_rels/.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml','<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Learners" sheetId="1" r:id="rId1"/></sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
    ['xl/worksheets/sheet1.xml',sheet],
  ];
  const crc32 = (data: Uint8Array) => {let crc=0xffffffff;for(const b of data){crc^=b;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;};
  const parts: ArrayBuffer[]=[],central: ArrayBuffer[]=[];let offset=0,centralSize=0;
  for(const [name,value] of entries){
    const n=enc.encode(name),d=enc.encode(value),crc=crc32(d);
    const local=new ArrayBuffer(30+n.length),lv=new DataView(local);
    lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0x800,true);lv.setUint16(12,33,true);lv.setUint32(14,crc,true);lv.setUint32(18,d.length,true);lv.setUint32(22,d.length,true);lv.setUint16(26,n.length,true);new Uint8Array(local,30).set(n);
    const bytes=new ArrayBuffer(d.length);new Uint8Array(bytes).set(d);parts.push(local,bytes);
    const c=new ArrayBuffer(46+n.length),cv=new DataView(c);
    cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x800,true);cv.setUint16(14,33,true);cv.setUint32(16,crc,true);cv.setUint32(20,d.length,true);cv.setUint32(24,d.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);new Uint8Array(c,46).set(n);
    central.push(c);centralSize+=c.byteLength;offset+=local.byteLength+d.length;
  }
  const end=new ArrayBuffer(22),ev=new DataView(end);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,entries.length,true);ev.setUint16(10,entries.length,true);ev.setUint32(12,centralSize,true);ev.setUint32(16,offset,true);
  return new Blob([...parts,...central,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
};

export const AdminStudentManagement: React.FC = () => {
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [totalStudents, setTotalStudents] = useState<number|null>(null);
  const [matchingTotal,setMatchingTotal]=useState(0);
  const [loadedKey,setLoadedKey]=useState('');
  const [knownDistricts,setKnownDistricts]=useState<string[]>([]);
  const [attempts, setAttempts] = useState<TestAttempt[]>([]);
  const [tests, setTests] = useState<TestInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [workspace,setWorkspace]=useState<'directory'|'analytics'|'class'|'registration'|'whatsapp'|'governance'|'trash'>(()=>{const v=new URLSearchParams(window.location.search).get('sub');return ["directory","analytics","class","registration","whatsapp","governance","trash"].includes(v||'')?v as 'directory'|'analytics'|'class'|'registration'|'whatsapp'|'governance'|'trash':'directory';});
  const [classFilter, setClassFilter] = useState('all');
  const [identityFilter,setIdentityFilter]=useState('all');
  const [categoryFilter,setCategoryFilter]=useState('all');
  const [examFilter,setExamFilter]=useState('all');
  const publicExams=usePublicExamCatalog();
  const examOptions=Array.from(new Set([...activeExamTargets(publicExams.catalog),...['UPSC','HPSC','SSC','UGC NET / JRF','HTET','CTET','Haryana CET','Teaching Recruitment','Banking','Railway','Other']]));
  const [categorySettings,setCategorySettings]=useState<Record<string,boolean>>({});
  const [categorySettingsBusy,setCategorySettingsBusy]=useState(false);
  const [categorySettingsMessage,setCategorySettingsMessage]=useState('');
  const loadCategorySettings=useCallback(async()=>{
    const {data,error}=await requireSupabase().rpc('ksol_registration_categories');
    if(error||!Array.isArray(data))throw error||new Error('Invalid settings');
    setCategorySettings(Object.fromEntries(data.map(row=>[String(row.category),row.enabled===true])));
  },[]);
  useEffect(()=>{void loadCategorySettings().catch(()=>setCategorySettingsMessage('Registration settings could not be loaded.'));},[loadCategorySettings]);
  const changeCategory=async(category:'higher'|'general',enabled:boolean)=>{
    if(categorySettingsBusy)return;
    if(!window.confirm((enabled?'Show':'Hide')+' this category for NEW registrations? Existing learner accounts will remain unchanged.'))return;
    setCategorySettingsBusy(true);setCategorySettingsMessage('');
    try{
      const {error}=await requireSupabase().rpc('ksol_set_registration_category',{p_category:category,p_enabled:enabled});
      if(error)throw error;
      await loadCategorySettings();setCategorySettingsMessage('Registration visibility updated.');
    }catch{setCategorySettingsMessage('Could not confirm changes. Refresh settings and try again.');}
    finally{setCategorySettingsBusy(false);}
  };
  const [districtFilter, setDistrictFilter] = useState('all');
  const [inviteOpen,setInviteOpen]=useState(false);
  const [inviteRows,setInviteRows]=useState<{scope:string;invite_url:string;enabled:boolean}[]>([]);
  const [inviteScope,setInviteScope]=useState('class:6');
  const [inviteURL,setInviteURL]=useState('');
  const [inviteEnabled,setInviteEnabled]=useState(false);
  const [inviteBusy,setInviteBusy]=useState(false);
  const [inviteMessage,setInviteMessage]=useState('');
  const inviteOptions=[...Array.from({length:7},(_,i)=>({scope:'class:'+(i+6),label:'Class '+(i+6)})),...['UPSC','HPSC','SSC','UGC NET / JRF','HTET','CTET','Haryana CET','Teaching Recruitment','Banking','Railway','Other'].map(x=>({scope:'exam:'+x,label:x})),{scope:'higher',label:'College / University'},{scope:'general',label:'General Learner'}];
  const refreshInvites=async()=>{
    const {data,error}=await requireSupabase().rpc('ksol_admin_whatsapp_invitations');if(error)throw error;
    const rows=Array.isArray(data)?data:[];setInviteRows(rows);return rows;
  };
  const loadInvites=async()=>{
    setInviteBusy(true);setInviteMessage('');
    try{const rows=await refreshInvites();const row=rows.find(x=>x.scope===inviteScope);setInviteURL(row?.invite_url||'');setInviteEnabled(row?.enabled===true);setInviteOpen(true);}catch{setInviteMessage('Could not load invitation settings.');}finally{setInviteBusy(false);}
  };
  const selectInvite=(scope:string)=>{setInviteScope(scope);const row=inviteRows.find(x=>x.scope===scope);setInviteURL(row?.invite_url||'');setInviteEnabled(row?.enabled===true);setInviteMessage('');};
  const saveInvite=async()=>{
    if(inviteBusy||!/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]{16,64}$/.test(inviteURL.trim()))return;
    setInviteBusy(true);setInviteMessage('');
    try{const {error}=await requireSupabase().rpc('ksol_admin_save_whatsapp_invitation',{p_scope:inviteScope,p_url:inviteURL.trim(),p_enabled:inviteEnabled});if(error)throw error;await refreshInvites();setInviteMessage('Invitation settings saved. Links remain administrator-only; verify the adult or guardian separately before sharing.');}catch{setInviteMessage('Save could not be confirmed. Refresh and retry.');}finally{setInviteBusy(false);}
  };
  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);
  const [essentialContact,setEssentialContact]=useState<{id:string;label:string}|null>(null);
  useEffect(()=>{
    const id=selectedStudent?.user_id;if(!id){setEssentialContact(null);return;}
    let current=true;setEssentialContact({id,label:'Checking…'});
    void requireSupabase().rpc('ksol_registration_contact_status',{p_student_id:id}).then(({data,error})=>{
      if(!current)return;const row=Array.isArray(data)?data[0]:null;
      setEssentialContact({id,label:error?'Unavailable':row?row.masked_mobile+' · '+(row.contact_kind==='guardian'?'Guardian':'Adult')+' · Not OTP verified':'Not recorded'});
    });
    return()=>{current=false;};
  },[selectedStudent?.user_id]);
  const [contactStatus,setContactStatus]=useState<{id:string;state:'loading'|'none'|'opted_in'|'error';masked?:string;kind?:string}|null>(null);
  useEffect(()=>{
    const id=selectedStudent?.user_id;if(!id){setContactStatus(null);return;}
    let current=true;setContactStatus({id,state:'loading'});
    void requireSupabase().rpc('ksol_whatsapp_contact_status',{p_student_id:id}).then(({data,error})=>{
      if(!current)return;
      const row=Array.isArray(data)?data[0]:null;
      setContactStatus(error?{id,state:'error'}:row?.opted_in?{id,state:'opted_in',masked:row.masked_mobile,kind:row.contact_kind}:{id,state:'none'});
    });
    return()=>{current=false;};
  },[selectedStudent?.user_id]);
  const [detailTab, setDetailTab] = useState<DetailTab>('overview');
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [studentAttempts, setStudentAttempts] = useState<TestAttempt[]>([]);
  const [learningProgress, setLearningProgress] = useState<LearningProgress[]>([]);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId,setDeletingId]=useState<string|null>(null);
  const [demoIds,setDemoIds]=useState<Set<string>>(new Set());
  const [canMarkDemo,setCanMarkDemo]=useState(false);
  const [contactExportBusy,setContactExportBusy]=useState(false);
  const [demoBusy,setDemoBusy]=useState(false);
  const [deleteReview,setDeleteReview]=useState<{student:StudentRecord;eligible:boolean;blockers:string[];counts:Record<string,number>;auth_identity_exists:boolean}|null>(null);
  const [actionMessage,setActionMessage]=useState('');
  const detailRequest=useRef(0);
  const directoryRequest=useRef(0);
  const term=search.trim();
  const queryKey=JSON.stringify([term,classFilter,districtFilter,categoryFilter,examFilter]);
  const closeStudent=()=>{detailRequest.current++;setSelectedStudent(null);setForm(null);setStudentAttempts([]);setLearningProgress([]);setDetailError('');setDetailLoading(false);setSaving(false);setEditing(false);};
  useEffect(()=>()=>{detailRequest.current++;},[]);

  const loadStudents = useCallback(async (offset = 0) => {
    const request=++directoryRequest.current;
    if(offset===0){setLoading(true);setLoadingMore(false);setLoadedKey('');}
    else setLoadingMore(true);
    setError('');
    try {
      const client=requireSupabase();
      let query=client.from('student_profiles')
        .select('user_id,student_name,class_level,roll_no,school_name,created_at,updated_at,country,state,district,area_type,locality_name,pin_code,account_status,approval_status,purge_after,learner_type,target_exam,additional_target_exams,course,education_board,institution_name,learning_interest',{count:'exact'});
      if(categoryFilter!=='all')query=query.eq('learner_type',categoryFilter);
      if(examOptions.includes(examFilter))query=query.eq('learner_type','competitive').or('target_exam.eq."'+examFilter+'",additional_target_exams.cs.{"'+examFilter+'"}');
      if(classFilter!=='all')query=query.eq('class_level',classFilter);
      if(districtFilter==='Not provided')query=query.or('district.is.null,district.eq.""');
      else if(districtFilter!=='all')query=query.eq('district',districtFilter);
      if(term){
        // Restrict raw PostgREST filter syntax to ordinary name/roll/school characters.
        // UUIDs use typed equality rather than attempting ILIKE on a uuid column.
        if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(term))query=query.eq('user_id',term);
        else {
          if(term.length>100||!/^[\p{L}\p{M}\p{N} .'-]+$/u.test(term))throw new Error('Search using letters, numbers, spaces, periods, apostrophes or hyphens.');
          const pattern='"%'+term+'%"';
          query=query.or(['student_name','roll_no','school_name','district','state','locality_name','pin_code','target_exam','course','institution_name'].map(field=>field+'.ilike.'+pattern).join(','));
        }
      }
      const {data,error:queryError,count}=await query.order('created_at',{ascending:false}).order('user_id',{ascending:true}).range(offset,offset+PAGE_SIZE-1);
      if(request!==directoryRequest.current)return;
      if(queryError)throw queryError;
      let rows=(data??[]) as StudentRecord[];
      if(rows.length){
        try{
          const flags=await client.rpc('ksol_admin_student_identity_flags',{p_ids:rows.map(s=>s.user_id)});
          if(!flags.error&&Array.isArray(flags.data)){
            const byId=new Map<string,{google_verified:boolean;same_name_count:number}>(flags.data.filter(row=>typeof row.google_verified==='boolean').map(row=>[String(row.student_id),{google_verified:row.google_verified,same_name_count:Number(row.same_name_count)}]));
            rows=rows.map(s=>({...s,...byId.get(s.user_id)}));
          }
        }catch{/* Do not mistake unavailable verification data for an unverified identity. */}
      }
      if(request!==directoryRequest.current)return;
      setStudents(current=>offset===0?rows:[...new Map([...current,...rows].map(row=>[row.user_id,row])).values()]);
      setMatchingTotal(count??rows.length);
      setKnownDistricts(current=>[...new Set([...current,...rows.map(s=>s.district||'Not provided')])].sort());
      setLoadedKey(queryKey);
    }catch(cause){
      if(request===directoryRequest.current)setError(cause instanceof Error?cause.message:'विद्यार्थियों का डेटा लोड नहीं हो सका।');
    }finally{
      if(request===directoryRequest.current){setLoading(false);setLoadingMore(false);}
    }
  },[queryKey,term,classFilter,districtFilter,categoryFilter,examFilter]);

  const loadDemoMarks=useCallback(async()=>{
    try{
      const client=requireSupabase();
      const [marks,permission]=await Promise.all([client.rpc('ksol_admin_demo_students'),client.rpc('is_super_admin')]);
      if(marks.error)throw marks.error;
      setDemoIds(new Set((marks.data??[]).map((row:{student_id:string})=>row.student_id)));
      setCanMarkDemo(!permission.error&&permission.data===true);
    }catch{setDemoIds(new Set());setCanMarkDemo(false);}
  },[]);
  useEffect(()=>{void loadDemoMarks();},[loadDemoMarks]);
  const toggleDemo=async(student:StudentRecord)=>{
    if(!canMarkDemo||demoBusy)return;
    const next=!demoIds.has(student.user_id);
    if(!window.confirm(next?'Mark '+student.student_name+' as a DEMO account? Only mark accounts created for testing. No data will be deleted.':'Remove DEMO designation from '+student.student_name+'?'))return;
    setDemoBusy(true);setError('');
    try{
      const {data,error:failure}=await requireSupabase().rpc('ksol_admin_demo_student_mark',{p_student_id:student.user_id,p_is_demo:next});
      if(failure||data!==next)throw new Error('Could not change Demo designation.');
      await loadDemoMarks();
      setActionMessage(next?'Demo account marked. No data has been deleted.':'Demo designation removed.');
    }catch(cause){setError(cause instanceof Error?cause.message:'Demo designation failed.');}
    finally{setDemoBusy(false);}
  };
  const reviewDemoDelete=async(student:StudentRecord)=>{
    if(!canMarkDemo||demoBusy||!demoIds.has(student.user_id))return;
    setDemoBusy(true);setError('');setDeleteReview(null);
    try{
      const {data,error:failure}=await requireSupabase().rpc('ksol_admin_demo_delete_preflight',{p_student_id:student.user_id});
      if(failure||!data||typeof data.eligible!=='boolean')throw new Error('Could not check demo account deletion.');
      setDeleteReview({student,eligible:data.eligible,blockers:data.blockers??[],counts:data.counts??{},auth_identity_exists:data.auth_identity_exists===true});
    }catch(cause){setError(cause instanceof Error?cause.message:'Deletion check failed.');}
    finally{setDemoBusy(false);}
  };
  const loadInsights = useCallback(async () => {
    try {
      const client = requireSupabase();
      const [attemptResult, testResult, totalResult] = await Promise.all([
        client.from('test_attempts')
          .select('id,student_id,test_id,attempt_number,status,started_at,submitted_at,score,total_marks,percentage,correct_count,attempted_count')
          .order('started_at', { ascending: false }).limit(1000),
        client.from('tests').select('id,title,class_level,subject,chapter').order('updated_at', { ascending: false }),
        client.from('student_profiles').select('user_id',{count:'exact',head:true}),
      ]);
      if(!totalResult.error)setTotalStudents(totalResult.count);
      if (attemptResult.error) throw attemptResult.error;
      if (testResult.error) throw testResult.error;
      setAttempts((attemptResult.data ?? []) as TestAttempt[]);
      setTests((testResult.data ?? []) as TestInfo[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'टेस्ट आँकड़े लोड नहीं हो सके।');
    }
  }, []);

  useEffect(()=>{
    setLoading(true);
    const timer=window.setTimeout(()=>void loadStudents(0),250);
    return()=>{window.clearTimeout(timer);directoryRequest.current++;};
  },[loadStudents]);
  useEffect(()=>{void loadInsights();},[loadInsights]);

  const filteredStudents=loadedKey===queryKey?students.filter(s=>identityFilter==='all'||(identityFilter==='verified'&&s.google_verified===true)||(identityFilter==='unverified'&&s.google_verified===false)||(identityFilter==='same_name'&&(s.same_name_count??0)>1)||(identityFilter==='review'&&s.google_verified===false&&(s.same_name_count??0)>1)):[];
  const districts=knownDistricts;
  const classCounts=useMemo(()=>filteredStudents.reduce<Record<string,number>>((counts,student)=>{
    if(student.class_level)counts[student.class_level]=(counts[student.class_level]??0)+1;
    return counts;
  },{}),[filteredStudents]);
  const completedAttempts = attempts.filter(item => item.status === 'submitted');
  const averageScore = completedAttempts.length
    ? Math.round(completedAttempts.reduce((sum, item) => sum + Number(item.percentage || 0), 0) / completedAttempts.length)
    : 0;
  const testById = useMemo(() => new Map(tests.map(test => [test.id, test])), [tests]);

  const exportContactExcel = async () => {
    if(!canMarkDemo||contactExportBusy||!filteredStudents.length)return;
    if(!window.confirm('Export the currently loaded, filtered learner records with private contact details? Keep the workbook private.'))return;
    const snapshot=[...filteredStudents];
    setContactExportBusy(true);setError('');
    try{
      const contacts=new Map<string,{mobile:string|null;email:string|null}>();
      const client=requireSupabase();
      for(let i=0;i<snapshot.length;i+=100){
        const {data,error}=await client.rpc('ksol_admin_export_learner_contacts',{p_ids:snapshot.slice(i,i+100).map(s=>s.user_id)});
        if(error||!Array.isArray(data))throw new Error('Contact export unavailable or not authorized.');
        for(const row of data)contacts.set(row.student_id,{mobile:row.mobile,email:row.email});
      }
      const header=['Student Name','Category','Class','Primary Exam','Additional Exams','Mobile Number','Verified Email','Roll Number','School / Institution','District','State','Registered At','Student ID'];
      const rows=snapshot.map(s=>[s.student_name,learnerLabel(s),s.class_level,s.target_exam,(s.additional_target_exams||[]).join(', '),contacts.get(s.user_id)?.mobile,contacts.get(s.user_id)?.email,s.roll_no,s.school_name||s.institution_name,s.district,s.state,s.created_at,s.user_id]);
      const url=URL.createObjectURL(buildContactWorkbook([header,...rows]));
      const anchor=document.createElement('a');anchor.href=url;anchor.download='krishan-sir-learner-contacts.xlsx';anchor.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(cause){setError(cause instanceof Error?cause.message:'Contact export failed.');}
    finally{setContactExportBusy(false);}
  };

  const exportCsv = () => {
    if(!window.confirm('Export only the currently loaded, filtered student records? Keep this file private.'))return;
    const header = ['Student Name', 'Class', 'Roll Number', 'School', 'District', 'State', 'Locality', 'PIN Code', 'Registered At', 'Student ID'];
    const rows = filteredStudents.map(student => [
      student.student_name, student.class_level, student.roll_no, student.school_name,
      student.district, student.state, student.locality_name, student.pin_code,
      student.created_at, student.user_id,
    ]);
    const csv = '\uFEFF' + [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'krishan-sir-student-records.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const openStudent = async (student: StudentRecord, editNow=false) => {
    const request=++detailRequest.current;
    setSaving(false);
    setSelectedStudent(student);
    setForm(profileToForm(student));
    setDetailTab('overview');
    setEditing(editNow);
    setDetailLoading(true);
    setDetailError('');
    setStudentAttempts([]);
    setLearningProgress([]);
    try {
      const client = requireSupabase();
      const [attemptResult, progressResult] = await Promise.all([
        client.from('test_attempts')
          .select('id,student_id,test_id,attempt_number,status,started_at,submitted_at,score,total_marks,percentage,correct_count,attempted_count')
          .eq('student_id', student.user_id)
          .order('started_at', { ascending: false }).limit(200),
        client.from('student_learning_progress')
          .select('id,material_id,class_level,subject,chapter_title,progress_percent,last_opened_at,completed_at')
          .eq('student_id', student.user_id)
          .order('last_opened_at', { ascending: false }).limit(200),
      ]);
      if(request!==detailRequest.current)return;
      if (attemptResult.error) throw attemptResult.error;
      if (progressResult.error) throw progressResult.error;
      setStudentAttempts((attemptResult.data ?? []) as TestAttempt[]);
      setLearningProgress((progressResult.data ?? []) as LearningProgress[]);
    } catch (cause) {
      if(request===detailRequest.current)setDetailError(cause instanceof Error ? cause.message : 'विद्यार्थी की गतिविधि लोड नहीं हो सकी।');
    } finally {
      if(request===detailRequest.current)setDetailLoading(false);
    }
  };

  // Quick delete is the existing audited, recoverable lifecycle transition.
  // It never deletes Auth identities, test attempts or other academic records.
  const quickDelete=async(student:StudentRecord)=>{
    if(deletingId||student.account_status==='deleted')return;
    const reason=window.prompt('Quick Delete reason for '+student.student_name+' (e.g. Demo account):','');
    if(!reason?.trim())return;
    if(reason.trim().length>240){setError('Deletion reason must be 240 characters or fewer.');return;}
    if(!window.confirm('Move '+student.student_name+' · Class '+student.class_level+' · Roll '+student.roll_no+' to Trash? Login will be blocked. Academic records are retained for recovery.'))return;
    setDeletingId(student.user_id);setError('');setActionMessage('');
    try{
      const client=requireSupabase();
      const {data:auth,error:authError}=await client.auth.getUser();
      if(authError||!auth.user||auth.user.id===student.user_id)throw new Error('A different authorized administrator is required.');
      const {data:admin,error:roleError}=await client.rpc('is_admin');
      if(roleError||admin!==true)throw new Error('Admin permission required.');
      const {data:updated,error:failure}=await client.from('student_profiles').update({account_status:'deleted',deleted_by:auth.user.id,deletion_reason:reason.trim()}).eq('user_id',student.user_id).eq('account_status',student.account_status||'active').eq('updated_at',student.updated_at||'').select('user_id,account_status,purge_after').single();
      if(failure||updated?.account_status!=='deleted')throw new Error('Record changed or deletion failed. Refresh and retry.');
      if(selectedStudent?.user_id===student.user_id)closeStudent();
      setActionMessage('Account moved to Trash. Restore it from Student Governance → Account Lifecycle if needed.');
      await loadStudents(0);await loadInsights();
    }catch(cause){setError(cause instanceof Error?cause.message:'Quick Delete failed. No permanent deletion was requested.');}
    finally{setDeletingId(null);}
  };

  const executeDemoDelete=async()=>{
    if(!deleteReview||!deleteReview.eligible||!canMarkDemo||demoBusy)return;
    const target=deleteReview.student;
    if(!demoIds.has(target.user_id)||target.account_status!=='deleted')return;
    const typed=window.prompt('Permanently delete '+target.student_name+' · Class '+target.class_level+' · Roll '+target.roll_no+' and their eligible demo data? This cannot be undone. Type DELETE DEMO to confirm.','');
    if(typed!=='DELETE DEMO')return;
    setDemoBusy(true);setError('');
    try{
      const {data,error:failure}=await requireSupabase().rpc('ksol_admin_delete_demo_student',{p_student_id:target.user_id,p_confirmation:'DELETE DEMO '+target.user_id});
      if(failure||data?.deleted!==true)throw new Error('Deletion blocked or could not be confirmed. Refresh and review again.');
      setDeleteReview(null);if(selectedStudent?.user_id===target.user_id)closeStudent();
      setActionMessage('Demo account and eligible associated data permanently deleted. Audit receipt: '+data.audit_id);
      await Promise.all([loadStudents(0),loadInsights(),loadDemoMarks()]);
    }catch(cause){setDeleteReview(null);setError(cause instanceof Error?cause.message:'Permanent deletion not confirmed.');}
    finally{setDemoBusy(false);}
  };

  const saveProfile = async () => {
    if (!selectedStudent || !form || saving) return;
    const request=detailRequest.current;
    if (!form.student_name.trim()) {
      setDetailError('नाम आवश्यक है।');
      return;
    }
    if (form.pin_code && !/^\d{6}$/.test(form.pin_code)) {
      setDetailError('PIN Code 6 अंकों का होना चाहिए।');
      return;
    }
    setSaving(true);
    setDetailError('');
    try {
      const client = requireSupabase();
      const updates = {
        student_name: form.student_name.trim(),
        class_level: (!selectedStudent.learner_type||selectedStudent.learner_type==='school')?form.class_level:null,
        roll_no: (!selectedStudent.learner_type||selectedStudent.learner_type==='school')?form.roll_no.trim()||null:null,
        school_name: (!selectedStudent.learner_type||selectedStudent.learner_type==='school')?form.school_name.trim()||null:null,
        target_exam: selectedStudent.learner_type==='competitive'?form.target_exam.trim()||null:null,
        course: selectedStudent.learner_type==='higher'?form.course.trim()||null:null,
        education_board: (!selectedStudent.learner_type||selectedStudent.learner_type==='school')?form.education_board.trim()||null:null,
        institution_name: selectedStudent.learner_type==='higher'?form.institution_name.trim()||null:null,
        learning_interest: selectedStudent.learner_type==='general'?form.learning_interest.trim()||null:null,
        country: form.country.trim() || 'India',
        state: form.state.trim() || null,
        district: form.district.trim() || null,
        area_type: form.area_type || null,
        locality_name: form.locality_name.trim() || null,
        pin_code: form.pin_code.trim() || null,
      };
      const { data, error: updateError } = await client.from('student_profiles')
        .update(updates).eq('user_id', selectedStudent.user_id).eq('updated_at',selectedStudent.updated_at||'').neq('account_status','deleted')
        .select('user_id,student_name,class_level,roll_no,school_name,created_at,updated_at,country,state,district,area_type,locality_name,pin_code,account_status,approval_status,purge_after,learner_type,target_exam,additional_target_exams,course,education_board,institution_name,learning_interest')
        .single();
      if (updateError) throw updateError;
      const updated = data as StudentRecord;
      setStudents(current => current.map(item => item.user_id === updated.user_id ? updated : item));
      if(request===detailRequest.current){setSelectedStudent(updated);setForm(profileToForm(updated));setEditing(false);}
    } catch (cause) {
      if(request===detailRequest.current)setDetailError(cause instanceof Error ? cause.message : 'प्रोफाइल अपडेट नहीं हो सकी।');
    } finally {
      if(request===detailRequest.current)setSaving(false);
    }
  };

  const updateForm = (key: keyof ProfileForm, value: string) => {
    setForm(current => current ? { ...current, [key]: value } : current);
  };

  return (
    <section className="min-w-0 space-y-2 ksol-student-workspace">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200 bg-white px-2 py-1.5">
          <div><h2 className="text-lg font-extrabold text-blue-950">Pro Student Management</h2><p className="text-[10px] font-semibold uppercase tracking-wider text-blue-700">Student Intelligence Workspace</p></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => { void loadStudents(0); void loadInsights(); void loadDemoMarks(); }} disabled={loading} className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2 py-1.5 text-xs font-bold text-blue-900 hover:bg-blue-50 disabled:opacity-50">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh Data
            </button>
            <button type="button" onClick={exportCsv} disabled={!filteredStudents.length} className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1.5 text-xs font-bold text-blue-900 disabled:opacity-50">
              <Download className="h-4 w-4" /> Export loaded CSV
            </button>
            {canMarkDemo&&<button type="button" onClick={()=>void exportContactExcel()} disabled={!filteredStudents.length||contactExportBusy} className="inline-flex items-center gap-1 rounded bg-[#195ca5] px-2 py-1.5 text-xs font-bold text-white disabled:opacity-50"><Download className="h-4 w-4" /> {contactExportBusy?'Preparing Excel…':'Export Excel + Contacts'}</button>}
          </div>
        </div>
        <div className="admin-metrics grid grid-cols-2 divide-x divide-white/20 xl:grid-cols-4">
          {[
            { label: 'कुल विद्यार्थी', value: totalStudents??'—', note: 'Registered profiles', icon: Users },
            { label: 'कुल टेस्ट प्रयास', value: attempts.length, note: 'Latest 1,000 attempts', icon: ClipboardList },
            { label: 'पूर्ण टेस्ट', value: completedAttempts.length, note: 'Submitted attempts', icon: Trophy },
            { label: 'औसत प्रदर्शन', value: averageScore + '%', note: 'Submitted test average', icon: Activity },
          ].map(card => {
            const Icon = card.icon;
            return <div key={card.label} className="min-w-0 px-3 py-1.5">
              <div className="flex items-center justify-between gap-2"><span className="text-[11px] font-semibold text-blue-100">{card.label}</span><Icon className="h-4 w-4 text-cyan-200" /></div>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-white">{loading ? '…' : card.value}</p>
              <p className="mt-1 text-[10px] text-blue-200">{card.note}</p>
            </div>;
          })}
        </div>
      <nav aria-label="Student management workspaces" className="flex flex-wrap border-b border-blue-200 bg-white">{([{id:"directory",label:"Student Directory"},{id:"analytics",label:"Analytics & Ranking"},{id:"class",label:"Class & Location"},{id:"registration",label:"Registration"},{id:"whatsapp",label:"WhatsApp"},{id:"governance",label:"Governance"},{id:"trash",label:"Trash & Recovery"}] as const).map(x=><button key={x.id} type="button" aria-pressed={workspace===x.id} onClick={()=>setWorkspace(x.id)} className={"border-b-2 px-3 py-2 text-xs font-bold "+(workspace===x.id?"border-blue-600 bg-blue-50 text-blue-900":"border-transparent text-slate-600 hover:bg-blue-50")}>{x.label}</button>)}</nav>
      <section hidden={workspace!=="whatsapp"} className="border border-blue-200 bg-white p-2 space-y-2" aria-label="WhatsApp invitation management"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-base font-extrabold">WhatsApp Group Invitation Management</h3><p className="text-xs text-slate-600">Class and exam-specific invitations. Share only with independently verified adults or guardians; no automatic joining.</p></div><button type="button" disabled={inviteBusy} onClick={()=>inviteOpen?setInviteOpen(false):void loadInvites()} className="rounded-lg border px-3 py-2 text-xs font-bold">{inviteOpen?'Close':'Manage invitations'}</button></div>{inviteOpen&&<div className="grid gap-2 sm:grid-cols-2"><label className="text-sm font-semibold">Audience<select disabled={inviteBusy} className="mt-1 w-full rounded-lg border p-2" value={inviteScope} onChange={e=>selectInvite(e.target.value)}>{inviteOptions.map(x=><option key={x.scope} value={x.scope}>{x.label}</option>)}</select></label><label className="text-sm font-semibold">Group invite URL<input disabled={inviteBusy} className="mt-1 w-full rounded-lg border p-2" type="url" placeholder="https://chat.whatsapp.com/…" value={inviteURL} onChange={e=>setInviteURL(e.target.value)}/></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={inviteBusy} checked={inviteEnabled} onChange={e=>setInviteEnabled(e.target.checked)}/>Invitation available</label><button type="button" disabled={inviteBusy||!/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]{16,64}$/.test(inviteURL.trim())} onClick={()=>void saveInvite()} className="rounded-lg bg-teal-800 p-2 text-sm font-bold text-white disabled:opacity-50">Save settings</button><p className="text-xs text-slate-600 sm:col-span-2">Disable a topic to hide availability. Revoking a previously shared link requires resetting it in WhatsApp itself.</p></div>}{inviteMessage&&<p role="status" className="text-xs text-slate-700">{inviteMessage}</p>}</section>
      <section hidden={workspace!=="registration"} className="border border-blue-200 bg-white p-2 space-y-2" aria-label="Registration category visibility"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-base font-extrabold">Registration Category Control</h3><p className="text-xs text-slate-600">Show or hide optional categories for new learners. Existing accounts are unaffected.</p></div><button type="button" disabled={categorySettingsBusy} onClick={()=>void loadCategorySettings().catch(()=>setCategorySettingsMessage('Could not refresh settings.'))} className="rounded-lg border px-3 py-2 text-xs font-bold">Refresh</button></div><div className="divide-y divide-blue-100 border-y border-blue-200">{([{id:'school',label:'School Student'},{id:'competitive',label:'Competitive Exam Aspirant'},{id:'higher',label:'College / University Student'},{id:'general',label:'General Learner'}] as const).map(item=><div key={item.id} className="flex items-center justify-between gap-2 px-2 py-1.5"><div><p className="text-xs font-bold">{item.label}</p><p className="text-xs text-slate-500">{item.id==='school'||item.id==='competitive'?'Core category · Always visible':categorySettings[item.id]===true?'Visible':'Hidden'}</p></div>{item.id==='higher'||item.id==='general'?<button type="button" role="switch" aria-checked={categorySettings[item.id]===true} aria-label={item.label+' registration visibility'} disabled={categorySettingsBusy||typeof categorySettings[item.id]!=='boolean'} onClick={()=>void changeCategory(item.id,!categorySettings[item.id])} className={'rounded-full px-4 py-2 text-xs font-bold '+(categorySettings[item.id]===true?'bg-teal-700 text-white':'bg-slate-200 text-slate-700')}>{typeof categorySettings[item.id]!=='boolean'?'—':categorySettings[item.id]?'ON':'OFF'}</button>:<span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">ON</span>}</div>)}</div>{categorySettingsMessage&&<p role="status" className="text-xs text-slate-700">{categorySettingsMessage}</p>}</section>
      {(workspace==="governance"||workspace==="trash")&&<AdminStudentGovernance key={workspace} initialTrash={workspace==="trash"}/> }
      <div hidden={workspace!=="class"&&workspace!=="analytics"}><div className={"grid min-w-0 gap-1 "+(workspace==="analytics"?"xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]":"")}>
      {workspace==="analytics"&&<AdminProAnalytics />}
      <div className={"grid min-w-0 gap-0 border border-blue-200 bg-white "+(workspace==="class"?"lg:grid-cols-[1.4fr_.8fr]":"")}>
        <div className="min-w-0 border-r border-blue-200 bg-white p-2">
          <div className="flex items-center justify-between gap-3">
            <div><h3 className="text-sm font-extrabold text-slate-900">Class Intelligence</h3><p className="mt-1 text-xs text-slate-500">वर्तमान लोड किए गए परिणामों की कक्षा-वार संख्या</p></div>
            <GraduationCap className="h-5 w-5 text-sky-800" />
          </div>
          <div className="mt-2 divide-y divide-blue-100 border-y border-blue-200">
            {CLASSES.map(level => <button key={level} type="button" onClick={() => {setClassFilter(classFilter === level ? 'all' : level);setWorkspace('directory');}} className={`grid w-full grid-cols-[60px_minmax(0,1fr)_35px] items-center gap-2 px-2 py-1.5 text-left text-xs ${classFilter===level?"bg-blue-100 text-blue-900":"text-slate-700 hover:bg-blue-50"}`}>
              <span className="font-bold">Class {level}</span><span className="h-2 bg-blue-100"><span className="block h-full bg-[#397dc4]" style={{width:(100*(classCounts[level]||0)/Math.max(1,...Object.values(classCounts)))+"%"}}/></span><span className="text-right font-bold">{classCounts[level]||0}</span>
            </button>)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center gap-2"><MapPin className="h-5 w-5 text-sky-800" /><h3 className="text-sm font-extrabold text-slate-900">Student Location Insights</h3></div>
          <p className="mt-1 text-xs text-slate-500">विद्यार्थियों के उपलब्ध पते के अनुसार</p>
          <div className="mt-4 flex items-end justify-between"><div><p className="text-2xl font-extrabold text-slate-900">{districts.filter(d => d !== 'Not provided').length}</p><p className="text-[10px] text-slate-500">Districts encountered in directory results</p></div><div className="rounded-xl bg-sky-50 p-3 text-sky-900"><MapPin className="h-5 w-5" /></div></div>
        </div>
      </div></div></div>

      {actionMessage&&<p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{actionMessage}</p>}
      {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span></div>}

      <div hidden={workspace!=="directory"}><div className={"grid min-w-0 gap-1 "+(selectedStudent?"xl:grid-cols-[minmax(0,1.85fr)_minmax(320px,1fr)]":"")}>
      <div className="min-w-0 border border-blue-200 bg-white p-2">
        <div className="flex flex-col justify-between gap-2 lg:flex-row lg:items-center">
          <div><h3 className="text-sm font-extrabold text-slate-900">Student Directory</h3><p className="mt-1 text-xs text-slate-500">View Details, Edit और Quick Delete सीधे प्रत्येक विद्यार्थी के सामने उपलब्ध हैं। Quick Delete से खाता Trash में जाता है; डेटा स्थायी रूप से नहीं मिटता।</p></div>
          <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-slate-500"><span className="rounded-lg bg-slate-100 px-3 py-2">{filteredStudents.length} shown</span><span className="rounded-lg bg-slate-100 px-3 py-2">{loadedKey===queryKey?students.length:0} loaded / {loadedKey===queryKey?matchingTotal:'…'} matching</span></div>
        </div>
        <div className="mt-2 grid gap-1 bg-blue-50 p-1.5 md:grid-cols-2 2xl:grid-cols-[minmax(140px,1fr)_120px_130px_100px_120px]">
          <label className="relative block"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} maxLength={100} onChange={event => setSearch(event.target.value)} placeholder="नाम, रोल नंबर, स्कूल, जिला या पूर्ण Student ID खोजें" className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-10 pr-3 text-sm outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100" /></label>
          <label><select value={categoryFilter} onChange={e=>{setCategoryFilter(e.target.value);setClassFilter('all');setExamFilter('all');}} className="w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm font-semibold"><option value="all">All learners</option><option value="school">School</option><option value="competitive">Competitive</option><option value="higher">College</option><option value="general">General</option></select></label>
          <label><select aria-label="Filter by target examination" value={examFilter} onChange={e=>{setExamFilter(e.target.value);if(e.target.value!=='all'){setCategoryFilter('competitive');setClassFilter('all');}}} className="w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm font-semibold"><option value="all">All target exams</option>{examOptions.map(x=><option key={x} value={x}>{examTargetLabel(x)}</option>)}</select></label>
          <label className="relative"><select value={classFilter} onChange={event => setClassFilter(event.target.value)} className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-2 py-1.5 pr-9 text-sm font-semibold text-slate-700"><option value="all">सभी कक्षाएँ</option>{CLASSES.map(level => <option key={level} value={level}>Class {level}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /></label>
          <label className="relative"><select value={districtFilter} onChange={event => setDistrictFilter(event.target.value)} className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-2 py-1.5 pr-9 text-sm font-semibold text-slate-700"><option value="all">सभी जिले</option>{districts.map(district => <option key={district} value={district}>{district}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /></label>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs"><label className="font-semibold text-slate-700">Account identity <select aria-label="Filter loaded accounts by verification" value={identityFilter} onChange={e=>setIdentityFilter(e.target.value)} className="ml-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5"><option value="all">All accounts</option><option value="verified">Google Verified</option><option value="unverified">Google Unverified</option><option value="same_name">Same name</option><option value="review">Same name + Unverified</option></select></label><span className="text-slate-500">Identity filter applies to loaded records. Same name is not proof of duplication.</span></div>
        <div className="mt-2 overflow-hidden border border-blue-200">
          {loading ? <div className="p-12 text-center text-sm text-slate-500"><Loader2 className="mx-auto mb-3 h-6 w-6 animate-spin text-sky-700" />विद्यार्थियों का रिकॉर्ड लोड हो रहा है…</div>
            : filteredStudents.length === 0 ? <div className="p-12 text-center"><Users className="mx-auto h-9 w-9 text-slate-300" /><p className="mt-3 text-sm font-bold text-slate-700">कोई विद्यार्थी रिकॉर्ड नहीं मिला</p><p className="mt-1 text-xs text-slate-500">Search या filters बदलकर देखें।</p></div>
            : <div className="max-h-[65vh] overflow-auto"><table className="w-full min-w-[700px] text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[#173e70] text-[10px] uppercase tracking-wide text-white"><tr><th className="px-2 py-1.5 font-bold">Student</th><th className="px-2 py-1.5 font-bold">Category / Class</th><th className="px-2 py-1.5 font-bold">School / Exam / Course</th><th className="px-2 py-1.5 font-bold">Location</th><th className="px-2 py-1.5 font-bold">Registered</th><th className="px-2 py-1.5 text-right font-bold">Action</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{filteredStudents.map(student => <tr key={student.user_id} className={selectedStudent?.user_id===student.user_id?"bg-blue-100":"even:bg-slate-50 hover:bg-blue-50"}>
                <td className="px-2 py-1.5"><div className="flex items-center gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-100 to-indigo-100 text-xs font-extrabold text-sky-900">{student.student_name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span><span className="min-w-0"><span className="block max-w-[210px] truncate font-bold text-slate-800">{student.student_name}</span><span className={'mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold '+(student.google_verified===true?'bg-emerald-50 text-emerald-800':student.google_verified===false?'bg-amber-100 text-amber-950':'bg-slate-100 text-slate-600')}>{student.google_verified===true?'Google Verified':student.google_verified===false?'Google Unverified':'Verification unavailable'}</span>{(student.same_name_count??0)>1&&<span className="ml-1 mt-1 inline-block rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">Same name ({student.same_name_count})</span>}{demoIds.has(student.user_id)&&<span className="mt-1 inline-block rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">DEMO</span>}<span className="block max-w-[120px] truncate font-mono text-[9px] text-slate-400">{student.user_id}</span></span></div></td>
                <td className="px-2 py-1.5"><span className="rounded-lg bg-sky-50 px-2 py-1 font-bold text-sky-900">{learnerLabel(student)}{student.class_level?` · Class ${student.class_level}`:''}</span>{student.roll_no&&<p className="mt-2 text-[10px] text-slate-500">Roll: {student.roll_no}</p>}</td>
                <td className="max-w-[190px] truncate px-2 py-1.5 font-medium text-slate-700" title={(student.learner_type==='competitive'?[student.target_exam,...(student.additional_target_exams||[])].filter(Boolean).join(', '):student.school_name||student.course||student.learning_interest)||''}>{(student.learner_type==='competitive'?[student.target_exam,...(student.additional_target_exams||[])].filter(Boolean).join(', '):student.school_name||student.course||student.learning_interest)||'—'}</td>
                <td className="px-2 py-1.5 text-slate-600">{[student.district, student.state].filter(Boolean).join(', ') || '—'}<p className="mt-1 text-[10px] text-slate-400">{student.locality_name || 'Location not provided'}</p></td>
                <td className="px-2 py-1.5 text-slate-500">{dateLabel(student.created_at)}</td>
                <td className="px-2 py-1.5 text-right"><div className="flex flex-wrap items-center justify-end gap-1.5"><button type="button" onClick={() => void openStudent(student)} className="inline-flex items-center gap-1.5 rounded-lg border border-sky-100 bg-sky-50 px-3 py-2 text-[10px] font-extrabold text-sky-900 transition hover:border-sky-300 hover:bg-sky-100"><Eye className="h-3.5 w-3.5" /> View Details <ArrowUpRight className="h-3 w-3" /></button><button type="button" disabled={student.account_status==='deleted'||!!deletingId} onClick={()=>void openStudent(student,true)} className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 font-bold text-slate-700 disabled:opacity-50"><Pencil className="h-3.5 w-3.5"/>Edit</button><details className="text-left"><summary className="cursor-pointer whitespace-nowrap text-xs font-bold text-blue-900">More ⋯</summary><div className="flex flex-wrap gap-1 py-1">{student.account_status==='deleted'?<span className="rounded-lg bg-slate-100 px-2 py-1 font-bold text-slate-600">In Trash</span>:<button type="button" disabled={!!deletingId} onClick={()=>void quickDelete(student)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-2 font-bold text-rose-700 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5"/>{deletingId===student.user_id?'Moving…':'Quick Delete'}</button>}{canMarkDemo&&<button type="button" disabled={demoBusy} onClick={()=>void toggleDemo(student)} className="rounded-lg border border-amber-200 px-2.5 py-2 text-[10px] font-bold text-amber-800 disabled:opacity-50">{demoIds.has(student.user_id)?'Remove Demo tag':'Mark Demo'}</button>}{canMarkDemo&&demoIds.has(student.user_id)&&<button type="button" disabled={demoBusy} onClick={()=>void reviewDemoDelete(student)} className="rounded-lg border border-rose-200 px-2.5 py-2 text-[10px] font-bold text-rose-700 disabled:opacity-50">Review Permanent Delete</button>}</div></details></div></td>
              </tr>)}</tbody>
            </table></div>}
          {!loading && loadedKey===queryKey && students.length < matchingTotal && <div className="border-t border-slate-100 p-4 text-center"><button type="button" onClick={() => void loadStudents(students.length)} disabled={loadingMore||loading} className="inline-flex items-center gap-2 rounded-xl bg-[#082d65] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-sky-900 disabled:opacity-50">{loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{loadingMore ? 'Loading…' : 'Load More Students'}</button></div>}
        </div>
      </div>

      {selectedStudent && <div className="min-w-0 scroll-mt-14 border border-blue-200 bg-[#edf3fa]" ref={node=>{if(node&&window.innerWidth<1280&&workspace==="directory"&&!node.dataset.opened){node.dataset.opened="true";node.scrollIntoView({block:"start"});}}}>
        <aside aria-label="Student inspector" className="flex min-w-0 flex-col overflow-hidden bg-[#f7f9fc]">
          <div className="relative shrink-0 bg-[#173e70] px-2 py-2 text-white">
            <button type="button" onClick={closeStudent} aria-label="Close student details" className="absolute right-1 top-1 rounded p-1 text-white/80 transition hover:bg-white/15 hover:text-white"><X className="h-5 w-5" /></button>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-cyan-100">Student Profile</p>
            <h3 className="mt-1 pr-8 text-base font-extrabold">{selectedStudent.student_name}</h3>
            <p className="mt-1 text-xs text-blue-100">{learnerLabel(selectedStudent)}{selectedStudent.class_level?` · Class ${selectedStudent.class_level}`:''}{selectedStudent.roll_no?` · Roll ${selectedStudent.roll_no}`:''}</p>
            <div className="mt-1 flex flex-wrap gap-1"><span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-semibold">{selectedStudent.school_name}</span><span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-semibold">Registered {dateLabel(selectedStudent.created_at)}</span></div>
          </div>
          <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-blue-200 bg-white px-1">
            {([{id:'overview',label:'Profile',icon:Users},{id:'enrollments',label:'Enrollments',icon:GraduationCap},{id:'tests',label:'Test History',icon:ClipboardList},{id:'learning',label:'Learning Progress',icon:BookOpen}] as const).map(tab => { const Icon = tab.icon; return <button key={tab.id} type="button" onClick={() => { setDetailTab(tab.id); setEditing(false); }} className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-2 py-1.5 text-xs font-bold transition ${detailTab === tab.id ? 'border-sky-800 text-sky-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}><Icon className="h-4 w-4" />{tab.label}</button>; })}
          </div>
          <div className="max-h-[62vh] overflow-y-auto p-2">
            {detailError && <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"><AlertCircle className="h-4 w-4 shrink-0" />{detailError}</div>}
            {detailLoading ? <div className="grid min-h-[220px] place-items-center text-sm text-slate-500"><span><Loader2 className="mx-auto mb-3 h-7 w-7 animate-spin text-sky-700" />विद्यार्थी गतिविधि लोड हो रही है…</span></div>
              : detailTab === 'enrollments' ? <AdminStudentEnrollments studentId={selectedStudent.user_id}/> : detailTab === 'overview' ? <div className="space-y-4">
                <div className="flex items-center justify-between"><div><h4 className="text-sm font-extrabold text-slate-900">Personal & Academic Details</h4><p className="mt-1 text-xs text-slate-500">मौजूदा Student Profile रिकॉर्ड</p></div><button type="button" onClick={() => { setEditing(value => !value); setDetailError(''); setForm(profileToForm(selectedStudent)); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"><Pencil className="h-3.5 w-3.5" />{editing ? 'Cancel Edit' : 'Edit Profile'}</button></div>
                {editing && form ? <div className="grid gap-3 border border-blue-100 bg-white p-2 sm:grid-cols-2">
                  {([{key:'student_name',label:'Student Name'},{key:'roll_no',label:'Roll Number'},{key:'school_name',label:'School Name'},{key:'target_exam',label:'Target Exam'},{key:'course',label:'Course'},{key:'education_board',label:'Board'},{key:'institution_name',label:'Institution'},{key:'learning_interest',label:'Learning Interest'},{key:'country',label:'Country'},{key:'state',label:'State'},{key:'district',label:'District'},{key:'locality_name',label:'Village / City / Locality'},{key:'pin_code',label:'PIN Code'}] as const).map(field => <label key={field.key} className="block"><span className="mb-1.5 block text-[10px] font-bold text-slate-600">{field.label}</span><input value={form[field.key]} onChange={event => updateForm(field.key, event.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs outline-none focus:border-sky-500" /></label>)}
                  <label className="block"><span className="mb-1.5 block text-[10px] font-bold text-slate-600">Class</span><select value={form.class_level} onChange={event => updateForm('class_level', event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs">{CLASSES.map(level => <option key={level} value={level}>Class {level}</option>)}</select></label>
                  <label className="block"><span className="mb-1.5 block text-[10px] font-bold text-slate-600">Area Type</span><select value={form.area_type} onChange={event => updateForm('area_type', event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"><option value="">Not specified</option><option value="village">Village</option><option value="city">City</option><option value="town">Town</option><option value="other">Other</option></select></label>
                  <div className="flex flex-wrap gap-2 pt-2 sm:col-span-2"><button type="button" onClick={() => void saveProfile()} disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-[#082d65] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Save Profile</button><button type="button" onClick={() => { setEditing(false); setForm(profileToForm(selectedStudent)); }} className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600">Cancel</button></div>
                </div> : <div className="divide-y divide-blue-100 border-y border-blue-200">
                  {[{label:'Student Name',value:selectedStudent.student_name},{label:'Google verification',value:selectedStudent.google_verified===true?'Google Verified':selectedStudent.google_verified===false?'Google Unverified':'Unavailable'},{label:'Same-name accounts',value:selectedStudent.same_name_count!=null?String(selectedStudent.same_name_count):'Unavailable'},{label:'Category',value:learnerLabel(selectedStudent)},{label:'Class',value:selectedStudent.class_level?'Class '+selectedStudent.class_level:'—'},{label:'Essential registration mobile',value:essentialContact?.id===selectedStudent.user_id?essentialContact.label:'Checking…'},{label:'WhatsApp consent / adult contact',value:contactStatus?.id!==selectedStudent.user_id||contactStatus?.state==='loading'?'Checking…':contactStatus.state==='opted_in'?contactStatus.masked+' · '+(contactStatus.kind==='guardian'?'Guardian':'Adult')+' · Not OTP verified':contactStatus.state==='error'?'Unavailable':'Not opted in'},{label:'Primary Exam',value:selectedStudent.target_exam},{label:'Additional Exams',value:(selectedStudent.additional_target_exams||[]).join(', ')},{label:'Course',value:selectedStudent.course},{label:'Board',value:selectedStudent.education_board},{label:'Institution',value:selectedStudent.institution_name},{label:'Learning Interest',value:selectedStudent.learning_interest},{label:'Roll Number',value:selectedStudent.roll_no},{label:'School',value:selectedStudent.school_name},{label:'Country',value:selectedStudent.country},{label:'State',value:selectedStudent.state},{label:'District',value:selectedStudent.district},{label:'Area Type',value:selectedStudent.area_type},{label:'Locality',value:selectedStudent.locality_name},{label:'PIN Code',value:selectedStudent.pin_code},{label:'Registered On',value:dateLabel(selectedStudent.created_at)},{label:'Last Profile Update',value:dateLabel(selectedStudent.updated_at)}].map(item => <div key={item.label} className="grid grid-cols-[minmax(90px,1fr)_minmax(0,1.2fr)] items-start gap-2 bg-white px-2 py-1.5"><p className="text-[10px] font-semibold text-slate-600">{item.label}</p><p className="break-words text-xs font-bold text-slate-800">{item.value || 'Not provided'}</p></div>)}
                </div>}
                <div className="border-b border-blue-100 bg-white p-2"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Student ID</p><p className="mt-2 break-all font-mono text-[10px] text-slate-600">{selectedStudent.user_id}</p></div>
              </div>
              : detailTab === 'tests' ? <div className="space-y-4">
                <div className="grid grid-cols-3 divide-x divide-blue-200 bg-blue-50">{[{label:'Total Attempts',value:studentAttempts.length},{label:'Submitted',value:studentAttempts.filter(a => a.status === 'submitted').length},{label:'Average',value:(studentAttempts.filter(a => a.status === 'submitted').length ? Math.round(studentAttempts.filter(a => a.status === 'submitted').reduce((sum,a) => sum + Number(a.percentage || 0),0) / studentAttempts.filter(a => a.status === 'submitted').length) : 0)+'%'}].map(item => <div key={item.label} className="border-b border-blue-100 bg-white p-2"><p className="text-[10px] text-slate-500">{item.label}</p><p className="mt-1 text-lg font-extrabold text-slate-900">{item.value}</p></div>)}</div>
                {studentAttempts.length ? studentAttempts.map(attempt => { const test = testById.get(attempt.test_id); return <div key={attempt.id} className="border-b border-blue-100 bg-white p-2"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-extrabold text-slate-800">{testTitle(test)}</p><p className="mt-1 text-[10px] text-slate-500">{test?.subject || '—'} · Class {test?.class_level || selectedStudent.class_level} · {test?.chapter || '—'}</p></div><span className={`shrink-0 rounded-full px-2.5 py-1 text-[9px] font-bold ${attempt.status === 'submitted' ? 'bg-emerald-50 text-emerald-700' : attempt.status === 'in_progress' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>{attempt.status === 'submitted' ? 'Submitted' : attempt.status === 'in_progress' ? 'In Progress' : 'Expired'}</span></div><div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[10px] text-slate-500"><span>Attempt #{attempt.attempt_number} · {dateLabel(attempt.started_at)}</span><span className="font-extrabold text-slate-800">{attempt.status === 'submitted' ? `${attempt.score ?? 0} / ${attempt.total_marks ?? 0} · ${attempt.percentage ?? 0}%` : 'Result pending'}</span></div></div>; }) : <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center"><ClipboardList className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-3 text-sm font-bold text-slate-700">अभी कोई टेस्ट प्रयास उपलब्ध नहीं है</p></div>}
              </div>
              : <div className="space-y-3">
                {learningProgress.length ? learningProgress.map(progress => <div key={progress.id} className="border-b border-blue-100 bg-white p-2"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-extrabold text-slate-800">{progress.chapter_title || progress.material_id}</p><p className="mt-1 text-[10px] text-slate-500">{progress.subject} · Class {progress.class_level}</p></div><span className="text-sm font-extrabold text-sky-900">{progress.progress_percent}%</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-sky-700 to-cyan-500" style={{ width: `${Math.max(0, Math.min(100, progress.progress_percent))}%` }} /></div><p className="mt-2 text-[10px] text-slate-400">{progress.completed_at ? 'Completed ' + dateLabel(progress.completed_at) : 'Last opened ' + dateLabel(progress.last_opened_at)}</p></div>) : <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center"><BookOpen className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-3 text-sm font-bold text-slate-700">Learning Progress अभी उपलब्ध नहीं है</p><p className="mt-1 text-xs text-slate-500">जब विद्यार्थी study material पर progress save करेंगे, विवरण यहाँ दिखेगा।</p></div>}
              </div>}
          </div>
          <div className="shrink-0 border-t border-blue-200 bg-white px-2 py-1.5 text-[10px] text-slate-500">Student profile, test attempts और learning progress — Supabase live records</div>
        </aside>
      </div>}
      </div></div>
      {deleteReview&&<div role="dialog" aria-modal="true" aria-label="Review demo deletion" className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/50 p-4"><div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-xl space-y-3"><h3 className="font-extrabold text-slate-900">Permanent Delete — Review</h3><p className="text-sm font-bold">{deleteReview.student.student_name} · Class {deleteReview.student.class_level} · Roll {deleteReview.student.roll_no}</p><p className="text-xs text-slate-600">Account data checked by the server. No data has been deleted.</p><dl className="grid grid-cols-2 gap-2 text-xs">{Object.entries(deleteReview.counts).map(([key,value])=><div key={key} className="rounded-lg bg-slate-50 p-2"><dt>{key.replaceAll('_',' ')}</dt><dd className="font-extrabold">{value}</dd></div>)}</dl><p className="text-xs">Login identity: {deleteReview.auth_identity_exists?'Present':'Absent'}</p>{deleteReview.blockers.length>0?<div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900"><strong>Blocked:</strong> {deleteReview.blockers.map(b=>b.replaceAll('_',' ')).join(', ')}</div>:<p className="text-xs font-bold text-emerald-800">Preflight checks passed.</p>}<p className="text-xs text-slate-500">Permanent deletion removes eligible demo records and login identity. Protected records are blocked. Backups and audit retention are separate.</p>{deleteReview.eligible&&<button type="button" disabled={demoBusy||!canMarkDemo} onClick={()=>void executeDemoDelete()} className="w-full rounded-lg bg-rose-700 py-2 text-sm font-bold text-white disabled:opacity-50">{demoBusy?'Deleting…':'Permanently Delete Demo Account'}</button>}<button type="button" disabled={demoBusy} onClick={()=>setDeleteReview(null)} className="w-full rounded-lg bg-slate-800 py-2 text-sm font-bold text-white disabled:opacity-50">Close</button></div></div>}
    </section>
  );
};
