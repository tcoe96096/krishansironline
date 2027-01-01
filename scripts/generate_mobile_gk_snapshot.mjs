// Generate or verify the public, bundled website GK snapshot. No network or auth writes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const source = read('src/data/generalAwareness.ts');
const marker = /export const GK_ENTRIES: GKEntry\[\] =\s*/.exec(source);
if (!marker) throw new Error('Unknown GK question format');
const reviewed = JSON.parse(source.slice(marker.index + marker[0].length).trim().replace(/;$/, ''));
const observance = read('src/data/observanceGK.ts');
const dates = [...observance.matchAll(/\['([^']+)','([^']+)','([^']+)',(\d+),(\d+)\]/g)]
  .map(m => [m[1], m[2], m[3], Number(m[4]), Number(m[5])]);
function readMonths(name) {
  const match = observance.match(new RegExp('const '+name+'=\\[([^\\]]+)\\]'));
  if (!match) throw new Error('Missing month list: '+name);
  return [...match[1].matchAll(/'([^']+)'/g)].map(row => row[1]);
}
const monthsEn=readMonths('monthsEn'), monthsHi=readMonths('monthsHi');
if (!dates.length || monthsEn.length!==12 || monthsHi.length!==12) throw new Error('Invalid observance data');
const format=(month,day)=>({en:day+' '+monthsEn[month-1],hi:day+' '+monthsHi[month-1]});
const fixedDates=dates.map(([id,en,hi,month,day],index)=>{
  const possible=[day,...Array.from({length:27},(_,i)=>((day+i+3)%28)+1).filter(d=>d!==day).slice(0,3)];
  const shift=index%4,values=[...possible.slice(shift),...possible.slice(0,shift)],answer=format(month,day);
  return {id:'gk-un-day-'+id,category:'Important Days',question:{en:'When is '+en+' observed?',hi:hi+' कब मनाया जाता है?'},
    options:values.map(d=>format(month,d)),correct:values.indexOf(day),
    explanation:{en:en+' is observed on '+answer.en+'.',hi:hi+' '+answer.hi+' को मनाया जाता है।'},
    source:'United Nations — international observances calendar',sourceUrl:'https://www.un.org/en/observances/list-days-weeks',
    exams:['HSSC','HPSC','CET','HTET','SSC','UPSC']};
});
const rows=[...reviewed,...fixedDates];
const bilingual=value=>typeof value?.en==='string'&&!!value.en.trim()&&typeof value?.hi==='string'&&!!value.hi.trim();
if(new Set(rows.map(row=>row.id)).size!==rows.length||rows.some(row=>
  !row.id||!bilingual(row.question)||!bilingual(row.explanation)||row.options.length!==4||
  !row.options.every(bilingual)||!Number.isInteger(row.correct)||row.correct<0||row.correct>=4||
  new URL(row.sourceUrl).protocol!=='https:'||!row.exams.length
)) throw new Error('Invalid or duplicate website question');
const file='android/shared/src/commonMain/composeResources/files/gk-practice.json';
const output=JSON.stringify(rows)+'\n';
if (process.argv.includes('--check')) {
  if(read(file)!==output) throw new Error('Regenerate the mobile GK snapshot');
  console.log('Mobile GK snapshot matches website source: '+rows.length+' questions');
} else {
  fs.writeFileSync(path.join(root,file),output);
  console.log('Generated '+rows.length+' website questions');
}
