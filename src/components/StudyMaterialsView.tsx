import React, { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { PresentationLibrary } from './PresentationLibrary';
import { StudyVideoPlayer } from './StudyVideoPlayer';
import { STUDY_CHAPTERS, CLASSES_METADATA } from '../data/portalData';
import { ClassLevel, StudyChapter, Subject } from '../types';
import { useAuth } from '../context/AuthContext';
import { getMyLearningProgressForMaterial, saveMyLearningProgress } from '../services/learningProgressService';
import { FileText, Download, Printer, BookOpen, CheckCircle, Clock, Search, ExternalLink, Sparkles } from 'lucide-react';

interface StudyMaterialsViewProps {
  initialClass?: ClassLevel;
}

export const StudyMaterialsView: React.FC<StudyMaterialsViewProps> = ({ initialClass = '10' }) => {
  const { language } = useLanguage();
  const { user } = useAuth();
  const readerRef = useRef<HTMLDivElement | null>(null);
  const lastSavedProgress = useRef(-1);
  const openChapterRequest = useRef(0);
  const progressLoadReady = useRef(true);
  const [restoreScrollTop, setRestoreScrollTop] = useState<number | null>(null);
  const [selectedClass, setSelectedClass] = useState<ClassLevel>(initialClass);
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [activeChapter, setActiveChapter] = useState<StudyChapter | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (restoreScrollTop === null || !readerRef.current) return;
    readerRef.current.scrollTop = restoreScrollTop;
    setRestoreScrollTop(null);
  }, [activeChapter, restoreScrollTop]);

  const openChapter = (chapter: StudyChapter) => {
    const requestId = ++openChapterRequest.current;
    setActiveChapter(chapter);
    setRestoreScrollTop(null);
    lastSavedProgress.current = 0;
    progressLoadReady.current = !user;

    if (user) {
      void getMyLearningProgressForMaterial(chapter.id)
        .then((savedProgress) => {
          if (requestId !== openChapterRequest.current) return;
          if (savedProgress) {
            lastSavedProgress.current = savedProgress.progress_percent;
            const savedScrollTop = Number(savedProgress.last_position?.scrollTop ?? 0);
            setRestoreScrollTop(Number.isFinite(savedScrollTop) ? Math.max(0, savedScrollTop) : 0);
            progressLoadReady.current = true;
            return;
          }

          // Finish the initial 0% write before allowing scroll autosave.
          void saveMyLearningProgress({
            materialId: chapter.id,
            classLevel: chapter.classLevel,
            subject: chapter.subject,
            chapterTitle: chapter.title.en,
            progressPercent: 0,
            lastPosition: { section: 'overview', scrollTop: 0 },
          }).then(() => {
            if (requestId === openChapterRequest.current) progressLoadReady.current = true;
          }).catch((error) => console.warn('Learning progress could not be saved; autosave remains paused:', error));
        })
        .catch((error) => console.warn('Saved learning progress could not be restored; saving is paused to protect existing progress:', error));
    }
  };

  const closeChapter = () => {
    openChapterRequest.current += 1;
    progressLoadReady.current = true;
    setActiveChapter(null);
    setRestoreScrollTop(null);
  };

  const saveReaderPosition = () => {
    const element = readerRef.current;
    if (!user || !progressLoadReady.current || !activeChapter || !element) return;
    const maxScroll = element.scrollHeight - element.clientHeight;
    // A chapter that fits in the viewport has no measurable scroll progress.
    const percent = maxScroll > 0 ? Math.min(100, Math.round((element.scrollTop / maxScroll) * 100)) : 0;
    if (percent < lastSavedProgress.current + 10 && percent !== 100) return;
    lastSavedProgress.current = percent;
    void saveMyLearningProgress({
      materialId: activeChapter.id,
      classLevel: activeChapter.classLevel,
      subject: activeChapter.subject,
      chapterTitle: activeChapter.title.en,
      progressPercent: percent,
      lastPosition: { section: 'chapter_reader', scrollTop: element.scrollTop },
    }).catch((error) => console.warn('Learning progress could not be saved:', error));
  };

  const classMeta = CLASSES_METADATA.find((c) => c.level === selectedClass);
  const isClassComingSoon = classMeta?.status === 'coming-soon';

  const chaptersForClass = STUDY_CHAPTERS.filter((c) => {
    if (c.classLevel !== selectedClass) return false;
    if (selectedSubject !== 'all' && c.subject !== selectedSubject) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const titleMatch =
        c.title.en.toLowerCase().includes(q) || c.title.hi.toLowerCase().includes(q);
      const summaryMatch =
        c.summary.en.toLowerCase().includes(q) || c.summary.hi.toLowerCase().includes(q);
      return titleMatch || summaryMatch;
    }
    return true;
  });

  return (
    <section id="materials" className="py-14 bg-white border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800 mb-2">
              <BookOpen className="w-4 h-4" />
              <span>{language === 'en' ? 'NCERT & HBSE Aligned Curriculum' : 'एनसीईआरटी एवं हरियाणा बोर्ड पाठ्यक्रम'}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display">
              {language === 'en' ? 'Chapter-Wise Revision Notes & Study Materials' : 'अध्यायवार रिवीजन नोट्स एवं अध्ययन सामग्री'}
            </h2>
            <p className="mt-1 text-sm sm:text-base text-slate-600 max-w-2xl">
              {language === 'en'
                ? 'Structured chapter summaries, key exam terms, board examination points, and printable revision sheets.'
                : 'कक्षावार अध्याय सारांश, परीक्षा उपयोगी महत्वपूर्ण शब्दावली, मुख्य बिंदु और प्रिंट करने योग्य सामग्री।'}
            </p>
          </div>

          {/* Quick Search */}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder={language === 'en' ? 'Filter chapters...' : 'अध्याय खोजें...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-sky-500"
            />
          </div>
        </div>

        {/* Official textbook access guide: no third-party textbook hosting or deep links. */}
        <section aria-labelledby="ncert-library-heading" className="mb-8 rounded-2xl border border-sky-200 bg-sky-50/70 p-4 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-sky-900 p-3 text-white"><BookOpen className="h-5 w-5" aria-hidden="true" /></div>
            <div className="min-w-0">
              <h3 id="ncert-library-heading" className="text-lg font-extrabold text-sky-950">{language === 'en' ? 'NCERT Digital Library — Classes 1–12' : 'NCERT डिजिटल पुस्तकालय — कक्षा 1–12'}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">{language === 'en' ? 'Find official textbooks in the available languages and subjects on NCERT’s own portals. Access is free and no KSOL login is required.' : 'उपलब्ध भाषाओं और विषयों की आधिकारिक पाठ्यपुस्तकें NCERT के अपने पोर्टल पर खोजें। प्रवेश निःशुल्क है और KSOL लॉगिन आवश्यक नहीं है।'}</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { range: '1–2', en: 'Foundational', hi: 'आधारभूत' },
              { range: '3–5', en: 'Preparatory', hi: 'प्रारंभिक' },
              { range: '6–8', en: 'Middle', hi: 'मध्य' },
              { range: '9–12', en: 'Secondary', hi: 'माध्यमिक' },
            ].map(stage => (
              <div key={stage.range} className="rounded-xl border border-sky-100 bg-white p-3">
                <p className="text-xs font-semibold text-slate-600">{language === 'en' ? stage.en : stage.hi}</p>
                <p className="mt-1 text-sm font-extrabold text-sky-900">{language === 'en' ? 'Classes' : 'कक्षा'} {stage.range}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-slate-700">{language === 'en' ? 'Open the official NCERT textbook portal or ePathshala, then choose your class, subject and book. Read or download on the official portal where available.' : 'NCERT का आधिकारिक पाठ्यपुस्तक पोर्टल या ई-पाठशाला खोलें और अपनी कक्षा, विषय तथा पुस्तक चुनें। उपलब्ध होने पर आधिकारिक पोर्टल से पढ़ें या डाउनलोड करें।'}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a href="https://www.epathshala.gov.in/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-900 px-4 py-2 text-sm font-bold text-white hover:bg-sky-800 focus-visible:ring-2 focus-visible:ring-sky-600">{language === 'en' ? 'Open ePathshala portal' : 'ई-पाठशाला पोर्टल खोलें'} <ExternalLink className="h-4 w-4" aria-hidden="true" /></a>
            <a href="https://www.ncert.nic.in/textbook.php" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sky-300 bg-white px-4 py-2 text-sm font-bold text-sky-900 hover:bg-sky-100 focus-visible:ring-2 focus-visible:ring-sky-600">{language === 'en' ? 'Open NCERT Textbooks (Classes 1–12)' : 'NCERT पाठ्यपुस्तकें खोलें (कक्षा 1–12)'} <ExternalLink className="h-4 w-4" aria-hidden="true" /></a>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-600">{language === 'en' ? 'Independent access guide. Textbook copyright belongs to NCERT. KSOL does not host, embed or reproduce NCERT textbooks; individual textbook links require the relevant permission.' : 'यह स्वतंत्र पहुँच मार्गदर्शिका है। पाठ्यपुस्तकों का कॉपीराइट NCERT के पास है। KSOL पुस्तकों को होस्ट, एम्बेड या पुनर्प्रकाशित नहीं करता; व्यक्तिगत पुस्तक लिंक के लिए संबंधित अनुमति आवश्यक है।'}</p>
        </section>

        {/* Class Level Selector Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-2 border-b border-slate-200 mb-6 scrollbar-none">
          {(['6', '7', '8', '9', '10', '11', '12'] as ClassLevel[]).map((lvl) => {
            const isSelected = selectedClass === lvl;
            const meta = CLASSES_METADATA.find((m) => m.level === lvl);

            return (
              <button
                key={lvl}
                onClick={() => {
                  setSelectedClass(lvl);
                  setSelectedSubject('all');
                  closeChapter();
                }}
                className={`px-4 py-2 text-xs font-bold rounded-lg whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-sky-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span>Class {lvl}</span>
                {lvl === '10' && (
                  <span className="text-[10px] px-1.5 py-0.2 rounded-sm bg-amber-400 text-amber-950 font-bold">
                    Board
                  </span>
                )}
                {meta?.status === 'coming-soon' && (
                  <span className="text-[10px] text-slate-400">Soon</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Coming Soon Notice if selected class is pending */}
        {isClassComingSoon ? (
          <><PresentationLibrary classLevel={selectedClass} subject="all" search={searchQuery} language={language} /><div className="bg-slate-50 border border-slate-200 rounded-2xl p-10 text-center max-w-xl mx-auto my-8">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 mx-auto flex items-center justify-center mb-4">
              <Clock className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">
              {language === 'en' ? 'Class 12 Resources Coming Soon' : 'कक्षा 12 की अध्ययन सामग्री शीघ्र उपलब्ध होगी'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-6">
              {language === 'en'
                ? 'Krishan Sir is currently compiling verified notes for Contemporary World Politics and Politics in India Since Independence. Please explore Classes 6 to 11 in the meantime.'
                : 'कृष्ण सर द्वारा समकालीन विश्व राजनीति एवं स्वतंत्र भारत में राजनीति के सत्यापित नोट्स तैयार किए जा रहे हैं। कृपया तब तक कक्षा 6 से 11 की सामग्री का लाभ उठाएं।'}
            </p>
            <button
              onClick={() => setSelectedClass('10')}
              className="px-5 py-2.5 rounded-xl bg-sky-900 text-white text-xs font-semibold hover:bg-sky-800 transition-colors"
            >
              Explore Class 10 Board Resources
            </button>
          </div></>
        ) : (
          <div className="space-y-6">
            
            {/* Subject Filter Pills (interactive button filters) */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 mr-1">Subject:</span>
              {['all', 'Political Science', 'History', 'Geography', 'Economics'].map((sub) => (
                <button
                  key={sub}
                  onClick={() => setSelectedSubject(sub)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    selectedSubject === sub
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {sub === 'all'
                    ? language === 'en'
                      ? 'All Subjects'
                      : 'सभी विषय'
                    : sub}
                </button>
              ))}
            </div>

            <PresentationLibrary classLevel={selectedClass} subject={selectedSubject} search={searchQuery} language={language} />

            {/* Chapters Grid */}
            {chaptersForClass.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-xs">
                {language === 'en'
                  ? 'No text notes found matching this filter. Presentations may be available above.'
                  : 'इस विषय के लिखित नोट्स अभी उपलब्ध नहीं हैं। प्रस्तुतियाँ ऊपर देख सकते हैं।'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {chaptersForClass.map((chap) => (
                  <div
                    key={chap.id}
                    className="group bg-slate-50/70 hover:bg-white border border-slate-200 hover:border-sky-300 rounded-xl p-5 transition-all shadow-xs hover:shadow-md flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-500 mb-2 font-mono">
                        <span className="font-semibold text-sky-800">
                          {chap.subject}
                        </span>
                        <span>Chapter {chap.chapterNumber}</span>
                      </div>

                      <h3 className="text-base font-bold text-slate-900 group-hover:text-sky-900 transition-colors leading-snug mb-2">
                        {language === 'hi' ? chap.title.hi : chap.title.en}
                      </h3>

                      <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed mb-4">
                        {language === 'hi' ? chap.summary.hi : chap.summary.en}
                      </p>

                      <div className="text-[11px] text-slate-500 font-mono flex items-center gap-3">
                        <span>{chap.keyPoints.en.length} Exam Points</span>
                        <span aria-hidden="true">·</span>
                        <span>{chap.importantTerms.length} Key Terms</span>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-200/80 flex items-center justify-between gap-2">
                      <button
                        onClick={() => openChapter(chap)}
                        className="text-xs font-semibold text-sky-800 hover:text-sky-950 flex items-center gap-1"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{language === 'en' ? 'Read Full Notes' : 'संपूर्ण नोट्स पढ़ें'}</span>
                      </button>

                      <button
                        onClick={() => openChapter(chap)}
                        className="p-1.5 rounded-md hover:bg-slate-100 text-slate-500 hover:text-slate-800 text-xs"
                        title="Print / Download PDF"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

          </div>
        )}

      </div>

      {/* Chapter Reader Modal */}
      {activeChapter && (
        <div className="fixed inset-0 z-[70] flex items-stretch justify-stretch bg-slate-950/80 backdrop-blur-sm p-0 overflow-hidden">
          <div className="bg-white w-full h-[100dvh] max-w-none max-h-none rounded-none flex flex-col shadow-2xl border-0 overflow-hidden">
            
            {/* Modal Header */}
            <div className="shrink-0 px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-[#eef6fc]">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono text-sky-800 mb-1">
                  <span>Class {activeChapter.classLevel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeChapter.subject}</span>
                  <span aria-hidden="true">·</span>
                  <span>Chapter {activeChapter.chapterNumber}</span>
                </div>
                <h3 className="text-xl font-bold text-slate-900 font-display">
                  {language === 'hi' ? activeChapter.title.hi : activeChapter.title.en}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-white flex items-center gap-1 shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  onClick={closeChapter}
                  className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200 text-sm font-bold"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div ref={readerRef} onScroll={saveReaderPosition} className="min-h-0 flex-1 w-full mx-auto px-2 py-5 sm:px-4 sm:py-7 overflow-y-auto space-y-6 text-slate-800">
              
              {/* Summary */}
              <div>
                <h4 className="text-xs font-bold text-sky-900 uppercase tracking-wider mb-2">
                  {language === 'en' ? 'Chapter Overview & Conceptual Core' : 'अध्याय अवलोकन एवं मूल अवधारणा'}
                </h4>
                <p className="text-sm leading-relaxed text-slate-700 bg-sky-50/50 p-4 rounded-xl border border-sky-100">
                  {language === 'hi' ? activeChapter.summary.hi : activeChapter.summary.en}
                </p>
              </div>

              {activeChapter.videoUrl && (
                <StudyVideoPlayer src={activeChapter.videoUrl} title={activeChapter.videoTitle || (language === 'hi' ? activeChapter.title.hi : activeChapter.title.en)} />
              )}

              {activeChapter.pdfUrl && (
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-[#eef6fc] px-4 py-3">
                    <h4 className="text-sm font-extrabold text-slate-900">{language === 'hi' ? 'PDF अध्ययन सामग्री' : 'PDF Study Material'}</h4>
                    <a href={activeChapter.pdfUrl} target="_blank" rel="noreferrer" className="rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-bold text-sky-900 hover:bg-sky-50">{language === 'hi' ? 'नई विंडो में खोलें' : 'Open in new tab'}</a>
                  </div>
                  <iframe title={language === 'hi' ? activeChapter.title.hi : activeChapter.title.en} src={activeChapter.pdfUrl.split("#")[0]+"#view=FitH&zoom=page-width"} className="h-[85vh] min-h-[420px] w-full border-0 bg-white" />
                </section>
              )}

              {/* Key Exam Points */}
              <div>
                <h4 className="text-xs font-bold text-sky-900 uppercase tracking-wider mb-3">
                  {language === 'en' ? 'Crucial Board Examination Points:' : 'बोर्ड परीक्षा हेतु अति महत्वपूर्ण बिंदु:'}
                </h4>
                <ul className="space-y-2.5">
                  {(language === 'hi'
                    ? activeChapter.keyPoints.hi
                    : activeChapter.keyPoints.en
                  ).map((point, idx) => (
                    <li key={idx} className="text-xs sm:text-sm flex items-start gap-2.5 text-slate-700">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Important Terminology */}
              <div>
                <h4 className="text-xs font-bold text-sky-900 uppercase tracking-wider mb-3">
                  {language === 'en' ? 'Key Terminology & Definitions:' : 'पारिभाषिक शब्दावली एवं अर्थ:'}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeChapter.importantTerms.map((term, tIdx) => (
                    <div
                      key={tIdx}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50"
                    >
                      <div className="font-bold text-slate-900 text-xs sm:text-sm mb-1 text-sky-950">
                        {language === 'hi' ? term.term.hi : term.term.en}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {language === 'hi' ? term.definition.hi : term.definition.en}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Teacher Sign-off */}
              <div className="pt-4 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
                <span>Verified by Krishan Kumar (TGT Social Science)</span>
                <span>GGHS Dhanger, Haryana</span>
              </div>

            </div>

          </div>
        </div>
      )}

    </section>
  );
};
