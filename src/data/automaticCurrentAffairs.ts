import type { DailyAffair } from './dailyCurrentAffairs';

export const AUTOMATIC_AFFAIRS: (DailyAffair & { automatic: true; languages: ('en' | 'hi')[]; sourceLinks: { en?: string; hi?: string } })[] = [];
