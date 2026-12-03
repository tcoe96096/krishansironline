import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { Search, Menu, X, Home, Layers, BookOpen, Laptop, Newspaper, Info, Phone, Shield, UserRound, GraduationCap, ChevronDown, FileText, Globe, LayoutDashboard, Settings } from 'lucide-react';
import { getPublishedWebsiteConfig } from '../services/siteConfigService';

interface HeaderProps {
  activeSection: string;
  onNavigate: (section: string, panel?: string) => void;
  onOpenSearch: () => void;
  onOpenAuth: () => void;
}

export const Header: React.FC<HeaderProps> = ({ activeSection, onNavigate, onOpenSearch, onOpenAuth }) => {
  const { language, toggleLanguage } = useLanguage();
  const { user, profile, profileLoading, signOut } = useAuth();
  const studentDisplayName = profile?.student_name || user?.user_metadata?.full_name || user?.user_metadata?.name || (profileLoading ? (language === 'en' ? 'Loading…' : 'लोड हो रहा है…') : (language === 'en' ? 'Student' : 'विद्यार्थी'));
  const [siteHeader, setSiteHeader] = useState<Record<string, string>>({});
  useEffect(() => {
    let active = true;
    void getPublishedWebsiteConfig().then((config) => { if (active && config?.header) setSiteHeader(config.header); }).catch((error) => console.warn('Published header configuration unavailable:', error));
    return () => { active = false; };
  }, []);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [accountMenuError, setAccountMenuError] = useState('');
  const [headerHiddenOnScroll, setHeaderHiddenOnScroll] = useState(false);
  const lastScrollY = useRef(0);
  useEffect(() => {
    const handleScroll = () => {
      const examActive = document.body.classList.contains('exam-mode-active') || document.documentElement.classList.contains('exam-mode-active');
      const currentY = Math.max(0, window.scrollY);
      if (!examActive || currentY < 24) {
        setHeaderHiddenOnScroll(false);
        lastScrollY.current = currentY;
        return;
      }
      const delta = currentY - lastScrollY.current;
      if (Math.abs(delta) > 5) setHeaderHiddenOnScroll(delta > 0);
      lastScrollY.current = currentY;
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);
  const navLinks = [
    { id: 'home', label: language === 'en' ? 'Home' : 'होम', icon: Home },
    { id: 'tests', label: language === 'en' ? 'Tests' : 'टेस्ट', icon: Laptop },
    { id: 'exams', label: language === 'en' ? 'All Exams' : 'सभी परीक्षाएँ', icon: GraduationCap },
    { id: 'classes', label: language === 'en' ? 'Classes' : 'कक्षाएं', icon: BookOpen },
    { id: 'materials', label: language === 'en' ? 'Study Materials' : 'अध्ययन सामग्री', icon: Layers },
    { id: 'affairs', label: language === 'en' ? 'Current Affairs' : 'करेंट अफेयर्स', icon: Newspaper },
    { id: 'about', label: language === 'en' ? 'About' : 'परिचय', icon: Info },
    { id: 'contact', label: language === 'en' ? 'Contact' : 'संपर्क', icon: Phone },
  ];
  // Teacher access is routed inside the existing KSOL website, not a separate demo URL.
  const handleNavClick = (id: string, panel?:string) => { onNavigate(id,panel); setMobileMenuOpen(false); setAccountMenuOpen(false); };
  return (
    <header className={`sticky top-0 z-40 bg-white/95 shadow-[0_8px_30px_rgba(88,19,55,.10)] backdrop-blur-xl transition-transform duration-300 ${headerHiddenOnScroll ? "-translate-y-full" : "translate-y-0"}`}>
      <div className="bg-[#881337] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-[18px] flex items-center justify-center overflow-hidden">
          <div className="flex items-center justify-center gap-x-3 sm:gap-x-5 whitespace-nowrap text-[8px] sm:text-[10px] font-semibold tracking-wide text-slate-200">
            <span className="text-amber-300">✦ {language === 'en' ? 'WELCOME' : 'स्वागत है'}</span>
            <span className="text-amber-200 font-extrabold">{siteHeader.ticker || (language === 'en' ? 'FREE Online Learning • Classes 6–12 • Competitive Exams' : 'फ्री ऑनलाइन लर्निंग • कक्षा 6–12 • प्रतियोगी परीक्षाएँ')}</span>
            <span className="hidden sm:inline text-amber-100">| {siteHeader.footer || (language === 'en' ? 'Learn • Practice • Succeed' : 'सीखें • अभ्यास करें • सफल हों')}</span>
          </div>
        </div>
      </div>

      <div className="relative isolate overflow-visible bg-[#fff7ed]">
        <div className="absolute inset-0 -z-10 bg-no-repeat bg-center bg-cover opacity-[.18]" style={{ backgroundImage: `url(${import.meta.env.BASE_URL}images/file_00000000eb6482108586a0d9a2d631c8.png)` }} aria-hidden="true" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-white/95 via-white/85 to-[#fff7ed]/90" aria-hidden="true" />
        <div className="relative max-w-7xl mx-auto px-3 sm:px-5 py-1 sm:py-0 flex flex-col items-stretch justify-center gap-1.5 lg:grid lg:grid-cols-[1fr_auto_1fr] sm:items-center sm:gap-3">
          <div className="flex w-full items-center gap-1.5 min-w-0 sm:w-auto sm:flex-none sm:col-start-1">
            <a href={import.meta.env.BASE_URL} onClick={(e) => { e.preventDefault(); handleNavClick('home'); }} aria-label="Go to home page" className="h-[44px] w-[44px] sm:h-[58px] sm:w-[58px] shrink-0 overflow-hidden rounded-full border-[3px] border-white bg-white shadow-lg ring-2 ring-[#881337]/70 cursor-pointer">
              <img src={`${import.meta.env.BASE_URL}images/file_0000000037ec8208af2a0ed280e2faf8.png`} alt="Krishan Sir Online Learning logo" className="h-full w-full rounded-full object-contain" onError={(e) => { e.currentTarget.src = `${import.meta.env.BASE_URL}images/krishan-sir-logo.svg`; }} />
            </a>
            <a href={import.meta.env.BASE_URL} onClick={(e) => { e.preventDefault(); handleNavClick('home'); }} aria-label="Krishan Sir branding - Go to home page" className="min-w-0 cursor-pointer no-underline">
            <div className="min-w-0">
              <div className="text-[clamp(1.3rem,3.2vw,2rem)] leading-[1.02] font-extrabold tracking-[-.04em] text-[#881337]">{siteHeader.brand || 'Krishan Sir'}</div>
              <div className="mt-0.5 inline-flex items-center gap-1.5 rounded-md bg-[#f59e0b] px-2.5 sm:px-3 py-0.5 text-[#451a03] text-[11px] sm:text-xs font-bold tracking-wide shadow-sm"><GraduationCap className="w-3 h-3" /> {siteHeader.subBrand || 'Online Learning'}</div>
              <div className="mt-0.5 text-[6px] sm:text-[7px] font-semibold tracking-[.08em] uppercase text-[#65132e]">{siteHeader.footer || 'Learn • Practice • Improve • Succeed'}</div>
            </div>
            </a>
          </div>

          <div className="relative z-10 hidden lg:flex w-full shrink-0 items-center justify-end gap-1 py-1 sm:w-auto sm:gap-2 sm:py-0 sm:col-start-3 sm:row-start-1 sm:justify-self-end sm:translate-x-0" aria-label="Header tools">
            <button onClick={onOpenSearch} aria-label="Search" title="Search" className="h-10 w-10 sm:min-h-7 sm:h-7 sm:w-[360px] inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white text-[#881337] px-0 sm:px-3 py-1 shadow-sm ring-1 ring-[#881337]/15 text-xs sm:text-sm font-bold transition hover:-translate-y-0.5 hover:shadow-md"><Search className="w-4 h-4 shrink-0" /><span className="hidden sm:inline">Search</span></button>
            <div className="flex shrink-0 items-center gap-1 sm:ml-4 sm:gap-4">
              <div role="group" aria-label="Select language" className="inline-flex h-9 sm:h-8 items-center rounded-full border border-[#881337]/15 bg-[#fff1df] p-1 shadow-sm">
                <button type="button" onClick={() => { if (language === 'en') toggleLanguage(); }} aria-pressed={language !== 'en'} aria-label="हिन्दी" className={`rounded-full px-2.5 sm:px-3 h-full text-[11px] sm:text-xs font-extrabold transition-colors ${language !== 'en' ? 'bg-[#881337] text-white shadow-sm' : 'text-[#881337] hover:bg-white/80'}`}><span className="sm:hidden">HI</span><span className="hidden sm:inline">हिन्दी</span></button>
                <button type="button" onClick={() => { if (language !== 'en') toggleLanguage(); }} aria-pressed={language === 'en'} aria-label="English" className={`rounded-full px-2.5 sm:px-3 h-full text-[11px] sm:text-xs font-extrabold transition-colors ${language === 'en' ? 'bg-[#881337] text-white shadow-sm' : 'text-[#881337] hover:bg-white/80'}`}><span className="sm:hidden">EN</span><span className="hidden sm:inline">English</span></button>
              </div>
              <button type="button" onClick={() => handleNavClick('teacher')} aria-label="Teacher Management" className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#881337] px-3 text-xs font-bold text-white shadow-sm transition hover:bg-[#70102d]"><GraduationCap className="h-4 w-4" />Teacher</button>
              <div className="relative">
              <button type="button" onClick={() => { if (user) setAccountMenuOpen(open => !open); else onOpenAuth(); }} aria-haspopup={user ? 'menu' : undefined} aria-expanded={user ? accountMenuOpen : undefined} aria-label={user ? "Open student account" : "Student Login"} title={user ? studentDisplayName : "Student Login"} className="h-10 w-10 sm:min-h-7 sm:h-7 sm:w-auto sm:max-w-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#f59e0b] text-[#451a03] px-0 sm:px-3 py-1 text-[11px] sm:text-sm font-extrabold shadow-sm transition hover:-translate-y-0.5 hover:bg-amber-400 hover:shadow-md"><UserRound className="w-4 h-4 shrink-0" /><span className="hidden sm:inline max-w-[180px] truncate">{user ? studentDisplayName : "Student Login"}</span>{user && <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${accountMenuOpen ? 'rotate-180' : ''}`} />}</button>
              {user && accountMenuOpen && <div role="menu" aria-label="Student account options" className="absolute right-0 top-full z-[80] mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 text-slate-800 shadow-[0_16px_40px_rgba(15,23,42,.22)]">
                <div className="border-b border-slate-100 px-4 py-2.5"><p className="truncate text-sm font-bold text-slate-900">{studentDisplayName}</p><p className="text-[11px] text-slate-500">{language === 'en' ? 'Student Account' : 'विद्यार्थी खाता'}</p></div>
                <button role="menuitem" type="button" onClick={() => { setAccountMenuOpen(false); setAccountMenuError(''); handleNavClick('studentDashboard','overview'); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-semibold hover:bg-amber-50"><LayoutDashboard className="h-4 w-4 text-[#881337]" />{language === 'en' ? 'My Dashboard' : 'मेरा डैशबोर्ड'}</button>
                <button role="menuitem" type="button" onClick={() => { setAccountMenuOpen(false); setAccountMenuError(''); profile&&(!profile.learner_type||profile.learner_type==='school')?handleNavClick('studentDashboard','results'):handleNavClick('results'); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-semibold hover:bg-amber-50"><FileText className="h-4 w-4 text-[#881337]" />{language === 'en' ? 'My Results' : 'मेरे परिणाम'}</button>
                <button role="menuitem" type="button" onClick={() => { setAccountMenuOpen(false); setAccountMenuError(''); handleNavClick('studentDashboard','profile'); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-semibold hover:bg-amber-50"><UserRound className="h-4 w-4 text-[#881337]" />{language === 'en' ? 'My Profile' : 'मेरी प्रोफाइल'}</button>
                <button role="menuitem" type="button" onClick={() => { setAccountMenuOpen(false); setAccountMenuError(''); handleNavClick('studentDashboard','settings'); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-semibold hover:bg-amber-50"><Settings className="h-4 w-4 text-[#881337]" />{language === 'en' ? 'Account Settings' : 'खाता सेटिंग्स'}</button>
                <div className="my-1 border-t border-slate-100" />
                <button role="menuitem" type="button" onClick={async () => { setAccountMenuError(''); try { await signOut(); setAccountMenuOpen(false); } catch (error) { setAccountMenuError(error instanceof Error ? error.message : 'Sign out failed.'); } }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50"><Shield className="h-4 w-4" />{language === 'en' ? 'Sign Out' : 'लॉगआउट'}</button>
                {accountMenuError && <p role="alert" className="px-4 py-2 text-xs text-rose-700">{accountMenuError}</p>}
              </div>}
            </div>
            </div>
          </div>
          <div className="hidden lg:block lg:col-start-3" aria-hidden="true" />
        </div>
      </div>

      <nav className="bg-[#fff7ed] text-[#65132e] border-b-[3px] border-[#ecd4bd] shadow-sm" aria-label="Main navigation">
        <div className={`max-w-7xl mx-auto px-3 sm:px-5 flex items-center justify-between min-h-[44px] ${activeSection === 'tests' ? 'gap-1 flex-wrap lg:flex-nowrap' : 'gap-2'}`}>
                    <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="lg:hidden inline-flex items-center gap-2 p-2 rounded-lg text-[#65132e] hover:bg-[#ffedd5]" aria-label="Toggle navigation" aria-expanded={mobileMenuOpen}>
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            <span className={`text-xs font-bold ${activeSection === 'tests' ? 'hidden min-[480px]:inline' : ''}`}>{language === 'en' ? 'Menu' : 'मेन्यू'}</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${mobileMenuOpen ? 'rotate-180' : ''}`} />
          </button>
<div className={`lg:hidden flex min-w-0 items-center justify-end ${activeSection === 'tests' ? 'gap-1 flex-wrap' : 'gap-2'}`}>
            <button type="button" onClick={onOpenSearch} aria-label="Search" title="Search" className="h-10 w-10 shrink-0 inline-flex items-center justify-center rounded-xl border border-[#881337]/20 bg-white text-[#881337] shadow-sm transition hover:bg-[#fffbf5]"><Search className="h-4 w-4" /></button>
            <div role="group" aria-label="Select language" className="inline-flex h-10 shrink-0 items-center rounded-xl border border-[#881337]/20 bg-white p-1 shadow-sm">
              <button type="button" onClick={() => { if (language === 'en') toggleLanguage(); }} aria-pressed={language !== 'en'} aria-label="हिन्दी" className={`h-full rounded-full px-2 text-[11px] font-extrabold ${language !== 'en' ? 'bg-[#881337] text-white shadow-sm' : 'text-[#881337]'}`}>HI</button>
              <button type="button" onClick={() => { if (language !== 'en') toggleLanguage(); }} aria-pressed={language === 'en'} aria-label="English" className={`h-full rounded-full px-2 text-[11px] font-extrabold ${language === 'en' ? 'bg-[#881337] text-white shadow-sm' : 'text-[#881337]'}`}>EN</button>
            </div>
            <button type="button" onClick={() => handleNavClick('teacher')} aria-label="Teacher Management" className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#881337] px-3 text-xs font-bold text-white shadow-sm transition hover:bg-[#70102d]"><GraduationCap className="h-4 w-4" /><span className={activeSection === 'tests' ? 'hidden min-[480px]:inline' : ''}>Teacher</span></button>
            <button type="button" onClick={() => onOpenAuth()} aria-label={user ? "Open student dashboard" : "Student Login"} title={user ? studentDisplayName : "Student Login"} className="h-10 min-w-10 max-w-[150px] shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400 bg-[#f59e0b] px-2 text-[#451a03] shadow-sm transition hover:bg-amber-400"><UserRound className="h-4 w-4 shrink-0" /><span className="max-w-[92px] truncate text-[11px] font-bold">{user ? studentDisplayName : (language === "en" ? "Login" : "लॉगिन")}</span></button>
          </div>
          <div className="hidden lg:flex flex-1 items-center justify-between gap-1">
            {navLinks.map(({id,label,icon:Icon}) => <button key={id} onClick={() => handleNavClick(id)} aria-current={activeSection === id ? 'page' : undefined} className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs sm:text-sm font-extrabold transition-all ${activeSection === id ? 'bg-[#fde4bb] text-[#881337] shadow-sm ring-1 ring-[#efc47b]' : 'text-[#65132e] hover:bg-[#ffedd5] hover:text-[#881337]'}`}><Icon className="w-4 h-4" />{label}</button>)}
          </div>
        </div>
        {mobileMenuOpen && <div className="lg:hidden grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 bg-[#fff7ed] border-t border-[#ecd4bd]">{navLinks.map(({id,label,icon:Icon}) => <button key={id} onClick={() => handleNavClick(id)} aria-current={activeSection === id ? 'page' : undefined} className={`flex items-center gap-2 rounded-xl p-3 text-left text-xs sm:text-sm font-extrabold transition ${activeSection === id ? 'bg-[#fde4bb] text-[#881337]' : 'bg-white text-[#65132e] hover:bg-[#ffedd5]'}`}><Icon className="w-4 h-4 shrink-0" />{label}</button>)}</div>}
      </nav>
    </header>
  );
};
