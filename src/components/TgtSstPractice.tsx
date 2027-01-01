import React from 'react';

export function TgtSstPractice({ en }: { en: boolean }) {
  const path = import.meta.env.BASE_URL + 'practice/tgt-sst-2023/';
  return (
    <a href={path + 'index.html'} className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-violet-200 bg-violet-50 p-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-700">
      <img className="w-full max-w-sm rounded-lg sm:w-72" src={path + 'poster.webp?v=2027-03'} alt="HSSC TGT SST 2027 · Previous Year Paper 2023 · Set C" />
      <div className="min-w-0 flex-1 basis-48 text-sm text-violet-950">
        <strong>{en ? 'Teacher Recruitment · Social Studies' : 'शिक्षक भर्ती · TGT सामाजिक अध्ययन'}</strong>
        <p>{en ? 'Previous Year Paper' : 'पिछले वर्ष का प्रश्नपत्र'} · 13 May 2023 · Mewat · Set C</p>
        <p>{en ? '100 questions · Hindi & English · Scores saved on this browser only' : '100 प्रश्न · हिन्दी और English · अंक केवल इसी ब्राउज़र में सेव होंगे'}</p>
        <span className="mt-2 inline-block rounded-lg bg-orange-700 px-3 py-2 font-bold text-white">{en ? 'Start practice test' : 'अभ्यास टेस्ट शुरू करें'} →</span>
      </div>
    </a>
  );
}
