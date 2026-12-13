import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bookmark, FileText, CheckCircle2, ChevronLeft, ChevronRight, Layers3, RefreshCw, RotateCcw, Sparkles } from 'lucide-react';
import {
  getMyBookmarks, getPublishedFlashcardDecks,
  getMyFlashcardProgress, removeBookmark, saveFlashcardProgress,
  type StudentBookmark, type FlashcardDeck,
  type FlashcardProgress,
} from '../services/proLearningService';
import {StudentCompleteTestReview} from './StudentCompleteTestReview';

type Props = { classLevel?: string };
type Tab = 'review' | 'bookmarks' | 'flashcards' | 'coach';
const bilingual = (value?: { hi?: string; en?: string } | string) =>
  typeof value === 'string' ? value : value?.hi || value?.en || '';
export const StudentProLearningTools: React.FC<Props> = ({ classLevel }) => {
  const [tab, setTab] = useState<Tab>('review');
  const [bookmarks, setBookmarks] = useState<StudentBookmark[]>([]);
  const [decks, setDecks] = useState<FlashcardDeck[]>([]);
  const [progress, setProgress] = useState<FlashcardProgress[]>([]);
  const [deckIndex, setDeckIndex] = useState(0);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  const cardSaveLock = useRef(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [b, d, p] = await Promise.all([
        getMyBookmarks(),
        getPublishedFlashcardDecks(classLevel), getMyFlashcardProgress(),
      ]);
      setBookmarks(b); setDecks(d.filter(item => Array.isArray(item.cards) && item.cards.length > 0)); setProgress(p);
      setDeckIndex(0); setCardIndex(0); setFlipped(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Pro Learning डेटा लोड नहीं हो सका।');
    } finally { setLoading(false); }
  }, [classLevel]);
  useEffect(() => { void load(); }, [load]);

  const deck = decks[deckIndex];
  const card = deck?.cards?.[cardIndex];
  const cardProgress = progress.find(item => item.deck_id === deck?.id && item.card_id === card?.id);
  const knownCount = deck?.cards.filter(c => progress.some(p => p.deck_id === deck.id && p.card_id === c.id && p.review_state === 'known')).length ?? 0;
  const reviewedCount = deck?.cards.filter(c => progress.some(p => p.deck_id === deck.id && p.card_id === c.id)).length ?? 0;
  const tabs: Array<{ id: Tab; label: string; icon: React.ElementType }> = [
    { id: 'review', label: 'Complete Test PDF', icon: FileText },
    { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
    { id: 'flashcards', label: 'Flashcards', icon: Layers3 },
    { id: 'coach', label: 'Study Coach', icon: Sparkles },
  ];

  const deleteBookmark = async (item: StudentBookmark) => {
    try { await removeBookmark(item.id); setBookmarks(current => current.filter(row => row.id !== item.id)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'बुकमार्क हटाया नहीं जा सका।'); }
  };
  const reviewCard = async (state: 'learning' | 'known') => {
    if (!deck || !card || cardSaveLock.current) return;
    cardSaveLock.current = true; setSavingCard(true); setError('');
    try {
      await saveFlashcardProgress({ deckId: deck.id, cardId: card.id, state, previousCount: cardProgress?.review_count ?? 0 });
      setProgress(current => {
        const rest = current.filter(row => !(row.deck_id === deck.id && row.card_id === card.id));
        return [...rest, { deck_id: deck.id, card_id: card.id, review_state: state,
          review_count: (cardProgress?.review_count ?? 0) + 1, last_reviewed_at: new Date().toISOString() }];
      });
      setFlipped(false);
      if (cardIndex < deck.cards.length - 1) setCardIndex(cardIndex + 1);
      else if (deckIndex < decks.length - 1) { setDeckIndex(deckIndex + 1); setCardIndex(0); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Flashcard प्रगति सेव नहीं हुई।'); }
    finally { cardSaveLock.current = false; setSavingCard(false); }
  };

  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-[10px] font-extrabold uppercase tracking-[.16em] text-indigo-700">PRO LEARNING SUITE</p>
        <h3 className="mt-1 text-lg font-extrabold text-slate-900">आपका Smart Study Workspace</h3>
        <p className="mt-1 text-xs text-slate-500">सम्पूर्ण टेस्ट PDF, रिवीजन और सेव किए गए संसाधन—एक जगह</p></div>
      <button type="button" onClick={() => void load()} disabled={loading || savingCard} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50"><RefreshCw className="h-3.5 w-3.5"/>Refresh</button>
    </div>
    <div className="flex gap-2 overflow-x-auto pb-1">{tabs.map(item => { const Icon = item.icon; return <button key={item.id} type="button" onClick={() => setTab(item.id)} className={'inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition '+(tab === item.id ? 'bg-[#0b3979] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}><Icon className="h-4 w-4"/>{item.label}</button>; })}</div>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
    {tab === 'review' && <StudentCompleteTestReview/>}
    {tab !== 'review' && (loading ? <p role="status" className="sr-only">आपका Pro Learning डेटा लोड हो रहा है…</p> : <>
      {tab === 'bookmarks' && <div className="space-y-2">{bookmarks.length===0?<div className="rounded-xl border border-dashed border-slate-300 p-7 text-center"><Bookmark className="mx-auto h-8 w-8 text-slate-300"/><p className="mt-2 text-sm font-bold text-slate-700">अभी कोई Bookmark नहीं है</p><p className="mt-1 text-xs text-slate-500">टेस्ट और अध्ययन सामग्री से जरूरी चीजें सेव करें।</p></div>:bookmarks.map(item=><div key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">{item.title}</p><p className="mt-1 text-[10px] uppercase text-slate-500">{item.item_type} · {new Date(item.created_at).toLocaleDateString('hi-IN')}</p></div><button type="button" onClick={()=>void deleteBookmark(item)} className="shrink-0 rounded-lg px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50">हटाएँ</button></div>)}</div>}
      {tab === 'coach' && <div className="space-y-3">
        <div className="rounded-2xl bg-gradient-to-br from-sky-50 to-indigo-50 p-5"><div className="flex items-center gap-2 text-indigo-800"><Sparkles className="h-5 w-5"/><h4 className="font-extrabold">Smart Study Coach</h4></div><p className="mt-2 text-xs leading-5 text-slate-600">आपके उपलब्ध अध्ययन रिकॉर्ड के आधार पर व्यक्तिगत अभ्यास सुझाव। यह अभी नियम-आधारित सहायक है; इसमें बाहरी Generative AI/API सक्रिय नहीं है।</p></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <article className="rounded-xl border p-4"><p className="text-[10px] font-extrabold uppercase text-indigo-700">Complete Test Review</p><p className="mt-2 text-sm font-bold text-slate-900">सभी प्रश्न, उत्तर एवं मूल व्याख्या</p><p className="text-xs text-slate-500">अपने पूरे टेस्ट की PDF से दोबारा अभ्यास करें।</p><button onClick={()=>setTab('review')} className="mt-3 text-xs font-bold text-indigo-700">Complete Test PDF खोलें →</button></article>
          <article className="rounded-xl border p-4"><p className="text-[10px] font-extrabold uppercase text-indigo-700">Flashcard Revision</p><p className="mt-2 text-2xl font-black text-slate-900">{decks.reduce((n,d)=>n+d.cards.length,0)}</p><p className="text-xs text-slate-500">प्रकाशित flashcards उपलब्ध हैं।</p><button onClick={()=>setTab('flashcards')} className="mt-3 text-xs font-bold text-indigo-700">Flashcards खोलें →</button></article>
          <article className="rounded-xl border p-4"><p className="text-[10px] font-extrabold uppercase text-indigo-700">Saved Learning</p><p className="mt-2 text-2xl font-black text-slate-900">{bookmarks.length}</p><p className="text-xs text-slate-500">आपके सेव किए गए टेस्ट और संसाधन।</p><button onClick={()=>setTab('bookmarks')} className="mt-3 text-xs font-bold text-indigo-700">Bookmarks खोलें →</button></article>
        </div>
        <div className="rounded-xl border border-amber-100 bg-amber-50 p-4"><p className="text-xs font-extrabold text-amber-900">आज का सुझाव</p><p className="mt-1 text-sm leading-6 text-amber-900">पहले अपने पूर्ण टेस्ट की PDF से सही, गलत और अनुत्तरित प्रश्नों की समीक्षा करें, फिर उपलब्ध Flashcards दोहराएँ।</p></div>
      </div>}
      {tab === 'flashcards' && <div className="space-y-3">{decks.length > 0 && <div className="space-y-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3"><label className="block text-xs font-bold text-indigo-900" htmlFor="student-flashcard-deck">विषय / अध्याय चुनें</label><select id="student-flashcard-deck" value={deck?.id ?? ''} disabled={savingCard} onChange={e=>{const next=decks.findIndex(d=>d.id===e.target.value);if(next>=0){setDeckIndex(next);setCardIndex(0);setFlipped(false);}}} className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm text-slate-800"><option value="" disabled>अध्याय चुनें</option>{decks.map(d=><option key={d.id} value={d.id}>{d.subject} · {bilingual(d.title)||d.chapter||'Revision'} ({d.cards.length})</option>)}</select>{deck&&<><div className="grid grid-cols-3 gap-2 text-center"><div><p className="text-lg font-black text-slate-900">{deck.cards.length}</p><p className="text-[11px] text-slate-600">कुल कार्ड</p></div><div><p className="text-lg font-black text-indigo-700">{reviewedCount}</p><p className="text-[11px] text-slate-600">दोहराए गए</p></div><div><p className="text-lg font-black text-emerald-700">{knownCount}</p><p className="text-[11px] text-slate-600">याद हो गए</p></div></div><progress className="h-2 w-full accent-emerald-600" aria-label="याद किए गए Flashcards" max={deck.cards.length} value={knownCount}/><p className="text-xs font-semibold text-slate-600">{Math.round(knownCount/deck.cards.length*100)}% याद किए गए</p></>}</div>}{!card?<div className="rounded-xl border border-dashed border-slate-300 p-7 text-center"><Layers3 className="mx-auto h-8 w-8 text-slate-300"/><p className="mt-2 text-sm font-bold text-slate-700">Flashcard decks जल्द उपलब्ध होंगे</p><p className="mt-1 text-xs text-slate-500">Admin द्वारा प्रकाशित कार्ड यहाँ दिखाई देंगे।</p></div>:<><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-bold text-indigo-700">{bilingual(deck.title)}</p><p className="text-[11px] text-slate-500">{deck.subject} · {deck.chapter || 'Revision'}</p></div><span className="text-xs font-bold text-slate-500">Card {cardIndex+1}/{deck.cards.length}</span></div><button type="button" onClick={()=>setFlipped(v=>!v)} className="flex min-h-48 w-full flex-col items-center justify-center rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-sky-50 p-6 text-center shadow-inner"><span className="text-[10px] font-extrabold uppercase tracking-widest text-indigo-700">{flipped?'ANSWER / उत्तर':'QUESTION / प्रश्न'}</span><span className="mt-4 text-lg font-extrabold leading-8 text-slate-900">{bilingual(flipped?card.back:card.front)}</span><span className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-indigo-700"><RotateCcw className="h-3.5 w-3.5"/>Tap to flip</span></button><div className="flex flex-wrap items-center justify-between gap-2"><button type="button" onClick={()=>{setCardIndex(Math.max(0,cardIndex-1));setFlipped(false);}} disabled={savingCard||cardIndex===0} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold disabled:opacity-40"><ChevronLeft className="h-4 w-4"/>पिछला</button><div className="flex gap-2"><button type="button" onClick={()=>void reviewCard('learning')} disabled={savingCard} className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">फिर दोहराएँ</button><button type="button" onClick={()=>void reviewCard('known')} disabled={savingCard} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white"><CheckCircle2 className="h-4 w-4"/>याद हो गया</button></div><button type="button" onClick={()=>{setCardIndex(Math.min(deck.cards.length-1,cardIndex+1));setFlipped(false);}} disabled={savingCard||cardIndex===deck.cards.length-1} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold disabled:opacity-40">अगला<ChevronRight className="h-4 w-4"/></button></div><p role="status" className="text-[11px] text-slate-500">{savingCard?'प्रगति सेव हो रही है…':'आपकी कार्ड प्रगति अपने आप सेव होती है।'}</p></>}</div>}
    </>)}
  </section>;
};
