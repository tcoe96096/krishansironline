import React, { useState } from 'react';

const GUEST_CHOICE = 'ksol.guest-entry.v1';

type Props = { en: boolean; onOpenAccount: (mode: 'login' | 'register') => void };

/** Optional public browsing entry. Does not create a Supabase user or collect personal data. */
export const GuestEntry: React.FC<Props> = ({ en, onOpenAccount }) => {
  const [dismissed, setDismissed] = useState(() => {
    try { return sessionStorage.getItem(GUEST_CHOICE) === '1'; }
    catch { return false; }
  });
  if (dismissed) return null;
  const continueAsGuest = () => {
    setDismissed(true);
    try { sessionStorage.setItem(GUEST_CHOICE, '1'); } catch { /* Browsing remains available. */ }
  };
  return (
    <section aria-label={en ? 'Guest access' : 'अतिथि प्रवेश'} className="border-b border-[#dfd2ef] bg-[#f8f5fc]">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-3 py-2 sm:flex-row sm:items-center sm:px-6">
        <div>
          <p className="text-sm font-bold text-[#4c117e]">{en ? 'Explore as a guest' : 'अतिथि के रूप में पढ़ें'}</p>
          <p className="text-xs text-slate-700">{en ? 'Browse free learning resources without an account. Sign in for your personal dashboard and results.' : 'बिना खाता बनाए निःशुल्क अध्ययन सामग्री देखें। व्यक्तिगत डैशबोर्ड एवं परिणामों के लिए लॉगिन करें।'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={continueAsGuest} className="min-h-10 rounded-lg bg-[#4c117e] px-3 text-xs font-bold text-white focus-visible:ring-2 focus-visible:ring-[#ffab55]">{en ? 'Continue as guest' : 'अतिथि के रूप में जारी रखें'}</button>
          <button type="button" onClick={() => onOpenAccount('login')} className="min-h-10 rounded-lg border border-[#c59ce5] bg-white px-3 text-xs font-bold text-[#35095b] focus-visible:ring-2 focus-visible:ring-[#793bb0]">{en ? 'Student login' : 'विद्यार्थी लॉगिन'}</button>
          <button type="button" onClick={() => onOpenAccount('register')} className="min-h-10 rounded-lg border border-[#c59ce5] bg-white px-3 text-xs font-bold text-[#35095b] focus-visible:ring-2 focus-visible:ring-[#793bb0]">{en ? 'New registration' : 'नया पंजीकरण'}</button>
        </div>
      </div>
    </section>
  );
};
