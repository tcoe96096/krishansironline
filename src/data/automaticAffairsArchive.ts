// The collector owns automaticCurrentAffairs.ts; do not import its giant array as TS.
import rawArchive from './automaticCurrentAffairs.ts?raw';
import type { DailyAffair } from './dailyCurrentAffairs';

export type AutomaticAffair = DailyAffair & {
  automatic: true;
  languages: ('en' | 'hi')[];
  sourceLinks: { en?: string; hi?: string };
};

const marker = 'export const AUTOMATIC_AFFAIRS:';
const start = rawArchive.indexOf(marker);
const arrayStart = rawArchive.indexOf(' = [', start);
if (start < 0 || arrayStart < 0 || !rawArchive.trimEnd().endsWith('];')) {
  throw new Error('Invalid automatic current affairs archive format');
}
const records: unknown = JSON.parse(rawArchive.slice(arrayStart + 3).trimEnd().slice(0, -1));
if (!Array.isArray(records)) throw new Error('Invalid automatic current affairs archive');
export const AUTOMATIC_AFFAIRS: AutomaticAffair[] = records;
