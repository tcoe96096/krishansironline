import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { publicHref, infoLinks } from '../data/publicInfo';
import { Search, Menu, X, Home, Layers, BookOpen, Laptop, Newspaper, Info, Headset, UserRound, GraduationCap, ChevronDown, FileText, Globe, LayoutDashboard, Settings, LogOut } from 'lucide-react';
import { getPublishedWebsiteConfig } from '../services/siteConfigService';
import {teacherCall} from '../services/teacherManagement';
import {isOwnTeacherSnapshot} from '../lib/teacherSnapshotValidation';
import {teacherBetaEnabled} from '../lib/teacherBetaFlags';
import { EXAM_CATALOG, type PublicExamEntry } from './CompetitiveExamPage';
import {teacherExamTestTargets,examTargetLabel} from '../lib/teacherManagementValidation';

interface HeaderProps {
  activeSection: string;
  siteLogo?:string|null;
  publishedHeader?:Record<string,string>|null;
  examCatalog?:readonly PublicExamEntry[];
  onNavigate: (section: string, panel?: string) => void;
  onOpenSearch: () => void;
  onOpenAuth: () => void;
}

type NavMenuKind = 'classes'|'exams'|'materials'|'tests'|'affairs'|'about'|'support';
type NavMenuKey = `${NavMenuKind}-${'desktop'|'mobile'}`;

