import { mkdirSync, writeFileSync } from 'node:fs';
import { STUDY_CHAPTERS } from '../src/data/portalData';

const output = process.argv[2];
if (!output) throw new Error('Output folder required');
// Only first-party, public direct MP4s from the existing public chapter catalogue.
// Never include credentials, signed URLs, third-party embeds or unpublished data.
const items = STUDY_CHAPTERS.flatMap(ch => {
  if (!ch.videoUrl) return [];
  try {
    const u = new URL(ch.videoUrl, 'https://krishansir.online/');
    if (u.origin !== 'https://krishansir.online' || u.username || u.password || u.search || u.hash || !/\.mp4$/i.test(u.pathname)) return [];
    if (!/^[A-Za-z0-9_-]{1,120}$/.test(ch.id) || !/^(6|7|8|9|10|11|12)$/.test(String(ch.classLevel))) return [];
    const title = ch.videoTitle || ch.title.en;
    if (!title || !ch.title.hi || !ch.subject) return [];
    return [{id: ch.id, title: title.slice(0,200), titleHi: ch.title.hi.slice(0,200), classLevel: String(ch.classLevel), subject: String(ch.subject).slice(0,100), url: u.href}];
  } catch { return []; }
});
if (items.length > 1000 || new Set(items.map(x => x.id)).size !== items.length) throw new Error('Invalid public video catalogue');
mkdirSync(output,{recursive:true});
writeFileSync(output+'/index.json',JSON.stringify({schemaVersion:1,items})+'\n','utf8');
console.log('Published native video lessons:',items.length);
