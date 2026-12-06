import React, { useState, useEffect, lazy, Suspense } from 'react';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { Header } from './components/Header';
import { CompetitiveExamPage, EXAM_CATALOG, DEFAULT_EXAM } from './components/CompetitiveExamPage';
import { FloatingStudentLogin } from './components/FloatingStudentLogin';
import { AuthModal } from './components/AuthModal';
import {studentGoogleCallbackPending} from './components/GoogleStudentRegistration';
import {legacyLinkPending,legacyGoogleVerificationRequired,hasVerifiedGoogle} from './components/LegacyStudentGoogleVerification';
import { StudentDashboard } from './components/StudentDashboard';
import { useAuth } from './context/AuthContext';
import { Hero } from './components/Hero';
import { NoticeBoard } from './components/NoticeBoard';
import { QuickAccessCards } from './components/QuickAccessCards';
import { ClassSelector } from './components/ClassSelector';
import { OnlineTestEngine } from './components/OnlineTestEngine';
import { StudyMaterialsView } from './components/StudyMaterialsView';
import { ConstitutionCorner } from './components/ConstitutionCorner';

import { AboutTeacher } from './components/AboutTeacher';
import { ContactSection } from './components/ContactSection';
import { ResultsPortal } from './components/ResultsPortal';
import { Footer } from './components/Footer';
import { AdminDashboard } from './components/AdminDashboard';
import { TeacherSiteWorkspace } from './components/TeacherSiteWorkspace';
import { SearchModal } from './components/SearchModal';
import { PageHeaderBanner } from './components/PageHeaderBanner';
import { PublicInfoPage } from './components/PublicInfoPage';
import { publicInfoPages, type InfoPageId } from './data/publicInfo';
import { ClassLevel } from './types';
import { TEACHER_INFO } from './data/portalData';
import { getPublishedWebsiteConfig, subscribeToWebsiteConfigChanges, readCachedSiteLogo, rememberPublishedSiteLogo, type WebsiteConfig } from './services/siteConfigService';
import { PublishedStudioRuntime } from './visual-editor/PublishedStudioRuntime';
import { parseStudioPages } from './visual-editor/studioBuilder';
import {
  BookOpen,
  BookMarked,
  ClipboardCheck,
  UserRound,
  ArrowUpRight,
  Award,
  FileText,
  Landmark,
  GraduationCap,
  HelpCircle,
  ArrowRight,
  ArrowLeft,
  Home,
  Sparkles,
  ChevronRight,
  MessageSquare,
  Laptop,
} from 'lucide-react';

// Load the large historical news archive only on a learning hub that needs it.
const CurrentAffairsView = lazy(()=>import('./components/CurrentAffairsView').then(m=>({default:m.CurrentAffairsView})));
const AffairsLoading=({en}:{en:boolean})=><div role="status" className="mx-auto max-w-7xl px-4 py-8 text-center text-sm font-semibold text-sky-900"><span className="mr-2 inline-block h-4 w-4 rounded-full border-2 border-sky-200 border-t-sky-800 motion-safe:animate-spin" aria-hidden="true"/>{en?'Loading study hub…':'अध्ययन केंद्र लोड हो रहा है…'}</div>;

type PageId = 'home' | 'classes' | 'exams' | 'tests' | 'materials' | 'polity' | 'affairs' | 'results' | 'about' | 'contact' | 'studentDashboard' | 'teacher' | 'teacherRegistration' | 'teacherLogin' | 'teacherDashboard' | 'admin' | 'adminPreview' | InfoPageId;

const VALID_PAGES: PageId[] = [
  'home',
  'classes',
  'exams',
  'tests',
  'materials',
  'polity',
  'affairs',
  'results',
  'about',
  'contact',
  'studentDashboard',
  'teacher',
  'teacherRegistration',
  'teacherLogin',
  'teacherDashboard',
  'admin',
  'adminPreview',
  ...publicInfoPages.map(p=>p.id),
];

