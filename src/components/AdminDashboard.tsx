
import { AdminNotificationBell } from './AdminNotificationBell';
import React, { useEffect, useState, lazy, Suspense } from 'react';
import { requireSupabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';















import { teacherBetaEnabled } from '../lib/teacherBetaFlags';
import {
  Activity, ArrowLeft, BookOpen, BookMarked, ChevronDown, ChevronRight,
  ClipboardList, FileText, GraduationCap, Headphones, LayoutDashboard, LogOut,
  Menu, Monitor, Search, Settings, Shield, ShieldCheck, Users, X, BarChart3,
  Megaphone, Database, LockKeyhole, PanelLeftClose, PanelLeftOpen, History, Images, RefreshCw
} from 'lucide-react';

const AdminAppReleaseControl=lazy(()=>import('./AdminAppReleaseControl').then(m=>({default:m.AdminAppReleaseControl})));
const AdminWebsitePublishing=lazy(()=>import('./AdminWebsitePublishing').then(m=>({default:m.AdminWebsitePublishing})));
const AdminSystemModules=lazy(()=>import('./AdminSystemModules').then(m=>({default:m.AdminSystemModules})));
const AdminHomepageSliderPanel=lazy(()=>import('./AdminHomepageSliderPanel').then(m=>({default:m.AdminHomepageSliderPanel})));
const AdminVisualStudio=lazy(()=>import('./AdminVisualStudio').then(m=>({default:m.AdminVisualStudio})));
const AdminAcademicManagement=lazy(()=>import('./AdminAcademicManagement').then(m=>({default:m.AdminAcademicManagement})));
const AdminUniversalAcademicCatalogue=lazy(()=>import('./AdminUniversalAcademicCatalogue').then(m=>({default:m.AdminUniversalAcademicCatalogue})));
const AdminStudyPresentations=lazy(()=>import('./AdminStudyPresentations').then(m=>({default:m.AdminStudyPresentations})));
const AdminStudyVideoLinks=lazy(()=>import('./StudyVideoLinks').then(m=>({default:m.AdminStudyVideoLinks})));
const AdminFlashcardManagement=lazy(()=>import('./AdminFlashcardManagement').then(m=>({default:m.AdminFlashcardManagement})));
const AdminTestManagement=lazy(()=>import('./AdminTestManagement').then(m=>({default:m.AdminTestManagement})));
const AdminMockTestSeries=lazy(()=>import('./AdminMockTestSeries').then(m=>({default:m.AdminMockTestSeries})));
const AdminTestResults=lazy(()=>import('./AdminTestResults').then(m=>({default:m.AdminTestResults})));
const AdminCommunicationManagement=lazy(()=>import('./AdminCommunicationManagement').then(m=>({default:m.AdminCommunicationManagement})));
const AdminNotificationManagement=lazy(()=>import('./AdminNotificationManagement').then(m=>({default:m.AdminNotificationManagement})));
const AdminStudentManagement=lazy(()=>import('./AdminStudentManagement').then(m=>({default:m.AdminStudentManagement})));
const AdminTeacherDirectoryV2=lazy(()=>import('./AdminTeacherDirectoryV2').then(m=>({default:m.AdminTeacherDirectoryV2})));
const AdminCloudWorkflowStatus=lazy(()=>import('./AdminCloudWorkflowStatus').then(m=>({default:m.AdminCloudWorkflowStatus})));
const AdminCurrentAffairsAutomation=lazy(()=>import('./AdminCurrentAffairsAutomation').then(m=>({default:m.AdminCurrentAffairsAutomation})));
const AdminAdvertisementManager=lazy(()=>import('./AdvertisementSystem').then(m=>({default:m.AdminAdvertisementManager})));

type ModuleId =
  | 'overview' | 'website' | 'homepageSlider' | 'visualStudio' | 'academic' | 'materials' | 'tests' | 'students'
  | 'reports' | 'staff' | 'communication' | 'helpdesk' | 'settings'
  | 'backup' | 'security' | 'health' | 'appRelease' | 'advertisements';

const modules: { id: ModuleId; label: string; labelHi: string; group: string; icon: React.ElementType; description: string }[] = [
  { id: 'overview', label: 'Dashboard Overview', labelHi: 'डैशबोर्ड सारांश', group: 'MAIN', icon: LayoutDashboard, description: 'Platform overview, key indicators and quick actions.' },
  { id: 'website', label: 'Website Publishing & History', labelHi: 'वेबसाइट प्रकाशन एवं इतिहास', group: 'CONTENT & ACADEMICS', icon: History, description: 'View website draft and published versions. Website history and publishing status. Use Homepage Slider for photos and Visual Website Studio for page design.' },
  { id: 'homepageSlider', label: 'Homepage Slider', labelHi: 'होमपेज फोटो एवं पोस्टर', group: 'CONTENT & ACADEMICS', icon: Images, description: 'Upload, reorder and publish homepage photos and posters.' },
  { id: 'visualStudio', label: 'Main Visual Website Editor', labelHi: 'मुख्य विजुअल वेबसाइट एडिटर', group: 'CONTENT & ACADEMICS', icon: Monitor, description: 'The one interactive website editor with floating components, media library, inspector and safe cloud drafts.' },
  { id: 'academic', label: 'Academic Management', labelHi: 'शैक्षणिक प्रबंधन', group: 'CONTENT & ACADEMICS', icon: GraduationCap, description: 'Manage classes, courses, subjects and chapters.' },
  { id: 'materials', label: 'Study Materials', labelHi: 'अध्ययन सामग्री', group: 'CONTENT & ACADEMICS', icon: BookOpen, description: 'Manage PPT, PDF, video and notes with separate access, publish, view and download permissions.' },
  { id: 'tests', label: 'Online Test Management', labelHi: 'ऑनलाइन टेस्ट प्रबंधन', group: 'ASSESSMENT', icon: ClipboardList, description: 'Question bank, test creation, scheduling, evaluation, retests and result approval.' },
  { id: 'students', label: 'Pro Student Management', labelHi: 'प्रो विद्यार्थी प्रबंधन', group: 'PEOPLE & REPORTS', icon: Users, description: 'Unified student intelligence: profiles, class insights, test performance, learning progress and admin actions.' },
  { id: 'reports', label: 'Results & Reports', labelHi: 'परिणाम एवं रिपोर्ट', group: 'PEOPLE & REPORTS', icon: BarChart3, description: 'Student, test, result, material, progress and activity reports with export options.' },
  { id: 'staff', label: 'Staff & Permissions', labelHi: 'स्टाफ एवं अनुमतियाँ', group: 'PEOPLE & REPORTS', icon: ShieldCheck, description: 'Super Admin, Academic Admin, Content Manager, Teacher and Viewer roles.' },
  { id: 'communication', label: 'Communication', labelHi: 'सूचनाएँ एवं संवाद', group: 'OPERATIONS', icon: Megaphone, description: 'Announcements, class-targeted notices and in-site notifications.' },
  { id: 'advertisements', label: 'Advertisement Manager', labelHi: 'विज्ञापन प्रबंधन', group: 'OPERATIONS', icon: Megaphone, description: 'Manage floating promotions, Reels, posters, schedules and audience targeting.' },
  { id: 'helpdesk', label: 'Help Desk', labelHi: 'सहायता केंद्र', group: 'OPERATIONS', icon: Headphones, description: 'Student support tickets, replies, priority and resolution status.' },
  { id: 'appRelease', label: 'App Release Control', labelHi: 'ऐप रिलीज नियंत्रण', group: 'SYSTEM & SECURITY', icon: Monitor, description: 'Android and iOS build status, release hold, readiness checklist and owner-authorized publication.' },
  { id: 'settings', label: 'System Settings', labelHi: 'सिस्टम सेटिंग्स', group: 'SYSTEM & SECURITY', icon: Settings, description: 'Website status, maintenance mode, contact and SEO settings.' },
  { id: 'backup', label: 'Backup & Restore', labelHi: 'बैकअप एवं रीस्टोर', group: 'SYSTEM & SECURITY', icon: Database, description: 'Backup history, recovery status and Super Admin controlled restore.' },
  { id: 'security', label: 'Security & Activity Logs', labelHi: 'सुरक्षा एवं गतिविधि लॉग', group: 'SYSTEM & SECURITY', icon: LockKeyhole, description: 'Login history, sessions, staff activity and access protection.' },
  { id: 'health', label: 'Website Health', labelHi: 'वेबसाइट स्वास्थ्य', group: 'SYSTEM & SECURITY', icon: Activity, description: 'Website, database, authentication, backup, errors and performance status.' },
];

const departments = [
  { id:'academic',label:'Academic Operations',icon:GraduationCap,ids:['academic','materials','tests','reports'] },
  { id:'website',label:'Website & Content',icon:Monitor,ids:['website','homepageSlider','visualStudio'] },
  { id:'people',label:'People & Support',icon:Users,ids:['students','staff','communication','helpdesk'] },
  { id:'promotions',label:'Promotions',icon:Megaphone,ids:['advertisements'] },
  { id:'system',label:'System Operations',icon:Settings,ids:['appRelease','settings','backup','security','health'] },
] as const;
const operationLabels: Record<Exclude<ModuleId,'overview'>,string[]> = {
 academic:['Classes & courses','Subjects & chapters','Flashcards'],
 materials:['PPT, PDF & notes','View & download permissions'],
 tests:['Create / edit test','PDF / Word import','Bulk JSON import','Question Bank','Saved tests','Mock test series'],
 reports:['Results management','Card Design Studio'],
 students:['Student Directory','Analytics & ranking','Registration controls','Governance & recovery'],
 staff:['Teacher Management','Roles & permissions'],
 communication:['Announcements','In-site notifications'],
 advertisements:['Floating Ads & Promotions','Schedule and audience controls'],
 helpdesk:['Support requests','Resolution status'],
 website:['Publishing & version history','Current affairs automation'],
 homepageSlider:['Photo & poster upload','Slide management'],
 visualStudio:['Visual editing','Media library','Cloud drafts'],
 appRelease:['Android & iOS release','Release readiness'],
 settings:['Website settings','Contact & SEO'],
 backup:['Backup history','Cloud recovery'],
 security:['Activity logs','Access protection'],
 health:['Database & authentication','Website performance'],
};
function AdminAcademicWorkspace(){
 const [panel,setPanel]=useState<'structure'|'universal'|'flashcards'>(()=>{const sub=new URLSearchParams(window.location.search).get('sub');return sub==='flashcards'?'flashcards':sub==='universal'?'universal':'structure';});
 return <div className="space-y-2"><nav aria-label="Academic workspaces" className="flex flex-wrap border-b border-blue-200 bg-white">{([['structure','Academic Structure'],['universal','Universal Catalogue'],['flashcards','Flashcard Manager']] as const).map(([id,label])=><button key={id} type="button" aria-pressed={panel===id} onClick={()=>setPanel(id)} className={'border-b-2 px-3 py-2 text-xs font-bold '+(panel===id?'border-blue-600 bg-blue-50 text-blue-900':'border-transparent text-slate-600')}>{label}</button>)}</nav><div hidden={panel!=='structure'}><AdminAcademicManagement/></div><div hidden={panel!=='universal'}><AdminUniversalAcademicCatalogue/></div><div hidden={panel!=='flashcards'}><AdminFlashcardManagement/></div></div>;
}
type Props = { onBackToWebsite: () => void; demoMode?: boolean };

export const AdminDashboard: React.FC<Props> = ({ onBackToWebsite, demoMode = false }) => {
  const { user, isAdmin, adminLoading, adminVerificationError, loading, signOut, signInWithGoogle } = useAuth();
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [accessDelayed, setAccessDelayed] = useState(false);
  const accessPending = !demoMode && (loading || adminLoading);
  useEffect(() => {
    setAccessDelayed(false);
    if (!accessPending) return;
    const timeout = window.setTimeout(() => setAccessDelayed(true), 10000);
    return () => window.clearTimeout(timeout);
  }, [accessPending]);
  const handleAdminLogin = async () => {
    setLoginBusy(true);
    setLoginError('');
    try {
      await signInWithGoogle();
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Google Admin Login विफल रहा।');
      setLoginBusy(false);
    }
  };
  const readModule = (): ModuleId => {
    if (typeof window === 'undefined') return 'overview';
    const requested = new URLSearchParams(window.location.search).get('module');
    if(requested==='htetPoster')return 'tests';
    const match = modules.find(item => item.id === requested);
    if (match) return match.id;
    return /\/admin\/visual-studio\/?$/.test(window.location.pathname) ? 'visualStudio' : 'overview';
  };
  const [active, setActiveState] = useState<ModuleId>(readModule);
  const readTestPanel=()=>{const params=new URLSearchParams(window.location.search);return params.get('module')==='htetPoster'||(params.get('module')==='tests'&&params.get('panel')==='htetPoster')?'htetPoster' as const:params.get('module')==='tests'&&params.get('panel')==='mockSeries'?'mockSeries' as const:'tests' as const;};
  const [testPanel,setTestPanel]=useState<'tests'|'htetPoster'|'mockSeries'>(readTestPanel);
  const [websitePanel,setWebsitePanel]=useState<'publishing'|'history'|'affairs'|'deployment'>(()=>{const p=new URLSearchParams(window.location.search).get('panel');return p==='history'||p==='affairs'||p==='deployment'?p:'publishing';});
  const [communicationPanel,setCommunicationPanel]=useState<'content'|'notifications'>(()=>new URLSearchParams(window.location.search).get('panel')==='notifications'?'notifications':'content');
  const [materialsPanel,setMaterialsPanel]=useState<'materials'|'videos'>('materials');
  const openTestPanel=(panel:'tests'|'htetPoster'|'mockSeries')=>{const url=new URL(window.location.href);url.searchParams.set('module','tests');if(panel!=='tests')url.searchParams.set('panel',panel);else url.searchParams.delete('panel');if(url.href!==window.location.href)window.history.pushState(null,'',url);setTestPanel(panel);};
  const setActive = (id: ModuleId) => {
    window.scrollTo({top:0,behavior:'auto'});
    const url = new URL(window.location.href);
    url.searchParams.set('module', id);
    url.searchParams.delete('panel');
    url.searchParams.delete('sub');
    url.searchParams.delete('affairsTab');
    url.searchParams.delete('affairsTool');url.searchParams.delete('affairsSub');
    setTestPanel('tests');
    setWebsitePanel('publishing');
    setCommunicationPanel('content');
    if (url.href !== window.location.href) window.history.pushState(null, '', url);
    setActiveState(id);
  };
  const openOperation=(id:ModuleId,op:string)=>{
    setActive(id);
    const url=new URL(window.location.href);
    const subs:Partial<Record<ModuleId,Record<string,string>>>={
      tests:{'Create / edit test':'editor','PDF / Word import':'document','Bulk JSON import':'json','Question Bank':'bank','Saved tests':'saved'},
      materials:{'PPT, PDF & notes':'library','View & download permissions':'permissions'},
      reports:{'Results management':'results','Card Design Studio':'design'},
      students:{'Student Directory':'directory','Analytics & ranking':'analytics','Registration controls':'registration','Governance & recovery':'governance'},
      academic:{'Classes & courses':'classes','Subjects & chapters':'subjects','Flashcards':'flashcards'},
      appRelease:{'Android & iOS release':'builds','Release readiness':'readiness'}
    };
    const sub=subs[id]?.[op];if(sub)url.searchParams.set('sub',sub);
    if(id==='website'){const panel=op==='Current affairs automation'?'affairs':'history';setWebsitePanel(panel);url.searchParams.set('panel',panel);}
    if(id==='communication'){const panel=op==='In-site notifications'?'notifications':'content';setCommunicationPanel(panel);url.searchParams.set('panel',panel);}
    if(id==='tests'&&op==='Mock test series'){setTestPanel('mockSeries');url.searchParams.set('panel','mockSeries');}
    window.history.replaceState(null,'',url);
  };
  useEffect(() => {
    const sync = () => {setActiveState(readModule());setTestPanel(readTestPanel());const p=new URLSearchParams(window.location.search).get('panel');setWebsitePanel(p==='history'||p==='affairs'||p==='deployment'?p:'publishing');setCommunicationPanel(p==='notifications'?'notifications':'content');};
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(true);
  const [query, setQuery] = useState('');
  const [department,setDepartment]=useState('all');
  const [inspectorId,setInspectorId]=useState<ModuleId>('tests');
  const [overviewCounts, setOverviewCounts] = useState<{ students: number | null; publishedTests: number | null; materials:number|null; tickets:number|null }>({ students: null, publishedTests: null, materials:null, tickets:null });
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [statusRefresh,setStatusRefresh]=useState(0);
  const [statusChecked,setStatusChecked]=useState<{owner:string;at:string;ms:number;role:string}|null>(null);
  useEffect(()=>{if(demoMode||!user||!isAdmin||active!=="overview")return;const refresh=()=>{if(document.visibilityState==="visible")setStatusRefresh(n=>n+1);};const timer=window.setInterval(refresh,60000);document.addEventListener("visibilitychange",refresh);return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};},[demoMode,user?.id,isAdmin,active]);

  useEffect(() => {
    if (demoMode || !user || !isAdmin || active!=='overview') return;
    let requestActive = true;
    const controller = new AbortController();
    setOverviewLoading(true);
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    // Let the authenticated dashboard shell paint before optional metrics.
    const start = window.setTimeout(() => void (async () => {
      const client = requireSupabase();
      const started=performance.now();
      const [studentsResult, testsResult, roleResult, materialsResult,ticketsResult] = await Promise.all([
        client.from('student_profiles').select('user_id', { count: 'exact', head: true }).abortSignal(controller.signal),
        client.from('tests').select('id', { count: 'exact', head: true }).eq('is_published', true).abortSignal(controller.signal),
        client.from('user_roles').select('role').eq('user_id',user.id).in('role',['admin','super_admin']).abortSignal(controller.signal),
        client.from('ksol_presentations').select('id',{count:'exact',head:true}).eq('published',true).eq('status','ready').abortSignal(controller.signal),
        client.from('support_tickets').select('id',{count:'exact',head:true}).in('status',['open','in_progress']).abortSignal(controller.signal),
      ]);
      if (!requestActive) return;
      const roles=roleResult.error?[]:(roleResult.data??[]).map(row=>row.role);
      setStatusChecked({owner:user.id,at:new Date().toLocaleTimeString("en-IN"),ms:Math.round(performance.now()-started),role:roles.includes("super_admin")?"Super Admin":roles.includes("admin")?"Admin":"Role check unavailable"});
      setOverviewCounts({
        students: studentsResult.error ? null : (studentsResult.count ?? 0),
        publishedTests: testsResult.error ? null : (testsResult.count ?? 0),
        materials:materialsResult.error?null:materialsResult.count,
        tickets:ticketsResult.error?null:ticketsResult.count,
      });
      if (studentsResult.error) console.error('Unable to load student count:', studentsResult.error.message);
      if (testsResult.error) console.error('Unable to load published test count:', testsResult.error.message);
      setOverviewLoading(false);
    })().catch((error) => {
      if (!requestActive) return;
      console.error('Unable to load admin overview:', error);
      setOverviewCounts({ students: null, publishedTests: null, materials:null, tickets:null });
      setStatusChecked({owner:user.id,at:new Date().toLocaleTimeString("en-IN"),ms:0,role:"Role check unavailable"});
      setOverviewLoading(false);
    }).finally(() => window.clearTimeout(timeout)), 350);
    return () => {
      requestActive = false;
      window.clearTimeout(start);
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [demoMode, user?.id, isAdmin, active,statusRefresh]);
  const selected = modules.find((item) => item.id === active) ?? modules[0];
  const directory = departments.flatMap(d=>d.ids.map(id=>({ ...modules.find(m=>m.id===id)!, department:d.id, departmentLabel:d.label })));
  const filtered = directory.filter(m=>(department==='all'||m.department===department)&&[m.label,m.labelHi,m.description,m.departmentLabel].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const inspected=filtered.find(m=>m.id===inspectorId)??filtered[0];
  const databaseReady=overviewCounts.students!==null&&overviewCounts.publishedTests!==null;
  const connectionLabel=demoMode?'Design demo · No live data':overviewLoading?'Checking database…':databaseReady?'Live database connected':'Database read not confirmed';
  const currentStatus=statusChecked?.owner===user?.id?statusChecked:null;
  const accessLabel=demoMode?'Design demo':overviewLoading&&active==='overview'?'Checking role…':currentStatus?.role??'Verified Admin';

  if (accessPending) {
    return <div className="ksol-admin-access-gate min-h-screen grid place-items-center bg-[#edf3fa] p-6"><div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">{accessDelayed ? <><Shield className="mx-auto h-9 w-9 text-[#195ca5]" /><h1 className="mt-3 font-bold text-slate-900">Admin verification is taking longer</h1><p role="status" className="mt-2 text-sm text-slate-600">सुरक्षित कनेक्शन की पुष्टि नहीं हुई है। फिर से प्रयास करें।</p><button onClick={() => window.location.reload()} className="mt-4 w-full rounded-xl bg-[#174a90] px-4 py-2.5 text-sm font-bold text-white">Retry / पुनः प्रयास</button><button onClick={onBackToWebsite} className="mt-3 text-sm font-semibold text-slate-600">Back to Website</button></> : <div role="status" aria-label="Verifying admin access" className="space-y-3 motion-safe:animate-pulse"><div className="mx-auto h-11 w-11 rounded-xl bg-purple-100" /><div className="mx-auto h-3 w-2/3 rounded bg-slate-100" /><div className="mx-auto h-3 w-1/2 rounded bg-slate-100" /></div>}</div></div>;
  }

  if (!demoMode && !user) {
    return <div className="ksol-admin-access-gate min-h-screen grid place-items-center bg-slate-100 p-5"><div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm"><div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-sky-50 text-sky-900"><ShieldCheck className="h-7 w-7" /></div><h1 className="mt-5 text-2xl font-extrabold text-slate-900">Admin Login</h1><p className="mt-2 text-sm leading-6 text-slate-600">इस सुरक्षित क्षेत्र में प्रवेश के लिए अधिकृत Admin Google account से लॉगिन करें।</p><button onClick={() => void handleAdminLogin()} disabled={loginBusy} className="mt-6 w-full rounded-xl bg-sky-900 px-5 py-3 text-sm font-bold text-white hover:bg-sky-800 disabled:cursor-wait disabled:opacity-60">{loginBusy ? 'Google से जोड़ा जा रहा है…' : 'Continue with Google · Admin Login'}</button>{loginError && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{loginError}</p>}<p className="mt-3 text-xs leading-5 text-slate-500">केवल database में अधिकृत Admin Role वाले Google account को Dashboard access मिलेगा। Student registration यहाँ उपलब्ध नहीं है।</p><button onClick={onBackToWebsite} className="mt-3 text-sm font-semibold text-slate-600 hover:text-sky-900">← वापस वेबसाइट पर जाएँ</button></div></div>;
  }

  if (!demoMode && adminVerificationError) {
    return <div className="ksol-admin-access-gate min-h-screen grid place-items-center bg-[#edf3fa] p-6"><div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm"><Shield className="mx-auto h-9 w-9 text-[#195ca5]" /><h1 className="mt-3 font-bold text-slate-900">Admin verification unavailable</h1><p role="alert" className="mt-2 text-sm text-slate-600">नेटवर्क या डेटाबेस से Admin Role की पुष्टि नहीं हो सकी। आपकी अनुमति में कोई बदलाव नहीं हुआ है।</p><button onClick={()=>window.location.reload()} className="mt-4 w-full rounded-xl bg-[#174a90] px-4 py-2.5 text-sm font-bold text-white">Retry / पुनः प्रयास</button><button onClick={onBackToWebsite} className="mt-3 text-sm font-semibold text-slate-600">Back to Website</button></div></div>;
  }

  if (!demoMode && !isAdmin) {
    return <div className="ksol-admin-access-gate min-h-screen grid place-items-center bg-slate-100 p-5"><div className="w-full max-w-md rounded-3xl border border-rose-100 bg-white p-8 text-center shadow-sm"><Shield className="mx-auto h-10 w-10 text-rose-600" /><h1 className="mt-4 text-xl font-extrabold text-slate-900">Admin Access नहीं मिला</h1><p className="mt-2 text-sm leading-6 text-slate-600">इस खाते को Database में Admin Role नहीं मिला है। सुरक्षा के लिए Dashboard उपलब्ध नहीं कराया गया है।</p><button onClick={onBackToWebsite} className="mt-6 rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white">वेबसाइट पर वापस जाएँ</button></div></div>;
  }

  return (
    <div className="ksol-admin-command min-h-screen bg-[#edf3fa] text-slate-800" style={{"--admin-rail-width":collapsed?"54px":"220px"} as React.CSSProperties}>
      <style>{`
.ksol-admin-command{--admin-navy:#123967;--admin-blue:#195ca5;--admin-line:#cbdced}
.ksol-admin-command .admin-workspace{min-width:0;padding-top:48px}
.ksol-admin-command .admin-topbar{position:fixed!important;top:0!important;right:0;left:0;z-index:25;transform:none!important;margin:0!important}
@media(min-width:1024px){.ksol-admin-command .admin-topbar{left:var(--admin-rail-width,54px)}}
.ksol-admin-command .admin-overview-list{scrollbar-width:thin}
.ksol-admin-command .admin-module:is([data-module="academic"],[data-module="materials"],[data-module="homepageSlider"],[data-module="staff"],[data-module="appRelease"]) :where(section,article,aside,header,div,fieldset)[class*="rounded-xl"][class*="border"],.ksol-admin-command .admin-module:is([data-module="academic"],[data-module="materials"],[data-module="homepageSlider"],[data-module="staff"],[data-module="appRelease"]) :where(section,article,aside,header,div,fieldset)[class*="rounded-2xl"][class*="border"]{border-radius:2px;box-shadow:none;border-color:#c4d6eb}
.ksol-admin-command .admin-module:is([data-module="academic"],[data-module="materials"],[data-module="homepageSlider"],[data-module="staff"],[data-module="appRelease"]) :where(section,article,header,aside)[class*="p-4"],.ksol-admin-command .admin-module:is([data-module="academic"],[data-module="materials"],[data-module="homepageSlider"],[data-module="staff"],[data-module="appRelease"]) :where(section,article,header,aside)[class*="p-5"]{padding:8px}
.ksol-admin-command .admin-module:is([data-module="academic"],[data-module="materials"],[data-module="homepageSlider"],[data-module="staff"],[data-module="appRelease"]) :where(h2){font-size:16px;line-height:1.4}
.ksol-admin-command .admin-module:is([data-module="academic"],[data-module="materials"],[data-module="homepageSlider"],[data-module="staff"],[data-module="appRelease"]) :where(section,article,div)[class*="space-y-5"] > * + *{margin-top:8px}
.ksol-admin-command .admin-module:is([data-module="website"],[data-module="health"],[data-module="backup"],[data-module="settings"],[data-module="security"],[data-module="helpdesk"]) :where(section,article,aside,header,div)[class*="rounded-2xl"][class*="border"]{border-radius:0;box-shadow:none}
.ksol-admin-command .admin-module:is([data-module="website"],[data-module="health"],[data-module="backup"],[data-module="settings"],[data-module="security"],[data-module="helpdesk"]) :where(section,article,aside,header,div)[class*="rounded-xl"][class*="border"]{border-radius:2px;box-shadow:none}
.ksol-admin-command .admin-module:is([data-module="website"],[data-module="health"],[data-module="backup"],[data-module="settings"],[data-module="security"],[data-module="helpdesk"]) :where(section,article)[class*="space-y-4"] > * + *{margin-top:8px}
.ksol-admin-command [hidden]{display:none!important}
.ksol-admin-command .admin-module:not([data-module="visualStudio"]) > :where(section,div) > :where(section,div)[class*="rounded-2xl"][class*="border"]{border-radius:4px;box-shadow:none}
.ksol-admin-command .admin-module:not([data-module="visualStudio"]) :where(table){font-size:12px}
.ksol-admin-command .admin-module:not([data-module="visualStudio"]) :where(thead){background:#e0ebf8;color:#173e70}
.ksol-admin-command .admin-module:not([data-module="visualStudio"]) :where(th,td){padding-block:6px}
.ksol-admin-command .admin-module:not([data-module="visualStudio"]) > :where(section,div)[class*="space-y-5"] > * + *{margin-top:10px}
.ksol-admin-command .admin-module:not([data-module="visualStudio"]) > :where(section,div)[class*="space-y-4"] > * + *{margin-top:10px}
.ksol-admin-command .admin-module:not([data-module="visualStudio"]) :where(input:not([type="checkbox"]):not([type="radio"]):not([type="range"]),select,textarea):focus-visible{outline:2px solid #478bd6;outline-offset:1px}
.ksol-admin-command .admin-module button:focus-visible,.ksol-admin-command aside button:focus-visible{outline:2px solid #58a5ff;outline-offset:2px}
.ksol-admin-command .admin-metrics{background:linear-gradient(115deg,#102b51,#1d5593 58%,#153967);box-shadow:inset 0 1px 0 #6b9bd2,0 3px 8px #133c7022;color:white}
.ksol-admin-command .admin-metrics > div{border-color:#ffffff30}
@media(prefers-reduced-motion:reduce){.ksol-admin-command aside,.ksol-admin-command .admin-workspace{transition:none!important}}

/* Global KSOL Metallic Navy 3D theme — scoped to the authenticated admin shell. */
.ksol-admin-command{
  --admin-navy:#102d54;
  --admin-blue:#195ca5;
  --admin-line:#b9cce2;
  --admin-highlight:#70a7da;
  --admin-surface:#edf3fa;
  --admin-ink:#183553;
  background:linear-gradient(135deg,#f2f6fc 0%,#e7eff8 55%,#edf3fa 100%)!important;
  color:var(--admin-ink)!important;
}
.ksol-admin-command .admin-workspace{
  background:linear-gradient(135deg,#edf3fa 0%,#e8f0f9 52%,#f4f7fc 100%)!important;
  color:var(--admin-ink);
}
.ksol-admin-command > aside{
  background:linear-gradient(155deg,#0b2342 0%,#102d54 46%,#1b548d 100%)!important;
  border-color:#294e78!important;
  box-shadow:4px 0 18px rgba(8,31,58,.2),inset -1px 0 0 rgba(255,255,255,.12);
}
.ksol-admin-command > aside > div:first-child{
  background:linear-gradient(180deg,#173f6c,#102d54);
  border-bottom-color:#416a96!important;
}
.ksol-admin-command > aside nav button[aria-current="page"]{
  background:linear-gradient(180deg,#70a7da 0%,#3478b9 45%,#195ca5 52%,#173f70 100%)!important;
  border:1px solid #91bce3!important;
  box-shadow:0 2px 0 #0a2748,0 4px 9px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.45)!important;
}
.ksol-admin-command .admin-topbar{
  background:linear-gradient(180deg,#ffffff 0%,#f3f7fc 58%,#e8f0f9 100%)!important;
  border-color:#b4c9e0!important;
  box-shadow:0 3px 14px rgba(16,45,84,.12),inset 0 1px 0 #fff;
}
.ksol-admin-command .admin-topbar h1{color:#102d54!important;}
.ksol-admin-command .admin-topbar [class*="text-[#195ca5]"]{color:#195ca5!important;}
.ksol-admin-command .admin-module{color:#183553;}
.ksol-admin-command .admin-module :where(section,article,aside,header,fieldset,div)[class*="rounded-xl"][class*="border"]:not([class*="border-rose"]):not([class*="border-red"]):not([class*="border-amber"]):not([class*="border-emerald"]):not([class*="border-green"]):not([class*="border-orange"]),
.ksol-admin-command .admin-module :where(section,article,aside,header,fieldset,div)[class*="rounded-2xl"][class*="border"]:not([class*="border-rose"]):not([class*="border-red"]):not([class*="border-amber"]):not([class*="border-emerald"]):not([class*="border-green"]):not([class*="border-orange"]){
  border-color:#b9cce2!important;
  border-radius:10px!important;
  box-shadow:0 5px 14px rgba(16,45,84,.10),inset 0 1px 0 rgba(255,255,255,.92)!important;
}
.ksol-admin-command .admin-module :where(section,article,aside,header,div)[class*="bg-white"]{
  background:linear-gradient(180deg,#ffffff 0%,#f8fbff 100%)!important;
}
.ksol-admin-command .admin-module :where(nav,header)[class*="border-b"],
.ksol-admin-command .admin-module :where(nav,header)[class*="border-y"]{
  border-color:#bfd0e4!important;
}
.ksol-admin-command .admin-module table{border-color:#c4d5e8;}
.ksol-admin-command .admin-module table thead,
.ksol-admin-command .admin-module table thead tr{
  background:linear-gradient(180deg,#35699e 0%,#173f70 100%)!important;
  color:#fff!important;
}
.ksol-admin-command .admin-module table thead th{
  background:transparent!important;
  color:#fff!important;
  border-color:#6f94bb!important;
}
.ksol-admin-command .admin-module table :where(th,td){border-color:#d1deec;}
.ksol-admin-command .admin-module table tbody tr:nth-child(even):not([class*="bg-rose"]):not([class*="bg-red"]):not([class*="bg-amber"]):not([class*="bg-emerald"]){background-color:#f1f6fc;}
.ksol-admin-command .admin-module table tbody tr:hover:not([class*="bg-rose"]):not([class*="bg-red"]):not([class*="bg-amber"]):not([class*="bg-emerald"]){background-color:#e4effb!important;}
.ksol-admin-command .admin-module button[class*="bg-blue-600"],
.ksol-admin-command .admin-module button[class*="bg-blue-700"],
.ksol-admin-command .admin-module button[class*="bg-blue-800"],
.ksol-admin-command .admin-module button[class*="bg-blue-900"],
.ksol-admin-command .admin-module button[class*="bg-sky-700"],
.ksol-admin-command .admin-module button[class*="bg-sky-800"],
.ksol-admin-command .admin-module button[class*="bg-sky-900"],
.ksol-admin-command .admin-module button[class*="bg-[#195ca5]"],
.ksol-admin-command .admin-module button[class*="bg-[#174a90]"],
.ksol-admin-command .admin-module button[class*="bg-[#102d54]"],
.ksol-admin-command .admin-module button[class*="bg-[#173e70]"],
.ksol-admin-command .admin-module button[aria-pressed="true"]:not([class*="bg-rose-"]):not([class*="bg-red-"]):not([class*="bg-amber-"]):not([class*="bg-emerald-"]):not([class*="bg-green-"]){
  background:linear-gradient(180deg,#70a7da 0%,#3478b9 45%,#195ca5 52%,#2866a6 100%)!important;
  border:1px solid #4f83b7!important;
  border-radius:8px!important;
  color:#fff!important;
  box-shadow:0 3px 0 #103b70,0 5px 9px rgba(16,45,84,.18),inset 0 1px 1px rgba(255,255,255,.48)!important;
}
.ksol-admin-command .admin-module button:not(:disabled){transition:background-color .16s ease,border-color .16s ease,box-shadow .16s ease,transform .16s ease;}
.ksol-admin-command .admin-module button[class*="bg-blue-600"]:hover,
.ksol-admin-command .admin-module button[class*="bg-blue-700"]:hover,
.ksol-admin-command .admin-module button[class*="bg-sky-900"]:hover,
.ksol-admin-command .admin-module button[aria-pressed="true"]:hover{
  filter:brightness(1.04);
  transform:translateY(-1px);
}
.ksol-admin-command .admin-module :where(input:not([type="checkbox"]):not([type="radio"]):not([type="range"]),select,textarea){
  border-color:#b4c9e0!important;
  border-radius:7px!important;
  background:linear-gradient(180deg,#fff 0%,#f7faff 100%)!important;
  color:#183553!important;
  box-shadow:inset 0 1px 2px rgba(16,45,84,.06);
}
.ksol-admin-command .admin-module :where(input,select,textarea):focus-visible{
  outline:2px solid #70a7da!important;
  outline-offset:2px;
  border-color:#195ca5!important;
}
.ksol-admin-command .admin-metrics{
  background:linear-gradient(115deg,#102d54 0%,#195ca5 58%,#102d54 100%)!important;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.42),0 5px 13px rgba(16,45,84,.2)!important;
}
.ksol-admin-command .admin-metrics > div{border-color:rgba(255,255,255,.24)!important;}
.ksol-admin-command .admin-module :where(h1,h2,h3,h4){text-wrap:pretty;}
.ksol-admin-command .admin-module :where(a,button):focus-visible{outline-color:#70a7da!important;}
.ksol-admin-command .admin-overview-list{scrollbar-color:#7fa5cc #e6eef7;}
@media(prefers-reduced-motion:reduce){
  .ksol-admin-command .admin-module button:not(:disabled){transition:none!important;}
}

`}</style>
      {sidebarOpen && <button aria-label="Close navigation overlay" onClick={() => setSidebarOpen(false)} className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden" />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[#244c7c] bg-gradient-to-b from-[#0c2547] to-[#184d85] text-white transition-all duration-200 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'} ${collapsed ? 'w-[54px]' : 'w-[220px]'}`}>
        <div className={`flex h-12 shrink-0 items-center border-b border-white/20 ${collapsed?"justify-center px-1":"gap-2 px-3"}`}>
          {!collapsed && <div className="grid h-8 w-8 shrink-0 place-items-center rounded bg-[#2865a4] text-white"><GraduationCap className="h-5 w-5" /></div>}
          {!collapsed && <div className="min-w-0"><p className="truncate text-sm font-extrabold text-white">KRISHAN SIR</p><p className="text-[10px] font-bold uppercase tracking-[.08em] text-blue-200">Admin Control Center</p></div>}
          <button onClick={() => setCollapsed(!collapsed)} className={`hidden rounded p-2 text-blue-100 hover:bg-white/15 lg:block ${collapsed?"":"ml-auto"}`} aria-label="Toggle sidebar">{collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}</button>
          <button onClick={() => setSidebarOpen(false)} className="ml-auto rounded p-2 text-blue-100 hover:bg-white/15 lg:hidden" aria-label="Close sidebar"><X className="h-4 w-4" /></button>
        </div>
        <nav className="flex-1 overflow-y-auto px-1.5 py-2">
          {['MAIN','CONTENT & ACADEMICS','ASSESSMENT','PEOPLE & REPORTS','OPERATIONS','SYSTEM & SECURITY'].map((group) => {
            const items = modules.filter((item) => item.group === group);
            if (!items.length) return null;
            return <div key={group} className="mb-2"><p className={`mb-1 px-2 text-[9px] font-extrabold tracking-[.09em] text-blue-200 ${collapsed ? 'text-center' : ''}`}>{collapsed ? '•' : group}</p>{items.map((item) => { const Icon = item.icon; return <button key={item.id} title={collapsed ? item.label : undefined} aria-label={item.label} aria-current={active === item.id ? "page" : undefined} onClick={() => { setActive(item.id); setSidebarOpen(false); }} className={`mb-0.5 flex w-full items-center gap-2 rounded px-2 py-2 text-left text-[12px] font-semibold transition ${collapsed?'justify-center':''} ${active === item.id ? 'bg-[#317ac8] text-white shadow-sm' : 'text-blue-100 hover:bg-white/15 hover:text-white'}`}><Icon className="h-[17px] w-[17px] shrink-0" />{!collapsed && <><span className="min-w-0 flex-1">{item.label}</span>{active === item.id && <ChevronRight className="h-3.5 w-3.5" />}</>}</button>; })}</div>;
          })}
        </nav>
        <div className="border-t border-white/20 p-1.5"><button onClick={onBackToWebsite} aria-label="Back to Website" title="Back to Website" className="flex w-full items-center justify-center gap-2 rounded px-2 py-2 text-xs font-semibold text-blue-100 hover:bg-white/15"><ArrowLeft className="h-4 w-4" />{!collapsed && 'Back to Website'}</button></div>
      </aside>

      <div className={`admin-workspace min-h-screen transition-[padding] duration-200 ${collapsed ? 'lg:pl-[54px]' : 'lg:pl-[220px]'}`}>
        <header className="admin-topbar flex h-12 items-center justify-between border-b border-blue-200 bg-white px-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-3"><button onClick={() => {setCollapsed(false);setSidebarOpen(true);}} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Open menu"><Menu className="h-5 w-5" /></button><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#195ca5]">ADMIN CONTROL CENTER</p><h1 className="truncate text-base font-extrabold text-slate-900 sm:text-lg">{selected.label}</h1></div></div>
          <div className="flex items-center gap-2 sm:gap-4"><div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-500 md:flex"><ShieldCheck className="h-4 w-4 text-emerald-600" />{demoMode ? "Design Demo · No live access" : "Admin verified"}</div><AdminNotificationBell key={demoMode?'demo':user?.id} demoMode={demoMode} userId={isAdmin?user?.id:undefined} onNavigate={id=>{setActive(id==='notifications'?'communication':id);if(id==='notifications')setCommunicationPanel('notifications');setSidebarOpen(false);}}/><div className="hidden h-8 w-px bg-slate-200 sm:block" /><div className="hidden text-right sm:block"><p className="text-xs font-bold text-slate-800">{demoMode ? "Dashboard Preview" : accessLabel}</p><p className="max-w-[150px] truncate text-[10px] text-slate-500">{demoMode ? "Sample interface · No live data" : user?.email}</p></div>{!demoMode && <button onClick={() => void signOut()} className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700" title="Sign out"><LogOut className="h-4 w-4" /></button>}</div>
        </header>

        <main className="admin-module mx-auto w-full max-w-[1920px] p-2 sm:p-3" data-module={active}>
          <Suspense fallback={<div role="status" aria-label="Opening admin module" className="space-y-4 motion-safe:animate-pulse"><div className="h-16 rounded-xl bg-white border border-slate-100" /><div className="grid gap-4 sm:grid-cols-2"><div className="h-32 rounded-xl bg-white border border-slate-100" /><div className="h-32 rounded-xl bg-white border border-slate-100" /></div></div>}>
          {active === 'overview' ? <>
            <div className="space-y-2">
              <div className="admin-metrics grid grid-cols-2 divide-x divide-white/20 xl:grid-cols-4">{[{label:'Total Students',value:overviewLoading?'…':overviewCounts.students===null?'—':overviewCounts.students,detail:'Student profiles',icon:Users},{label:'Published Tests',value:overviewLoading?'…':overviewCounts.publishedTests===null?'—':overviewCounts.publishedTests,detail:'Published tests',icon:ClipboardList},{label:'Study Materials',value:overviewLoading?'…':overviewCounts.materials??'—',detail:'Published ready materials',icon:BookMarked},{label:'Pending Requests',value:overviewLoading?'…':overviewCounts.tickets??'—',detail:'Open support tickets',icon:Headphones}].map((card) => { const Icon = card.icon; return <button type="button" key={card.label} onClick={()=>setActive(card.label==="Total Students"?"students":card.label==="Published Tests"?"tests":card.label==="Study Materials"?"materials":"helpdesk")} className="min-w-0 px-3 py-1.5 text-left hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><div className="flex items-center justify-between"><span className="text-xs font-semibold text-blue-100">{card.label}</span><Icon className="h-4 w-4 text-blue-200" /></div><p className="mt-1 text-2xl font-extrabold text-white">{card.value}</p><p className="mt-0.5 text-[10px] text-blue-100">{card.detail}</p></button>; })}</div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-y border-blue-200 bg-[#dce8f6] px-2 py-1.5">
                <div className="flex items-center gap-2"><h2 className="text-xs font-extrabold uppercase tracking-wide text-blue-950">Workspace Directory</h2><span className="text-[10px] text-slate-600">{directory.length} modules</span></div>
                <label className="relative min-w-0 w-full sm:w-72"><Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-700"/><input aria-label="Find management module" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a management module…" className="w-full border border-blue-200 bg-white py-1.5 pl-8 pr-2 text-xs outline-none"/></label>
              </div>
              <div className="grid min-w-0 gap-0 border border-blue-200 bg-white lg:grid-cols-[170px_minmax(0,1fr)] xl:grid-cols-[170px_minmax(0,1fr)_245px]">
                <aside aria-label="Departments" className="min-w-0 border-b border-blue-200 bg-[#e4edf7] lg:border-b-0 lg:border-r">
                  <h3 className="bg-[#173e70] px-2 py-2 text-xs font-bold uppercase tracking-wide text-white">Departments</h3>
                  <div className="flex flex-wrap lg:block">{[{id:'all',label:'All Departments',icon:LayoutDashboard,ids:directory.map(m=>m.id)},...departments].map(d=>{const Icon=d.icon;return <button key={d.id} type="button" aria-pressed={department===d.id} onClick={()=>setDepartment(d.id)} className={'flex items-center gap-2 border-b border-blue-100 px-2 py-2 text-left text-xs lg:w-full '+(department===d.id?'border-l-2 border-l-blue-600 bg-[#c9def8] font-bold text-blue-950':'text-slate-700 hover:bg-blue-50')}><Icon className="h-4 w-4 shrink-0 text-blue-800"/><span className="flex-1">{d.label}</span><span className="text-[10px] tabular-nums">{d.ids.length}</span></button>})}</div>
                  <div className="space-y-1 border-t border-blue-200 px-2 py-2 text-[11px] text-slate-600"><div className="flex items-center justify-between gap-1"><p className="font-bold uppercase tracking-wide text-blue-900">Workspace status</p><button type="button" aria-label="Refresh workspace status" title="Refresh workspace status" disabled={demoMode||overviewLoading} onClick={()=>setStatusRefresh(n=>n+1)} className="p-1 text-blue-800 hover:bg-blue-100 disabled:opacity-50"><RefreshCw className={'h-3.5 w-3.5 '+(overviewLoading?'animate-spin':'')}/></button></div><button type="button" onClick={()=>setActive('health')} title="Open website health diagnostics" className="flex w-full items-center gap-1 border-b border-blue-100 py-1.5 text-left hover:bg-blue-100"><Activity className={'h-4 w-4 shrink-0 '+(databaseReady&&!overviewLoading&&!demoMode?'text-emerald-700':'text-slate-500')}/><span className="flex-1" role="status">{connectionLabel}</span><ChevronRight className="h-3 w-3 shrink-0"/></button><button type="button" onClick={()=>setActive('security')} className="flex w-full items-center gap-1 border-b border-blue-100 py-1.5 text-left hover:bg-blue-100"><ShieldCheck className="h-4 w-4 shrink-0 text-blue-700"/><span className="flex-1">Access: {accessLabel}</span><ChevronRight className="h-3 w-3 shrink-0"/></button><button type="button" onClick={()=>setActive('website')} className="flex w-full items-center gap-1 border-b border-blue-100 py-1.5 text-left hover:bg-blue-100"><Monitor className="h-4 w-4 shrink-0 text-blue-700"/><span className="flex-1">Environment: {demoMode?'Demo':'Live'}</span><ChevronRight className="h-3 w-3 shrink-0"/></button>{!demoMode&&currentStatus&&<p className="text-[10px] leading-4">Checked: {currentStatus.at}{databaseReady&&!overviewLoading?' · '+currentStatus.ms+' ms':''}<br/>Auto-check every 60s while visible</p>}</div>
                </aside>
                <section aria-label="Management modules" className="min-w-0">
                  <div className="admin-overview-list max-h-[65vh] overflow-auto">
                    <table className="w-full min-w-[450px] text-left text-xs">
                      <thead className="sticky top-0 z-10"><tr className="bg-[#173e70] text-white"><th className="w-9 px-2 py-2">No.</th><th className="px-2 py-2">Management Module</th><th className="hidden px-2 py-2 sm:table-cell">Department</th><th className="px-2 py-2 text-right">Workspace</th></tr></thead>
                      <tbody className="divide-y divide-blue-100">{filtered.map((m,i)=>{const Icon=m.icon;return <tr key={m.id} className={inspected?.id===m.id?'bg-[#d4e6fc]':'even:bg-[#f2f6fc] hover:bg-blue-50'}><td className="px-2 text-[10px] tabular-nums text-slate-500">{String(i+1).padStart(2,'0')}</td><td className="px-2"><button type="button" aria-pressed={inspected?.id===m.id} onClick={()=>setInspectorId(m.id)} className="flex w-full items-center gap-2 text-left font-semibold text-blue-950"><Icon className="h-4 w-4 shrink-0 text-blue-700"/><span>{m.label}</span></button></td><td className="hidden px-2 text-[10px] text-slate-600 sm:table-cell">{m.departmentLabel}</td><td className="px-2 text-right"><button type="button" onClick={()=>setActive(m.id)} className="whitespace-nowrap px-1 py-0.5 font-semibold text-blue-800 hover:underline" aria-label={'Open '+m.label}>Open <ChevronRight className="inline h-3.5 w-3.5"/></button></td></tr>})}
                      {!filtered.length&&<tr><td colSpan={4} className="p-6 text-center text-slate-500">No matching modules. Change department or search.</td></tr>}</tbody>
                    </table>
                  </div>
                </section>
                <aside aria-label="Module inspector" className="min-w-0 border-t border-blue-200 bg-[#edf3fa] lg:col-span-2 xl:col-span-1 xl:border-l xl:border-t-0">
                  <h3 className="flex items-center justify-between bg-[#102d54] px-2 py-2 text-xs font-bold uppercase tracking-wide text-white">Module Inspector<span className="text-[10px] text-blue-200">{filtered.length} shown</span></h3>
                  {inspected&&<><div className="flex items-center gap-2 border-b border-blue-200 px-2 py-2"><inspected.icon className="h-6 w-6 shrink-0 text-blue-800"/><div className="min-w-0"><h4 className="text-sm font-bold text-blue-950">{inspected.label}</h4><p className="text-[10px] text-slate-600">{inspected.labelHi}</p></div></div><p className="px-2 py-2 text-[11px] leading-4 text-slate-600">{inspected.description}</p><p className="border-y border-blue-200 bg-[#dce8f6] px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide text-blue-900">Available operations</p><ul className="divide-y divide-blue-100">{(inspected.id!=='overview'?operationLabels[inspected.id]:[]).map(op=><li key={op}><button type="button" onClick={()=>openOperation(inspected.id,op)} className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs text-slate-700 hover:bg-blue-100"><span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 bg-blue-500"/><span className="flex-1">{op}</span><ChevronRight className="h-3 w-3 text-blue-700"/></button></li>)}</ul><div className="p-2"><button type="button" onClick={()=>setActive(inspected.id)} className="flex w-full items-center justify-center gap-2 bg-[#195ca5] px-2 py-2 text-xs font-bold text-white hover:bg-blue-800">Open Workspace <ChevronRight className="h-4 w-4"/></button></div></>}
                </aside>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#102d54] px-2 py-1.5 text-[11px] text-blue-100"><button type="button" onClick={()=>setActive("health")} className="flex items-center gap-1 text-left hover:underline"><Activity className="h-3.5 w-3.5"/>{connectionLabel}<ChevronRight className="h-3 w-3"/></button><span>{filtered.length} / {directory.length} modules</span><details className="max-w-full"><summary className="cursor-pointer font-semibold"><Shield className="mr-1 inline h-3.5 w-3.5"/>Security & Approval Policy</summary><p className="mt-1 max-w-xl text-[10px] leading-4">Draft → Preview → Super Admin Approval → Publish. Live website changes केवल स्वीकृत प्रक्रिया से होंगे। Test Draft और Admin Publish उपलब्ध हैं; अन्य modules का data integration चरणबद्ध है।</p></details></div>
            </div>
          </> : active === 'appRelease' ? <AdminAppReleaseControl demoMode={demoMode} /> : active === 'website' ? <div className="min-w-0 space-y-2"><nav aria-label="Website operations workspaces" className="flex flex-wrap border-b border-blue-200 bg-white">{([['publishing','Publishing Overview'],['history','Version History'],['affairs','Current Affairs Automation'],['deployment','Deployment Logs']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={websitePanel===id} onClick={()=>{setWebsitePanel(id);if(!demoMode){const url=new URL(window.location.href);url.searchParams.set('module','website');url.searchParams.set('panel',id);if(id!=='affairs'){url.searchParams.delete('affairsTab');url.searchParams.delete('affairsTool');url.searchParams.delete('affairsSub');}window.history.replaceState(null,'',url);}}} className={'border-b-2 px-3 py-2 text-xs font-bold '+(websitePanel===id?'border-blue-600 bg-blue-50 text-blue-900':'border-transparent text-slate-600 hover:bg-blue-50')}>{label}</button>)}</nav>{(websitePanel==='publishing'||websitePanel==='history')&&<AdminWebsitePublishing historyOnly={websitePanel==='history'} demoMode={demoMode} onOpenVisualStudio={()=>setActive('visualStudio')}/>}{websitePanel==='affairs'&&<AdminCurrentAffairsAutomation demoMode={demoMode}/>}{websitePanel==='deployment'&&(demoMode?<p className="p-2 text-xs">Demo: live deployment metadata unavailable.</p>:<AdminCloudWorkflowStatus deploymentOnly/>)}</div> : active === 'homepageSlider' ? <AdminHomepageSliderPanel key="slider" demoMode={demoMode} /> : active === 'visualStudio' ? <AdminVisualStudio /> : active === 'academic' ? <AdminAcademicWorkspace /> : active === 'materials' ? <div className="min-w-0 space-y-2"><nav aria-label="Study content workspaces" className="flex flex-wrap border-b border-blue-200 bg-white">{([['materials','Study Materials / अध्ययन सामग्री'],['videos','Video Library / वीडियो लाइब्रेरी']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={materialsPanel===id} onClick={()=>setMaterialsPanel(id)} className={'border-b-2 px-3 py-2 text-xs font-bold '+(materialsPanel===id?'border-blue-600 bg-blue-50 text-blue-900':'border-transparent text-slate-600 hover:bg-blue-50')}>{label}</button>)}</nav><div hidden={materialsPanel!=='materials'}><AdminStudyPresentations demoMode={demoMode}/></div><div hidden={materialsPanel!=='videos'}><AdminStudyVideoLinks/></div></div> : active === 'tests' ? <div className="space-y-2"><nav aria-label="Test management sections" className="flex flex-wrap border-b border-blue-200 bg-white">{([{id:'tests',label:'Exam Studio',Icon:ClipboardList},{id:'mockSeries',label:'Mock Test Series',Icon:BookMarked},{id:'htetPoster',label:'HTET Test Series Poster',Icon:Images}] as const).map(({id,label,Icon})=><button key={id} type="button" aria-pressed={testPanel===id} onClick={()=>openTestPanel(id)} className={'inline-flex min-h-8 items-center gap-2 border-b-2 px-3 py-1.5 text-xs font-bold transition-colors '+(testPanel===id?'border-blue-700 bg-blue-50 text-blue-900':'border-transparent text-slate-700 hover:bg-blue-50')}><Icon className="h-4 w-4"/>{label}</button>)}</nav><div hidden={testPanel!=='tests'}><AdminTestManagement /></div>{testPanel==='mockSeries'&&<AdminMockTestSeries />}{testPanel==='htetPoster'&&<AdminHomepageSliderPanel key="htet-poster" demoMode={demoMode} posterOnly />}</div> : active === 'reports' ? <AdminTestResults demoMode={demoMode} /> : active === 'advertisements' ? <AdminAdvertisementManager /> : active === 'communication' ? <div className="min-w-0 space-y-2"><nav aria-label="Communication workspaces" className="flex border-b border-blue-200 bg-white">{([['content','Content & Announcements'],['notifications','Student Notifications']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={communicationPanel===id} onClick={()=>setCommunicationPanel(id)} className={'border-b-2 px-3 py-2 text-xs font-bold '+(communicationPanel===id?'border-blue-600 bg-blue-50 text-blue-900':'border-transparent text-slate-600 hover:bg-blue-50')}>{label}</button>)}</nav><div hidden={communicationPanel!=='content'}><AdminCommunicationManagement demoMode={demoMode}/></div><div hidden={communicationPanel!=='notifications'}><AdminNotificationManagement demoMode={demoMode}/></div></div> : active === 'students' ? <AdminStudentManagement /> : active === 'staff' ? <section aria-label="Teacher Management administration" className="min-w-0 space-y-2"><header className="border-b border-blue-200 bg-white px-2 py-1.5"><p className="text-xs font-bold uppercase tracking-wider text-teal-700">Staff &amp; Permissions</p><h2 className="text-base font-extrabold text-blue-950">Teacher Management</h2><p className="mt-2 text-sm text-slate-600">Teacher applications, independent verification, Employee ID, multiple class/subject assignments and audited access decisions.</p></header>{teacherBetaEnabled ? <AdminTeacherDirectoryV2 demoMode={demoMode}/> : <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Teacher registration and approval will appear here after secured database activation. No permissions can be granted yet.</p>}</section> : <AdminSystemModules key={active} module={active} demoMode={demoMode} onNavigate={setActive} />}
          </Suspense>
        </main>
      </div>
    </div>
  );
};
