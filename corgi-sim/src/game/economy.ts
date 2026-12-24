import type { Difficulty } from '../content/types';
import type { Score } from '../engine/evaluate';

export const DIFF_NAME = ['見習い', '一人前', '熟練', '相場師', '鬼'] as const;
export const DIFF_MULT = [1, 1.15, 1.3, 1.5, 1.75] as const;
export interface Reward { xp: number; bones: number; parts: { name: string; xp: number; bones: number }[] }

/** 報酬は判断点が主役。利益の上乗せは小さく、判断点が低いと付かない */
export function sessionReward(s: Score, d: Difficulty, assisted: boolean): Reward {
  const k = DIFF_MULT[d - 1]!, parts: Reward['parts'] = [];
  if (assisted) return { xp: 10, bones: 0, parts: [{ name: '復習プレイ', xp: 10, bones: 0 }] };
  parts.push({ name: '大引けまで完走', xp: 15, bones: 8 });
  const q = Math.max(0, s.judgement - 35); const w = s.watch ? 0.45 : 1;
  parts.push({ name: `判断点 ${s.judgement}`, xp: Math.round(q * 1.5 * k * w), bones: Math.round(q * 0.95 * k * w) });
  if (!s.watch && s.rank === 'S') parts.push({ name: 'Sランク', xp: 30, bones: 30 }); else if (!s.watch && s.rank === 'A') parts.push({ name: 'Aランク', xp: 12, bones: 12 });
  if (s.pnl > 0 && s.judgement >= 60) { const b = Math.min(14, Math.round(4 + s.pnlPct * 6)); parts.push({ name: '利益', xp: b, bones: b }); }
  if (s.quadrant === 'goodLoss') parts.push({ name: '良い負け', xp: 12, bones: 10 });
  return { xp: parts.reduce((a, p) => a + p.xp, 0), bones: parts.reduce((a, p) => a + p.bones, 0), parts };
}

/** レベル n から n+1 に必要な経験値 */
export const xpForLevel = (n: number) => Math.round(70 + 34 * (n - 1) + 1.6 * (n - 1) ** 2);
export function levelOf(xp: number): { level: number; into: number; need: number } { let l = 1, r = xp; while (l < 99 && r >= xpForLevel(l)) { r -= xpForLevel(l); l++; } return { level: l, into: r, need: xpForLevel(l) }; }
