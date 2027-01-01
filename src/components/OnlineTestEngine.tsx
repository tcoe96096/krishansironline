import { TgtSstPractice, SstQuestionSign } from './TgtSstPractice';
import { requireSupabase } from '../lib/supabase';
import {examTargetLabel} from '../lib/teacherManagementValidation';
import {testSubjectLanguage,testContentDirection} from '../lib/testSubjectLanguage';
import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { OnlineTest, Question, StudentLoginDetails } from '../types';
import { summarizeTestAttempts, classifyAttemptError, isResumableAttempt } from '../services/testAttemptStatus';
import { publicHref } from '../data/publicInfo';
import { canRestoreExamAnswers, isSafeExamAnswerDraft } from '../utils/examSessionGuard';
import { getPublishedTestSummaries, getPublishedTestById, getMyTestAttempts, startTestAttempt, submitTestAttempt, examServerAutosaveEnabled, readTestAttemptDraft, saveTestAttemptDraft, finishTestAttemptDraft, type PublishedTestSummary, type PublishedTest, type TestAttempt } from '../services/testService';
import {
  Award,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  Bookmark,
  Download,
  Database,
  Search,
  Trash2,
  UserCheck,
  Sparkles,
  Check,
  Copy,
  Layers,
  HelpCircle,
  Eye,
  Eraser,
  Lock,
  ShieldCheck,
  LogOut,
  KeyRound,
  BarChart3,
  X,
  GraduationCap,
  BookOpen,
  Play,
  Trophy
} from 'lucide-react';


const ACTIVE_TEST_SESSION_KEY = 'krishan_sir_active_test_session';
const isHtetMissionTest = (test: OnlineTest) => test.audienceType==='competitive' && String(test.targetExam||'').toUpperCase()==='HTET' && String(test.chapter||'').startsWith('HTET Mission Success 2026');
type CatalogueTest = OnlineTest & { updatedAt?: string; questionCount:number };
const newestTime = (test: CatalogueTest) => Date.parse(test.updatedAt || '') || 0;
const EMPTY_TEST: OnlineTest = {
  id: '',
  title: { en: 'Select a published test', hi: 'प्रकाशित टेस्ट चुनें' },
  classLevel: '9',
  subject: 'History',
  chapter: '',
  durationMinutes: 30,
  totalMarks: 0,
  questions: [],
  instructions: { en: [], hi: [] },
};

interface PersistedTestSession {
  version: 2;
  ownerId: string;
  attemptId: string;
  serverDraftRevision?: number;
  testId: string;
  selectedAnswers: Record<number, number>;
  markedForReview: Record<number, boolean>;
  currentQuestionIndex: number;
  timeLeftSeconds: number;
  savedAt: number;
  questionLang: 'en' | 'hi';
  viewLayout: 'cbt' | 'all';
}

const readPersistedTestSession = (): PersistedTestSession | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ACTIVE_TEST_SESSION_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<PersistedTestSession>;
    if (
      !value || value.version !== 2 ||
      typeof value.ownerId !== 'string' || !value.ownerId ||
      typeof value.attemptId !== 'string' || !value.attemptId ||
      typeof value.testId !== 'string' || !value.testId ||
      Object.keys(value).some(key => !['version','ownerId','attemptId','serverDraftRevision','testId','selectedAnswers','markedForReview','currentQuestionIndex','timeLeftSeconds','savedAt','questionLang','viewLayout'].includes(key)) ||
      (value.serverDraftRevision !== undefined && (!Number.isSafeInteger(value.serverDraftRevision) || value.serverDraftRevision < 0)) ||
      typeof value.timeLeftSeconds !== 'number' || !Number.isFinite(value.timeLeftSeconds) || value.timeLeftSeconds < 0 ||
      typeof value.savedAt !== 'number' || !Number.isFinite(value.savedAt) ||
      (value.questionLang !== 'hi' && value.questionLang !== 'en') ||
      (value.viewLayout !== 'cbt' && value.viewLayout !== 'all') ||
      !isSafeExamAnswerDraft(value.selectedAnswers, value.markedForReview, value.currentQuestionIndex)
    ) {
      localStorage.removeItem(ACTIVE_TEST_SESSION_KEY);
      return null;
    }
    return value as PersistedTestSession;
  } catch {
    try { localStorage.removeItem(ACTIVE_TEST_SESSION_KEY); } catch { /* Storage unavailable. */ }
    return null;
  }
};

interface OnlineTestEngineProps {
  initialClassFilter?: string;
  initialTestId?: string;
  onRequestLogin: (testId?: string) => void;
  loginOutcome: { sequence: number; outcome: 'success' | 'cancel' };
}

