import type { PatternId } from '../../content/types';
/** ストップ高・安になると分かっている相場（確認用） */
export const SAMPLES: { k: 'up' | 'down'; t: string; code: string; d: 1 | 2 | 3 | 4 | 5; pat: PatternId }[] = [
  { k: 'up', t: '12:44に発表 → 張り付いて引け', code: 'STOP-344', d: 3, pat: 'double_bottom' },
  { k: 'up', t: '10:53にTOB → 張り付いて引け', code: 'STOP-413', d: 3, pat: 'triangle' },
  { k: 'up', t: '10:56に発表 → 一度寄ってから張り付く', code: 'STOP-34', d: 5, pat: 'rumor_spike' },
  { k: 'up', t: '10:01に発表 → 11:10にはがれる', code: 'STOP-225', d: 4, pat: 'sell_the_news' },
  { k: 'down', t: '9:57に発表 → 張り付いて引け', code: 'STOP-60', d: 4, pat: 'sector_rotation' },
  { k: 'down', t: '12:54に発表 → 張り付いて引け', code: 'STOP-443', d: 3, pat: 'lunch_flip' },
  { k: 'down', t: '12:30に発表 → 一度寄ってから張り付く', code: 'STOP-102', d: 4, pat: 'closing_drive' },
  { k: 'down', t: '11:07に発表 → 12:33にはがれる', code: 'STOP-574', d: 4, pat: 'closing_drive' },
];