export const Header: React.FC<HeaderProps> = ({ activeSection, onNavigate, onOpenSearch, onOpenAuth, siteLogo, examCatalog=EXAM_CATALOG, publishedHeader }) => {
  const { language, toggleLanguage } = useLanguage();
  const { user, profile, profileLoading, signOut } = useAuth();
  // Account presentation is derived from the authenticated teacher record, never user metadata.
  const [facultyAccount,setFacultyAccount]=useState<{owner:string;kind:'faculty'|'none'|'unknown';name?:string}|null>(null);
  useEffect(()=>{let active=true;setFacultyAccount(null);const owner=user?.id;if(owner){if(!teacherBetaEnabled)setFacultyAccount({owner,kind:'none'});else void teacherCall<unknown>('teacher_v2_snapshot',{p_user_id:owner}).then(record=>{if(!active)return;setFacultyAccount(record===null?{owner,kind:'none'}:isOwnTeacherSnapshot(record,owner)?{owner,kind:'faculty',name:record.display_name}:{owner,kind:'unknown'});}).catch(()=>{if(active)setFacultyAccount({owner,kind:'unknown'});});}return()=>{active=false;};},[user?.id]);
  const confirmedAccount=facultyAccount?.owner===user?.id?facultyAccount:null;
  const isFacultyAccount=confirmedAccount?.kind==='faculty';
  const isStudentAccount=confirmedAccount?.kind==='none'&&!profileLoading&&Boolean(profile&&profile.user_id===user?.id);
  const facultyBase=import.meta.env.BASE_URL+'teacher-dashboard/';
  const facultyEntry=import.meta.env.BASE_URL+(user?'teacher-dashboard/':'teacher-login/');
  const studentDisplayName = profile?.student_name || user?.user_metadata?.full_name || user?.user_metadata?.name || (language === 'en' ? 'Student' : 'विद्यार्थी');
  const accountDisplayName=isFacultyAccount?(confirmedAccount?.name||'Faculty'):isStudentAccount?studentDisplayName:(user?.user_metadata?.full_name||user?.user_metadata?.name||(language==='en'?'Account':'खाता'));
  const [logoFailed,setLogoFailed]=useState(false);
  useEffect(()=>setLogoFailed(false),[siteLogo]);
  const [fallbackHeader, setSiteHeader] = useState<Record<string, string>>({});
  const siteHeader=publishedHeader===undefined?fallbackHeader:publishedHeader??{};
  useEffect(() => {
    if(publishedHeader!==undefined)return;
    let active = true;
    void getPublishedWebsiteConfig().then((config) => { if (active && config?.header) setSiteHeader(config.header); }).catch((error) => console.warn('Published header configuration unavailable:', error));
    return () => { active = false; };
  }, [publishedHeader]);
  const [mobileMenuOpen,setMobileMenuOpen]=useState(false);
  const [accountMenuOpen,setAccountMenuOpen]=useState(false);
  const [examMenu,setExamMenu]=useState<NavMenuKey|null>(null);
  const desktopExamRef=useRef<HTMLDivElement>(null);
  const mobileExamRef=useRef<HTMLDivElement>(null);
  const desktopExamButton=useRef<HTMLButtonElement>(null);
  const mobileExamButton=useRef<HTMLButtonElement>(null);
  const [accountMenuError,setAccountMenuError]=useState('');
  const [headerHiddenOnScroll,setHeaderHiddenOnScroll]=useState(false);
  const [floatingLanguageExpanded,setFloatingLanguageExpanded]=useState(false);
  const floatingLanguageRef=useRef<HTMLDivElement>(null);
  const headerRef=useRef<HTMLElement>(null);
  const lastScrollY=useRef(0);
  const accountButton=useRef<HTMLButtonElement>(null);
  const mobileButton=useRef<HTMLButtonElement>(null);
  const openMenu=mobileMenuOpen||accountMenuOpen||examMenu!==null;
  const en=language==='en';
  const closeMenus=()=>{setMobileMenuOpen(false);setAccountMenuOpen(false);setExamMenu(null);};
  useEffect(()=>{
    lastScrollY.current=Math.max(0,window.scrollY);
    setHeaderHiddenOnScroll(false);
    const handleScroll=()=>{
      const y=Math.max(0,window.scrollY),delta=y-lastScrollY.current;
      const focused=headerRef.current?.contains(document.activeElement)&&document.activeElement?.matches(':focus-visible');
      if(y<=6||openMenu||focused){setHeaderHiddenOnScroll(false);lastScrollY.current=y;return;}
      if(Math.abs(delta)>=3){setHeaderHiddenOnScroll(delta>0);lastScrollY.current=y;}
    };
    window.addEventListener('scroll',handleScroll,{passive:true});
    return()=>window.removeEventListener('scroll',handleScroll);
  },[openMenu,activeSection]);
  useEffect(()=>{
    if(!openMenu)return;
    const outside=(event:PointerEvent)=>{if(!(event.target instanceof Node))return;if(!headerRef.current?.contains(event.target)){closeMenus();return;}if(examMenu&&!(examMenu.endsWith('-desktop')?desktopExamRef.current:mobileExamRef.current)?.contains(event.target))setExamMenu(null);};
    const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){if(examMenu){setExamMenu(null);(examMenu.endsWith('-desktop')?desktopExamButton.current:mobileExamButton.current)?.focus();return;}closeMenus();(accountMenuOpen?accountButton.current:mobileButton.current)?.focus();}};
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);};
  },[openMenu,accountMenuOpen,examMenu]);
  useEffect(()=>{closeMenus();setHeaderHiddenOnScroll(false);},[activeSection,user?.id]);
  const navLinks=[
    {id:'home',label:en?'Home':'होम',short:en?'Home':'होम',icon:Home},
    {id:'exams',label:en?'Competitive Exams':'प्रतियोगी परीक्षाएँ',short:en?'Exams':'परीक्षाएँ',icon:GraduationCap},
    {id:'classes',label:en?'Classes':'कक्षाएँ',short:en?'Classes':'कक्षाएँ',icon:BookOpen},
    {id:'materials',label:en?'Study Materials':'अध्ययन सामग्री',short:en?'Study':'अध्ययन',icon:Layers},
    {id:'tests',label:en?'Online Tests':'ऑनलाइन टेस्ट',short:en?'Tests':'टेस्ट',icon:Laptop},
    {id:'affairs',label:en?'Current Affairs':'करेंट अफेयर्स',short:en?'Affairs':'समसामयिकी',icon:Newspaper},
    {id:'about',label:en?'About':'परिचय',short:en?'About':'परिचय',icon:Info},
    {id:'support',label:en?'Support':'सहायता',short:en?'Support':'सहायता',icon:Headset}
  ];
  const handleNavClick=(id:string,panel?:string)=>{closeMenus();setAccountMenuError('');onNavigate(id,panel);};
  const publicNavHref=(id:string,panel?:string)=>{
    const slugs:Record<string,string>={home:'',classes:'classes',materials:'study-materials',tests:'online-tests',exams:'all-exams',affairs:'current-affairs',about:'about',contact:'support',support:'support'};
    const slug=slugs[id]??infoLinks.find(link=>link.id===id)?.slug;
    if(slug===undefined)throw new Error('Unknown public navigation: '+id);
    if(id==='exams'&&panel?.endsWith(':materials'))return publicHref(slug)+'?exam='+encodeURIComponent(panel.slice(0,-10))+'&section=materials';
    if(id==='materials'&&panel==='polity')return publicHref(slug)+'?section=polity';
    const param=id==='classes'||id==='materials'?'class':id==='exams'?'exam':id==='tests'?(panel&&/^[6-9]$|^1[0-2]$/.test(panel)?'class':'exam'):id==='affairs'||id==='about'?'section':null;
    return publicHref(slug)+(param&&panel?'?'+param+'='+encodeURIComponent(panel):'');
  };
  const handlePublicLink=(event:React.MouseEvent<HTMLAnchorElement>,id:string,panel?:string)=>{
    if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    event.preventDefault();handleNavClick(id,panel);
  };
  const menuItem='flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-700 hover:bg-[#f1e5fc] focus-visible:ring-2 focus-visible:ring-[#793bb0]';
  const toolButton='inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#e4c7fa] bg-white px-2 text-[#35095b] hover:bg-[#f2e7ff] focus-visible:ring-2 focus-visible:ring-[#ffab55] lg:h-9 lg:px-3';
  const navActive=(id:string)=>activeSection===id||(id==='support'&&['contact','help','feedback','grievance','examPolicy','accessibility'].includes(activeSection));
  // Keep all navigation buttons on the same geometry and colour rules; only the competitive priority and selected page are highlighted.
  const navClass=(id:string)=>'box-border flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-xs font-semibold leading-5 transition-colors focus-visible:ring-2 focus-visible:ring-[#ffab55] '+(navActive(id)?'border-transparent bg-[#c44708] text-white':id==='exams'?'border-[#ffab55]/80 bg-[#602496] text-[#fff4e6] hover:bg-[#773bb1]':'border-transparent bg-transparent text-white hover:bg-[#602496]');
  const affairsCatalog = [
    {id:'daily',title:'Daily Current Affairs',hi:'दैनिक करेंट अफेयर्स'},
    {id:'weekly',title:'Weekly Current Affairs',hi:'साप्ताहिक करेंट अफेयर्स'},
    {id:'monthly',title:'Monthly Current Affairs',hi:'मासिक करेंट अफेयर्स'},
    {id:'quarterly',title:'Quarterly Current Affairs',hi:'त्रैमासिक करेंट अफेयर्स'},
    {id:'halfyearly',title:'Half-yearly Current Affairs',hi:'अर्धवार्षिक करेंट अफेयर्स'},
    {id:'yearly',title:'Annual Current Affairs',hi:'वार्षिक करेंट अफेयर्स'},
    {id:'gk',title:'Static GK',hi:'स्थायी सामान्य ज्ञान'},
    {id:'one',title:'One Liner',hi:'एक पंक्ति तथ्य'},
    {id:'mcq',title:'MCQ Practice',hi:'MCQ अभ्यास'},
    {id:'exam',title:'Exam-wise GK',hi:'परीक्षावार सामान्य ज्ञान'},
    {id:'notes',title:'Revision / PDF',hi:'रिवीजन / PDF'},
  ];
  const aboutCatalog = [
    {id:'overview',title:'About KSOL',hi:'KSOL का परिचय'},
    {id:'educator',title:'About Krishan Sir',hi:'कृष्ण सर का परिचय'},
    {id:'mission',title:'Vision & Mission',hi:'दृष्टि एवं उद्देश्य'},
    {id:'facilities',title:'Learning Facilities',hi:'शैक्षणिक सुविधाएँ'},
    {id:'achievements',title:'Qualifications & Achievements',hi:'योग्यताएँ एवं उपलब्धियाँ'},
    {id:'team',title:'Academic Team',hi:'शैक्षणिक टीम'},
  ];
  const supportCatalog = [
    {id:'contact',title:'Contact & Student Doubts',hi:'संपर्क एवं विद्यार्थी शंका'},
    {id:'help',title:'Technical Help & FAQ',hi:'तकनीकी सहायता एवं प्रश्नोत्तर'},
    {id:'examPolicy',title:'Exam & Result Support',hi:'परीक्षा एवं परिणाम सहायता'},
    {id:'feedback',title:'Feedback & Suggestions',hi:'सुझाव एवं प्रतिक्रिया'},
    {id:'grievance',title:'Complaint / Grievance',hi:'शिकायत निवारण'},
    {id:'accessibility',title:'Accessibility Support',hi:'सुगम्यता सहायता'},
  ];
  const classCatalog=['6','7','8','9','10','11','12'].map(id=>({id,title:'Class '+id,hi:'कक्षा '+id}));
  type ResourceLink={id:string;title:string;hi:string;page:string;panel?:string};
  const resourceGroups=(kind:'materials'|'tests')=>{
    const competitive:ResourceLink[]=kind==='materials'?examCatalog.map(exam=>({id:exam.id,title:exam.title,hi:exam.hi,page:'exams',panel:exam.id+':materials'})):[...new Set(examCatalog.flatMap(exam=>[...teacherExamTestTargets('exam:'+exam.id)]))].map(target=>({id:target,title:examTargetLabel(target),hi:examTargetLabel(target),page:'tests',panel:target}));
    const school:ResourceLink[]=classCatalog.map(item=>({...item,page:kind,panel:item.id}));
    if(kind==='materials')school.push({id:'polity',title:'Political Science',hi:'राजनीति विज्ञान',page:'materials',panel:'polity'});
    return [{label:en?'Competitive Exams':'प्रतियोगी परीक्षाएँ',items:competitive},{label:en?'School & Other Resources':'स्कूल एवं अन्य संसाधन',items:school}];
  };
  const renderNavSelect = (kind:NavMenuKind,mobile:boolean) => {
    const mode=mobile?'mobile':'desktop';
    const menuKey:NavMenuKey=`${kind}-${mode}`;
    const expanded=examMenu===menuKey;
    const menuId='ksol-'+kind+'-'+mode;
    const Icon=kind==='materials'?Layers:kind==='tests'?Laptop:kind==='classes'?BookOpen:kind==='exams'?GraduationCap:kind==='affairs'?Newspaper:kind==='about'?Info:Headset;
    const catalog=kind==='classes'?classCatalog:kind==='exams'?examCatalog:kind==='affairs'?affairsCatalog:kind==='about'?aboutCatalog:supportCatalog;
    const label=kind==='materials'?(en?'Study Materials':'अध्ययन सामग्री'):kind==='tests'?(en?'Online Tests':'ऑनलाइन टेस्ट'):kind==='classes'?(en?'Classes':'कक्षाएँ'):kind==='exams'?(en?'Competitive Exams':'प्रतियोगी परीक्षाएँ'):kind==='affairs'?(en?'Current Affairs':'करेंट अफेयर्स'):kind==='about'?(en?'About':'परिचय'):(en?'Support':'सहायता');
    return <div key={kind} ref={expanded?(mobile?mobileExamRef:desktopExamRef):undefined} className={mobile?'relative col-span-2 min-w-0':'relative min-w-0'}>
      <button ref={expanded?(mobile?mobileExamButton:desktopExamButton):undefined} type="button" aria-expanded={expanded} aria-controls={menuId} aria-current={navActive(kind)?'page':undefined} onClick={()=>{setExamMenu(current=>current===menuKey?null:menuKey);setAccountMenuOpen(false);}} className={navClass(kind)+' w-full '+(mobile?'justify-start '+(navActive(kind)?'':'bg-[#481477]'):'whitespace-nowrap !px-2')}><Icon className="h-4 w-4 shrink-0" aria-hidden="true"/><span>{label}</span><ChevronDown className={'ml-auto h-3.5 w-3.5 shrink-0 transition-transform duration-200 motion-reduce:transition-none '+(expanded?'rotate-180':'')} aria-hidden="true"/></button>
      <div id={menuId} aria-hidden={!expanded} className={(mobile?'grid transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none '+(expanded?'grid-rows-[1fr] opacity-100':'grid-rows-[0fr] opacity-0 invisible'):'absolute '+((kind==='exams'||kind==='classes'||kind==='materials'||kind==='tests')?'left-0':'right-0')+' top-full z-50 mt-1 '+(kind==='affairs'||kind==='materials'||kind==='tests'?'w-[26rem] max-w-[90vw]':'w-max min-w-full max-w-[min(20rem,90vw)]')+' origin-top transition-all duration-200 motion-reduce:transition-none '+(expanded?'visible translate-y-0 opacity-100':'invisible -translate-y-1 opacity-0'))}>
        <div className="min-h-0 overflow-hidden"><div className={'rounded-lg border border-[#d8bfee] bg-white p-2 shadow-lg '+((kind==='affairs'||kind==='exams'||kind==='classes'||kind==='materials'||kind==='tests')?(mobile?'max-h-[38dvh] overflow-y-auto overscroll-contain [scrollbar-width:thin]':'max-h-[65dvh] overflow-y-auto overscroll-contain [scrollbar-width:thin]'):'')}>
          {kind==='materials'||kind==='tests'?<div>
            <a tabIndex={expanded?0:-1} href={publicNavHref(kind)} onClick={event=>handlePublicLink(event,kind)} className={menuItem+' mb-1 bg-[#f1e5fc] !text-[#4c117e]'}><Icon className="h-4 w-4 shrink-0" aria-hidden="true"/>{kind==='materials'?(en?'All Study Materials':'सभी अध्ययन सामग्री'):(en?'All Online Tests':'सभी ऑनलाइन टेस्ट')}</a>
            <div className="grid grid-cols-2 gap-2">{resourceGroups(kind).map(group=><div key={group.label} className="min-w-0"><p className="border-b border-[#dfd2ef] px-2 py-1 text-xs font-extrabold text-[#4c117e]">{group.label}</p>{group.items.map(item=><a key={item.id} tabIndex={expanded?0:-1} href={publicNavHref(item.page,item.panel)} onClick={event=>handlePublicLink(event,item.page,item.panel)} className={menuItem+' min-w-0 whitespace-normal !px-2 !py-1.5 !text-xs'}><span className="min-w-0 flex-1">{en?item.title:item.hi}</span></a>)}</div>)}</div>
          </div>:kind==='affairs'?<div className="grid grid-cols-2 gap-2">
            {[{label:en?'Current Affairs':'करेंट अफेयर्स',items:affairsCatalog.slice(0,6)},{label:en?'Study & Practice':'अध्ययन एवं अभ्यास',items:affairsCatalog.slice(6)}].map(group=><div key={group.label} className="min-w-0"><p className="border-b border-[#dfd2ef] px-2 py-1 text-xs font-extrabold text-[#4c117e]">{group.label}</p>{group.items.map(item=><a key={item.id} tabIndex={expanded?0:-1} href={publicNavHref('affairs',item.id)} className={menuItem+' min-w-0 whitespace-normal !px-2 !py-1.5 !text-xs'} onClick={event=>handlePublicLink(event,'affairs',item.id)}><span className="min-w-0 flex-1">{en?item.title:item.hi}</span></a>)}</div>)}
          </div>:catalog.map(item=><a key={item.id} tabIndex={expanded?0:-1} href={kind==='support'?publicNavHref(item.id):publicNavHref(kind,item.id)} className={menuItem+' min-w-0 whitespace-normal !text-xs'} onClick={event=>kind==='support'?handlePublicLink(event,item.id):handlePublicLink(event,kind,item.id)}><Icon className="h-4 w-4 shrink-0 text-[#a93a05]" aria-hidden="true"/><span className="min-w-0 flex-1">{en?item.title:item.hi}</span></a>)}</div></div>
      </div>
    </div>;
  };
  const showFloatingLanguage=headerHiddenOnScroll&&!openMenu;
  useEffect(()=>{if(!showFloatingLanguage)setFloatingLanguageExpanded(false);},[showFloatingLanguage]);
  useEffect(()=>{
    if(!floatingLanguageExpanded)return;
    const dismiss=(event:PointerEvent)=>{if(event.target instanceof Node&&!floatingLanguageRef.current?.contains(event.target))setFloatingLanguageExpanded(false);};
    document.addEventListener('pointerdown',dismiss);
    return()=>document.removeEventListener('pointerdown',dismiss);
  },[floatingLanguageExpanded]);
  return <><header ref={headerRef} onFocusCapture={()=>setHeaderHiddenOnScroll(false)} className={'sticky top-0 z-40 bg-[#36075f] shadow-sm transition-transform duration-[150ms] ease-out motion-reduce:transition-none '+(headerHiddenOnScroll&&!openMenu?'-translate-y-full':'translate-y-0')}>
    <div className="bg-[#210638] px-2 py-0.5 text-center text-[10px] font-semibold leading-4 text-white sm:text-xs">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-1.5"><span className="font-extrabold text-[#ffab55] motion-safe:animate-pulse">{en?'WELCOME FREE ONLINE EDUCATION':'स्वागत है • निःशुल्क ऑनलाइन शिक्षा'}</span><span className="font-semibold text-white">{en?'• Classes 6–12 • Competitive Exams':'• कक्षा 6–12 • प्रतियोगी परीक्षाएँ'}</span></div>
    </div>
    <div className="relative isolate overflow-visible bg-gradient-to-r from-[#36075f] via-[#4c117e] to-[#3b0968]">
      <div className="mx-auto flex min-w-0 max-w-7xl items-center justify-between gap-1.5 px-2 py-1 sm:gap-3 sm:px-5">
        <a href={import.meta.env.BASE_URL} onClick={e=>handlePublicLink(e,'home')} aria-label={en?'Krishan Sir home':'मुख्य पृष्ठ'} className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          {siteLogo&&!logoFailed?<img key={siteLogo} src={siteLogo} alt="Krishan Sir Online Learning logo" className="h-9 w-9 shrink-0 rounded-full border-2 border-white bg-white object-contain shadow-md ring-2 ring-[#ffab55]/90 min-[400px]:h-11 min-[400px]:w-11 sm:h-[58px] sm:w-[58px]" onError={()=>setLogoFailed(true)}/>:<span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-sky-200 bg-white text-[10px] font-bold text-sky-900 sm:h-[58px] sm:w-[58px]">KSOL</span>}
          <span className="min-w-0">
            <span className="block text-[clamp(1rem,3.2vw,2rem)] font-extrabold leading-[1.02] tracking-[-.04em] text-white">{siteHeader.brand||'Krishan Sir'}</span>
            <span className="mt-0.5 inline-flex max-w-full items-center gap-1 rounded-md bg-[#c44708] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white shadow-sm sm:gap-1.5 sm:px-3 sm:text-xs"><GraduationCap className="h-3 w-3 shrink-0"/><span className="truncate">{siteHeader.subBrand||'Online Learning'}</span></span>
            <span className="mt-0.5 block text-[6px] font-semibold uppercase leading-tight tracking-[.08em] text-white/90 sm:text-[7px]">{siteHeader.footer||'Learn • Practice • Improve • Succeed'}</span>
          </span>
        </a>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2" aria-label={en?'Header tools':'हेडर विकल्प'}>
          <button type="button" onClick={()=>{closeMenus();onOpenSearch();}} aria-label={en?'Search':'खोजें'} className={toolButton+' w-10 lg:w-40 lg:justify-start'}><Search className="h-4 w-4 shrink-0"/><span className="hidden text-xs font-medium lg:inline">{en?'Search…':'खोजें…'}</span></button>
          <button type="button" onClick={toggleLanguage} aria-label={en?'Switch to Hindi':'Switch to English'} className={toolButton+' lg:hidden'}><Globe className="hidden h-4 w-4 min-[400px]:block"/><span className="text-xs font-bold">{en?'HI':'EN'}</span></button>
          <div role="group" aria-label="Select language" className="hidden h-9 items-center rounded-lg border border-[#c59ce5] bg-[#f7efff] p-0.5 lg:inline-flex">
            {([['hi','हिन्दी'],['en','English']] as const).map(([code,label])=><button key={code} type="button" onClick={()=>{if(language!==code)toggleLanguage();}} aria-pressed={language===code} className={'h-full rounded-md px-2.5 text-xs font-bold '+(language===code?'bg-[#c44708] text-white':'text-[#35095b] hover:bg-white')}>{label}</button>)}
          </div>
          <a href={facultyEntry} target="_blank" rel="noopener noreferrer" onClick={closeMenus} className="hidden h-9 items-center gap-1.5 rounded-lg border border-white/70 bg-[#36075f] px-3 text-xs font-bold text-white hover:bg-[#602496] lg:inline-flex"><GraduationCap className="h-4 w-4"/>{en?'Teacher':'शिक्षक'}</a>
          <div className="relative">
            <button ref={accountButton} type="button" onClick={()=>{if(!user){closeMenus();onOpenAuth();return;}setAccountMenuOpen(v=>!v);setMobileMenuOpen(false);setExamMenu(null);setAccountMenuError('');}} aria-haspopup={user?'true':undefined} aria-expanded={user?accountMenuOpen:undefined} aria-label={user?(isFacultyAccount?(en?'Open faculty account':'शिक्षक खाता खोलें'):isStudentAccount?(en?'Open student account':'विद्यार्थी खाता खोलें'):(en?'Open account':'खाता खोलें')):(en?'Student Login':'विद्यार्थी लॉगिन')} title={user?accountDisplayName:'Student Login'} className="inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-lg bg-[#c44708] px-2 text-xs font-bold text-white hover:bg-[#a93a05] focus-visible:ring-2 focus-visible:ring-[#ffab55] lg:h-9 lg:px-3"><UserRound className="h-4 w-4 shrink-0"/><span className="hidden max-w-[140px] truncate lg:inline">{user?accountDisplayName:en?'Student Login':'विद्यार्थी लॉगिन'}</span>{user&&<ChevronDown className={'h-3 w-3 '+(accountMenuOpen?'rotate-180':'')}/>}</button>
            {user&&accountMenuOpen&&<div aria-label={isFacultyAccount?(en?'Faculty account options':'शिक्षक खाता विकल्प'):isStudentAccount?(en?'Student account options':'विद्यार्थी खाता विकल्प'):(en?'Account options':'खाता विकल्प')} className="absolute right-0 top-full z-50 mt-1.5 max-h-[70dvh] w-56 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-xl border border-[#d8bfee] bg-white p-1.5 text-slate-800 shadow-xl">
              <div className="border-b border-slate-100 px-3 py-2"><p className="truncate text-sm font-bold">{accountDisplayName}</p><p className="text-xs text-slate-500">{isFacultyAccount?(en?'Faculty Account':'शिक्षक खाता'):isStudentAccount?(en?'Student Account':'विद्यार्थी खाता'):(en?'Signed-in account':'लॉगिन खाता')}</p></div>
              {isFacultyAccount?<>{([['overview','Faculty Dashboard','शिक्षक डैशबोर्ड',LayoutDashboard],['profile','My Profile','मेरी प्रोफाइल',UserRound],['id','Employee ID','कर्मचारी पहचान',GraduationCap],['settings','Faculty Settings','शिक्षक सेटिंग्स',Settings]] as const).map(([panel,label,hi,Icon])=><a key={panel} href={facultyBase+'?panel='+panel} target="_blank" rel="noopener noreferrer" onClick={closeMenus} className={menuItem}><Icon className="h-4 w-4 text-[#4c117e]"/>{en?label:hi}</a>)}</>:isStudentAccount?<>
              <button type="button" className={menuItem} onClick={()=>handleNavClick('studentDashboard','overview')}><LayoutDashboard className="h-4 w-4 text-[#4c117e]"/>{en?'My Dashboard':'मेरा डैशबोर्ड'}</button>
              <button type="button" className={menuItem} onClick={()=>handleNavClick('studentDashboard','profile')}><UserRound className="h-4 w-4 text-[#4c117e]"/>{en?'My Profile':'मेरी प्रोफाइल'}</button>
              <button type="button" className={menuItem} onClick={()=>profile&&(!profile.learner_type||profile.learner_type==='school')?handleNavClick('studentDashboard','results'):handleNavClick('results')}><FileText className="h-4 w-4 text-[#4c117e]"/>{en?'My Results':'मेरे परिणाम'}</button>
              <button type="button" className={menuItem} onClick={()=>handleNavClick('studentDashboard','settings')}><Settings className="h-4 w-4 text-[#4c117e]"/>{en?'Account Settings':'खाता सेटिंग्स'}</button>
              </>:<a href={facultyEntry} target="_blank" rel="noopener noreferrer" onClick={closeMenus} className={menuItem}><GraduationCap className="h-4 w-4 text-[#4c117e]"/>{en?'Faculty Portal':'शिक्षक पोर्टल'}</a>}
              <div className="my-1 border-t border-slate-100"/>
              <button type="button" className={menuItem+' !text-rose-700'} onClick={async()=>{setAccountMenuError('');try{await signOut();closeMenus();}catch(error){setAccountMenuError(error instanceof Error?error.message:'Sign out failed.');}}}><LogOut className="h-4 w-4"/>{en?'Sign Out':'लॉगआउट'}</button>
              {accountMenuError&&<p role="alert" className="px-3 py-2 text-xs text-rose-700">{accountMenuError}</p>}
            </div>}
          </div>
          <button ref={mobileButton} type="button" aria-label={en?'Navigation menu':'नेविगेशन मेन्यू'} aria-expanded={mobileMenuOpen} aria-controls="ksol-main-navigation" className={toolButton+' w-10 lg:hidden'} onClick={()=>{setMobileMenuOpen(v=>!v);setAccountMenuOpen(false);setExamMenu(null);}}>{mobileMenuOpen?<X className="h-5 w-5"/>:<Menu className="h-5 w-5"/>}</button>
        </div>
      </div>
    </div>
    <nav id="ksol-main-navigation" aria-label="Main navigation" className={'border-y border-[#6d3499] bg-[#35075f] '+(mobileMenuOpen?'block':'hidden lg:block')}>
      <div className="mx-auto hidden max-w-7xl items-center justify-between gap-1 px-5 py-0.5 lg:flex">
        {navLinks.map(item=>item.id==='classes'||item.id==='exams'||item.id==='materials'||item.id==='tests'||item.id==='affairs'||item.id==='about'||item.id==='support'?renderNavSelect(item.id,false):<a key={item.id} href={publicNavHref(item.id)} aria-current={navActive(item.id)?'page':undefined} onClick={event=>handlePublicLink(event,item.id)} className={navClass(item.id)+' whitespace-nowrap !px-1.5 xl:!px-3'}><item.icon className="h-4 w-4 shrink-0"/>{item.label}</a>)}
      </div>
      {mobileMenuOpen&&<div className="grid max-h-[55dvh] grid-cols-2 gap-1.5 overflow-y-auto border-t border-[#6d3499] bg-[#35075f] p-2 lg:hidden">{navLinks.map(item=>item.id==='classes'||item.id==='exams'||item.id==='materials'||item.id==='tests'||item.id==='affairs'||item.id==='about'||item.id==='support'?renderNavSelect(item.id,true):<a key={item.id} href={publicNavHref(item.id)} aria-current={navActive(item.id)?'page':undefined} onClick={event=>handlePublicLink(event,item.id)} className={navClass(item.id)+' justify-start '+(navActive(item.id)?'':'bg-[#481477]')}><item.icon className="h-4 w-4 shrink-0"/>{item.label}</a>)}<a href={facultyEntry} target="_blank" rel="noopener noreferrer" onClick={closeMenus} className="flex min-h-10 items-center gap-2 rounded-md border border-white/50 bg-[#481477] px-2 text-xs font-bold text-white"><GraduationCap className="h-4 w-4"/>{en?'Teacher Portal':'शिक्षक पोर्टल'}</a></div>}
    </nav>
  </header>
    {/* Reveal by widening the clipped viewport, not by translating a blurred layer over the poster. */}
    <div className={'pointer-events-none fixed right-0 top-[max(8px,env(safe-area-inset-top))] z-[39] isolate h-7 overflow-hidden bg-transparent transition-[width] duration-300 ease-[cubic-bezier(0.2,0.75,0.25,1)] motion-reduce:transition-none sm:h-[30px] print:hidden [body.exam-mode-active_&]:hidden '+(!showFloatingLanguage?'invisible w-0':floatingLanguageExpanded?'visible w-[68px] sm:w-[76px]':'visible w-[34px] sm:w-[38px]')}>
      <div ref={floatingLanguageRef} role="group" aria-label={en?'Select language':'भाषा चुनें'} aria-hidden={!showFloatingLanguage}
        onPointerEnter={event=>{if(event.pointerType==='mouse')setFloatingLanguageExpanded(true);}}
        onPointerLeave={event=>{if(event.pointerType==='mouse'&&!floatingLanguageRef.current?.querySelector(':focus-visible'))setFloatingLanguageExpanded(false);}}
        onFocusCapture={event=>{if(event.target.matches(':focus-visible'))setFloatingLanguageExpanded(true);}}
        onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setFloatingLanguageExpanded(false);}}
        onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();floatingLanguageRef.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus();setFloatingLanguageExpanded(false);}}}
        className={'flex h-7 w-[68px] items-center rounded-l-full border border-r-0 border-[#d9c5ef] bg-[#f1e9fa] p-[2px] sm:h-[30px] sm:w-[76px] '+(showFloatingLanguage?'visible pointer-events-auto':'invisible pointer-events-none')}>
        {([['hi','हि','हिन्दी'],['en','EN','English']] as const).map(([code,label,fullLabel])=><button key={code} type="button" tabIndex={showFloatingLanguage&&(floatingLanguageExpanded||language===code)?0:-1} lang={code} aria-label={fullLabel} aria-pressed={language===code} aria-expanded={language===code?floatingLanguageExpanded:undefined} onClick={()=>{if(language===code){setFloatingLanguageExpanded(true);return;}toggleLanguage();setFloatingLanguageExpanded(false);}} className={'flex h-full min-w-0 flex-1 items-center justify-center rounded-full text-xs font-bold leading-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#ffab55] '+(language===code?'order-first bg-[#6325a3] text-white':'order-last text-[#6325a3] hover:bg-white')}>{label}</button>)}
      </div>
    </div>
  </>;
};