const MainApp: React.FC = () => {
  const { language, t } = useLanguage();
  const { user, profile, profileLoading, isAdmin, adminLoading } = useAuth();
  const [homeSections, setHomeSections] = useState<Record<string, boolean>>({});
  const [publishedConfig, setPublishedConfig] = useState<WebsiteConfig | null>(null);
  const [siteLogo,setSiteLogo]=useState<string|null>(readCachedSiteLogo);
  useEffect(() => {
    let active = true;
    const refreshPublishedSections = () => {
      void getPublishedWebsiteConfig().then((config) => {
        if (active) { setPublishedConfig(config); setSiteLogo(rememberPublishedSiteLogo(config)); if (config?.sections) setHomeSections(config.sections); }
      }).catch((error) => console.warn('Published homepage section settings unavailable:', error));
    };
    refreshPublishedSections();
    // Cron publishes in the database even while a browser is open; polling
    // complements Realtime when the deployment's publication is not enabled.
    const poll = window.setInterval(refreshPublishedSections, 60000);
    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeToWebsiteConfigChanges(refreshPublishedSections);
    } catch (error) {
      console.warn('Homepage configuration realtime subscription unavailable:', error);
    }
    return () => {
      active = false;
      window.clearInterval(poll);
      unsubscribe();
    };
  }, []);

  useEffect(()=>{if(!siteLogo)return;for(const link of document.querySelectorAll<HTMLLinkElement>('link[rel="icon"],link[rel="apple-touch-icon"]')){link.href=siteLogo;if(siteLogo.startsWith('data:image/jpeg'))link.type='image/jpeg';}},[siteLogo]);
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
  
  // Support clean SEO URLs and legacy hash links.
  const pathToPage: Record<string, PageId> = {
    '/': 'home',
    '/classes': 'classes',
    '/all-exams': 'exams',
    '/online-tests': 'tests',
    '/study-materials': 'materials',
    '/constitution': 'materials',
    '/current-affairs': 'affairs',
    '/results': 'results',
    '/about': 'about',
    '/contact': 'contact',
    '/support': 'contact',
    '/student-dashboard': 'studentDashboard',
    '/teacher': 'teacher',
    '/teacher-registration': 'teacherRegistration',
    '/teacher-login': 'teacherLogin',
    '/teacher-dashboard': 'teacherDashboard',
    '/admin': 'admin',
    '/admin-preview': 'adminPreview',
    ...Object.fromEntries(publicInfoPages.map(p=>['/'+p.slug,p.id])),
  };
  const pageToPath: Record<PageId, string> = {
    home: '/', classes: '/classes/', exams: '/all-exams/', tests: '/online-tests/',
    materials: '/study-materials/',
    polity: '/constitution/', affairs: '/current-affairs/',
    results: '/results/', about: '/about/', contact: '/support/', studentDashboard: '/student-dashboard/',
    teacher: '/teacher/', teacherRegistration: '/teacher-registration/', teacherLogin: '/teacher-login/', teacherDashboard: '/teacher-dashboard/',
    admin: '/admin/', adminPreview: '/admin-preview/',
    ...Object.fromEntries(publicInfoPages.map(p=>[p.id,'/'+p.slug+'/'])) as Record<InfoPageId,string>,
  };
  const readPageFromLocation = (): PageId => {
    const pathname = window.location.pathname;
    const appPath = basePath && pathname.startsWith(basePath) ? pathname.slice(basePath.length) || '/' : pathname;
    const path = appPath.replace(/\/+$/, '') || '/';
    const fromPath = pathToPage[path];
    if (fromPath) return fromPath;
    const hash = window.location.hash.replace('#', '') as PageId;
    return hash === 'polity' ? 'materials' : VALID_PAGES.includes(hash) ? hash : 'home';
  };
  const [activePage, setActivePage] = useState<PageId>(() =>
    typeof window !== 'undefined' ? readPageFromLocation() : 'home'
  );
  // Shareable custom-page route that works with static GitHub Pages hosting.
  // A custom page appears ONLY when included in the published configuration.
  const customSlug = new URLSearchParams(window.location.search).get('studio-page') || '';
  const publishedCustomPage = activePage === 'home' ?
    parseStudioPages((publishedConfig?.visualEditor as { customPages?: unknown } | undefined)?.customPages)
      .find(page => page.slug === customSlug && Boolean(customSlug)) : undefined;

  const aboutPanels=['overview','educator','mission','facilities','achievements','team'];
  const readAboutPanel=()=>{const value=new URLSearchParams(window.location.search).get('section');return value&&aboutPanels.includes(value)?value:'overview';};
  const [aboutPanel,setAboutPanel]=useState(readAboutPanel);
  const readPolitySection=()=>new URLSearchParams(window.location.search).get('section')==='polity'||window.location.pathname.replace(/\/$/,'').endsWith('/constitution')||window.location.hash==='#polity';
  const [showPolity,setShowPolity]=useState(readPolitySection);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(()=>activePage==='studentDashboard'&&(studentGoogleCallbackPending()||legacyLinkPending()));
  // Presentation-layer gate only; server-side authorization remains independent.
  const requiresStudentGoogleVerification=legacyGoogleVerificationRequired&&!!user&&!profileLoading&&!adminLoading&&!isAdmin&&profile?.user_id===user.id&&profile.approval_status==='approved'&&profile.account_status==='active'&&!profile.deleted_at&&!hasVerifiedGoogle(user);
  const [testLoginOutcome, setTestLoginOutcome] = useState<{ sequence: number; outcome: 'success' | 'cancel' }>({ sequence: 0, outcome: 'cancel' });
  const [selectedClassForMaterials, setSelectedClassForMaterials] = useState<ClassLevel>('9');
  const testExamTargets = ["UPSC","HPSC","SSC","UGC NET / JRF","HTET","CTET","Haryana CET","Teaching Recruitment","Banking","Railway","Other"];
  const readTestClassFilter = (): string | undefined => {
    const params = new URLSearchParams(window.location.search);
    const target = params.get('exam');
    const canonical = testExamTargets.find(exam => exam.toLowerCase() === target?.trim().toLowerCase());
    if (canonical) return 'Exam: '+canonical;
    const value = params.get('class');
    return value && ['6', '7', '8', '9', '10', '11', '12'].includes(value) ? value : undefined;
  };
  const [selectedClassForTests, setSelectedClassForTests] = useState<string | undefined>(readTestClassFilter);
  const examIds: readonly string[] = EXAM_CATALOG.map(e=>e.id);
  const readExamFilter = () => { const value = new URLSearchParams(window.location.search).get('exam'); return value && examIds.includes(value) ? value : DEFAULT_EXAM; };
  const [selectedExam, setSelectedExam] = useState(readExamFilter);
  const affairsSections=['daily','weekly','monthly','quarterly','halfyearly','yearly','gk','one','mcq','exam','notes'];
  const readAffairsSection=()=>{const value=new URLSearchParams(window.location.search).get('section');return value&&affairsSections.includes(value)?value:'daily';};
  const [selectedAffairsSection,setSelectedAffairsSection]=useState(readAffairsSection);
  // Include query-only navigation: two shared articles can use the same daily section.
  const [affairsRoute,setAffairsRoute]=useState(()=>window.location.search);


  // Handle browser back/forward navigation for clean page URLs.
  useEffect(() => {
    const handleLocationChange = () => {
      setActivePage(readPageFromLocation());
      setAboutPanel(readAboutPanel());
      setShowPolity(readPolitySection());
      setSelectedClassForTests(readTestClassFilter());
      setSelectedExam(readExamFilter());
      setSelectedAffairsSection(readAffairsSection());
      setAffairsRoute(window.location.search);
    };
    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, []);

  const navigateTo = (pageId: string, filterClass?: string) => {
    if (activePage === 'tests' && pageId !== 'tests' && document.body.classList.contains('exam-mode-active')) {
      if (!window.confirm(language === 'en' ? 'Leave this exam? The countdown will continue. Return before the deadline to resume.' : 'परीक्षा छोड़ें? समय चलता रहेगा। निर्धारित समय के भीतर वापस आकर परीक्षा जारी रख सकते हैं।')) return;
    }
    if (filterClass && ['6', '7', '8', '9', '10', '11', '12'].includes(filterClass)) {
      setSelectedClassForMaterials(filterClass as ClassLevel);
    }

    if (pageId === 'notices') {
      setActivePage('home');
      const homePath = `${basePath}/`;
      if (window.location.pathname !== homePath) window.history.pushState(null, '', homePath);
      setTimeout(() => document.getElementById('notices')?.scrollIntoView({ behavior: 'smooth' }), 50);
      return;
    }

    if(pageId==='polity'){pageId='materials';filterClass='polity';}
    const targetPage = VALID_PAGES.includes(pageId as PageId) ? (pageId as PageId) : 'home';
    setActivePage(targetPage);
    const targetPath = `${basePath}${pageToPath[targetPage]}`;
    const testClass = targetPage === 'tests' && filterClass && ['6', '7', '8', '9', '10', '11', '12'].includes(filterClass) ? filterClass as ClassLevel : undefined;
    const testExam = targetPage === 'tests' && filterClass && testExamTargets.includes(filterClass) ? filterClass : undefined;
    if (targetPage === 'tests') setSelectedClassForTests(testExam ? 'Exam: '+testExam : testClass);
    const studentPanel=targetPage==='studentDashboard'&&filterClass&&['overview','study','tests','results','updates','profile','settings'].includes(filterClass)?filterClass:undefined;
    const examFilter = targetPage === 'exams' && filterClass && examIds.includes(filterClass) ? filterClass : DEFAULT_EXAM;
    if (targetPage === 'exams') setSelectedExam(examFilter);
    const affairsFilter=targetPage==='affairs'&&filterClass&&affairsSections.includes(filterClass)?filterClass:'daily';
    if(targetPage==='affairs')setSelectedAffairsSection(affairsFilter);
    const nextAboutPanel=targetPage==='about'&&filterClass&&aboutPanels.includes(filterClass)?filterClass:'overview';
    if(targetPage==='about')setAboutPanel(nextAboutPanel);
    if(targetPage==='materials')setShowPolity(filterClass==='polity');
    const destination = testExam ? targetPath + '?exam=' + encodeURIComponent(testExam) : testClass ? targetPath + '?class=' + encodeURIComponent(testClass) : studentPanel ? targetPath+'?panel='+encodeURIComponent(studentPanel) : targetPage==='exams' ? targetPath+'?exam='+encodeURIComponent(examFilter) : targetPage==='affairs'?targetPath+'?section='+encodeURIComponent(affairsFilter):targetPage==='about'?targetPath+'?section='+encodeURIComponent(nextAboutPanel):targetPage==='materials'&&filterClass==='polity'?targetPath+'?section=polity':targetPath;
    if (targetPage==='about'||targetPage==='materials'||targetPage==='tests'||targetPage==='studentDashboard'||targetPage==='exams'||targetPage==='affairs' ? window.location.pathname+window.location.search!==destination : window.location.pathname!==targetPath) window.history.pushState(null,'',destination);
    if(targetPage==='affairs')setAffairsRoute(window.location.search);
    if(targetPage==='studentDashboard')window.dispatchEvent(new Event('ksol:student-panel'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleClassAction = (classLevel: ClassLevel, action: 'materials' | 'tests') => {
    navigateTo(action, classLevel);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      {/* Top Header with navigation to all pages */}
      {activePage !== 'admin' && activePage !== 'adminPreview' && <Header
        activeSection={activePage}
        siteLogo={siteLogo}
        onNavigate={navigateTo}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenAuth={() => setIsAuthOpen(true)}
      />}

      {activePage !== 'admin' && activePage !== 'adminPreview' && activePage !== 'tests' && !publicInfoPages.some(p=>p.id===activePage) && <FloatingStudentLogin onClick={() => setIsAuthOpen(true)} showTeacherPreview={false} />}

      {/* Main Dedicated Page Routing */}
      <main className="flex-1">
        {activePage === 'studentDashboard' && (user && profile ? <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8"><StudentDashboard /></div> : <div className="mx-auto max-w-3xl px-4 py-16 text-center"><h2 className="text-xl font-extrabold text-slate-900">विद्यार्थी लॉगिन आवश्यक है</h2><p className="mt-2 text-sm text-slate-600">अपना Student Account खोलने के लिए लॉगिन करें।</p><button onClick={() => setIsAuthOpen(true)} className="mt-5 rounded-xl bg-sky-900 px-5 py-3 text-sm font-bold text-white">Student Login</button></div>)}
        {(['teacher', 'teacherRegistration', 'teacherLogin', 'teacherDashboard'] as PageId[]).includes(activePage) && <TeacherSiteWorkspace section={activePage as 'teacher'|'teacherRegistration'|'teacherLogin'|'teacherDashboard'} onNavigate={navigateTo} />}
        {publicInfoPages.some(p=>p.id===activePage) && <PublicInfoPage key={activePage} pageId={activePage as InfoPageId} />}
        {activePage === 'admin' && <AdminDashboard onBackToWebsite={() => navigateTo('home')} />}
        {activePage === 'adminPreview' && <AdminDashboard demoMode onBackToWebsite={() => navigateTo('home')} />}
        {publishedCustomPage && <article data-studio-published-page={publishedCustomPage.slug} className="mx-auto w-full max-w-6xl space-y-6 px-4 py-12 sm:px-8">
          <p className="text-xs font-bold uppercase tracking-wide text-sky-700">Krishan Sir · Published Learning Page</p>
          <h1 className="text-4xl font-extrabold tracking-tight text-sky-950">{publishedCustomPage.title}</h1>
          <p className="text-base leading-8 text-slate-600">{publishedCustomPage.description}</p>
          <section className="rounded-2xl border border-slate-200 bg-white p-8">
            <h2 className="text-2xl font-bold text-sky-900">{publishedCustomPage.template === 'course' ? 'Course overview' : publishedCustomPage.template === 'article' ? 'Introduction' : 'Explore the content'}</h2>
            <p className="mt-3 text-slate-600">This page is generated from the published Website Studio version.</p>
          </section>
        </article>}
        {/* ==================== PAGE 1: HOME ==================== */}
        {activePage === 'home' && !publishedCustomPage && (
          <div className="space-y-0">
            {/* Hero Banner with Quick Actions */}
            <Hero onNavigate={navigateTo} config={publishedConfig} />

            {/* Latest Announcements & Notice Board */}
{homeSections.notices !== false && (
            <div id="notices">
              <NoticeBoard onNavigate={navigateTo} />
            </div>


            )}



                        {/* 8 Quick Access Cards to Dedicated Pages */}
{homeSections.quickAccess !== false && (
            <QuickAccessCards onNavigate={navigateTo} />


            )}

                        {/* Courses showcase: subject and exam pathways */}
{homeSections.pathways !== false && (
            <section className="py-12 bg-slate-50 border-b border-slate-200">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800 mb-2">
                      <BookMarked className="w-4 h-4" />
                      <span>{language === 'en' ? 'Learning Pathways' : 'अध्ययन पाठ्यक्रम'}</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display">
                      {language === 'en' ? 'Explore Classes & Courses' : 'कक्षाएँ एवं पाठ्यक्रम चुनें'}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      {language === 'en' ? 'Choose a learning path and move directly to the relevant resources.' : 'अपना अध्ययन क्षेत्र चुनें और संबंधित सामग्री तक सीधे पहुँचें।'}
                    </p>
                  </div>
                  <button onClick={() => navigateTo('classes')} className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-900 hover:text-sky-700">
                    {language === 'en' ? 'View all classes' : 'सभी कक्षाएँ देखें'} <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  {[
                    { title: language === 'en' ? 'School Learning · Classes 6–12' : 'विद्यालयी शिक्षा · कक्षा 6–12', detail: language === 'en' ? 'Class-wise syllabus, chapter notes and learning resources.' : 'कक्षावार पाठ्यक्रम, अध्यायवार नोट्स और अध्ययन सामग्री।', icon: BookOpen, action: 'classes', tone: 'sky' },
                    { title: language === 'en' ? 'Social Science' : 'सामाजिक विज्ञान', detail: language === 'en' ? 'History, Geography, Political Science and Economics.' : 'इतिहास, भूगोल, राजनीति विज्ञान और अर्थशास्त्र।', icon: Landmark, action: 'materials', tone: 'teal' },

                    { title: language === 'en' ? 'Competitive Exams' : 'प्रतियोगी परीक्षाएँ', detail: language === 'en' ? 'UGC NET, HTET, CTET and teacher recruitment practice.' : 'UGC NET, HTET, CTET और शिक्षक भर्ती परीक्षा अभ्यास।', icon: GraduationCap, action: 'exams', tone: 'indigo' },
                  ].map((course) => (
                    <button key={course.title} onClick={() => navigateTo(course.action)} className="group text-left rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:-translate-y-1 hover:border-sky-300 hover:shadow-md transition-all">
                      <div className="flex items-start justify-between gap-3">
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-900 group-hover:bg-sky-900 group-hover:text-white transition-colors">
                          <course.icon className="w-5 h-5" />
                        </span>
                        <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-sky-800" />
                      </div>
                      <h3 className="mt-4 text-base font-extrabold text-slate-900">{course.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600">{course.detail}</p>
                      <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-sky-900">
                        {language === 'en' ? 'Explore pathway' : 'अध्ययन सामग्री देखें'} <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </section>


            )}

                        {/* Home Showcase: Classes 6 to 12 Quick Jump */}
{homeSections.classes !== false && (
            <section className="py-12 bg-white border-b border-slate-200">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800 mb-2">
                      <BookOpen className="w-4 h-4" />
                      <span>{language === 'en' ? 'Class-wise Portal' : 'कक्षावार अध्ययन पोर्टल'}</span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display">
                      {language === 'en' ? 'Explore by Class (6 to 12)' : 'अपनी कक्षा चुनें (6 से 12)'}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600 max-w-2xl">
                      {language === 'en'
                        ? 'Jump directly into your syllabus, chapter notes, and online tests.'
                        : 'सीधे अपने पाठ्यक्रम, अध्यायवार नोट्स और ऑनलाइन टेस्ट तक पहुंचें।'}
                    </p>
                  </div>

                  <button
                    onClick={() => navigateTo('classes')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-900 text-white text-xs font-semibold hover:bg-sky-800 transition-colors shadow-xs self-start md:self-auto"
                  >
                    <span>{language === 'en' ? 'View Full Curriculum Page' : 'पूरा पाठ्यक्रम पृष्ठ देखें'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                  {(['6', '7', '8', '9', '10', '11', '12'] as ClassLevel[]).map((lvl) => (
                    <div
                      key={lvl}
                      className="group bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-300 rounded-xl p-4 transition-all text-center flex flex-col justify-between"
                    >
                      <div>
                        <div className="w-9 h-9 mx-auto rounded-lg bg-sky-900 text-white flex items-center justify-center font-bold text-sm mb-2 shadow-2xs group-hover:scale-105 transition-transform">
                          {lvl}
                        </div>
                        <div className="text-xs font-bold text-slate-900">
                          {language === 'en' ? `Class ${lvl}` : `कक्षा ${lvl}`}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {lvl === '10' ? 'Board Exam' : lvl === '12' ? 'Sr. Secondary' : 'Social Science'}
                        </div>
                      </div>

                      <div className="mt-3 pt-2 border-t border-slate-200/70 flex flex-col gap-1">
                        <button
                          onClick={() => handleClassAction(lvl, 'materials')}
                          className="w-full py-1 text-[11px] font-semibold text-sky-800 hover:text-sky-950 hover:underline"
                        >
                          {language === 'en' ? 'Notes' : 'नोट्स'}
                        </button>
                        <button
                          onClick={() => handleClassAction(lvl, 'tests')}
                          className="w-full py-1 text-[11px] font-semibold text-amber-800 hover:text-amber-950 hover:underline"
                        >
                          {language === 'en' ? 'Tests' : 'टेस्ट'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>


            )}

                        {/* Special Learning Hubs */}
{homeSections.learningHubs !== false && (
            <section className="py-12 bg-slate-100/70 border-b border-slate-200">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="text-center max-w-3xl mx-auto mb-8">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800 mb-2"><Sparkles className="w-4 h-4" /><span>{language === 'en' ? 'Special Learning Hubs' : 'विशेष अध्ययन केंद्र'}</span></div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display">{language === 'en' ? 'Focused Learning & Exam Preparation' : 'विशेष अध्ययन एवं परीक्षा तैयारी'}</h2>
                  <p className="mt-2 text-sm text-slate-600">{language === 'en' ? 'Explore current knowledge and prepare systematically for competitive examinations.' : 'समसामयिक ज्ञान प्राप्त करें और प्रतियोगी परीक्षाओं की व्यवस्थित तैयारी करें।'}</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto">
                  <div className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200 shadow-xs flex flex-col justify-between">
                    <div><div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 text-sky-800 text-xs font-bold border border-sky-200 mb-3"><Sparkles className="w-3.5 h-3.5" /><span>{language === 'en' ? 'Learning Hub 01' : 'अध्ययन केंद्र 01'}</span></div>
                    <h3 className="text-xl font-extrabold text-slate-900 mb-2 font-display">{language === 'en' ? 'Current Affairs & General Awareness' : 'करेंट अफेयर्स एवं सामान्य जागरूकता'}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{language === 'en' ? 'National and international developments, Haryana updates, government schemes, reports, indices, and exam-relevant general knowledge.' : 'राष्ट्रीय एवं अंतरराष्ट्रीय घटनाक्रम, हरियाणा की खबरें, सरकारी योजनाएँ, रिपोर्ट, सूचकांक और परीक्षा उपयोगी सामान्य ज्ञान।'}</p></div>
                    <button onClick={() => navigateTo('affairs')} className="mt-6 pt-4 border-t border-slate-100 inline-flex items-center gap-2 text-xs font-bold text-sky-900 hover:text-sky-700"><span>{language === 'en' ? 'Explore Current Affairs' : 'करेंट अफेयर्स देखें'}</span><ArrowRight className="w-3.5 h-3.5" /></button>
                  </div>
                  <div className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200 shadow-xs flex flex-col justify-between">
                    <div><div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-900 text-xs font-bold border border-amber-200 mb-3"><GraduationCap className="w-3.5 h-3.5" /><span>{language === 'en' ? 'Learning Hub 02' : 'अध्ययन केंद्र 02'}</span></div>
                    <h3 className="text-xl font-extrabold text-slate-900 mb-2 font-display">{language === 'en' ? 'Competitive Exam Preparation' : 'प्रतियोगी परीक्षा तैयारी'}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{language === 'en' ? 'Focused preparation for UGC NET Political Science, UGC NET Education, HTET, CTET, and teacher recruitment examinations through study resources and practice tests.' : 'यूजीसी नेट राजनीति विज्ञान, यूजीसी नेट शिक्षा, एचटेट, सीटीईटी और शिक्षक भर्ती परीक्षाओं के लिए अध्ययन सामग्री एवं अभ्यास टेस्ट।'}</p></div>
                    <button onClick={() => navigateTo('exams')} className="mt-6 pt-4 border-t border-slate-100 inline-flex items-center gap-2 text-xs font-bold text-sky-900 hover:text-sky-700"><span>{language === 'en' ? 'Explore Competitive Exams' : 'सभी परीक्षाएँ देखें'}</span><ArrowRight className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              </div>
            </section>


            )}

                        {/* Meet Your Teacher: compact homepage introduction; full profile remains on About page */}
{homeSections.teacher !== false && (
            <section className="py-12 bg-white border-b border-slate-200">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-white via-sky-50/70 to-white p-5 sm:p-7 shadow-sm">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                    <div className="md:col-span-4">
                      <div className="relative mx-auto max-w-[260px] aspect-[4/3] sm:aspect-square overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm">
                        <img
                          src={`${import.meta.env.BASE_URL}images/krishan-sir.png`}
                          alt="Krishan Kumar – TGT Social Science"
                          loading="lazy"
                          className="h-full w-full object-cover object-[24%_28%]"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 to-transparent px-4 pb-3 pt-8 text-white">
                          <div className="font-extrabold">Krishan Kumar</div>
                          <div className="text-xs text-amber-300">{TEACHER_INFO.designation}</div>
                        </div>
                      </div>
                    </div>
                    <div className="md:col-span-8">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-800 mb-2">
                        <UserRound className="w-4 h-4" />
                        {language === 'en' ? 'Meet Your Teacher' : 'अपने शिक्षक से मिलें'}
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display">
                        {language === 'en' ? 'Learn with Krishan Sir' : 'कृष्ण सर के साथ सीखें'}
                      </h2>
                      <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
                        {language === 'en'
                          ? 'TGT Social Science and dedicated educator focused on conceptual clarity, bilingual learning and meaningful exam preparation.'
                          : 'टीजीटी सामाजिक विज्ञान शिक्षक; वैचारिक स्पष्टता, द्विभाषी अध्ययन और प्रभावी परीक्षा तैयारी पर विशेष ध्यान।'}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {['M.A. Political Science', 'M.Phil.', 'UGC NET – Political Science (2×)', 'UGC NET – Education', 'B.Ed. • M.Ed.', 'CTET • HTET'].map((item) => (
                          <span key={item} className="rounded-lg border border-sky-100 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">{item}</span>
                        ))}
                      </div>
                      <div className="mt-5 flex flex-wrap items-center gap-3">
                        <button onClick={() => navigateTo('about')} className="inline-flex items-center gap-2 rounded-xl bg-sky-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-800 transition-colors">
                          {language === 'en' ? 'View Full Teacher Profile' : 'शिक्षक का पूरा परिचय देखें'} <ArrowRight className="w-4 h-4" />
                        </button>
                        <span className="text-xs text-slate-500">{TEACHER_INFO.school}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>



            )}

                        {/* Home Doubts CTA Banner */}
{homeSections.doubtDesk !== false && (
            <section className="py-10 bg-sky-900 text-white">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6">
                <div>
                  <div className="flex items-center gap-2 text-amber-300 text-xs font-bold mb-1">
                    <MessageSquare className="w-4 h-4" />
                    <span>{language === 'en' ? 'Student Doubt Desk' : 'विद्यार्थी शंका समाधान केंद्र'}</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold font-display">
                    {language === 'en' ? 'Have a Question or Exam Doubt?' : 'क्या आपको किसी पाठ में कोई शंका है?'}
                  </h3>
                  <p className="text-slate-300 text-xs sm:text-sm mt-1 max-w-xl">
                    {language === 'en'
                      ? 'Submit your academic query directly to Krishan Sir and receive personalized guidance for your studies.'
                      : 'अपना प्रश्न सीधे कृष्ण सर को भेजें और अपनी परीक्षा तैयारी में व्यक्तिगत मार्गदर्शन पाएं।'}
                  </p>
                </div>
                <button
                  onClick={() => navigateTo('contact')}
                  className="px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shadow-md transition-all shrink-0"
                >
                  {language === 'en' ? 'Ask Doubt / Contact Now' : 'शंका पूछें / संपर्क करें'}
                </button>
              </div>
            </section>

            )}

                      </div>
        )}

        {/* ==================== PAGE 2: CLASSES (कक्षा 6 से 12) ==================== */}
        {activePage === 'classes' && (
          <div>
            <PageHeaderBanner
              titleEn="Classes 6 to 12 Curriculum & Learning Hub"
              titleHi="कक्षा 6 से 12 – पाठ्यक्रम एवं अध्ययन केंद्र"
              subtitleEn="Explore NCERT, Haryana Board (HBSE), and CBSE aligned Social Science chapters, textbooks, and interactive test modules for every class."
              subtitleHi="कक्षा 6 से 12 के लिए एनसीईआरटी, हरियाणा बोर्ड (HBSE) और सीबीएसई पाठ्यक्रम आधारित अध्याय, नोट्स और ऑनलाइन टेस्ट।"
              badgeEn="Curriculum Architecture"
              badgeHi="कक्षावार पाठ्यक्रम"
              icon={BookOpen}
              onBackHome={() => navigateTo('home')}
            />
            <ClassSelector onSelectClassAction={handleClassAction} />
          </div>
        )}

        {/* ==================== PAGE 3: ONLINE TESTS (ऑनलाइन टेस्ट) ==================== */}
        {activePage === 'exams' && <CompetitiveExamPage key={selectedExam} examId={selectedExam} language={language} onNavigate={navigateTo} />}

        {activePage === 'tests' && (
          <div>
            <div className="border-b border-sky-100 bg-white">
              <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 lg:px-8">
                <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
                  <button type="button" onClick={() => navigateTo('home')} className="inline-flex min-h-10 items-center gap-1 font-semibold transition-colors hover:text-sky-800"><Home className="h-3.5 w-3.5" aria-hidden="true"/>{language === 'en' ? 'Home' : 'मुख्य पृष्ठ'}</button>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true"/>
                  <span aria-current="page" className="font-semibold text-sky-800">{language === 'en' ? 'Online Tests' : 'ऑनलाइन टेस्ट'}</span>
                </nav>
                <button type="button" onClick={() => navigateTo('home')} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-sky-200 px-3 text-xs font-semibold text-sky-900 hover:bg-sky-50"><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true"/>{language === 'en' ? 'Back to Home' : 'मुख्य पृष्ठ पर वापस जाएं'}</button>
              </div>
            </div>
            <OnlineTestEngine initialClassFilter={selectedClassForTests} initialTestId={new URLSearchParams(window.location.search).get('testId') || undefined} onRequestLogin={() => setIsAuthOpen(true)} loginOutcome={testLoginOutcome} />
          </div>
        )}

        {/* ==================== PAGE 4: STUDY MATERIALS (अध्ययन सामग्री) ==================== */}
        {activePage === 'materials' && (
          <div>
            <PageHeaderBanner
              titleEn="Chapter-wise Study Materials & Notes"
              titleHi="अध्यायवार अध्ययन सामग्री एवं नोट्स"
              subtitleEn="Curated NCERT revision notes, summary points, key terms, and printable PDF documents prepared by Krishan Sir."
              subtitleHi="कृष्ण सर द्वारा तैयार संक्षिप्त रिवीजन नोट्स, महत्वपूर्ण बिंदु, शब्दावली और अध्ययन सामग्री।"
              badgeEn="NCERT & HBSE Syllabus"
              badgeHi="एनसीईआरटी व एचबीएसई नोट्स"
              icon={FileText}
              onBackHome={() => navigateTo('home')}
            />
            <StudyMaterialsView initialClass={selectedClassForMaterials} />
            <section className="mx-auto max-w-7xl px-3 py-4 sm:px-6">
              <details open={showPolity} className="rounded-xl border border-sky-200 bg-white">
                <summary className="cursor-pointer px-4 py-3 text-sm font-bold text-sky-900">{language==='en'?'Social Science & Political Science: Constitution Resources':'सामाजिक विज्ञान एवं राजनीति विज्ञान: संविधान अध्ययन सामग्री'}</summary>
                <ConstitutionCorner onStartQuiz={() => navigateTo('tests')} />
              </details>
            </section>
          </div>
        )}

        {/* ==================== CURRENT AFFAIRS PAGE ==================== */}
        {activePage === 'affairs' && (
          <div>
            <div className="border-b border-sky-100 bg-white">
              <nav aria-label="Breadcrumb" className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-1 sm:px-5 lg:px-6 text-xs text-slate-500">
                <button type="button" onClick={()=>navigateTo('home')} className="inline-flex min-h-9 shrink-0 items-center gap-1 font-semibold hover:text-sky-800"><Home aria-hidden="true" className="h-4 w-4"/>{language==='en'?'Home':'मुख्य पृष्ठ'}</button>
                <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0"/>
                <h1 aria-current="page" className="min-w-0 font-bold text-sky-900">{language==='en'?'Current Affairs & General Awareness':'करेंट अफेयर्स एवं सामान्य जागरूकता'}</h1>
              </nav>
            </div>
            <Suspense fallback={<AffairsLoading en={language==='en'}/>}><CurrentAffairsView key={selectedAffairsSection+affairsRoute} section={selectedAffairsSection} siteLogo={siteLogo} onSectionChange={section=>navigateTo('affairs',section)} /></Suspense>
          </div>
        )}

        {/* ==================== RESULTS PAGE ==================== */}
        {activePage === 'results' && (
          <div>
            <PageHeaderBanner
              titleEn="Student Results Portal"
              titleHi="विद्यार्थी परीक्षा परिणाम पोर्टल"
              subtitleEn="Access verified student assessment results when authorized result data is available."
              subtitleHi="अधिकृत परिणाम डेटा उपलब्ध होने पर विद्यार्थियों के सत्यापित परीक्षा परिणाम देखें।"
              badgeEn="Results & Assessment"
              badgeHi="परिणाम एवं मूल्यांकन"
              icon={Award}
              onBackHome={() => navigateTo('home')}
            />
            <ResultsPortal />
          </div>
        )}

        {/* Independent About and Support hubs. */}
        {activePage === 'about' && (
          <div>
            <PageHeaderBanner titleEn="About KSOL" titleHi="KSOL का परिचय" subtitleEn="Free online education, educator profile and learning opportunities." subtitleHi="निःशुल्क ऑनलाइन शिक्षा, शिक्षक परिचय और अध्ययन के अवसर।" badgeEn="Krishan Sir Online Learning" badgeHi="कृष्ण सर ऑनलाइन लर्निंग" icon={GraduationCap} onBackHome={() => navigateTo('home')} />
            <nav aria-label={language==='en'?'About sections':'परिचय अनुभाग'} className="mx-auto grid max-w-7xl grid-cols-2 gap-2 px-3 pt-3 sm:grid-cols-3 sm:px-6 lg:grid-cols-6">
              {[{id:'overview',en:'About KSOL',hi:'KSOL परिचय'},{id:'educator',en:'Educator',hi:'शिक्षक परिचय'},{id:'mission',en:'Vision & Mission',hi:'दृष्टि एवं उद्देश्य'},{id:'facilities',en:'Facilities',hi:'सुविधाएँ'},{id:'achievements',en:'Achievements',hi:'उपलब्धियाँ'},{id:'team',en:'Academic Team',hi:'शैक्षणिक टीम'}].map(item=><button key={item.id} type="button" aria-current={aboutPanel===item.id?'page':undefined} onClick={()=>navigateTo('about',item.id)} className={'min-h-10 rounded-lg border px-2 py-2 text-xs font-semibold '+(aboutPanel===item.id?'border-sky-900 bg-sky-900 text-white':'border-slate-200 bg-white text-sky-900 hover:bg-sky-50')}>{language==='en'?item.en:item.hi}</button>)}
            </nav>
            {(aboutPanel==='overview'||aboutPanel==='mission'||aboutPanel==='facilities'||aboutPanel==='team')&&<section className="mx-auto grid max-w-7xl gap-3 px-3 py-4 sm:grid-cols-2 sm:px-6">
              {(aboutPanel==='overview'||aboutPanel==='mission')&&<div className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-bold text-sky-900">{language==='en'?'Vision & Mission':'दृष्टि एवं उद्देश्य'}</h2><p className="mt-2 text-sm leading-relaxed text-slate-600">{language==='en'?(publishedConfig?.header?.aboutMissionEn||'Accessible, free bilingual learning resources and practice for school students and competitive exam learners.'):(publishedConfig?.header?.aboutMissionHi||'विद्यालयी विद्यार्थियों तथा प्रतियोगी परीक्षार्थियों के लिए सुलभ, निःशुल्क द्विभाषी अध्ययन सामग्री और अभ्यास।')}</p></div>}
              {(aboutPanel==='overview'||aboutPanel==='facilities')&&<div className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-bold text-sky-900">{language==='en'?'Learning Facilities':'शैक्षणिक सुविधाएँ'}</h2><div className="mt-3 flex flex-wrap gap-2">{[{id:'classes',en:'Classes',hi:'कक्षाएँ'},{id:'materials',en:'Study Materials',hi:'अध्ययन सामग्री'},{id:'tests',en:'Online Tests',hi:'ऑनलाइन टेस्ट'},{id:'exams',en:'Competitive Exams',hi:'प्रतियोगी परीक्षाएँ'},{id:'affairs',en:'Current Affairs',hi:'करेंट अफेयर्स'}].map(item=><button key={item.id} type="button" onClick={()=>navigateTo(item.id)} className="rounded-md bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100">{language==='en'?item.en:item.hi}</button>)}</div></div>}
              {aboutPanel==='team'&&<div className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="text-lg font-bold text-sky-900">{language==='en'?'Academic Team':'शैक्षणिक टीम'}</h2><p className="mt-2 text-sm text-slate-700">{(language==='en'?publishedConfig?.header?.aboutTeamEn:publishedConfig?.header?.aboutTeamHi)||TEACHER_INFO.name+' · '+TEACHER_INFO.designation}</p><button type="button" onClick={()=>navigateTo('about','educator')} className="mt-3 rounded-lg bg-sky-900 px-3 py-2 text-xs font-bold text-white">{language==='en'?'View educator profile':'शिक्षक परिचय देखें'}</button></div>}
            </section>}
            {(aboutPanel==='overview'||aboutPanel==='educator'||aboutPanel==='achievements')&&<AboutTeacher />}
          </div>
        )}
        {activePage === 'contact' && (
          <div>
            <PageHeaderBanner titleEn="Support Centre" titleHi="सहायता केंद्र" subtitleEn={publishedConfig?.header?.supportIntroEn||"Contact us for academic questions, account help, exam issues and feedback."} subtitleHi={publishedConfig?.header?.supportIntroHi||"शैक्षणिक प्रश्न, खाता सहायता, परीक्षा समस्या एवं सुझाव के लिए संपर्क करें।"} badgeEn="Student & Teacher Support" badgeHi="विद्यार्थी एवं शिक्षक सहायता" icon={HelpCircle} onBackHome={()=>navigateTo('home')} />
            <nav aria-label={language==='en'?'Support services':'सहायता सेवाएँ'} className="mx-auto grid max-w-7xl grid-cols-2 gap-2 px-3 py-3 sm:grid-cols-3 sm:px-6">
              {[{id:'help',en:'Technical Help & FAQ',hi:'तकनीकी सहायता व प्रश्नोत्तर'},{id:'examPolicy',en:'Exam & Result Support',hi:'परीक्षा एवं परिणाम सहायता'},{id:'feedback',en:'Feedback & Suggestions',hi:'सुझाव एवं प्रतिक्रिया'},{id:'grievance',en:'Complaint / Grievance',hi:'शिकायत निवारण'},{id:'accessibility',en:'Accessibility Support',hi:'सुगम्यता सहायता'}].map(item=><button key={item.id} type="button" onClick={()=>navigateTo(item.id)} className="min-h-10 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-sky-900 hover:bg-sky-100 sm:text-sm">{language==='en'?item.en:item.hi}</button>)}
            </nav>
            <ContactSection />
          </div>
        )}

        {/* Explore Other Pages Bottom Ribbon (shown on all dedicated subpages) */}
        {activePage !== 'home' && activePage !== 'admin' && activePage !== 'adminPreview' && (
          <div className="py-8 bg-slate-100 border-t border-slate-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <span className="text-xs font-semibold text-slate-600">
                  {language === 'en' ? 'Quick Switch to Other Portal Pages:' : 'अन्य पृष्ठों पर त्वरित जाएं:'}
                </span>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    onClick={() => navigateTo('home')}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-200 text-slate-800 text-xs font-semibold border border-slate-200 transition-colors"
                  >
                    {t('nav.home')}
                  </button>
                  <button
                    onClick={() => navigateTo('classes')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      activePage === 'classes' ? 'bg-sky-900 text-white border-sky-900' : 'bg-white hover:bg-slate-200 text-slate-800 border-slate-200'
                    }`}
                  >
                    {t('nav.classes')}
                  </button>
                  <button
                    onClick={() => navigateTo('tests')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      activePage === 'tests' ? 'bg-sky-900 text-white border-sky-900' : 'bg-white hover:bg-slate-200 text-slate-800 border-slate-200'
                    }`}
                  >
                    {t('nav.tests')}
                  </button>
                  <button
                    onClick={() => navigateTo('materials')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      activePage === 'materials' ? 'bg-sky-900 text-white border-sky-900' : 'bg-white hover:bg-slate-200 text-slate-800 border-slate-200'
                    }`}
                  >
                    {t('nav.materials')}
                  </button>
                  <button
                    onClick={() => navigateTo('exams')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      activePage === 'exams' ? 'bg-sky-900 text-white border-sky-900' : 'bg-white hover:bg-slate-200 text-slate-800 border-slate-200'
                    }`}
                  >
                    {language === 'en' ? 'Competitive Exams' : 'प्रतियोगी परीक्षाएँ'}
                  </button>
                  <button
                    onClick={() => navigateTo('affairs')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${activePage === 'affairs' ? 'bg-sky-900 text-white border-sky-900' : 'bg-white hover:bg-slate-200 text-slate-800 border-slate-200'}`}
                  >
                    {language === 'en' ? 'Current Affairs' : 'करेंट अफेयर्स'}
                  </button>

                  <button
                    onClick={() => navigateTo('about')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${activePage === 'about' ? 'bg-sky-900 text-white border-sky-900' : 'bg-white hover:bg-slate-200 text-slate-800 border-slate-200'}`}
                  >
                    {language === 'en' ? 'About' : 'परिचय'}
                  </button>
                  <button onClick={()=>navigateTo('contact')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${activePage==='contact'?'bg-sky-900 text-white border-sky-900':'bg-white hover:bg-slate-200 text-slate-800 border-slate-200'}`}>{language==='en'?'Support':'सहायता'}</button>
                </div>
              </div>
            </div>
          </div>
        )}
        <PublishedStudioRuntime config={publishedConfig}
          pageId={publishedCustomPage ? publishedCustomPage.id : activePage} />
      </main>

      {/* Footer */}
      {activePage !== 'admin' && activePage !== 'adminPreview' && <Footer onNavigate={navigateTo} />}

      {/* Global Search Modal */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onNavigate={navigateTo}
      />
      <AuthModal isOpen={isAuthOpen||requiresStudentGoogleVerification} onClose={(outcome = 'cancel') => { if(requiresStudentGoogleVerification&&outcome==='cancel')return;setIsAuthOpen(false); setTestLoginOutcome(previous => ({ sequence: previous.sequence + 1, outcome })); }} />
    </div>
  );
};

export default function App() {
  return (
    <LanguageProvider>
      <MainApp />
    </LanguageProvider>
  );
}