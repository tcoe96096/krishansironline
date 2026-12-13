import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { normalizeIndianMobile, requireSupabase, studentLoginEmail } from '../lib/supabase';

type StudentRegistration = {
  identifier: string;
  password: string;
  studentName: string;
  studentClass: '6' | '7' | '8' | '9' | '10' | '11' | '12';
  rollNo: string;
  schoolName: string;
  country: string;
  state: string;
  district: string;
  areaType: 'village' | 'city' | 'town' | 'other';
  localityName: string;
  pinCode: string;
};

export type StudentProfile = {
  user_id: string;
  student_name: string;
  learner_type?: 'school' | 'competitive' | 'higher' | 'general';
  target_exam?: string | null;
  education_board?: string | null;
  course?: string | null;
  institution_name?: string | null;
  learning_interest?: string | null;
  additional_target_exams?: string[];
  class_level: string;
  roll_no: string;
  school_name: string;
  country: string;
  state: string | null;
  district: string | null;
  area_type: string | null;
  locality_name: string | null;
  pin_code: string | null;
  created_at: string;
  updated_at: string;
  approval_status: 'pending' | 'approved' | 'rejected';
  account_status: 'active' | 'suspended' | 'deleted';
  deleted_at: string | null;
};

type AuthContextValue = {
  user: User | null;
  session: Session | null;
  profile: StudentProfile | null;
  loading: boolean;
  profileLoading: boolean;
  configured: boolean;
  isAdmin: boolean;
  adminLoading: boolean;
  adminVerificationError: boolean;
  signInWithGoogle: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  signInWithMobile: (identifier: string, password: string) => Promise<void>;
  registerStudent: (details: StudentRegistration) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// A tab-scoped marker makes students re-authenticate after the browser session ends.
// It is separate from Supabase persistence so administrator sessions remain unchanged.
const STUDENT_TAB_SESSION_KEY = 'krishansir.student-tab-session.v1';
const clearStudentTabSession = () => {
  try { window.sessionStorage.removeItem(STUDENT_TAB_SESSION_KEY); } catch { /* Storage may be unavailable. */ }
};
const setStudentTabSession = (userId: string) => {
  try { window.sessionStorage.setItem(STUDENT_TAB_SESSION_KEY, userId); } catch { /* Fail closed on next startup. */ }
};
const hasStudentTabSession = (userId: string) => {
  try { return window.sessionStorage.getItem(STUDENT_TAB_SESSION_KEY) === userId; } catch { return false; }
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminVerificationError,setAdminVerificationError]=useState(false);
  const [adminOwner,setAdminOwner]=useState<string|null>(null);
  const [profileOwner,setProfileOwner]=useState<string|null>(null);
  const profileRequest=useRef(0);
  const currentUserId=session?.user?.id??null;
  const currentOwner=useRef<string|null>(null);
  currentOwner.current=currentUserId;

  useEffect(() => {
    let active = true;
    let subscription: { unsubscribe: () => void } | undefined;

    try {
      const client = requireSupabase();
      const authListener = client.auth.onAuthStateChange((event, nextSession) => {
        if (!active || event === 'INITIAL_SESSION') return;
        if (event === 'SIGNED_OUT') clearStudentTabSession();
        setSession(nextSession);
      });
      subscription = authListener.data.subscription;

      void client.auth.getSession().then(async ({ data, error }) => {
        if (!active) return;
        if (error) console.error('Unable to restore Supabase session:', error.message);

        let restoredSession = data.session;
        // Google-registered students may not have the legacy account_type metadata.
        // An owned student profile is the authoritative lifecycle record.
        const restoredLifecycle = restoredSession ? await client.from('student_profiles')
          .select('approval_status,account_status,deleted_at')
          .eq('user_id',restoredSession.user.id).maybeSingle() : null;
        const restoredStudent = !!restoredLifecycle?.data || restoredSession?.user.user_metadata?.account_type === 'student';
        // OAuth return for an existing student may start in a fresh tab session.
        // Only an Auth-server-confirmed Google identity can initialize the tab marker.
        // This marker never grants a database role or changes lifecycle status.
        if (restoredSession && restoredStudent && !hasStudentTabSession(restoredSession.user.id)) {
          let googleCallback=false;
          try {
            googleCallback=import.meta.env.VITE_GOOGLE_STUDENT_REGISTRATION_ENABLED==='true' &&
              window.sessionStorage.getItem('ksol.student-google.callback')==='1';
          } catch { /* Fail closed. */ }
          if(googleCallback){
            const {data:confirmed,error:confirmationError}=await client.auth.getUser();
            const verified=confirmed.user?.identities?.some(identity=>identity.provider==='google' &&
              (identity.identity_data?.email_verified===true||identity.identity_data?.email_verified==='true'));
            if(!confirmationError&&confirmed.user?.id===restoredSession.user.id&&verified){
              setStudentTabSession(restoredSession.user.id);
            }
          }
        }
        if (restoredSession && restoredStudent && !hasStudentTabSession(restoredSession.user.id)) {
          clearStudentTabSession();
          await client.auth.signOut({ scope: 'local' });
          restoredSession = null;
        }

        // Enforce the server-backed lifecycle state on tab-session restoration.
        // A transient network error does not sign the student out; database RLS
        // and start_test_attempt remain authoritative while connectivity returns.
        if (restoredSession && restoredStudent) {
          const lifecycle=restoredLifecycle?.data;
          const lifecycleError=restoredLifecycle?.error;
          if (!lifecycleError && (!lifecycle ||
            lifecycle.approval_status !== 'approved' ||
            lifecycle.account_status !== 'active' ||
            Boolean(lifecycle?.deleted_at)
          )) {
            clearStudentTabSession();
            await client.auth.signOut({ scope: 'local' });
            restoredSession = null;
          }
        }

        if (!active) return;
        setSession(restoredSession);
        setLoading(false);
      }).catch((error) => {
        if (!active) return;
        console.error('Unable to initialize authentication:', error);
        setLoading(false);
      });
    } catch (error) {
      console.warn(error instanceof Error ? error.message : 'Supabase is not configured.');
      setLoading(false);
    }

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, []);

  // Do not sign students out on a transient offline event. Keep the local Supabase
  // session and the server-authoritative attempt clock intact; the test engine saves
  // answers locally and retries auto-submission when the connection returns.

  const refreshProfile = useCallback(async () => {
    const owner=currentUserId;
    const request=++profileRequest.current;
    if(!owner){setProfile(null);setProfileOwner(null);setProfileLoading(false);return;}
    setProfileLoading(true);
    try {
      const {data,error}=await requireSupabase().from('student_profiles')
        .select('user_id, student_name, class_level, roll_no, school_name, country, state, district, area_type, locality_name, pin_code, created_at, updated_at, approval_status, account_status, deleted_at, learner_type, target_exam, education_board, course, institution_name, learning_interest, additional_target_exams')
        .eq('user_id',owner).maybeSingle();
      if(request!==profileRequest.current||currentOwner.current!==owner)return;
      if(error)throw error;
      setProfile(data as StudentProfile|null);
      setProfileOwner(owner);
      // Onboarding can create a profile after the Google callback session is restored.
      // Mark the current tab only after the server has returned an active owned profile.
      if(data?.approval_status==='approved'&&data.account_status==='active'&&!data.deleted_at){
        try{
          if(window.sessionStorage.getItem('ksol.student-google.callback')==='1')setStudentTabSession(owner);
        }catch{/* Storage unavailable */}
      }
    }catch(error){
      if(request===profileRequest.current&&currentOwner.current===owner){
        setProfile(null);setProfileOwner(owner);
      }
      throw error;
    }finally{
      if(request===profileRequest.current&&currentOwner.current===owner)setProfileLoading(false);
    }
  },[currentUserId]);

  useEffect(()=>{
    void refreshProfile().catch(()=>{});
    return()=>{profileRequest.current++;};
  },[refreshProfile]);

  useEffect(() => {
    let active = true;
    if (!session?.user) {
      setIsAdmin(false);
      setAdminOwner(null);
      setAdminLoading(false);
      setAdminVerificationError(false);
      return;
    }
    const owner=session.user.id;
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),12000);
    setAdminLoading(true);
    setAdminOwner(null);
    setIsAdmin(false);
    setAdminVerificationError(false);
    void (async () => {
      try {
        const { data, error } = await requireSupabase()
          .from('user_roles')
          .select('role')
          .eq('user_id', session.user.id)
          .in('role', ['admin', 'super_admin'])
          .limit(1)
          .abortSignal(controller.signal)
          .maybeSingle();
        if (!active||currentOwner.current!==owner) return;
        if (error) {
          console.error('Unable to verify admin role:', error.message);
          setIsAdmin(false);
          setAdminVerificationError(true);
        } else {
          setIsAdmin(Boolean(data));
          setAdminVerificationError(false);
        }
        setAdminOwner(owner);
      } catch {
        if(active&&currentOwner.current===owner){setIsAdmin(false);setAdminVerificationError(true);setAdminOwner(owner);}
      } finally {
        window.clearTimeout(timeout);
        if (active&&currentOwner.current===owner) setAdminLoading(false);
      }
    })();
    return () => { active = false; window.clearTimeout(timeout); controller.abort(); };
  }, [session?.user?.id]);

  const signInWithGoogle = useCallback(async () => {
    const { error } = await requireSupabase().auth.signInWithOAuth({
      provider: 'google',
      options: {
        // Always return to the Admin route after Google OAuth. Preserve a hosting
        // subpath (for example GitHub Pages) while avoiding an accidental homepage return.
        redirectTo: (() => {
          const pathSegments = window.location.pathname.split('/').filter(Boolean);
          if (pathSegments[pathSegments.length - 1] === 'admin') pathSegments.pop();
          const adminPath = `/${pathSegments.concat('admin').join('/')}/`;
          return new URL(adminPath, window.location.origin).toString();
        })(),
      },
    });
    if (error) throw error;
  }, []);

  const signInWithMobile = useCallback(async (identifierInput: string, password: string) => {
    const input = identifierInput.trim();
    // Email accounts use their real email; legacy/new mobile accounts use a stable internal alias.
    const email = input.includes('@') ? input.toLowerCase() : studentLoginEmail(input);
    const client = requireSupabase();
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (data.session?.user) {
      // This is the student password entry point, including Google-origin students.
      // Require an approved profile regardless of user-editable Auth metadata.
      const { data: lifecycle, error: lifecycleError } = await client
        .from('student_profiles')
        .select('approval_status,account_status,deleted_at')
        .eq('user_id', data.session.user.id)
        .maybeSingle();
      if (lifecycleError || !lifecycle) {
        clearStudentTabSession();
        await client.auth.signOut({ scope: 'local' });
        throw new Error('विद्यार्थी प्रोफाइल सत्यापित नहीं हो सकी। कृपया Admin से संपर्क करें।');
      }
      if (lifecycle.approval_status !== 'approved') {
        clearStudentTabSession();
        await client.auth.signOut({ scope: 'local' });
        throw new Error(lifecycle.approval_status === 'rejected'
          ? 'आपका Registration अस्वीकार किया गया है। कृपया Admin से संपर्क करें।'
          : 'आपका Registration Admin Approval के लिए Pending है। Approval के बाद Login करें।');
      }
      if (lifecycle.account_status !== 'active' || lifecycle.deleted_at) {
        clearStudentTabSession();
        await client.auth.signOut({ scope: 'local' });
        throw new Error('आपका Student Account अभी Active नहीं है। कृपया Admin से संपर्क करें।');
      }
      setStudentTabSession(data.session.user.id);
    } else {
      throw new Error('Login session could not be established.');
    }
  }, []);

  const registerStudent = useCallback(async (details: StudentRegistration) => {
    const input = details.identifier.trim();
    const isEmail = input.includes('@');
    const mobile = isEmail ? null : normalizeIndianMobile(input);
    const email = isEmail ? input.toLowerCase() : studentLoginEmail(mobile as string);
    if (isEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('कृपया वैध Email ID दर्ज करें।');
    }
    if (details.password.length < 8 || !/[A-Za-z]/.test(details.password) || !/\d/.test(details.password)) {
      throw new Error('पासवर्ड कम-से-कम 8 अक्षरों का होना चाहिए और उसमें अक्षर तथा अंक दोनों होने चाहिए।');
    }
    const { data, error } = await requireSupabase().auth.signUp({
      email,
      password: details.password,
      options: {
        data: {
          full_name: details.studentName.trim(),
          student_class: details.studentClass,
          roll_no: details.rollNo.trim(),
          school_name: details.schoolName.trim(),
          country: details.country.trim(),
          state: details.state.trim(),
          district: details.district.trim(),
          area_type: details.areaType,
          locality_name: details.localityName.trim(),
          pin_code: details.pinCode.trim(),
          account_type: 'student',
          login_method: isEmail ? 'email' : 'mobile',
          mobile_number: mobile,
        },
      },
    });
    if (error) throw error;
    // New self-registrations are pending by default; do not leave them signed in.
    if (data.session?.user.user_metadata?.account_type === 'student') {
      clearStudentTabSession();
      const { error: signOutError } = await requireSupabase().auth.signOut({ scope: 'local' });
      if (signOutError) throw signOutError;
    }
  }, []);

  const signOut = useCallback(async () => {
    clearStudentTabSession();
    const { error } = await requireSupabase().auth.signOut();
    if (error) throw error;
    setProfile(null);
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user: session?.user ?? null,
    session,
    profile:currentUserId&&profileOwner===currentUserId&&profile?.user_id===currentUserId?profile:null,
    loading,
    profileLoading:!!currentUserId&&(profileLoading||profileOwner!==currentUserId),
    isAdmin:!!currentUserId&&adminOwner===currentUserId&&isAdmin,
    adminLoading:!!currentUserId&&(adminLoading||adminOwner!==currentUserId),
    adminVerificationError:!!currentUserId&&adminOwner===currentUserId&&adminVerificationError,
    signInWithGoogle,
    configured: (() => {
      try { requireSupabase(); return true; } catch { return false; }
    })(),
    refreshProfile,
    signInWithMobile,
    registerStudent,
    signOut,
  }), [session, profile, loading, profileLoading, isAdmin, adminLoading, adminVerificationError, currentUserId, profileOwner, adminOwner, signInWithGoogle, refreshProfile, signInWithMobile, registerStudent, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
};