const HTET_MISSION_TEST_ID = 'htet-2026-common-mock-test-01';
type HtetReviewPayload = { key: number[]; explanations: { en: string; hi: string }[]; answers: Record<string, number | null> };
function HtetMissionReview({ attemptId, studentId, questions, language }: { attemptId: string; studentId: string; questions: Question[]; language: string }) {
  const [review, setReview] = useState<{scope: string; data: HtetReviewPayload} | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const scope = studentId + ':' + attemptId;
  const count = questions.length;
  const hi = language === 'hi';
  useEffect(() => {
    let active = true;
    setReview(null); setFailed(false);
    async function load() {
      try {
        const db = requireSupabase();
        const [content, attempt] = await Promise.all([
          db.from('htet_mission_review_content').select('answer_key,explanations').eq('test_id', HTET_MISSION_TEST_ID).maybeSingle(),
          db.from('test_attempts').select('answers,status,score,submitted_at').eq('id', attemptId).eq('student_id', studentId).eq('test_id', HTET_MISSION_TEST_ID).maybeSingle()
        ]);
        if (content.error || attempt.error || !content.data || !attempt.data || !['submitted','expired'].includes(attempt.data.status) || attempt.data.score === null || !attempt.data.submitted_at) throw new Error('Review unavailable');
        const key = content.data.answer_key;
        const explanations = content.data.explanations;
        const answers = attempt.data.answers;
        if (!Array.isArray(key) || key.length !== count || !key.every((v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 4) || !Array.isArray(explanations) || explanations.length !== count || !explanations.every(v => v && typeof v.en === 'string' && typeof v.hi === 'string') || !answers || typeof answers !== 'object' || Array.isArray(answers)) throw new Error('Invalid review');
        if (active) setReview({scope, data:{key,explanations,answers}});
      } catch { if (active) setFailed(true); }
    }
    void load();
    return () => { active = false; };
  }, [attemptId,studentId,count,scope,retry]);
  if (!review || review.scope !== scope) return <section className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-700">{failed ? <>{hi?'उत्तर समीक्षा अभी उपलब्ध नहीं है।':'Answer review is currently unavailable.'} <button type="button" onClick={()=>setRetry(v=>v+1)} className="ml-2 font-bold text-purple-700">{hi?'पुनः प्रयास करें':'Retry'}</button></> : (hi?'उत्तर समीक्षा प्राप्त की जा रही है…':'Retrieving your answer review…')}</section>;
  return <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-5">
    <h3 className="text-lg font-bold text-purple-950">{hi?'विस्तृत उत्तर एवं समाधान':'Detailed answers and explanations'}</h3>
    {questions.map((q,i) => {
      const correct=review.data.key[i], picked=review.data.answers[String(i)];
      const options=hi?q.options.hi:q.options.en;
      return <article key={q.id||i} className="rounded-xl border border-slate-200 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold"><span>Q{i+1}</span><span className={picked===correct?'text-emerald-700':picked==null?'text-slate-500':'text-red-700'}>{picked===correct?(hi?'सही':'Correct'):picked==null?(hi?'छोड़ा गया':'Skipped'):(hi?'गलत':'Incorrect')}</span></div>
        <p className="whitespace-pre-line text-sm font-bold text-slate-900">{hi?q.question.hi:q.question.en}</p>
        {options.map((option,j)=><div key={j} className={'rounded-lg border p-2 text-sm '+(j===correct?'border-emerald-300 bg-emerald-50 text-emerald-950':j===picked?'border-red-300 bg-red-50 text-red-950':'border-slate-200 text-slate-700')}><span>{String.fromCharCode(65+j)}. {option}</span>{j===correct&&<span className="ml-2 font-bold">{hi?'✓ सही उत्तर':'✓ Correct answer'}</span>}{j===picked&&<span className="ml-2 font-bold">{hi?'आपका उत्तर':'Your answer'}</span>}</div>)}
        <p className="whitespace-pre-line rounded-lg bg-purple-50 p-3 text-sm text-purple-950"><b>{hi?'व्याख्या: ':'Explanation: '}</b>{hi?review.data.explanations[i].hi:review.data.explanations[i].en}</p>
      </article>;
    })}
  </section>;
}

export const OnlineTestEngine: React.FC<OnlineTestEngineProps> = ({ initialClassFilter, initialTestId, onRequestLogin, loginOutcome }) => {
  const { language } = useLanguage();
  const { user, profile, loading: authLoading, profileLoading, signOut } = useAuth();

  useEffect(() => {
    const updateNetworkStatus = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', updateNetworkStatus);
    window.addEventListener('offline', updateNetworkStatus);
    return () => {
      window.removeEventListener('online', updateNetworkStatus);
      window.removeEventListener('offline', updateNetworkStatus);
    };
  }, []);

  const [databaseTests, setDatabaseTests] = useState<CatalogueTest[]>([]);
  const [isOnline, setIsOnline] = useState<boolean>(() => typeof navigator === 'undefined' ? true : navigator.onLine);
  const [testSearch, setTestSearch] = useState('');
  const [dismissedLink, setDismissedLink] = useState<string | undefined>();
  const focusedTestId = initialTestId && dismissedLink !== initialTestId ? initialTestId : undefined;
  useEffect(() => { setDismissedLink(undefined); }, [initialTestId]);
  const [testClassFilter, setTestClassFilter] = useState(initialClassFilter || 'all');
  const [catalogueScope, setCatalogueScope] = useState<'my' | 'all'>('all');
  const [testChapterFilter, setTestChapterFilter] = useState('all');
  const [catalogueSort, setCatalogueSort] = useState('latest');
  const [schoolPage, setSchoolPage] = useState(1);
  const [competitivePage, setCompetitivePage] = useState(1);
  const [mobileCatalogue, setMobileCatalogue] = useState<'competitive'|'school'>('competitive');
  const [schoolGroup, setSchoolGroup] = useState('all');
  const [competitiveGroup, setCompetitiveGroup] = useState('all');
  const [catalogueRetry, setCatalogueRetry] = useState(0);
  const cataloguePageSize = 12;
  const catalogueEn = language === 'en';
  const [testSubjectFilter, setTestSubjectFilter] = useState('all');
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [catalogueError, setCatalogueError] = useState('');
  // Registered category is a preference, not a test access restriction.
  // Only database-published tests are exposed in the portal. Legacy local question
  // banks contain answer keys and must never be bundled into this student-facing route.
  const matchesPreferredCategory=(test:OnlineTest)=>{
    if(!profile)return false;
    if(test.audienceType==='competitive'){
      const targets=[profile.target_exam,...(profile.additional_target_exams||[])].filter(Boolean).map(x=>String(x).trim().toLowerCase());
      return profile.learner_type==='competitive'&&!!test.targetExam&&targets.includes(test.targetExam.trim().toLowerCase());
    }
    return (!profile.learner_type||profile.learner_type==='school')&&String(profile.class_level)===String(test.classLevel);
  };
  const eligibleForTest=(test:OnlineTest)=>!!user&&!!profile&&profile.user_id===user.id&&databaseTests.some(t=>t.id===test.id);
  const catalogueGroup=(test:OnlineTest)=>test.audienceType==='competitive'?'Exam: '+(test.targetExam||'Competitive'):String(test.classLevel);
  const availableTests = user && profile
    ? databaseTests.filter(matchesPreferredCategory)
    : databaseTests;
  const myClassScope = !!user && !!profile && catalogueScope === 'my';
  const catalogueBase = focusedTestId ? databaseTests.filter(test => test.id === focusedTestId) : myClassScope ? availableTests : databaseTests;
  const myExamScope=myClassScope&&profile?.learner_type==='competitive';
  const effectiveClassFilter = focusedTestId || (myClassScope&&!myExamScope) ? 'all' : testClassFilter;
  const classTests = catalogueBase.filter(test => effectiveClassFilter === 'all' || catalogueGroup(test) === effectiveClassFilter);
  const subjectTests = classTests.filter(test => focusedTestId || testSubjectFilter === 'all' || test.subject === testSubjectFilter);
  const filteredTests = subjectTests.filter(test => {
    const query = testSearch.trim().toLowerCase();
    const matchesQuery = !query || [test.title.hi, test.title.en, test.subject, test.chapter, catalogueGroup(test), examTargetLabel(test.targetExam||'')].join(' ').toLowerCase().includes(query);
    return !!focusedTestId || (matchesQuery && (testChapterFilter === 'all' || test.chapter === testChapterFilter));
  }).sort((a, b) => {
    if (catalogueSort === 'duration') return a.durationMinutes - b.durationMinutes;
    if (catalogueSort === 'marks') return b.totalMarks - a.totalMarks;
    if (catalogueSort === 'title') return (catalogueEn ? a.title.en : a.title.hi).localeCompare(catalogueEn ? b.title.en : b.title.hi, catalogueEn ? 'en' : 'hi');
    if(catalogueSort==='latest')return newestTime(b)-newestTime(a)||a.id.localeCompare(b.id);
    return String(a.classLevel).localeCompare(String(b.classLevel), undefined, { numeric: true });
  });
  const testClassOptions = [...new Set(catalogueBase.map(catalogueGroup))].sort((a, b) => Number(b.startsWith('Exam: '))-Number(a.startsWith('Exam: ')) || a.localeCompare(b, undefined, { numeric: true }));
  const testSubjectOptions = [...new Set(classTests.map(test => test.subject))].sort();
  const testChapterOptions = [...new Set(subjectTests.map(test => test.chapter).filter(Boolean))].sort();
  const competitiveTests = filteredTests.filter(test=>test.audienceType==='competitive');
  const schoolTests = filteredTests.filter(test=>test.audienceType!=='competitive');
  // Render only the selected audience on both desktop and mobile, including empty results.
  const catalogueKinds: ('competitive'|'school')[] = focusedTestId
    ? (competitiveTests.length ? ['competitive'] : schoolTests.length ? ['school'] : [])
    : effectiveClassFilter !== 'all'
      ? [effectiveClassFilter.startsWith('Exam: ') ? 'competitive' : 'school']
      : myClassScope ? [myExamScope ? 'competitive' : 'school'] : ['competitive','school'];
  const singleCatalogue = catalogueKinds.length === 1;
  const visibleMobileCatalogue = singleCatalogue ? catalogueKinds[0] : competitiveTests.length===0&&schoolTests.length>0?'school':schoolTests.length===0&&competitiveTests.length>0?'competitive':mobileCatalogue;
  const resetPages = () => { setCompetitivePage(1); setSchoolPage(1); };
  const resetGroups = () => { setCompetitiveGroup('all'); setSchoolGroup('all'); resetPages(); };
  const resetCatalogueFilters = () => {
    setTestSearch(''); setTestClassFilter('all'); setTestSubjectFilter('all');
    setTestChapterFilter('all'); setCatalogueSort('latest'); resetGroups();
  };
  useEffect(() => {
    setTestClassFilter(initialClassFilter || 'all');
    setTestSubjectFilter('all'); setTestChapterFilter('all'); resetGroups();
    setCatalogueScope('all');
  }, [initialClassFilter]);
  useEffect(() => {
    setTestSubjectFilter('all'); setTestChapterFilter('all'); resetGroups();
  }, [user?.id, profile?.class_level]);
  useEffect(() => {
    resetGroups();
  }, [testSearch, effectiveClassFilter, testSubjectFilter, testChapterFilter, catalogueSort, catalogueScope]);
  // Browser storage is a recovery aid only; the authenticated profile and database attempt remain authoritative.
  const [restoredSession, setRestoredSession] = useState<PersistedTestSession | null>(() => readPersistedTestSession());
  const restoredTest = databaseTests.find((test) => test.id === restoredSession?.testId) || EMPTY_TEST;
  const elapsedWhileAway = restoredSession
    ? Math.max(0, Math.floor((Date.now() - restoredSession.savedAt) / 1000))
    : 0;
  const [selectedTest, setSelectedTest] = useState<OnlineTest>(restoredTest);
  const selectionRef=useRef(selectedTest.id);selectionRef.current=selectedTest.id;
  const engineMounted=useRef(false);
  useEffect(()=>{engineMounted.current=true;return()=>{engineMounted.current=false;};},[]);
  const isDatabaseTest = databaseTests.some((test) => test.id === selectedTest.id);

  // Test duration follows the selected assessment. Time spent away is deducted on resume.
  const TOTAL_TEST_MINUTES = selectedTest.durationMinutes;
  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number>(() =>
    restoredSession
      ? Math.max(0, restoredSession.timeLeftSeconds - elapsedWhileAway)
      : restoredTest.durationMinutes * 60
  );

  // Restore student details only when an unfinished test session exists.
  const [studentDetails, setStudentDetails] = useState<StudentLoginDetails | null>(null);

  const [loginForm, setLoginForm] = useState<StudentLoginDetails>({
    mobile: '',
    studentName: '',
    studentClass: `${restoredTest.classLevel}th`,
    rollNo: '',
    school: 'Govt Girls High School, Dhanger',
    otherSchool: '',
  });

  const [loginError, setLoginError] = useState<string>('');

  // Test Execution State
  const [isTestActive, setIsTestActive] = useState<boolean>(false);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(() =>
    restoredSession
      ? Math.min(Math.max(0, restoredSession.currentQuestionIndex), Math.max(0, restoredTest.questions.length - 1))
      : 0
  );
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>(
    () => ({})
  );
  const [markedForReview, setMarkedForReview] = useState<Record<number, boolean>>(
    () => ({})
  );
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [autoSubmitPending, setAutoSubmitPending] = useState(false);
  const [preferredQuestionLang, setQuestionLang] = useState<'en' | 'hi'>(() => restoredSession?.questionLang || 'hi');
  const subjectLanguage=testSubjectLanguage(selectedTest?.subject);
  const englishOnlyTest = subjectLanguage?.slot==='en';
  const questionLang: 'en' | 'hi' = subjectLanguage?.slot || preferredQuestionLang;
  const allowedAttempts = Math.max(1, Number(selectedTest.attemptLimit || 1));
  const attemptLimitMessageHi = `आप इस परीक्षा के सभी निर्धारित प्रयास पूरे कर चुके हैं। इस टेस्ट के लिए अधिकतम ${allowedAttempts} प्रयास अनुमत हैं।`;
  const attemptLimitMessageEn = `You have used all allowed attempts for this test. A maximum of ${allowedAttempts} attempts are permitted.`;
  const isAttemptLimitMessage = (message: string) => message.includes('निर्धारित प्रयास पूरा') || message.includes('allowed attempt');
  const displayLoginError = isAttemptLimitMessage(loginError) ? (catalogueEn ? attemptLimitMessageEn : attemptLimitMessageHi) : loginError;
  const [viewLayout, setViewLayout] = useState<'cbt' | 'all'>(() => restoredSession?.viewLayout || 'cbt');
  const [showAttemptSummaryModal, setShowAttemptSummaryModal] = useState<boolean>(false);
  const [showMobilePalette, setShowMobilePalette] = useState<boolean>(false);
  const [localAnswersSaved, setLocalAnswersSaved] = useState(false);
  const [serverDraftRevision, setServerDraftRevision] = useState<number | undefined>();
  const [serverDraftStatus, setServerDraftStatus] = useState<'pending' | 'saved' | 'conflict'>('pending');
  const draftSync = useRef<{ attemptId: string; revision: number | undefined; acknowledged: string | null; busy: boolean; blocked: boolean } | null>(null);
  const flushDraftRef = useRef<(() => Promise<void>) | null>(null);
  const latestDraftAnswers = useRef(selectedAnswers);
  latestDraftAnswers.current = selectedAnswers;
  const [largeExamText, setLargeExamText] = useState(false);
  const fullscreenOwned = useRef(false);
  const deadlineClock = useRef<{ expiresAt: number; wallStart: number; serverStart: number; monotonicStart: number } | null>(null);
  const serverTimeSample = useRef<{ attemptId: string; serverNow: number; wallNow: number; monoNow: number } | null>(null);
  const selectedTestEffectInitialized = useRef(false);

  const [activeAttempt, setActiveAttempt] = useState<TestAttempt | null>(null);
  const [serverResult, setServerResult] = useState<TestAttempt | null>(null);
  // Never display or submit an attempt under a different catalogue selection.
  const matchingActiveAttempt = !!user && activeAttempt?.student_id === user.id &&
    activeAttempt.test_id === selectedTest.id && activeAttempt.status === 'in_progress';
  const examFocusActive = !!studentDetails && matchingActiveAttempt && isTestActive && !isSubmitted;
  useEffect(() => {
    if (!examFocusActive) return;
    document.body.classList.add('exam-mode-active');
    const warnBeforeLeave = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warnBeforeLeave);
    return () => {
      document.body.classList.remove('exam-mode-active');
      window.removeEventListener('beforeunload', warnBeforeLeave);
      if (fullscreenOwned.current && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      fullscreenOwned.current = false;
    };
  }, [examFocusActive]);
  const toggleExamFullscreen = async () => {
    try {
      if (document.fullscreenElement) { await document.exitFullscreen(); fullscreenOwned.current = false; }
      else if (document.fullscreenEnabled) { await document.documentElement.requestFullscreen(); fullscreenOwned.current = true; }
    } catch { /* Unsupported or denied: compact layout remains usable. */ }
  };
  const matchingServerResult = !!user && serverResult?.student_id === user.id &&
    serverResult.test_id === selectedTest.id && serverResult.status !== 'in_progress';
  useEffect(() => {
    if (activeAttempt && (activeAttempt.test_id !== selectedTest.id || activeAttempt.student_id !== user?.id)) {
      setActiveAttempt(null);
      setIsTestActive(false);
      setAutoSubmitPending(false);
      setShowAttemptSummaryModal(false);
    }
    if (serverResult && (serverResult.test_id !== selectedTest.id || serverResult.student_id !== user?.id)) {
      setServerResult(null);
      setIsSubmitted(false);
    }
  }, [selectedTest.id, user?.id, activeAttempt, serverResult]);
  const [catalogueStartIntent, setCatalogueStartIntent] = useState<{ testId: string; owner: string } | null>(null);
  const [pendingGuestTest, setPendingGuestTest] = useState<{ id: string; requestedAt: number } | null>(null);
  const startAccount = useRef(user?.id);
  startAccount.current = user?.id;
  const [catalogueActionMessage, setCatalogueActionMessage] = useState('');
  const catalogueStartGuard = useRef(false);
  const appliedDeepLink = useRef('');
  const signupDeepLink = useRef('');
  useEffect(() => {
    if (!focusedTestId) { signupDeepLink.current = ''; return; }
    if (authLoading || profileLoading || catalogueLoading || catalogueError || isTestActive || restoredSession || (user && profile) || signupDeepLink.current === focusedTestId) return;
    if (!databaseTests.some(test => test.id === focusedTestId)) return;
    signupDeepLink.current = focusedTestId;
    onRequestLogin(focusedTestId);
  }, [focusedTestId, authLoading, profileLoading, catalogueLoading, catalogueError, isTestActive, restoredSession, user, profile, databaseTests, onRequestLogin]);
  useEffect(() => {
    setCatalogueStartIntent(null);
    setCatalogueActionMessage('');
  }, [user?.id, profile?.class_level]);
  // Catalogue badges are advisory; the existing server start/submit checks remain authoritative.
  const [catalogueHistory, setCatalogueHistory] = useState<{ owner: string; status: 'loading' | 'ready' | 'error'; attempts: TestAttempt[] } | null>(null);
  const catalogueUserId = user?.id;
  useEffect(() => {
    if (!catalogueUserId || authLoading || isTestActive) return;
    let current = true;
    setCatalogueHistory({ owner: catalogueUserId, status: 'loading', attempts: [] });
    void getMyTestAttempts().then(rows => {
      if (current) setCatalogueHistory({
        owner: catalogueUserId, status: 'ready',
        attempts: rows.filter(row => row.student_id === catalogueUserId),
      });
    }).catch(() => {
      if (current) setCatalogueHistory({ owner: catalogueUserId, status: 'error', attempts: [] });
    });
    return () => { current = false; };
  }, [catalogueUserId, authLoading, isTestActive, isSubmitted, catalogueRetry]);
  const ownCatalogueHistory = catalogueUserId && !authLoading && catalogueHistory?.owner === catalogueUserId ? catalogueHistory : null;
  // Prevent timer and manual-submit events from sending duplicate RPC requests.
  const submissionInFlight = useRef(false);

  const [submissionStatus, setSubmissionStatus] = useState<{
    loading: boolean;
    success?: boolean;
    message?: string;
  }>({ loading: false });

  const displaySubmissionMessage = isAttemptLimitMessage(submissionStatus.message || '') ? (questionLang === 'hi' ? attemptLimitMessageHi : attemptLimitMessageEn) : submissionStatus.message;

  // Load published test content from Supabase. Answer keys never enter the browser.
  useEffect(() => {
    let active = true;
    const loadPublishedTests = async () => {
      try {
        setCatalogueLoading(true);
        setCatalogueError('');
        const rows = await getPublishedTestSummaries();
        const mapped: CatalogueTest[] = rows.map((test: PublishedTestSummary) => ({
          id: test.id,
          updatedAt: test.updated_at,
          title: test.title,
          classLevel: (test.class_level||'competitive') as OnlineTest['classLevel'],
          audienceType:test.audience_type||'school',targetExam:test.target_exam,
          subject: test.subject as OnlineTest['subject'],
          chapter: test.chapter,
          durationMinutes: test.duration_minutes,
          totalMarks: Number(test.total_marks),
          attemptLimit: Number(test.attempt_limit || 1),
          questions: [],
          questionCount:test.question_count,
          instructions: {
            en: ['Read each question carefully.', 'Submit your answers before the timer ends.'],
            hi: ['प्रत्येक प्रश्न ध्यानपूर्वक पढ़ें।', 'समय समाप्त होने से पहले अपने उत्तर जमा करें।'],
          },
        }));
        if (active) setDatabaseTests(mapped);
      } catch (error) {
        if (active) setCatalogueError(error instanceof Error ? error.message : 'Published tests could not be loaded.');
      } finally {
        if (active) setCatalogueLoading(false);
      }
    };
    void loadPublishedTests();
    return () => { active = false; };
  }, [catalogueRetry]);

  // Keep the selected assessment inside the authenticated student's published class catalogue.
  useEffect(() => {
    if (!isTestActive && !catalogueStartGuard.current && !catalogueLoading && user && profile && databaseTests.length > 0 &&
        !databaseTests.some((test) => test.id === selectedTest.id)) {
      setSelectedTest(databaseTests[0]);
    }
  }, [catalogueLoading, user?.id, profile?.class_level, databaseTests, selectedTest.id]);

  // Deep links from Student Dashboard / Mock Test Series select the requested published test.
  // Published tests in every category may be opened via deep link.
  useEffect(() => {
    if (!initialTestId) { appliedDeepLink.current = ''; return; }
    if (catalogueLoading || authLoading || profileLoading || isTestActive || restoredSession || catalogueStartIntent || pendingGuestTest || catalogueStartGuard.current) return;
    const linkKey = (user?.id || 'visitor') + ':' + initialTestId;
    if (appliedDeepLink.current === linkKey) return;
    const match = databaseTests.find((test) => test.id === initialTestId);
    if (match) {
      appliedDeepLink.current = linkKey;
      if (selectedTest.id !== match.id) setSelectedTest(match);
    }
  }, [initialTestId, catalogueLoading, availableTests, selectedTest.id, user?.id, authLoading, profileLoading, isTestActive, restoredSession, catalogueStartIntent, pendingGuestTest]);

  // Select the first published database test for visitors when no class filter is supplied.
  useEffect(() => {
    if (!catalogueLoading && !user && !initialClassFilter && !initialTestId && !selectedTest.id && databaseTests.length > 0) {
      setSelectedTest(databaseTests[0]);
    }
  }, [catalogueLoading, user?.id, initialClassFilter, initialTestId, databaseTests, selectedTest.id]);

  // Preserve a saved session while the published database catalogue is loading.
  // A matching authenticated database attempt is still required before answers are restored.
  useEffect(() => {
    if (restoredSession && restoredSession.testId !== selectedTest.id) return;
    if (restoredSession && restoredSession.testId === selectedTest.id) {
      selectedTestEffectInitialized.current = true;
      return;
    }
    if (!selectedTestEffectInitialized.current) selectedTestEffectInitialized.current = true;

    setTimeLeftSeconds(selectedTest.durationMinutes * 60);
    setIsTestActive(false);
    setIsSubmitted(false);
    setSelectedAnswers({});
    setMarkedForReview({});
    setCurrentQuestionIndex(0);
    setShowMobilePalette(false);
    const expectedClass = `${selectedTest.classLevel}th`;
    setLoginForm((prev) => ({ ...prev, studentClass: expectedClass }));
    // The authenticated profile, not catalogue selection, owns student identity.
  }, [selectedTest.id, selectedTest.durationMinutes, selectedTest.classLevel]);

  // Select the saved assessment once the published catalogue is available.
  useEffect(() => {
    if (!restoredSession || catalogueLoading || authLoading) return;
    if (restoredSession.ownerId !== user?.id) { setRestoredSession(null); return; }
    const match = databaseTests.find((test) => test.id === restoredSession.testId);
    if (match) {
      if (selectedTest.id !== match.id) setSelectedTest(match);
    } else {
      localStorage.removeItem(ACTIVE_TEST_SESSION_KEY);
      setRestoredSession(null);
    }
  }, [restoredSession, catalogueLoading, databaseTests, selectedTest.id, authLoading, user?.id]);

  // Do not override a saved in-progress test after a refresh.
  useEffect(() => {
    if (restoredSession || initialTestId || catalogueStartIntent || pendingGuestTest || catalogueStartGuard.current || isTestActive) return;
    if (initialClassFilter) {
      const match = availableTests.find((t) => t.classLevel === initialClassFilter);
      if (match) {
        setSelectedTest(match);
      }
    }
  }, [initialClassFilter, initialTestId, restoredSession, databaseTests, user?.id, profile?.class_level]);


  // Auto-save every active attempt locally for refresh/tab-close recovery.
  // savedAt is refreshed with the countdown so time away can be deducted on resume.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!isTestActive || isSubmitted || !studentDetails || !matchingActiveAttempt || !activeAttempt || !user) {
      if (isSubmitted) {
        localStorage.removeItem(ACTIVE_TEST_SESSION_KEY);
        localStorage.removeItem('krishan_sir_active_student');
      }
      return;
    }

    const session: PersistedTestSession = {
      version: 2,
      ownerId: user.id,
      attemptId: activeAttempt.id,
      serverDraftRevision,
      testId: selectedTest.id,
      selectedAnswers,
      markedForReview,
      currentQuestionIndex,
      timeLeftSeconds,
      savedAt: Date.now(),
      questionLang,
      viewLayout,
    };

    try {
      localStorage.setItem(ACTIVE_TEST_SESSION_KEY, JSON.stringify(session));
      setLocalAnswersSaved(true);
    } catch (error) {
      setLocalAnswersSaved(false);
      console.warn('Could not auto-save this test attempt in this browser.', error);
    }
  }, [
    selectedTest.id,
    studentDetails,
    selectedAnswers,
    markedForReview,
    currentQuestionIndex,
    timeLeftSeconds,
    questionLang,
    viewLayout,
    isTestActive,
    isSubmitted,
    activeAttempt?.id,
    matchingActiveAttempt,
    user?.id,
    serverDraftRevision,
  ]);

  // The preview-only draft channel is serialized per attempt. A stale writer never
  // overwrites another device's revision; local recovery remains available on network loss.
  useEffect(() => {
    if (!examServerAutosaveEnabled || !examFocusActive || !activeAttempt || !isOnline) return;
    const context = draftSync.current;
    if (!context || context.attemptId !== activeAttempt.id) return;
    let cancelled = false;
    const flush = async () => {
      if (cancelled || context.busy || context.blocked || submissionInFlight.current || timeLeftSeconds <= 0 || !navigator.onLine) return;
      const payload = {...latestDraftAnswers.current};
      const snapshot = JSON.stringify(payload);
      if (context.acknowledged === snapshot) return;
      context.busy = true;
      try {
        if (context.revision === undefined) {
          const remote = await readTestAttemptDraft(context.attemptId);
          if (cancelled || draftSync.current !== context) return;
          // An unknown revision may only be adopted if no remote draft exists or
          // its exact answers match. Never overwrite a different device blindly.
          if (remote.revision > 0 && JSON.stringify(remote.answers) !== snapshot) {
            context.blocked = true; setServerDraftStatus('conflict'); return;
          }
          context.revision = remote.revision;
          if (remote.revision > 0) {
            context.acknowledged = snapshot; setServerDraftRevision(remote.revision);
            setServerDraftStatus(JSON.stringify(latestDraftAnswers.current) === snapshot ? 'saved' : 'pending'); return;
          }
        }
        const ack = await saveTestAttemptDraft(context.attemptId, payload, context.revision);
        if (cancelled || draftSync.current !== context) return;
        if (ack.conflict) {
          const remote = await readTestAttemptDraft(context.attemptId);
          if (cancelled || draftSync.current !== context) return;
          if (JSON.stringify(remote.answers) !== snapshot) { context.blocked = true; setServerDraftStatus('conflict'); return; }
          context.revision = remote.revision;
        } else context.revision = ack.revision;
        context.acknowledged = snapshot;
        setServerDraftRevision(context.revision);
        setServerDraftStatus(JSON.stringify(latestDraftAnswers.current) === snapshot ? 'saved' : 'pending');
      } catch { if (!cancelled && draftSync.current === context) setServerDraftStatus('pending'); }
      finally { context.busy = false; }
    };
    // Save each changed answer promptly; the interval is a fallback for busy/offline saves.
    flushDraftRef.current = flush;
    const first = window.setTimeout(() => void flush(), 120);
    const interval = window.setInterval(() => void flush(), 1500);
    const onFocus = () => void flush();
    window.addEventListener('focus', onFocus);
    // Best-effort sync on tab visibility changes; the deadline and server revision
    // checks still govern every write. A closing browser cannot guarantee delivery.
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      cancelled = true;
      if (flushDraftRef.current === flush) flushDraftRef.current = null;
      window.clearTimeout(first);
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [examFocusActive, activeAttempt?.id, isOnline, timeLeftSeconds <= 0]);

  useEffect(() => {
    if (!examServerAutosaveEnabled || !examFocusActive || draftSync.current?.blocked) return;
    if (draftSync.current?.acknowledged !== JSON.stringify(selectedAnswers)) {
      setServerDraftStatus('pending');
      void flushDraftRef.current?.();
    }
  }, [examFocusActive, selectedAnswers]);

  // Reconcile with the database-issued deadline, including after a backgrounded tab.
  const remainingUntilDeadline = () => {
    const clock = deadlineClock.current;
    if (!clock) return timeLeftSeconds;
    const estimatedNow = clock.serverStart + Math.max(0, Date.now() - clock.wallStart, performance.now() - clock.monotonicStart);
    return Math.max(0, Math.ceil((clock.expiresAt - estimatedNow) / 1000));
  };
  useEffect(() => {
    if (!examFocusActive || !activeAttempt) { deadlineClock.current = null; return; }
    const expiresAt = Date.parse(activeAttempt.expires_at);
    if (!Number.isFinite(expiresAt)) { setTimeLeftSeconds(0); return; }
    const sample = serverTimeSample.current;
    const wallStart = Date.now(), monotonicStart = performance.now();
    const serverStart = sample?.attemptId === activeAttempt.id ? sample.serverNow + Math.max(0, wallStart - sample.wallNow, monotonicStart - sample.monoNow) : wallStart;
    deadlineClock.current = { expiresAt, wallStart, monotonicStart, serverStart };
    const tick = () => setTimeLeftSeconds(prev => Math.min(prev, remainingUntilDeadline()));
    tick();
    const timer = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    window.addEventListener('pageshow', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
      window.removeEventListener('pageshow', tick);
      deadlineClock.current = null;
    };
  }, [examFocusActive, activeAttempt?.id, activeAttempt?.expires_at]);
  useEffect(() => {
    if (examFocusActive && timeLeftSeconds <= 0 && !autoSubmitPending) void handleSubmitQuiz(true);
  }, [examFocusActive, timeLeftSeconds, autoSubmitPending]);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Questions List
  const questionsList: Question[] = selectedTest.questions || [];

  const totalQuestions = questionsList.length;
  const attemptedCount = Object.keys(selectedAnswers).length;
  const reviewCount = Object.values(markedForReview).filter(Boolean).length;
  const unattemptedCount = totalQuestions - attemptedCount;

  // Derive test identity from the canonical database profile, not editable browser metadata.
  useEffect(() => {
    if (authLoading || profileLoading) return;
    if (!user) {
      setStudentDetails(null);
      setIsTestActive(false);
      return;
    }
    if (!profile || profile.user_id !== user.id) {
      setStudentDetails(null);
      setIsTestActive(false);
      setLoginError('');
      return;
    }
    const competitive=profile.learner_type==='competitive';
    const studentClass = competitive?(profile.target_exam||'Competitive'):profile.class_level?`${profile.class_level}th`:profile.course||profile.learning_interest||'General learner';
    if (!profile.student_name.trim()) {
      setStudentDetails(null);
      setIsTestActive(false);
      setLoginError('आपके विद्यार्थी प्रोफाइल का विवरण अधूरा है। कृपया स्कूल प्रशासन से संपर्क करें।');
      return;
    }
    const details: StudentLoginDetails = {
      mobile: user.phone || String(user.user_metadata?.mobile_number || ''),
      studentName: profile.student_name,
      studentClass,
      rollNo: profile.roll_no || '',
      school: profile.school_name || '',
      otherSchool: '',
    };
    setStudentDetails(details);
    setLoginForm(details);
    setLoginError('');
  }, [user, profile, authLoading, profileLoading]);

  const handleStudentLogin = async () => {
    setLoginError('');
    if (!user || !studentDetails || !profile || profile.user_id !== user.id) {
      onRequestLogin(selectedTest.id);
      return;
    }
    if (!eligibleForTest(selectedTest)) {
      setLoginError('यह प्रकाशित टेस्ट उपलब्ध नहीं है।');
      return;
    }
    try {
      setSubmissionStatus({ loading: true, message: 'Database से परीक्षा अनुमति जाँची जा रही है...' });
      // Give students a clear message when all configured attempts are used.
      // An in-progress attempt remains resumable.
      const previousAttempts = await getMyTestAttempts();
      if (!engineMounted.current || startAccount.current !== user.id || selectionRef.current !== selectedTest.id) { setSubmissionStatus({loading:false}); return; }
      const thisTestAttempts = previousAttempts.filter((item) => item.test_id === selectedTest.id && item.student_id === user.id);
      const hasInProgressAttempt = thisTestAttempts.some(item => isResumableAttempt(item));
      const summary = summarizeTestAttempts(thisTestAttempts, allowedAttempts);
      setCatalogueHistory({owner:user.id,status:'ready',attempts:previousAttempts.filter(row=>row.student_id===user.id)});
      if (thisTestAttempts.length >= Math.max(1, Number(selectedTest.attemptLimit || 1)) && !hasInProgressAttempt) {
        setSubmissionStatus({ loading: false, success: false, message: '' });
        setLoginError(catalogueEn ? attemptLimitMessageEn : attemptLimitMessageHi);
        return;
      }
      // Resolve the selected published question version before allocating a timed attempt.
      const summaryRow=databaseTests.find(t=>t.id===selectedTest.id);
      if(!summaryRow)throw Error('Published test unavailable.');
      const test:PublishedTest=await getPublishedTestById(selectedTest.id);
      if(!engineMounted.current||startAccount.current!==user.id||selectionRef.current!==selectedTest.id){setSubmissionStatus({loading:false});return;}
      if(test.updated_at!==summaryRow.updatedAt||test.questions.length!==summaryRow.questionCount||
         test.duration_minutes!==summaryRow.durationMinutes||Number(test.total_marks)!==summaryRow.totalMarks||
         Number(test.attempt_limit||1)!==summaryRow.attemptLimit||(test.class_level||'competitive')!==summaryRow.classLevel||
         (test.audience_type||'school')!==summaryRow.audienceType||(test.target_exam??null)!==(summaryRow.targetExam??null)||test.subject!==summaryRow.subject)
        throw Error('Published test changed. Refresh before starting.');
      const loadedTest:OnlineTest={...summaryRow,questions:test.questions.map((question) => ({
            id: question.id,
            question: question.question,
            options: question.options,
            correctAnswer: -1,
            explanation: question.explanation || { en: '', hi: '' },
            chapter: question.chapter || test.chapter,
            marks: question.marks ?? 1,
            type: question.type ?? 'mcq',
          }))};
      if(!loadedTest.questions.length)throw Error('Published test content unavailable.');
      const attempt = await startTestAttempt(selectedTest.id);
      if (!engineMounted.current || startAccount.current !== user.id || selectionRef.current!==selectedTest.id) { setSubmissionStatus({loading:false}); return; }
      if (attempt.student_id !== user.id || attempt.test_id !== selectedTest.id || attempt.status !== 'in_progress' || Date.parse(attempt.expires_at) <= Date.now()) {
        setSubmissionStatus({loading:false,success:false});
        setLoginError(catalogueEn ? 'No active attempt was returned. Please try again.' : 'सक्रिय परीक्षा उपलब्ध नहीं हुई। पुनः प्रयास करें।');
        return;
      }
      setSelectedTest(loadedTest);
      setActiveAttempt(attempt);
      setServerResult(null);
      const remaining = Math.max(0, Math.ceil((new Date(attempt.expires_at).getTime() - Date.now()) / 1000));
      const saved = readPersistedTestSession();
      const canRestoreAnswers = !!saved &&
        canRestoreExamAnswers({...saved,userId:saved.ownerId}, selectedTest.id, user.id, studentDetails, attempt, remaining) &&
        summary.active?.id === attempt.id &&
        isSafeExamAnswerDraft(saved.selectedAnswers,saved.markedForReview,saved.currentQuestionIndex,
          loadedTest.questions.length,loadedTest.questions.map(q => Math.min(q.options.en.length,q.options.hi.length)));
      if (canRestoreAnswers && saved) {
        setSelectedAnswers(saved.selectedAnswers);
        setMarkedForReview(saved.markedForReview);
        setCurrentQuestionIndex(Math.min(Math.max(0, saved.currentQuestionIndex), Math.max(0, loadedTest.questions.length - 1)));
        setQuestionLang(saved.questionLang);
        setViewLayout(saved.viewLayout);
      } else {
        setSelectedAnswers({});
        setMarkedForReview({});
        setCurrentQuestionIndex(0);
        if (saved) { localStorage.removeItem(ACTIVE_TEST_SESSION_KEY); setRestoredSession(null); }
      }
      let resolvedRemaining = remaining;
      if (examServerAutosaveEnabled) {
        const context = {attemptId: attempt.id, revision: undefined as number | undefined, acknowledged: null as string | null, busy: false, blocked: false};
        draftSync.current = context;
        setServerDraftRevision(undefined); setServerDraftStatus('pending');
        try {
          const remote = await readTestAttemptDraft(attempt.id);
          if (!engineMounted.current || startAccount.current !== user.id || selectionRef.current!==selectedTest.id || draftSync.current !== context) return;
          context.revision = remote.revision;
          setServerDraftRevision(remote.revision);
          const localMatchesRevision = canRestoreAnswers && saved && saved.ownerId === user.id && saved.attemptId === attempt.id && (saved.serverDraftRevision ?? 0) === remote.revision;
          if (remote.revision > 0) {
            context.acknowledged = JSON.stringify(remote.answers);
            if (!localMatchesRevision) setSelectedAnswers(remote.answers);
            if (!localMatchesRevision || JSON.stringify(saved?.selectedAnswers) === context.acknowledged) setServerDraftStatus('saved');
          }
          const serverNow = Date.parse(remote.server_now);
          if (Number.isFinite(serverNow)) serverTimeSample.current = {attemptId: attempt.id, serverNow, wallNow: Date.now(), monoNow: performance.now()};
          const serverRemaining = Math.ceil((Date.parse(remote.expires_at) - serverNow) / 1000);
          if (Number.isFinite(serverRemaining)) resolvedRemaining = Math.max(0, serverRemaining);
        } catch { /* Local answers remain recoverable; retry the draft read before saving. */ }
      }
      if (!engineMounted.current || startAccount.current !== user.id || selectionRef.current!==selectedTest.id) return;
      const active = attempt.status === 'in_progress' && resolvedRemaining > 0;
      setTimeLeftSeconds(resolvedRemaining);
      setIsSubmitted(false);
      setIsTestActive(active);
      setSubmissionStatus({ loading: false, success: true, message: 'आपकी परीक्षा शुरू हो गई है।' });
      setTimeout(() => document.getElementById('cbt-test-workspace')?.scrollIntoView({ behavior: 'smooth' }), 60);
    } catch (error) {
      setSubmissionStatus({ loading: false, success: false, message: '' });
      if (!engineMounted.current || startAccount.current !== user.id || selectionRef.current!==selectedTest.id) return;
      const kind = classifyAttemptError(error);
      setLoginError(kind === 'limit'
        ? (catalogueEn ? attemptLimitMessageEn : attemptLimitMessageHi)
        : kind === 'expired'
          ? (catalogueEn ? 'The attempt has expired. Refresh your attempt history.' : 'प्रयास का समय समाप्त हो गया है। प्रयासों की जानकारी रिफ्रेश करें।')
          : kind === 'network'
            ? (catalogueEn ? 'Connection problem. Check your internet and refresh.' : 'कनेक्शन में समस्या है। इंटरनेट जाँचकर रिफ्रेश करें।')
            : (catalogueEn ? 'We could not start this test. Refresh and try again, or contact support.' : 'टेस्ट शुरू नहीं हो सका। रिफ्रेश करके पुनः प्रयास करें या सहायता लें।'));
      setCatalogueRetry(n=>n+1);
    }
  };

  const openCatalogueStart = (test: OnlineTest) => {
    if (authLoading || profileLoading || submissionStatus.loading || isTestActive || catalogueStartGuard.current || catalogueStartIntent || catalogueLoading || catalogueError) return;
    setCatalogueActionMessage('');
    const savedAttemptStillActive = restoredSession && restoredSession.ownerId === user?.id && (ownCatalogueHistory?.status !== 'ready' || ownCatalogueHistory.attempts.some(row=>row.test_id===restoredSession.testId && isResumableAttempt(row)));
    if (!isSubmitted && savedAttemptStillActive && restoredSession.testId !== test.id) {
      setCatalogueActionMessage(catalogueEn ? 'Resume the saved test before choosing another test.' : 'दूसरी परीक्षा से पहले सुरक्षित परीक्षा जारी रखें।');
      return;
    }
    if (!user || !profile) {
      signupDeepLink.current = test.id;
      setPendingGuestTest({ id: test.id, requestedAt: loginOutcome.sequence });
      onRequestLogin(test.id);
      return;
    }
    if (!profile || profile.user_id !== user.id || !eligibleForTest(test) || !studentDetails) {
      setCatalogueActionMessage(catalogueEn ? 'A complete, eligible student profile is required.' : 'पूर्ण और पात्र विद्यार्थी प्रोफाइल आवश्यक है।');
      return;
    }
    if (restoredSession && (isSubmitted || !savedAttemptStillActive)) setRestoredSession(null);
    if (ownCatalogueHistory?.status === 'ready' && summarizeTestAttempts(ownCatalogueHistory.attempts.filter(row=>row.test_id===test.id),Math.max(1,Number(test.attemptLimit||1))).exhausted) {
      setCatalogueActionMessage(catalogueEn ? 'All allowed attempts have been used. View your result or attempt history.' : 'सभी निर्धारित प्रयास पूरे हो गए हैं। परिणाम या प्रयास इतिहास देखें।');
      return;
    }
    appliedDeepLink.current = (user.id || 'visitor') + ':' + (initialTestId || '');
    setLoginError('');
    setSelectedTest(test);
    setCatalogueStartIntent({ testId: test.id, owner: user.id });
  };
  // Open the requested test once after successful sign-in, not on guest selection.
  useEffect(() => {
    if (!pendingGuestTest || loginOutcome.sequence <= pendingGuestTest.requestedAt) return;
    if (loginOutcome.outcome === 'cancel') { setPendingGuestTest(null); return; }
    if (!user || authLoading || profileLoading || catalogueLoading || !profile || profile.user_id !== user.id) return;
    if (!studentDetails && profile.student_name?.trim()) return;
    const test = databaseTests.find(row => row.id === pendingGuestTest.id);
    setPendingGuestTest(null);
    if (test && !catalogueError) openCatalogueStart(test);
    else setCatalogueActionMessage(catalogueEn ? 'This test is no longer available.' : 'यह परीक्षा अब उपलब्ध नहीं है।');
  }, [pendingGuestTest, loginOutcome, user?.id, profile, studentDetails, authLoading, profileLoading, catalogueLoading, catalogueError, databaseTests]);
  // Start only after the selected test has committed to React state.
  useEffect(() => {
    if (!catalogueStartIntent || catalogueStartGuard.current || authLoading || profileLoading || catalogueLoading || submissionStatus.loading || isTestActive) return;
    if (!user || catalogueStartIntent.owner !== user.id || !profile || profile.user_id !== user.id || !studentDetails || !eligibleForTest(selectedTest) || catalogueError ||
        !databaseTests.some(row => row.id === catalogueStartIntent.testId)) {
      setCatalogueStartIntent(null);
      return;
    }
    if (selectedTest.id !== catalogueStartIntent.testId) {
      const requested = databaseTests.find(row => row.id === catalogueStartIntent.testId);
      if (requested && eligibleForTest(requested)) setSelectedTest(requested);
      else setCatalogueStartIntent(null);
      return;
    }
    catalogueStartGuard.current = true;
    setCatalogueStartIntent(null);
    void handleStudentLogin().finally(() => { catalogueStartGuard.current = false; });
  }, [catalogueStartIntent, selectedTest.id, user?.id, profile, studentDetails, authLoading, profileLoading, catalogueLoading, catalogueError, submissionStatus.loading, isTestActive, databaseTests]);

  const handleLogoutStudent = async () => {
    if (confirm(questionLang === 'hi' ? 'लॉगआउट करने पर इस ब्राउज़र के सुरक्षित उत्तर हटेंगे। परीक्षा का समय नहीं रुकेगा। क्या आप जारी रखना चाहते हैं?' : 'Signing out clears answers saved in this browser. The exam timer will continue. Sign out?')) {
      setIsTestActive(false);
      setIsSubmitted(false);
      setSelectedAnswers({});
      setMarkedForReview({});
      setShowMobilePalette(false);
      if (typeof window !== 'undefined') {
        localStorage.removeItem('krishan_sir_active_student');
        localStorage.removeItem(ACTIVE_TEST_SESSION_KEY);
      }
      await signOut();
    }
  };

  // Select question option
  const handleSelectOption = (qIndex: number, optIndex: number) => {
    if (isSubmitted || !examFocusActive || timeLeftSeconds <= 0 || remainingUntilDeadline() <= 0 || submissionInFlight.current) return;
    setSelectedAnswers((prev) => ({
      ...prev,
      [qIndex]: optIndex,
    }));
  };

  // Toggle mark for review
  const handleToggleReview = (qIndex: number) => {
    if (isSubmitted || !examFocusActive || timeLeftSeconds <= 0 || remainingUntilDeadline() <= 0 || submissionInFlight.current) return;
    setMarkedForReview((prev) => ({
      ...prev,
      [qIndex]: !prev[qIndex],
    }));
  };

  // Clear answer for current question
  const handleClearAnswer = (qIndex: number) => {
    if (isSubmitted || !examFocusActive || timeLeftSeconds <= 0 || remainingUntilDeadline() <= 0 || submissionInFlight.current) return;
    setSelectedAnswers((prev) => {
      const next = { ...prev };
      delete next[qIndex];
      return next;
    });
  };

  // Scores are authoritative only after PostgreSQL server-side grading.
  const marksObtained = serverResult?.score ?? 0;
  const scorecardTotalMarks = serverResult?.total_marks ?? selectedTest.totalMarks;
  const percentage = (serverResult?.percentage ?? 0).toFixed(2);
  const correctCount = serverResult?.correct_count ?? 0;
  const marksPerQuestion = selectedTest.totalMarks / Math.max(1, totalQuestions);

  // Submit answers to the trusted PostgreSQL RPC; never calculate or store final marks in the browser.
  const handleSubmitQuiz = async (timeExpired = false) => {
    if (submissionInFlight.current) return;
    if (!studentDetails || !activeAttempt || !matchingActiveAttempt || !isTestActive) {
      alert('आपकी सक्रिय परीक्षा का database रिकॉर्ड नहीं मिला। कृपया स्कूल प्रशासन से संपर्क करें।');
      return;
    }
    timeExpired = timeExpired || timeLeftSeconds <= 0 || remainingUntilDeadline() <= 0;
    if (!timeExpired) {
      const confirmIncomplete = confirm(
        `कुल ${totalQuestions} में से आपने ${attemptedCount} प्रश्नों के उत्तर दिए हैं।\n${unattemptedCount} प्रश्न अभी अनुत्तरित हैं।\n\nक्या आप टेस्ट सबमिट करना चाहते हैं?`
      );
      if (!confirmIncomplete) return;
      timeExpired = remainingUntilDeadline() <= 0;
    }

    submissionInFlight.current = true;
    setSubmissionStatus({
      loading: true,
      message: timeExpired
        ? 'समय समाप्त हो गया है। आपकी परीक्षा स्वतः सबमिट की जा रही है...'
        : 'आपके उत्तर सुरक्षित रूप से जाँचे जा रहे हैं...',
    });
    try {
      const answers: Record<number, number | null> = {};
      for (let index = 0; index < totalQuestions; index += 1) {
        answers[index] = Number.isInteger(selectedAnswers[index]) ? selectedAnswers[index] : null;
      }
      let result: TestAttempt;
      if (examServerAutosaveEnabled) {
        if (timeExpired) {
          // Expiry requests never send unsynchronized answers or submit before the server deadline.
          result = await finishTestAttemptDraft(activeAttempt.id, null);
        } else {
          const context = draftSync.current;
          if (!context || context.attemptId !== activeAttempt.id || context.blocked) throw new Error(questionLang === 'hi' ? 'सर्वर उत्तरों की पुष्टि के लिए टेस्ट दोबारा खोलें।' : 'Reopen this test to resolve server answer differences.');
          if (context.busy) throw new Error(questionLang === 'hi' ? 'उत्तर सेव हो रहे हैं। फिर सबमिट करें।' : 'Answers are syncing. Please submit again.');
          context.busy = true;
          try {
            const payload = {...latestDraftAnswers.current};
            const snapshot = JSON.stringify(payload);
            if (context.revision === undefined) {
              const remote = await readTestAttemptDraft(activeAttempt.id);
              if (remote.revision > 0 && JSON.stringify(remote.answers) !== snapshot) { context.blocked = true; setServerDraftStatus('conflict'); throw new Error('Server answers differ. Reopen this test.'); }
              context.revision = remote.revision;
              if (remote.revision > 0) context.acknowledged = snapshot;
            }
            if (context.acknowledged !== snapshot || !context.revision) {
              const ack = await saveTestAttemptDraft(activeAttempt.id, payload, context.revision);
              if (ack.conflict) { context.blocked = true; setServerDraftStatus('conflict'); throw new Error('Server answers differ. Reopen this test.'); }
              context.revision = ack.revision;
              context.acknowledged = snapshot;
              setServerDraftRevision(ack.revision);
              setServerDraftStatus('saved');
            }
            result = await finishTestAttemptDraft(activeAttempt.id, context.revision);
          } finally { context.busy = false; }
        }
      } else result = await submitTestAttempt(activeAttempt.id, answers);
      setAutoSubmitPending(false);
      setServerResult(result);
      setActiveAttempt(result);
      setIsSubmitted(true);
      setIsTestActive(false);
      localStorage.removeItem(ACTIVE_TEST_SESSION_KEY);
      localStorage.removeItem('krishan_sir_active_student');
      setSubmissionStatus({
        loading: false,
        success: result.status === 'submitted',
        message: result.status === 'submitted'
          ? 'आपका परिणाम database में सुरक्षित हो गया है।'
          : 'परीक्षा का समय समाप्त हो गया था; प्रयास expired दर्ज किया गया है।',
      });
      setTimeout(() => {
        document.getElementById('test-result-card')?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } catch (error) {
      // A request may have reached PostgreSQL even when the browser did not receive
      // its response. Reconcile the attempt before asking the student to retry.
      let reconciledAttempt: TestAttempt | undefined;
      try {
        reconciledAttempt = (await getMyTestAttempts()).find((attempt) => attempt.id === activeAttempt.id);
      } catch {
        // The network may still be unavailable; keep the local attempt and retry later.
      }

      if (reconciledAttempt && reconciledAttempt.status !== 'in_progress') {
        setAutoSubmitPending(false);
        setServerResult(reconciledAttempt);
        setActiveAttempt(reconciledAttempt);
        setIsSubmitted(true);
        setIsTestActive(false);
        localStorage.removeItem(ACTIVE_TEST_SESSION_KEY);
        localStorage.removeItem('krishan_sir_active_student');
        setSubmissionStatus({
          loading: false,
          success: reconciledAttempt.status === 'submitted',
          message: reconciledAttempt.status === 'submitted'
            ? 'आपका परिणाम database में सुरक्षित हो गया है।'
            : 'परीक्षा का समय समाप्त हो गया था; प्रयास expired दर्ज किया गया है।',
        });
        return;
      }

      if (timeExpired) setAutoSubmitPending(true);
      setSubmissionStatus({
        loading: false,
        success: false,
        message: timeExpired
          ? 'समय समाप्त हो गया है। इंटरनेट उपलब्ध होते ही परीक्षा स्वतः सबमिट करने का प्रयास फिर होगा।'
          : (error instanceof Error ? error.message : 'परिणाम सुरक्षित नहीं हो सका। कृपया इंटरनेट कनेक्शन जाँचें।'),
      });
      // Keep the attempt and answers active; a deadline submission is retried on reconnect.
    } finally {
      submissionInFlight.current = false;
    }
  };

  // Retry an automatic deadline submission after the network returns. A slow or
  // dropped response is safe: submissionInFlight prevents concurrent RPC calls,
  // and handleSubmitQuiz reconciles the database attempt before resending.
  useEffect(() => {
    if (!autoSubmitPending || isSubmitted || !isTestActive || !activeAttempt || timeLeftSeconds > 0) return;

    const retryAutoSubmit = () => {
      if (!navigator.onLine || submissionInFlight.current) return;
      void handleSubmitQuiz(true);
    };

    window.addEventListener('online', retryAutoSubmit);
    const retryTimer = window.setInterval(retryAutoSubmit, 5000);
    retryAutoSubmit();

    return () => {
      window.removeEventListener('online', retryAutoSubmit);
      window.clearInterval(retryTimer);
    };
  }, [autoSubmitPending, isSubmitted, isTestActive, activeAttempt?.id, timeLeftSeconds, studentDetails, selectedAnswers]);

  // Re-attempt test
  const handleReattempt = async () => {
    if (!matchingServerResult || !serverResult || serverResult.attempt_number >= allowedAttempts || !selectedTest.questions.length) return;
    try {
      const attempt = await startTestAttempt(selectedTest.id);
      if (!user || attempt.student_id !== user.id || attempt.test_id !== selectedTest.id || attempt.status !== 'in_progress') return;
      if (examServerAutosaveEnabled) {
        draftSync.current = {attemptId: attempt.id, revision: undefined, acknowledged: null, busy: false, blocked: false};
        setServerDraftRevision(undefined); setServerDraftStatus('pending');
      }
      setActiveAttempt(attempt);
      setServerResult(null);
      setSelectedAnswers({});
      setMarkedForReview({});
      setCurrentQuestionIndex(0);
      setTimeLeftSeconds(Math.max(0, Math.ceil((new Date(attempt.expires_at).getTime() - Date.now()) / 1000)));
      setIsSubmitted(false);
      setIsTestActive(attempt.status === 'in_progress');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error ?? '');
      const errorDetails = (() => {
        try { return JSON.stringify(error); } catch { return errorMessage; }
      })();
      const isAttemptLimitReached = /attempt[\\s_-]*limit[\\s_-]*reached|limit.*attempt.*reach/i.test(`${errorMessage} ${errorDetails}`);
      setSubmissionStatus({ loading: false, success: false, message: isAttemptLimitReached
        ? (questionLang === 'hi' ? 'आप इस परीक्षा के सभी निर्धारित प्रयास पूरे कर चुके हैं। इस टेस्ट के लिए अधिकतम ${allowedAttempts} प्रयास अनुमत हैं।' : 'You have used all allowed attempts for this test. A maximum of ${allowedAttempts} attempts are permitted.')
        : (errorMessage || 'दोबारा टेस्ट शुरू नहीं हो सका।') });
    }
  };

  const currentQ = questionsList[currentQuestionIndex] || questionsList[0];
  // Passage-based imports use the existing bilingual question fields, so no
  // schema changes are needed. Only complete, explicitly labelled groups opt in.
  const readingPassages = new Map<string, { en: string; hi: string }>();
  const parseReadingQuestion = (value: string, lang: 'en' | 'hi') => {
    const text = value || '';
    const blocks = text.split(/\r?\n[ \t]*\r?\n/);
    const heading = blocks[0].match(lang === 'en' ? /^Passage (\d+):\s*\S/i : /^गद्यांश (\d+):\s*\S/);
    if (heading && blocks.length >= 3 && blocks.slice(1).every(block => block.trim())) {
      return { id: heading[1], passage: blocks.slice(0, -1).join('\n\n'), question: blocks[blocks.length - 1] };
    }
    const reference = text.match(lang === 'en' ? /^Based on Passage (\d+):\s*([\s\S]+)$/i : /^गद्यांश (\d+) के आधार पर:\s*([\s\S]+)$/);
    return reference ? { id: reference[1], passage: '', question: reference[2] } : null;
  };
  for (const q of questionsList) {
    const en = parseReadingQuestion(q.question.en, 'en');
    const hi = englishOnlyTest ? en : parseReadingQuestion(q.question.hi, 'hi');
    if (en?.passage && hi?.passage && en.id === hi.id && !readingPassages.has(en.id)) {
      readingPassages.set(en.id, { en: en.passage, hi: hi.passage });
    }
  }
  const currentReadingEn = parseReadingQuestion(currentQ?.question.en || '', 'en');
  const currentReadingHi = englishOnlyTest ? currentReadingEn : parseReadingQuestion(currentQ?.question.hi || '', 'hi');
  const activePassage = currentReadingEn && currentReadingHi && currentReadingEn.id === currentReadingHi.id
    ? readingPassages.get(currentReadingEn.id) : undefined;
  const activeQuestionText = activePassage
    ? { en: currentReadingEn!.question, hi: currentReadingHi!.question }
    : currentQ?.question;
  // Comprehension exams are sequential; ordinary MCQ-only exams retain both layouts.
  const effectiveViewLayout = readingPassages.size ? 'cbt' : viewLayout;
  // Optional keyboard navigation; never capture input, radio or dialog controls.
  useEffect(() => {
    if (!examFocusActive || effectiveViewLayout !== 'cbt' || showAttemptSummaryModal || timeLeftSeconds <= 0) return;
    const handleQuestionKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, button, a, [contenteditable], [role="dialog"]')) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      setCurrentQuestionIndex(index => Math.max(0, Math.min(totalQuestions - 1, index + (event.key === 'ArrowRight' ? 1 : -1))));
    };
    window.addEventListener('keydown', handleQuestionKey);
    return () => window.removeEventListener('keydown', handleQuestionKey);
  }, [examFocusActive, effectiveViewLayout, showAttemptSummaryModal, timeLeftSeconds <= 0, totalQuestions]);


  return (
    <section id="tests" className="py-2 sm:py-4 bg-slate-50 border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-2 sm:px-6 lg:px-8">

        {/* AVAILABLE TESTS SELECTOR */}
        <div className={"mb-4 min-w-0 bg-white p-2 sm:rounded-2xl sm:border sm:border-sky-200 sm:p-3 sm:shadow-sm " + (isTestActive ? "hidden" : "")}>
          {!focusedTestId && !initialClassFilter && !myClassScope && !testSearch.trim() &&
            effectiveClassFilter === 'all' && testSubjectFilter === 'all' && testChapterFilter === 'all' &&
            mobileCatalogue === 'competitive' && competitiveGroup === 'all' && databaseTests.some(t=>t.id==='hssc-tgt-sst-2023-set-c') && <TgtSstPractice en={catalogueEn} />}
          {focusedTestId && <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3"><p className="text-sm font-bold text-sky-900">{catalogueEn ? 'Selected test' : 'चयनित टेस्ट'}</p><button type="button" onClick={()=>{setDismissedLink(initialTestId);resetCatalogueFilters();setCatalogueScope('all');}} className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-bold text-sky-900">{catalogueEn?'Browse all tests':'सभी टेस्ट देखें'}</button></div>}
          <div className={'mb-3 flex flex-wrap items-center justify-between gap-2 '+(focusedTestId?'hidden':'')}>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={catalogueEn ? 'Test library scope' : 'टेस्ट सूची'}>
              {user && profile && <button type="button" aria-pressed={myClassScope} onClick={() => { resetCatalogueFilters(); setCatalogueScope('my'); }} className={`rounded-lg px-3 py-2 text-xs font-bold ${myClassScope ? 'bg-sky-900 text-white' : 'bg-slate-100 text-slate-700'}`}>{profile.learner_type==='competitive'?(catalogueEn?'My Exams':'मेरी परीक्षाएँ'):(catalogueEn?'My Class':'मेरी कक्षा')} · {profile.learner_type==='competitive'?new Set([profile.target_exam,...(profile.additional_target_exams||[])].filter(Boolean)).size:profile.class_level}</button>}
              <button type="button" aria-pressed={!myClassScope} onClick={() => { resetCatalogueFilters(); setCatalogueScope('all'); }} className={`rounded-lg px-3 py-2 text-xs font-bold ${!myClassScope ? 'bg-sky-900 text-white' : 'bg-slate-100 text-slate-700'}`}>{catalogueEn ? 'All Tests' : 'सभी टेस्ट'}</button>
              <button type="button" onClick={() => setCatalogueRetry(n => n + 1)} disabled={catalogueLoading} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-sky-900 disabled:opacity-50">{catalogueEn ? 'Refresh' : 'रिफ्रेश'}</button>
            </div>
            <span aria-live="polite" className="text-xs font-semibold text-slate-600">{catalogueLoading ? <span className="sr-only">{catalogueEn ? 'Loading…' : 'लोड हो रहा है…'}</span> : catalogueError ? (catalogueEn ? 'Refresh needed' : 'दोबारा लोड करें') : filteredTests.length + (catalogueEn ? ' tests' : ' टेस्ट')}</span>
          </div>
          {catalogueLoading && <p role="status" className="sr-only">{catalogueEn ? 'Loading published tests…' : 'प्रकाशित टेस्ट लोड हो रहे हैं…'}</p>}
          {catalogueError && <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><span>{catalogueEn ? 'Could not refresh the test library. Please try again.' : 'टेस्ट सूची लोड नहीं हो सकी। पुनः प्रयास करें।'}</span><button type="button" onClick={() => setCatalogueRetry(n => n + 1)} disabled={catalogueLoading} className="rounded-md border border-amber-300 px-3 py-2 text-xs font-bold disabled:opacity-50">{catalogueEn ? 'Retry' : 'पुनः प्रयास'}</button></div>}
          <div className={'mb-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6 '+(focusedTestId?'hidden':'')}>
            <div className="col-span-2 flex min-w-0 items-center gap-1.5 sm:col-span-3 lg:col-span-2">
            <label className="relative block min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={testSearch} onChange={event => setTestSearch(event.target.value)} placeholder={catalogueEn ? 'Search tests, subjects, chapters…' : 'टेस्ट, विषय, अध्याय खोजें…'} aria-label={catalogueEn ? 'Search tests' : 'टेस्ट खोजें'} className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-sky-200" />
            </label>
            <button type="button" onClick={resetCatalogueFilters} aria-label={catalogueEn ? 'Clear filters' : 'फ़िल्टर हटाएँ'} title={catalogueEn ? 'Clear filters' : 'फ़िल्टर हटाएँ'} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-sky-900 hover:bg-sky-50"><RotateCcw className="h-4 w-4" aria-hidden="true"/></button>
            </div>
            <select value={effectiveClassFilter} disabled={myClassScope&&!myExamScope} onChange={event => { setTestClassFilter(event.target.value); setTestSubjectFilter('all'); setTestChapterFilter('all'); }} aria-label={catalogueEn ? 'Filter by class or exam' : 'कक्षा या परीक्षा फ़िल्टर'} className="h-11 min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-700 disabled:opacity-70">
              <option value="all">{myExamScope?(catalogueEn?'All my exams':'मेरी सभी परीक्षाएँ'):(catalogueEn?'All Classes / Exams':'सभी कक्षाएँ / परीक्षाएँ')}</option>
              {[...new Set([...testClassOptions, ...(effectiveClassFilter === 'all' ? [] : [effectiveClassFilter])])].map(classLevel => <option key={classLevel} value={classLevel}>{classLevel.startsWith('Exam: ')?'Exam: '+examTargetLabel(classLevel.slice(6)):(catalogueEn?'Class ':'कक्षा ')+classLevel}</option>)}
            </select>
            <select value={testSubjectFilter} onChange={event => { setTestSubjectFilter(event.target.value); setTestChapterFilter('all'); }} aria-label={catalogueEn ? 'Filter by subject' : 'विषय फ़िल्टर'} className="h-11 min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-700"><option value="all">{catalogueEn ? 'All Subjects' : 'सभी विषय'}</option>{testSubjectOptions.map(subject => <option key={subject} value={subject}>{subject}</option>)}</select>
            <select value={testChapterFilter} onChange={event => setTestChapterFilter(event.target.value)} aria-label={catalogueEn ? 'Filter by chapter' : 'अध्याय फ़िल्टर'} className="h-11 min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-700"><option value="all">{catalogueEn ? 'All Chapters' : 'सभी अध्याय'}</option>{testChapterOptions.map(chapter => <option key={chapter} value={chapter}>{chapter}</option>)}</select>
            <select value={catalogueSort} onChange={event => setCatalogueSort(event.target.value)} aria-label={catalogueEn ? 'Sort tests' : 'टेस्ट क्रम'} className="h-11 min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-700">
              <option value="latest">{catalogueEn ? 'Newest first' : 'नवीनतम पहले'}</option><option value="class">{catalogueEn ? 'Sort: Class' : 'क्रम: कक्षा'}</option><option value="title">{catalogueEn ? 'Sort: Title' : 'क्रम: शीर्षक'}</option><option value="duration">{catalogueEn ? 'Shortest first' : 'कम समय पहले'}</option><option value="marks">{catalogueEn ? 'Highest marks' : 'अधिक अंक पहले'}</option>
            </select>
          </div>
          {catalogueActionMessage && <p role="alert" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900">{catalogueActionMessage}</p>}
          {!focusedTestId && !singleCatalogue && <div className="mb-2 flex rounded-lg bg-violet-100 p-1 lg:hidden" role="group" aria-label={catalogueEn?'Exam category':'परीक्षा श्रेणी'}>
            {(['competitive','school'] as const).map(kind=><button key={kind} type="button" aria-pressed={visibleMobileCatalogue===kind} onClick={()=>setMobileCatalogue(kind)} className={'flex-1 rounded-md px-2 py-2 text-xs font-bold '+(visibleMobileCatalogue===kind?'bg-violet-900 text-white shadow-sm':'text-violet-900')}>{kind==='competitive'?(catalogueEn?'Competitive':'प्रतियोगी परीक्षा'):(catalogueEn?'School':'स्कूल टेस्ट')}</button>)}
          </div>}
          <div className={'grid min-w-0 items-stretch gap-3 '+(singleCatalogue||focusedTestId?'grid-cols-1':'grid-cols-1 lg:grid-cols-2')}>
          {catalogueKinds.map(kind=>{
            const competitive=kind==='competitive';
            const source=competitive?competitiveTests:schoolTests;
            const group=competitive?competitiveGroup:schoolGroup;
            const options=[...new Set(source.map(catalogueGroup))];
            const rows=source.filter(test=>focusedTestId||group==='all'||catalogueGroup(test)===group);
            const pageCount=Math.max(1,Math.ceil(rows.length/cataloguePageSize));
            const page=Math.min(competitive?competitivePage:schoolPage,pageCount);
            const setPage=competitive?setCompetitivePage:setSchoolPage;
            const pageRows=rows.slice((page-1)*cataloguePageSize,page*cataloguePageSize);
            const missionRows=pageRows.filter(isHtetMissionTest);
            const renderRow=(test:CatalogueTest)=>{

              const isSelected = selectedTest.id === test.id;
              const missionTest = isHtetMissionTest(test);
              const age=Date.now()-newestTime(test);
              const fresh=newestTime(test)>0&&age>=0&&age<7*86400000;
              const needsRegistration = !user || !profile;
              const eligible = needsRegistration || eligibleForTest(test);
              const starting = !!user && ((catalogueStartIntent?.owner === user.id && catalogueStartIntent.testId === test.id) || (submissionStatus.loading && isSelected));
              const historyReady = eligible && !needsRegistration && ownCatalogueHistory?.status === 'ready';
              const attempts = historyReady ? (ownCatalogueHistory?.attempts || []).filter(row => row.test_id === test.id) : [];
              const limit = Math.max(1, Number(test.attemptLimit || 1));
              const {remaining:remainingAttempts,used,active,latestResult,bestResult,expired,exhausted,attempts:sortedAttempts} = summarizeTestAttempts(attempts,limit);
              const resumable = !!active;
              const completed = !!latestResult;
              const historyLabel = resumable ? (catalogueEn ? 'In progress' : 'जारी है') : completed ? (catalogueEn ? 'Completed' : 'पूर्ण') : expired ? (catalogueEn ? 'Time expired' : 'समय समाप्त') : (catalogueEn ? 'Not started' : 'शुरू नहीं हुआ');
              const actionLabel = needsRegistration ? (catalogueEn?'Start Test':'टेस्ट शुरू करें') : !eligible ? (catalogueEn?'Audience restricted':'श्रेणी प्रतिबंधित') : user && !historyReady ? (catalogueEn?'Checking attempts…':'प्रयासों की जाँच…') : exhausted ? (completed ? (catalogueEn?'Completed':'परीक्षा पूर्ण') : (catalogueEn?'Time expired / No attempts left':'समय समाप्त / प्रयास शेष नहीं')) : resumable ? (catalogueEn?'Resume test':'टेस्ट जारी रखें') : completed ? (catalogueEn?'Retake test':'दोबारा टेस्ट दें') : expired ? (catalogueEn?'Retry test':'पुनः प्रयास करें') : (catalogueEn?'Start test':'टेस्ट शुरू करें');
              const canStart = eligible && (needsRegistration || (historyReady && !exhausted));
              const resultHref = publicHref('results')+'?testId='+encodeURIComponent(test.id);
              const date = sortedAttempts[0]?.submitted_at || sortedAttempts[0]?.started_at;
              const score = (row:TestAttempt) => row.score===null || row.total_marks===null ? '—' : row.score+'/'+row.total_marks;
              return (
                <article key={test.id} className="relative min-w-0 bg-white px-2 py-1.5 transition-colors hover:bg-violet-50/40">
                  <button type="button"
                    aria-label={(catalogueEn ? test.title.en : test.title.hi) + ' — ' + actionLabel}
                    onClick={() => openCatalogueStart(test)}
                    disabled={authLoading || profileLoading || submissionStatus.loading || catalogueLoading || !!catalogueError || !!catalogueStartIntent || !canStart}
                    className="group flex w-full min-w-0 items-start gap-2 p-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600 disabled:cursor-not-allowed">
                  <span className={'mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white shadow-[0_3px_0_rgba(0,0,0,.2),inset_0_1px_2px_rgba(255,255,255,.4)] '+(competitive?'bg-gradient-to-br from-violet-500 to-violet-900':'bg-gradient-to-br from-orange-400 to-orange-700')}>{competitive?<GraduationCap className="h-5 w-5" aria-hidden="true"/>:<BookOpen className="h-5 w-5" aria-hidden="true"/>}</span>
                  <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className={'text-[10px] font-extrabold '+(competitive?'text-violet-800':'text-orange-800')}>
                        {test.audienceType==='competitive'?examTargetLabel(test.targetExam||'Competitive'):'Class '+test.classLevel}
                      </span>
                      <span className="ml-2 text-[11px] font-medium text-slate-600">{test.subject}</span>{fresh&&<span className="ml-2 text-[10px] font-extrabold text-red-600">NEW</span>}
                      <h3 className="mt-0.5 break-words text-sm font-bold leading-snug text-violet-950">{catalogueEn ? test.title.en : test.title.hi}</h3>
                      <p className="mt-0.5 text-xs leading-snug text-slate-600 break-words">{catalogueEn ? test.title.hi : test.title.en}</p>{missionTest&&<p className="text-[10px] font-bold text-violet-700">HTET Mission Success 2026 · PRT / TGT / PGT</p>}
                      {limit > 1 && <p className="mt-1 text-[11px] font-medium text-slate-600">{catalogueEn ? 'Attempt limit: ' : 'अधिकतम प्रयास: '}{limit}</p>}
                      {historyReady && <div className="mt-2 space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]"><span className={`rounded-md px-2 py-1 font-bold ${resumable?'bg-amber-100 text-amber-900':completed?'bg-emerald-100 text-emerald-800':expired?'bg-amber-50 text-amber-900':'bg-slate-100 text-slate-700'}`}>{historyLabel}</span>{limit > 1 && <><span className="font-semibold text-slate-600">{catalogueEn?'Attempts used: ':'प्रयोग किए गए प्रयास: '}{used}/{limit}</span><span className="font-semibold text-slate-600">{catalogueEn?'New attempts left: ':'नए प्रयास शेष: '}{remainingAttempts}</span></>}</div>
                        {limit > 1 && <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-sky-700" style={{width:Math.min(100,used/limit*100)+'%'}}/></div>}
                        {date && Number.isFinite(Date.parse(date)) && <p className="text-[11px] text-slate-600">{catalogueEn?'Last attempt: ':'अंतिम प्रयास: '}{new Date(date).toLocaleDateString(catalogueEn?'en-IN':'hi-IN')}</p>}
                        {latestResult && <p className="text-xs font-semibold text-emerald-800">{catalogueEn?'Latest score: ':'अंतिम अंक: '}{score(latestResult)}{bestResult?' · '+(catalogueEn?'Best: ':'सर्वश्रेष्ठ: ')+score(bestResult):''}</p>}
                      </div>}
                      {!needsRegistration && eligible && !historyReady && <p className="mt-1 text-[11px] text-slate-500">{ownCatalogueHistory?.status === 'error' ? (catalogueEn ? 'Attempt history unavailable. Use Refresh above.' : 'प्रयासों की जानकारी उपलब्ध नहीं। ऊपर रिफ्रेश करें।') : (catalogueEn ? 'Checking attempts…' : 'प्रयासों की जाँच…')}</p>}
                    </div>
                  </div>
                  <p className="mt-1 flex flex-wrap gap-x-2 text-[11px] font-semibold text-slate-600"><span>{test.questionCount} {catalogueEn?'questions':'प्रश्न'}</span><span>· {test.totalMarks} {catalogueEn?'marks':'अंक'}</span><span>· {test.durationMinutes} {catalogueEn?'min':'मिनट'}</span></p>
                  </div>
                  <span className={'mt-1 flex min-h-9 shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-bold '+(competitive?'bg-violet-100 text-violet-900 group-hover:bg-violet-200':'bg-orange-100 text-orange-900 group-hover:bg-orange-200')}>
                    <span className="text-[10px]">{starting?'…':!canStart?(catalogueEn?'Locked':'बंद'):resumable?(catalogueEn?'Resume':'जारी रखें'):(catalogueEn?'Start Test':'टेस्ट शुरू करें')}</span>
                    {canStart?<Play className="h-4 w-4" aria-hidden="true"/>:<Lock className="h-4 w-4" aria-hidden="true"/>}
                  </span>
                  </button>
                  {historyReady && used>0 && <div className="mx-3 mb-3 space-y-2">
                    {exhausted && <p className="rounded-lg bg-amber-50 p-2 text-xs leading-relaxed text-amber-900">{completed?(catalogueEn?'Test completed. View your result below.':'आपकी परीक्षा पूर्ण हो गई है। परिणाम नीचे देखें।'):(catalogueEn?'Time expired or no attempts remain. Contact support if needed.':'समय समाप्त हो गया है या कोई प्रयास शेष नहीं है। जरूरत होने पर सहायता लें।')}</p>}
                    {!exhausted && expired && !completed && !resumable && <p className="text-xs text-amber-800">{catalogueEn?'The previous attempt expired. You can retry.':'पिछले प्रयास का समय समाप्त हुआ। आप पुनः प्रयास कर सकते हैं।'}</p>}
                    {(completed || (limit > 1 && !resumable)) && <a href={resultHref} className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-sky-900 px-3 py-2 text-xs font-bold text-white hover:bg-sky-800"><BarChart3 className="h-4 w-4" aria-hidden="true"/>{completed?(catalogueEn?'View result':'परिणाम देखें'):(catalogueEn?'Attempt history':'प्रयास इतिहास')}</a>}
                    {exhausted && !completed && <a href={publicHref('help-centre')} className="block text-center text-xs font-semibold text-sky-900 underline">{catalogueEn?'Get help':'सहायता लें'}</a>}
                  </div>}
                  <details className="ml-12 mr-1 pb-1 text-[11px] text-slate-700">
                    <summary className="cursor-pointer font-semibold text-violet-800">{catalogueEn ? 'Test instructions' : 'परीक्षा निर्देश'}</summary>
                    {test.chapter && <p className="mt-2 break-words text-slate-600">{catalogueEn ? 'Chapter: ' : 'अध्याय: '}{test.chapter}</p>}
                    <ul className="mt-2 list-disc space-y-1 pl-4"><li>{catalogueEn ? `Allowed attempts: ${limit}. The countdown continues even if you leave or close the test. Resume before the deadline.` : `अनुमत प्रयास: ${limit}। टेस्ट बंद करने या बाहर जाने पर भी समय चलता रहेगा। समय रहते वापस आकर टेस्ट जारी रखें।`}</li>{(catalogueEn ? test.instructions.en : test.instructions.hi).map((instruction,index) => <li key={index}>{instruction}</li>)}</ul>
                  </details>
                  {isSelected && loginError && !exhausted && <p role="alert" className="mx-3 mb-3 text-xs font-semibold text-rose-700">{displayLoginError}</p>}
                </article>
              );
            };
            if(focusedTestId&&!rows.length)return null;
            return <section key={kind} aria-label={competitive?(catalogueEn?'Competitive exams':'प्रतियोगी परीक्षाएँ'):(catalogueEn?'School tests':'स्कूल टेस्ट')} className={'min-w-0 overflow-hidden rounded-xl border bg-white flex-col '+(competitive?'border-violet-200 ':'border-orange-200 ')+(singleCatalogue||focusedTestId||visibleMobileCatalogue===kind?'flex':'hidden lg:flex')}>
              <header className={'flex items-center gap-3 px-3 py-2.5 text-white shadow-sm '+(competitive?'bg-gradient-to-r from-violet-950 via-purple-900 to-violet-700':'bg-gradient-to-r from-orange-900 via-orange-700 to-orange-600')}>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/30 bg-white/15 shadow-[0_4px_0_rgba(0,0,0,.24),inset_0_1px_2px_rgba(255,255,255,.35)]">{competitive?<Trophy className="h-6 w-6 text-amber-200" aria-hidden="true"/>:<BookOpen className="h-6 w-6 text-orange-100" aria-hidden="true"/>}</div>
                <div className="min-w-0 flex-1"><h2 className="text-sm font-extrabold sm:text-base">{competitive?(catalogueEn?'Competitive Exams':'प्रतियोगी परीक्षाएँ'):(catalogueEn?'School Tests':'स्कूल टेस्ट')}</h2><p className="text-[11px] text-white/85">{catalogueEn?'Digital exam studio':'डिजिटल परीक्षा स्टूडियो'}</p></div>
                <span className="text-xs font-bold tabular-nums">{rows.length} {catalogueEn?'tests':'टेस्ट'}</span>
              </header>
              {!focusedTestId && <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
                <select aria-label={competitive?(catalogueEn?'Competitive exam filter':'प्रतियोगी परीक्षा फ़िल्टर'):(catalogueEn?'School class filter':'स्कूल कक्षा फ़िल्टर')} value={group} onChange={e=>{(competitive?setCompetitiveGroup:setSchoolGroup)(e.target.value);setPage(1);}} className="min-w-0 max-w-[70%] rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-700"><option value="all">{competitive?(catalogueEn?'All exams':'सभी परीक्षाएँ'):(catalogueEn?'All classes':'सभी कक्षाएँ')}</option>{options.map(option=><option key={option} value={option}>{competitive?examTargetLabel(option.slice(6)):(catalogueEn?'Class ':'कक्षा ')+option}</option>)}</select>
                <span className="whitespace-nowrap text-[11px] text-slate-500">{catalogueSort==='latest'?(catalogueEn?'Newest first ↓':'नवीनतम पहले ↓'):(catalogueEn?'Filtered list':'चयनित सूची')}</span>
              </div>}
              <div className="min-h-0 flex-1 divide-y divide-slate-100 lg:max-h-[70vh] lg:overflow-y-auto">
              {!catalogueLoading&&!rows.length&&<p className="px-3 py-6 text-center text-xs text-slate-500">{catalogueEn?'No matching tests':'कोई टेस्ट उपलब्ध नहीं'}</p>}
              {pageRows.map(test=>!focusedTestId&&missionRows.length>1&&isHtetMissionTest(test)?test.id===missionRows[0].id?<details key="htet-mission-series" className="bg-white" open><summary className="cursor-pointer bg-violet-50 px-3 py-2 text-xs font-bold text-violet-900">HTET Mission Success 2026 · {missionRows.length} {catalogueEn?'tests':'टेस्ट'}</summary><div className="divide-y divide-slate-100">{missionRows.map(renderRow)}</div></details>:null:renderRow(test))}
              </div>
              {pageCount>1&&<nav className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2 text-xs" aria-label={catalogueEn?'Test list pages':'टेस्ट सूची पृष्ठ'}><button type="button" disabled={page===1} onClick={()=>setPage(page-1)} className="font-bold text-violet-800 disabled:opacity-40">{catalogueEn?'Previous':'पिछला'}</button><span>{page} / {pageCount}</span><button type="button" disabled={page===pageCount} onClick={()=>setPage(page+1)} className="font-bold text-violet-800 disabled:opacity-40">{catalogueEn?'Next':'अगला'}</button></nav>}
            </section>;
          })}
          </div>
          {!catalogueLoading && !catalogueError && focusedTestId && !filteredTests.length && <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{catalogueEn?'This linked test is unavailable or no longer published. Use Browse all tests to choose another test.':'इस लिंक का टेस्ट उपलब्ध नहीं है या अब प्रकाशित नहीं है। अन्य टेस्ट के लिए सभी टेस्ट देखें चुनें।'}</div>}
          {!catalogueLoading && !catalogueError && !focusedTestId && filteredTests.length === 0 && (
            <div className="mt-4 rounded-2xl border border-dashed border-sky-200 bg-sky-50 px-5 py-7 text-center">
              <h3 className="text-lg font-extrabold text-slate-900">{catalogueBase.length ? (catalogueEn ? 'No matching tests' : 'फ़िल्टर से कोई टेस्ट नहीं मिला') : (catalogueEn ? 'No published tests available' : 'अभी कोई प्रकाशित टेस्ट उपलब्ध नहीं है')}</h3>
              <p className="mt-2 text-sm text-slate-600">{catalogueBase.length ? (catalogueEn ? 'Change your search or filters.' : 'खोज या फ़िल्टर बदलकर देखें।') : (catalogueEn ? 'New published tests will appear here.' : 'नए प्रकाशित टेस्ट यहाँ दिखाई देंगे।')}</p>
              {catalogueBase.length > 0 && <button type="button" onClick={resetCatalogueFilters} className="mt-3 rounded-lg bg-sky-900 px-4 py-2 text-sm font-bold text-white">{catalogueEn ? 'Clear filters' : 'फ़िल्टर हटाएँ'}</button>}
            </div>
          )}
        </div>

        {/* Candidate identity and layout controls belong only to a confirmed exam. */}
        {studentDetails && matchingActiveAttempt && isTestActive && !isSubmitted && (
          <div className="mb-2 flex flex-col gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-2 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-900 text-sm font-extrabold text-white">
                {studentDetails.studentName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="truncate text-sm font-bold text-slate-900">{studentDetails.studentName}</span>
                  <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800">{selectedTest.audienceType==='competitive'?(catalogueEn?'Exam ':'परीक्षा '):(catalogueEn?'Class ':'कक्षा ')}{selectedTest.audienceType==='competitive'?examTargetLabel(selectedTest.targetExam||'Competitive'):selectedTest.classLevel}</span>
                  <span className="text-[11px] font-medium text-slate-500">Roll No. <span className="font-mono font-bold text-slate-700">{studentDetails.rollNo}</span></span>
                </div>
                <p className="mt-0.5 text-xs font-semibold text-slate-600 break-words">{questionLang === 'en' ? selectedTest.title.en : selectedTest.title.hi}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              {typeof document !== 'undefined' && document.fullscreenEnabled && <button type="button" onClick={() => void toggleExamFullscreen()} className="min-h-9 rounded-lg border border-slate-200 px-2 text-xs font-semibold text-sky-900">{questionLang === 'hi' ? 'पूर्ण स्क्रीन' : 'Full screen'}</button>}
              <button type="button" onClick={() => setLargeExamText(v => !v)} aria-pressed={largeExamText} aria-label={questionLang === 'hi' ? 'प्रश्नों का बड़ा अक्षर आकार' : 'Larger question text'} className="min-h-9 rounded-lg border border-slate-200 px-2 text-xs font-semibold text-sky-900">{largeExamText ? 'A−' : 'A+'}</button>
              {readingPassages.size === 0 && (<div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 text-[11px] font-semibold">
                <button type="button" onClick={() => setViewLayout('cbt')} aria-pressed={effectiveViewLayout === 'cbt'} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors ${effectiveViewLayout === 'cbt' ? 'bg-white text-sky-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>
                  <Layers className="h-3.5 w-3.5" /><span>CBT Mode</span>
                </button>
                <button type="button" onClick={() => setViewLayout('all')} aria-pressed={effectiveViewLayout === 'all'} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors ${effectiveViewLayout === 'all' ? 'bg-white text-sky-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>
                  <Eye className="h-3.5 w-3.5" /><span>All Questions</span>
                </button>
              </div>)}
              <button
                type="button"
                onClick={handleLogoutStudent}
                className="rounded-lg border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
              >
                Switch Student
              </button>
            </div>
          </div>
        )}

        {/* VIEW 3: ACTIVE TEST WORKSPACE — visible only after the database confirms an attempt */}
        {studentDetails && activeAttempt && matchingActiveAttempt && isTestActive && !isSubmitted && (
          <div className="space-y-4 pb-24 sm:pb-0">
            {/* RESPONSIVE EXAM STATUS: one compact sticky bar with a right-aligned timer */}
            <div className="sticky top-0 z-30 rounded-xl border border-slate-200 bg-white/95 p-2 shadow-md backdrop-blur-xl sm:px-3" aria-label="Live examination status">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:gap-3">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <div className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold" role="group" aria-label="Select test language">
                      {(!subjectLanguage||subjectLanguage.slot==='hi') && (<button type="button" onClick={() => setQuestionLang('hi')} aria-pressed={questionLang === 'hi'} className={`min-h-8 rounded px-2 transition-colors ${questionLang === 'hi' ? 'bg-sky-800 text-white shadow-sm' : 'text-slate-600 hover:bg-white'}`}>{subjectLanguage?.name||'हिंदी'}</button>)}
                      {(!subjectLanguage||subjectLanguage.slot==='en')&&<button type="button" onClick={() => setQuestionLang('en')} aria-pressed={questionLang === 'en'} className={`min-h-8 rounded px-2 transition-colors ${questionLang === 'en' ? 'bg-sky-800 text-white shadow-sm' : 'text-slate-600 hover:bg-white'}`}>English</button>}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold tabular-nums text-slate-600 sm:text-xs">
                      <span>{questionLang === 'en' ? 'Q' : 'प्रश्न'} {currentQuestionIndex + 1}/{totalQuestions}</span>
                      <span>{selectedTest.totalMarks} {questionLang === 'en' ? 'marks' : 'अंक'}</span>
                      <button type="button" onClick={() => setShowAttemptSummaryModal(true)} aria-label={questionLang === 'en' ? 'View exam progress' : 'परीक्षा की प्रगति देखें'} className="min-h-8 rounded px-1 text-sky-800 hover:bg-sky-50">{Math.round((attemptedCount / Math.max(1, totalQuestions)) * 100)}%</button>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button type="button" onClick={() => setShowAttemptSummaryModal(true)} aria-label={`Answered ${attemptedCount} of ${totalQuestions}`} className="min-h-11 min-w-0 rounded-md border border-emerald-200 bg-emerald-50 px-1 py-1 text-center text-emerald-900 sm:px-2">
                      <span className="block break-words text-[11px] font-semibold leading-tight">{questionLang === 'en' ? 'Answered' : 'उत्तरित'}</span>
                      <span className="block text-sm font-bold tabular-nums leading-tight">{attemptedCount}/{totalQuestions}</span>
                    </button>
                    <button type="button" onClick={() => setShowAttemptSummaryModal(true)} aria-label={`Unanswered ${unattemptedCount}`} className="min-h-11 min-w-0 rounded-md border border-slate-200 bg-slate-50 px-1 py-1 text-center text-slate-800 sm:px-2">
                      <span className="block break-words text-[11px] font-semibold leading-tight">{questionLang === 'en' ? 'Left' : 'शेष'}</span>
                      <span className="block text-sm font-bold tabular-nums leading-tight">{unattemptedCount}</span>
                    </button>
                    <button type="button" onClick={() => setShowAttemptSummaryModal(true)} aria-label={`Marked for review ${reviewCount}`} className="min-h-11 min-w-0 rounded-md border border-purple-200 bg-purple-50 px-1 py-1 text-center text-purple-900 sm:px-2">
                      <span className="block break-words text-[11px] font-semibold leading-tight">{questionLang === 'en' ? 'Review' : 'समीक्षा'}</span>
                      <span className="block text-sm font-bold tabular-nums leading-tight">{reviewCount}</span>
                    </button>
                  </div>
                </div>
                <div className={"exam-floating-watch exam-neon-watch shrink-0 " + (timeLeftSeconds < 300 ? "is-critical" : timeLeftSeconds < 900 ? "is-warning" : "")}
                  role="timer" aria-label={`${questionLang === 'en' ? 'Time remaining' : 'समय शेष'} ${formatTimer(Math.max(0, timeLeftSeconds))}`} aria-live="off"
                  style={{ width: 'clamp(4.5rem, 9vw, 5.5rem)', height: 'clamp(4.5rem, 9vw, 5.5rem)', minWidth: '4.5rem', padding: '4px', justifySelf: 'end', backgroundColor: '#25445a', backgroundImage: `conic-gradient(var(--watch-progress-color) ${Math.max(0, Math.min(100, (timeLeftSeconds / Math.max(1, TOTAL_TEST_MINUTES * 60)) * 100))}%, #dce9f0 0)` }}>
                  <div className="exam-floating-watch-face" style={{ gap: '3px', backgroundColor: '#0b2032' }}>
                    <span className="exam-watch-live" style={{ fontSize: '8px', letterSpacing: '0.04em', color: '#a5e7df' }}>{questionLang === 'en' ? 'TIME LEFT' : 'समय शेष'}</span>
                    <strong style={{ fontSize: 'clamp(0.95rem, 2.5vw, 1.25rem)', letterSpacing: '-0.035em', whiteSpace: 'nowrap', color: '#ffffff' }}>{formatTimer(Math.max(0, timeLeftSeconds))}</strong>
                    <span style={{ fontSize: '8px', letterSpacing: '0.03em', color: '#a5e7df' }}>MIN : SEC</span>
                  </div>
                </div>
              </div>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={questionLang === 'en' ? 'Answered questions' : 'उत्तरित प्रश्न'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((attemptedCount / Math.max(1, totalQuestions)) * 100)}>
                <div className="h-full rounded-full bg-gradient-to-r from-sky-700 to-emerald-500 transition-all" style={{width: `${(attemptedCount / Math.max(1,totalQuestions)) * 100}%`}} />
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px] font-medium text-slate-600"><span className={isOnline ? 'text-emerald-700' : 'text-amber-800'}>{isOnline ? (questionLang === 'hi' ? 'ऑनलाइन' : 'Online') : (questionLang === 'hi' ? 'ऑफलाइन' : 'Offline')}</span><span role="status">{examServerAutosaveEnabled ? (serverDraftStatus === 'conflict' ? (questionLang === 'hi' ? 'सर्वर पर अलग उत्तर हैं; पुनः खोलें' : 'Different server answers; reopen test') : serverDraftStatus === 'saved' && isOnline ? (questionLang === 'hi' ? 'उत्तर सर्वर पर सुरक्षित' : 'Answers saved on server') : localAnswersSaved ? (questionLang === 'hi' ? 'इस डिवाइस पर सुरक्षित; सर्वर पुष्टि बाकी' : 'Saved locally; server sync pending') : (questionLang === 'hi' ? 'सेव पुष्टि बाकी' : 'Save not confirmed')) : localAnswersSaved ? (questionLang === 'hi' ? 'उत्तर इस ब्राउज़र में सुरक्षित' : 'Answers saved on this device') : (questionLang === 'hi' ? 'उत्तर सुरक्षित होने की पुष्टि नहीं' : 'Local save not confirmed')}</span></div>
              {!examServerAutosaveEnabled && timeLeftSeconds > 0 && (
                <p className="mt-1 text-[11px] font-medium text-amber-800" role="status">{questionLang === 'hi' ? 'सर्वर ऑटो-सेव अभी उपलब्ध नहीं है। परिणाम सुरक्षित करने के लिए समय समाप्त होने से पहले Submit करें।' : 'Server autosave is not available yet. Submit before time expires to save your result.'}</p>
              )}
              {!isOnline && (
                <div role="status" aria-live="polite" className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
                  {localAnswersSaved
                    ? 'इंटरनेट उपलब्ध नहीं है। टाइमर जारी है; उत्तर इस डिवाइस पर सुरक्षित हैं।'
                    : 'इंटरनेट उपलब्ध नहीं है। टाइमर जारी है; इस डिवाइस पर उत्तर सुरक्षित होने की पुष्टि नहीं है।'}
                  <span className="block mt-0.5 text-amber-800">{localAnswersSaved
                    ? 'Offline. Your timer continues; answers are saved on this device.'
                    : 'Offline. Your timer continues; local answer saving is not confirmed.'}</span>
                  {examServerAutosaveEnabled && (
                    <span className="block mt-0.5">{questionLang === 'hi'
                      ? 'समय समाप्त होने से पहले इंटरनेट से जुड़ें। स्वतः जमा होने वाले परिणाम में केवल समय सीमा के भीतर सर्वर द्वारा सुरक्षित उत्तर शामिल होंगे।'
                      : 'Reconnect before the deadline. Automatic submission includes only answers saved on the server before time expires.'}</span>
                  )}
                </div>
              )}
              {autoSubmitPending && (
                <div role="status" aria-live="assertive" className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-900">
                  समय समाप्त। परीक्षा स्वतः सबमिट करने का प्रयास फिर से किया जा रहा है। कृपया पेज खुला रखें।
                  <span className="block mt-0.5 text-rose-800">Time is up. Automatic submission will keep retrying; please keep this page open.</span>
                </div>
              )}
            </div>
            {/* MOBILE QUESTION PALETTE: compact collapsible navigation */}
            <div className="lg:hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center gap-2 p-2.5">
                <button
                  type="button"
                  onClick={() => setShowMobilePalette((open) => !open)}
                  aria-expanded={showMobilePalette}
                  className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-left text-xs font-bold text-slate-800"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Layers className="h-4 w-4 shrink-0 text-sky-800" />
                    <span className="truncate">Question Palette / प्रश्न सूची</span>
                    <span className="shrink-0 rounded-md bg-sky-100 px-2 py-0.5 font-mono text-[10px] text-sky-900">{attemptedCount}/{totalQuestions}</span>
                  </span>
                  <ChevronRight className={`h-4 w-4 shrink-0 transition-transform ${showMobilePalette ? 'rotate-90' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => handleSubmitQuiz()}
                  disabled={submissionStatus.loading}
                  className="shrink-0 rounded-lg bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:opacity-50"
                >
                  Submit
                </button>
              </div>

              {showMobilePalette && (
                <div className="border-t border-slate-100 p-3">
                  <div className="mb-3 grid grid-cols-3 gap-2 text-[10px] font-semibold">
                    <div className="rounded-lg bg-emerald-50 px-2 py-1.5 text-center text-emerald-800">Answered: {attemptedCount}</div>
                    <div className="rounded-lg bg-slate-100 px-2 py-1.5 text-center text-slate-700">Unanswered: {unattemptedCount}</div>
                    <div className="rounded-lg bg-purple-50 px-2 py-1.5 text-center text-purple-800">Review: {reviewCount}</div>
                  </div>
                  <div className="grid grid-cols-6 sm:grid-cols-8 gap-2">
                    {questionsList.map((_, idx) => {
                      const isAnswered = selectedAnswers[idx] !== undefined;
                      const isMarked = markedForReview[idx] === true;
                      const isCurrent = currentQuestionIndex === idx;
                      let style = 'border-slate-200 bg-slate-50 text-slate-700';
                      if (isAnswered && isMarked) style = 'border-purple-700 bg-purple-600 text-white';
                      else if (isAnswered) style = 'border-emerald-700 bg-emerald-600 text-white';
                      else if (isMarked) style = 'border-purple-700 bg-purple-600 text-white';
                      if (isCurrent) style += ' ring-2 ring-sky-500 ring-offset-1';
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setCurrentQuestionIndex(idx);
                            setShowMobilePalette(false);
                            if (effectiveViewLayout === 'all') {
                              setTimeout(() => document.getElementById(`q-${idx}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
                            } else {
                              document.getElementById('cbt-test-workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }
                          }}
                          className={`flex h-10 items-center justify-center rounded-lg border text-sm font-bold font-mono transition-colors ${style}`}
                          aria-label={`Go to question ${idx + 1}${isAnswered ? ', answered' : ', unanswered'}`}
                          aria-current={isCurrent ? 'step' : undefined}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate-500">
                    <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" /> Answered</span>
                    <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-slate-200" /> Unanswered</span>
                    <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-purple-600" /> Review</span>
                    <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm border-2 border-sky-500 bg-white" /> Current</span>
                  </div>
                </div>
              )}
            </div>

            <div id="cbt-test-workspace" className={`grid grid-cols-1 lg:grid-cols-12 gap-6 items-start scroll-mt-[180px] ${largeExamText ? 'exam-large-text' : ''}`}>

            {/* LEFT AREA: CURRENT QUESTION (OR ALL QUESTIONS LIST) - 8 COLS */}
            <div className="lg:col-span-8 space-y-4">

              {effectiveViewLayout === 'cbt' ? (
                /* Single Question Interactive CBT Card */
                <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-sm p-4 sm:p-8 transition-all">
                  
                  {/* Question Meta Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sky-900 bg-sky-50 border border-sky-200 px-3 py-1 rounded-lg">
                        {currentQ.chapter}
                      </span>
                      {markedForReview[currentQuestionIndex] && (
                        <span className="bg-purple-100 text-purple-800 font-bold px-2.5 py-0.5 rounded-md flex items-center gap-1">
                          <Bookmark className="w-3 h-3 fill-purple-600 text-purple-600" />
                          <span>Marked for Review</span>
                        </span>
                      )}
                    </div>
                    <div className="text-slate-500 font-semibold font-mono">
                      Question <span className="text-slate-900 font-bold">{currentQuestionIndex + 1}</span> of {totalQuestions}
                    </div>
                  </div>

                  {activePassage && (
                    <section key={currentReadingEn!.id} aria-label={questionLang === 'hi' ? 'गद्यांश' : 'Reading passage'} dir={testContentDirection(selectedTest?.subject)} className="mb-4 rounded-xl border border-sky-200 bg-sky-50 p-3 sm:p-4">
                      <div className="space-y-2 break-words text-sm leading-relaxed text-slate-800 sm:text-base">
                        {activePassage[questionLang].split('\n\n').map((paragraph, index) =>
                          index === 0 ? <h3 key={index} className="font-bold text-sky-950">{paragraph}</h3> : <p key={index}>{paragraph}</p>
                        )}
                      </div>
                    </section>
                  )}
                  {/* Question Text */}
                  <div className="mb-6">
                    <h3 className="exam-question-text break-words text-lg sm:text-xl font-bold text-slate-900 leading-relaxed tracking-normal">
                      {currentQuestionIndex + 1}. {questionLang === 'hi' ? activeQuestionText?.hi : activeQuestionText?.en}
                    </h3>
                    <SstQuestionSign id={currentQ.id} />
                    {questionLang === 'hi' && activeQuestionText?.en && (
                      <p className="mt-1 text-xs text-slate-500 italic">
                        {activeQuestionText?.en}
                      </p>
                    )}
                  </div>

                  {/* Options */}
                  <div className="space-y-3 mb-6">
                    {(questionLang === 'hi' ? currentQ.options.hi : currentQ.options.en).map((opt, optIdx) => {
                      const isOptionChosen = selectedAnswers[currentQuestionIndex] === optIdx;

                      return (
                        <label
                          key={optIdx}
                          onClick={() => handleSelectOption(currentQuestionIndex, optIdx)}
                          className={`flex items-start gap-3.5 p-4 rounded-2xl border transition-all cursor-pointer ${
                            isOptionChosen
                              ? 'bg-sky-50/90 border-sky-600 text-sky-950 font-semibold shadow-xs ring-1 ring-sky-600'
                              : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`cbt-opt-${currentQuestionIndex}`}
                            value={optIdx}
                            checked={isOptionChosen}
                            onChange={() => handleSelectOption(currentQuestionIndex, optIdx)}
                            className="mt-1 h-4 w-4 text-sky-600 border-slate-300 focus:ring-sky-500 cursor-pointer"
                          />
                          <div className="flex-1">
                            <span className="exam-option-text text-base sm:text-lg leading-relaxed">
                              <b className="text-sky-900 mr-2 font-mono">{String.fromCharCode(65 + optIdx)}.</b>
                              {opt}
                            </span>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  {/* Navigation & Question Action Buttons */}
                  <div className="hidden sm:flex pt-4 border-t border-slate-100 flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleReview(currentQuestionIndex)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 border ${
                          markedForReview[currentQuestionIndex]
                            ? 'bg-purple-600 text-white border-purple-600'
                            : 'bg-white text-purple-700 border-purple-200 hover:bg-purple-50'
                        }`}
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        <span>{markedForReview[currentQuestionIndex] ? 'Unmark Review' : 'Mark for Review'}</span>
                      </button>

                      {selectedAnswers[currentQuestionIndex] !== undefined && (
                        <button
                          type="button"
                          onClick={() => handleClearAnswer(currentQuestionIndex)}
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-red-700 bg-white border border-slate-200 hover:bg-red-50 transition-colors flex items-center gap-1"
                        >
                          <Eraser className="w-3.5 h-3.5" />
                          <span>Clear Answer</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={currentQuestionIndex === 0}
                        onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
                        className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 text-xs font-bold transition-colors flex items-center gap-1"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Previous</span>
                      </button>

                      {currentQuestionIndex < totalQuestions - 1 ? (
                        <button
                          type="button"
                          onClick={() => setCurrentQuestionIndex((prev) => Math.min(totalQuestions - 1, prev + 1))}
                          className="px-5 py-2 rounded-xl bg-sky-900 hover:bg-sky-800 text-white text-xs font-bold transition-colors flex items-center gap-1 shadow-xs"
                        >
                          <span>Save &amp; Next</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSubmitQuiz()}
                          className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors flex items-center gap-1 shadow-xs"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Submit Test</span>
                        </button>
                      )}
                    </div>
                  </div>

                </div>
              ) : (
                /* Continuous List View of all questions */
                <div className="space-y-4">
                  {questionsList.map((q, i) => {
                    const isOptionChosen = selectedAnswers[i] !== undefined;

                    return (
                      <div
                        key={q.id || i}
                        id={`q-${i}`}
                        className={`scroll-mt-[180px] bg-white rounded-2xl border p-5 transition-all shadow-xs ${
                          currentQuestionIndex === i
                            ? 'border-sky-500 ring-2 ring-sky-500/20'
                            : 'border-slate-200 hover:border-sky-200'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs text-sky-800 font-bold mb-2">
                          <span>{q.chapter}</span>
                          <span className="font-mono text-slate-500">Q.{i + 1} of {totalQuestions}</span>
                        </div>
                        <h4 className="exam-question-text text-base sm:text-lg font-bold text-slate-900 mb-3 leading-relaxed">
                          {i + 1}. {questionLang === 'hi' ? q.question.hi : q.question.en}
                        </h4>
                        <SstQuestionSign id={q.id} />

                        <div className="space-y-2">
                          {(questionLang === 'hi' ? q.options.hi : q.options.en).map((opt, optIdx) => {
                            const isChosen = selectedAnswers[i] === optIdx;

                            return (
                              <label
                                key={optIdx}
                                onClick={() => handleSelectOption(i, optIdx)}
                                className={`exam-option-text flex items-start gap-3 p-3.5 rounded-xl border text-sm sm:text-base cursor-pointer transition-all ${
                                  isChosen
                                    ? 'bg-sky-50 border-sky-600 text-sky-950 font-semibold'
                                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`list-q-${i}`}
                                  value={optIdx}
                                  checked={isChosen}
                                  onChange={() => handleSelectOption(i, optIdx)}
                                  className="mt-0.5 h-3.5 w-3.5 text-sky-600 border-slate-300"
                                />
                                <span>
                                  <b>{String.fromCharCode(65 + optIdx)}.</b> {opt}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

            </div>

            {/* MOBILE FIXED CONTROLS: always reachable while answering */}
            <div className="sm:hidden fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,23,42,0.12)] backdrop-blur">
              <div className="mx-auto flex max-w-xl items-center gap-2">
                <button type="button" onClick={() => { const next = Math.max(0, currentQuestionIndex - 1); setCurrentQuestionIndex(next); if (effectiveViewLayout === "all") setTimeout(() => document.getElementById(`q-${next}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 40); }} disabled={currentQuestionIndex === 0} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 disabled:opacity-35" aria-label="Previous question"><ChevronLeft className="h-5 w-5" /></button>
                <button type="button" onClick={() => handleToggleReview(currentQuestionIndex)} className={"flex h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-bold " + (markedForReview[currentQuestionIndex] ? "border-purple-600 bg-purple-600 text-white" : "border-purple-200 bg-purple-50 text-purple-800")}><Bookmark className="h-4 w-4 shrink-0" /><span>Review</span></button>
                {currentQuestionIndex < totalQuestions - 1 ? <button type="button" onClick={() => { const next = Math.min(totalQuestions - 1, currentQuestionIndex + 1); setCurrentQuestionIndex(next); if (effectiveViewLayout === "all") setTimeout(() => document.getElementById(`q-${next}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 40); }} className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl bg-sky-900 px-2 text-[11px] font-bold text-white"><span>Next</span><ChevronRight className="h-4 w-4" /></button> : <button type="button" onClick={() => handleSubmitQuiz()} disabled={submissionStatus.loading} className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-2 text-[11px] font-bold text-white disabled:opacity-50"><CheckCircle2 className="h-4 w-4" /><span>Submit Test</span></button>}
                <button type="button" onClick={() => handleSubmitQuiz()} disabled={submissionStatus.loading} className="flex h-11 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-[11px] font-bold text-emerald-800 disabled:opacity-50">Submit</button>
              </div>
            </div>
            {/* RIGHT SIDEBAR: QUESTION PALETTE & SUBMISSION - 4 COLS */}
            <div className="hidden lg:block lg:col-span-4 space-y-4 lg:sticky lg:top-[170px]">

              {/* 3. QUESTION PALETTE BOXES */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <div className="flex items-center justify-between mb-3 text-xs">
                  <span className="font-bold text-slate-800 uppercase tracking-wider">
                    Question Palette (प्रश्न 1-{totalQuestions})
                  </span>
                  <span className="text-[10px] text-slate-500">
                    क्लिक करके सीधे प्रश्न पर जाएं
                  </span>
                </div>

                {/* Question buttons grid */}
                <div className="grid grid-cols-6 sm:grid-cols-6 gap-1.5 max-h-64 overflow-y-auto pr-1">
                  {questionsList.map((_, idx) => {
                    const isAnswered = selectedAnswers[idx] !== undefined;
                    const isMarked = markedForReview[idx] === true;
                    const isCurrent = currentQuestionIndex === idx;

                    let btnStyle = 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200';

                    if (isAnswered && isMarked) {
                      btnStyle = 'bg-purple-600 text-white border-emerald-400 ring-2 ring-emerald-400';
                    } else if (isAnswered) {
                      btnStyle = 'bg-emerald-600 text-white border-emerald-600 shadow-xs';
                    } else if (isMarked) {
                      btnStyle = 'bg-purple-600 text-white border-purple-600';
                    }

                    if (isCurrent) {
                      btnStyle += ' ring-2 ring-sky-500 ring-offset-1 font-black scale-105';
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setCurrentQuestionIndex(idx);
                          if (effectiveViewLayout === 'all') {
                            document.getElementById(`q-${idx}`)?.scrollIntoView({ behavior: 'smooth' });
                          }
                        }}
                        className={`h-8 rounded-lg text-xs font-mono font-bold border transition-all flex items-center justify-center cursor-pointer ${btnStyle}`}
                        title={`प्रश्न ${idx + 1}`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>

                {/* Palette Legend */}
                <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-[10px] text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-emerald-600 inline-block" />
                    <span>उत्तर दिया (Answered)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-slate-100 border border-slate-300 inline-block" />
                    <span>शेष (Not Answered)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-purple-600 inline-block" />
                    <span>समीक्षा (Review)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-white border-2 border-sky-500 inline-block" />
                    <span>वर्तमान (Current)</span>
                  </div>
                </div>

                {/* Submit Test Button in Sidebar */}
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleSubmitQuiz()}
                    disabled={submissionStatus.loading}
                    className="w-full py-3 rounded-xl bg-sky-900 hover:bg-sky-800 text-white text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4 text-amber-400" />
                    <span>Submit &amp; View Result / परिणाम देखें</span>
                  </button>
                </div>
              </div>

            </div>

          </div>
          </div>
        )}

        {/* ATTEMPT DETAILS MODAL (Opened via Upper Right Attempt Details Button) */}
        {showAttemptSummaryModal && studentDetails && matchingActiveAttempt && isTestActive && !isSubmitted && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 animate-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-sky-50 border border-sky-200 text-sky-800 flex items-center justify-center shadow-xs">
                    <BarChart3 className="w-5 h-5 text-sky-700" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-base text-slate-900 font-display">
                      Exam Progress / परीक्षा प्रगति
                    </h3>
                    <p className="text-xs text-slate-500">
                      कुल {totalQuestions} प्रश्नों की वर्तमान स्थिति व प्रगति
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAttemptSummaryModal(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors"
                  title="Close (बंद करें)"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 3 Status Summary Boxes */}
              <div className="grid grid-cols-3 gap-2.5 my-4 text-center">
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3">
                  <div className="text-2xl font-black text-emerald-700 font-mono">
                    {attemptedCount}
                  </div>
                  <div className="text-xs font-bold text-emerald-900 mt-0.5">
                    उत्तर दिए
                  </div>
                  <div className="text-[10px] text-emerald-600 font-medium">Answered</div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3">
                  <div className="text-2xl font-black text-slate-700 font-mono">
                    {unattemptedCount}
                  </div>
                  <div className="text-xs font-bold text-slate-700 mt-0.5">
                    अनुत्तरित
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">Unanswered</div>
                </div>

                <div className="bg-purple-50 border border-purple-200 rounded-2xl p-3">
                  <div className="text-2xl font-black text-purple-700 font-mono">
                    {reviewCount}
                  </div>
                  <div className="text-xs font-bold text-purple-900 mt-0.5">
                    समीक्षा हेतु
                  </div>
                  <div className="text-[10px] text-purple-600 font-medium">Review</div>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="mb-4 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1.5">
                  <span>कुल पूर्णता (Overall Completion)</span>
                  <span className="font-mono text-sky-950 font-black">
                    {((attemptedCount / totalQuestions) * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-300"
                    style={{ width: `${(attemptedCount / totalQuestions) * 100}%` }}
                  />
                </div>
              </div>

              {/* Direct jump grid */}
              <div className="mb-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-2">
                  <span>प्रश्न पर सीधे जाएं (Click to jump):</span>
                  <span className="text-[10px] text-slate-500 font-normal">प्रश्न 1 से {totalQuestions}</span>
                </div>
                <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5 max-h-48 overflow-y-auto p-2 border border-slate-200 rounded-2xl bg-slate-50">
                  {questionsList.map((_, idx) => {
                    const isAnswered = selectedAnswers[idx] !== undefined;
                    const isMarked = markedForReview[idx] === true;
                    const isCurrent = currentQuestionIndex === idx;

                    let bg = 'bg-white text-slate-700 border-slate-200';
                    if (isAnswered && isMarked) bg = 'bg-purple-600 text-white border-purple-700';
                    else if (isAnswered) bg = 'bg-emerald-600 text-white border-emerald-700';
                    else if (isMarked) bg = 'bg-purple-600 text-white border-purple-700';

                    if (isCurrent) bg += ' ring-2 ring-sky-500 ring-offset-1 font-black';

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setCurrentQuestionIndex(idx);
                          setShowAttemptSummaryModal(false);
                          if (effectiveViewLayout === 'all') {
                            document.getElementById(`q-${idx}`)?.scrollIntoView({ behavior: 'smooth' });
                          }
                        }}
                        className={`h-7.5 text-xs font-mono font-bold rounded-lg border flex items-center justify-center transition-all cursor-pointer ${bg}`}
                        title={`प्रश्न ${idx + 1}`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Modal Footer Actions */}
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAttemptSummaryModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition-colors"
                >
                  वापस टेस्ट पर जाएं (Close)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAttemptSummaryModal(false);
                    handleSubmitQuiz();
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>टेस्ट सबमिट करें</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 3: COMPREHENSIVE SCORECARD & RESULTS REVIEW (SHOWN UPON SUBMISSION) */}
        {studentDetails && isSubmitted && matchingServerResult && (
          <div className="space-y-6">

            {/* Scorecard Banner */}
            <div
              id="test-result-card"
              className="bg-white rounded-3xl border-2 border-amber-400 p-6 sm:p-8 text-center shadow-xl animate-in fade-in duration-300"
            >
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold mb-3">
                <CheckCircle2 className="w-4 h-4" />
                <span>टेस्ट सफलतापूर्वक पूरा हुआ ({TOTAL_TEST_MINUTES} Mins CBT Completed)</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display">
                आपका परिणाम (Your Examination Scorecard)
              </h2>

              {/* Student details line */}
              <div className="mt-4 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700 space-y-1">
                <p>
                  <b>विद्यार्थी:</b> {studentDetails.studentName} | <b>{selectedTest.audienceType==='competitive'?'परीक्षा:':'कक्षा:'}</b> {selectedTest.audienceType==='competitive'?examTargetLabel(selectedTest.targetExam||'Competitive'):selectedTest.classLevel}{selectedTest.audienceType!=='competitive'&&<> | <b>रोल नंबर:</b> {studentDetails.rollNo}</>}
                </p>
                <p>
                  <b>मोबाइल:</b> {studentDetails.mobile} | <b>विद्यालय:</b> {studentDetails.school}
                </p>
              </div>

              {/* Score breakdown metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-6 text-center">
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
                  <div className="text-xs text-slate-500">कुल अंक (Score)</div>
                  <div className="text-3xl sm:text-4xl font-black text-sky-900 font-mono mt-1">
                    {marksObtained} <span className="text-sm font-normal text-slate-400">/ {scorecardTotalMarks}</span>
                  </div>
                </div>

                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
                  <div className="text-xs text-slate-500">प्रतिशत (Percentage)</div>
                  <div className="text-3xl sm:text-4xl font-black text-emerald-600 font-mono mt-1">
                    {percentage}%
                  </div>
                </div>

                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
                  <div className="text-xs text-slate-500">सही उत्तर (Correct)</div>
                  <div className="text-3xl sm:text-4xl font-black text-slate-800 font-mono mt-1">
                    {correctCount} <span className="text-sm font-normal text-slate-400">/ {attemptedCount}</span>
                  </div>
                </div>

                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
                  <div className="text-xs text-slate-500">श्रेणी (Division)</div>
                  <div className="text-base sm:text-lg font-bold text-amber-700 mt-2">
                    {Number(percentage) >= 80 ? 'Distinction' : Number(percentage) >= 60 ? 'First Division' : 'Needs Practice'}
                  </div>
                </div>
              </div>

              {/* Performance remarks from Krishan Sir */}
              <div className="max-w-2xl mx-auto p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs sm:text-sm mb-4 text-left">
                <div className="font-bold text-amber-900 mb-1 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-amber-700" />
                  <span>कृषण सर (TGT Social Science) का मार्गदर्शन व टिप्पणी:</span>
                </div>
                <p className="leading-relaxed">
                  {Number(percentage) >= 80
                    ? 'शानदार प्रदर्शन! आपने इस अध्याय की अवधारणाओं को अच्छी तरह समझा है। इसी प्रकार नियमित अभ्यास जारी रखें।'
                    : Number(percentage) >= 60
                    ? 'अच्छा प्रयास! जिन प्रश्नों में गलती हुई है, उनके स्पष्टीकरण पढ़ें और अध्याय का पुनः अभ्यास करें।'
                    : 'अभ्यास जारी रखें! नीचे प्रत्येक प्रश्न का सही उत्तर और स्पष्टीकरण दिया गया है। उन्हें ध्यान से पढ़ें और फिर से टेस्ट दें।'}
                </p>
              </div>

              {/* Data Collection confirmation message */}
              {submissionStatus.message && (
                <div className="mb-4 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3 inline-flex items-center gap-2">
                  <Database className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{displaySubmissionMessage}</span>
                </div>
              )}

              {/* Scorecard Action Buttons */}
              <div className="flex flex-wrap items-center justify-center gap-3 pt-4 border-t border-slate-100">
                {matchingServerResult && serverResult && serverResult.attempt_number < allowedAttempts && <button
                  type="button"
                  onClick={handleReattempt}
                  className="px-6 py-2.5 rounded-xl bg-sky-900 hover:bg-sky-800 text-white text-xs font-bold shadow-md transition-all flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-amber-400" />
                  <span>Re-attempt {totalQuestions} MCQ Test / पुनः टेस्ट दें</span>
                </button>}

                <a
                  href={publicHref('results')}
                  className="px-6 py-2.5 rounded-xl bg-sky-900 hover:bg-sky-800 text-white text-xs font-bold shadow-sm transition-all flex items-center gap-2"
                >
                  <BarChart3 className="w-4 h-4" aria-hidden="true" />
                  <span>{questionLang === 'hi' ? 'रिजल्ट एवं रिपोर्ट कार्ड देखें' : 'View Results & Report Card'}</span>
                </a>
              </div>
            </div>

            {isDatabaseTest && selectedTest.id === HTET_MISSION_TEST_ID && serverResult && user ? (
              <HtetMissionReview key={user.id + ':' + serverResult.id} attemptId={serverResult.id} studentId={user.id} questions={questionsList} language={questionLang} />
            ) : isDatabaseTest ? (
              <div className="bg-sky-50 rounded-3xl border border-sky-200 p-6 sm:p-8 text-center">
                <ShieldCheck className="w-8 h-8 text-sky-700 mx-auto mb-2" />
                <h3 className="font-bold text-sky-950">आपका परिणाम सुरक्षित रूप से जाँचा गया है।</h3>
                <p className="text-sm text-sky-800 mt-1">सही उत्तरों की सूची इस स्क्रीन पर नहीं दिखाई जाती।</p>
              </div>
            ) : (
            /* Detailed Question Review with Green/Red highlights & Explanations */
            <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs">
              <h3 className="text-lg font-bold text-slate-900 mb-6 font-display flex items-center justify-between">
                <span>Detailed Question Review &amp; Explanations (विस्तृत उत्तर एवं समाधान)</span>
                <span className="text-xs text-slate-500 font-normal">Curated by Krishan Sir</span>
              </h3>

              <div className="space-y-5">
                {questionsList.map((q, idx) => {
                  const studentAns = selectedAnswers[idx];
                  const isCorrect = studentAns === q.correctAnswer;
                  const isSkipped = studentAns === undefined;

                  return (
                    <div
                      key={q.id || idx}
                      className={`rounded-2xl border p-5 transition-all ${
                        isCorrect
                          ? 'border-emerald-300 bg-emerald-50/20'
                          : isSkipped
                          ? 'border-slate-200 bg-slate-50/40'
                          : 'border-red-300 bg-red-50/20'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className="font-bold text-slate-700 font-mono">Question {idx + 1} ({q.chapter})</span>
                        {isCorrect ? (
                          <span className="text-emerald-700 font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-4 h-4" /> Correct (+{marksPerQuestion})
                          </span>
                        ) : isSkipped ? (
                          <span className="text-slate-500 font-semibold flex items-center gap-1">
                            <AlertCircle className="w-4 h-4" /> Skipped (0)
                          </span>
                        ) : (
                          <span className="text-red-700 font-bold flex items-center gap-1">
                            <XCircle className="w-4 h-4" /> Incorrect (0)
                          </span>
                        )}
                      </div>

                      <h4 className="text-sm sm:text-base font-bold text-slate-900 mb-3 leading-snug">
                        {questionLang === 'hi' ? q.question.hi : q.question.en}
                      </h4>
                        <SstQuestionSign id={q.id} />

                      {/* Options breakdown */}
                      <div className="grid grid-cols-1 gap-2 mb-3">
                        {(questionLang === 'hi' ? q.options.hi : q.options.en).map((opt, optIdx) => {
                          const isOptCorrect = optIdx === q.correctAnswer;
                          const isStudentPick = optIdx === studentAns;

                          let style = 'bg-white border-slate-200 text-slate-700';
                          if (isOptCorrect) {
                            style = 'bg-emerald-50 border-emerald-400 text-emerald-950 font-bold';
                          } else if (isStudentPick && !isCorrect) {
                            style = 'bg-red-50 border-red-300 text-red-950 line-through';
                          }

                          return (
                            <div
                              key={optIdx}
                              className={`p-2.5 rounded-xl border text-xs flex items-center justify-between ${style}`}
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-sky-900">{String.fromCharCode(65 + optIdx)}.</span>
                                <span>{opt}</span>
                              </div>
                              {isOptCorrect && (
                                <span className="text-[11px] font-bold text-emerald-700 shrink-0">✓ सही उत्तर</span>
                              )}
                              {isStudentPick && !isCorrect && (
                                <span className="text-[11px] font-bold text-red-600 shrink-0">✗ आपका चयन</span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Explanation */}
                      {q.explanation && (
                        <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs">
                          <span className="font-bold text-sky-900">कृषण सर की मुख्य संकल्पना व्याख्या: </span>
                          <span className="text-slate-700">{questionLang === 'hi' ? q.explanation.hi : q.explanation.en}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            )}

          </div>
        )}

      </div>
    </section>
  );
};
