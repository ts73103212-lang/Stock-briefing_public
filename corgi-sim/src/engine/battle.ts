import type { Score } from './evaluate';

/** バトルの1日の点。ふつうの勝負は、損益点（±0%で50点、1%で20点、0〜200点）と判断点（0〜100点）の合計。
 *  見送った日の判断点は50点までとし、待つだけでは勝てないようにする。
 *  損益だけの勝負（フランク先生から上）は、もうけた金額（円）がそのまま点になる */
export interface DayPoints { pnl: number; judge: number; total: number; pct: number }
export function battlePoints(s: Score, money = false): DayPoints { const pct = Math.round(s.pnlPct * 100) / 100; if (money) return { pnl: s.pnl, judge: 0, total: s.pnl, pct }; const pnl = Math.max(0, Math.min(200, Math.round(50 + s.pnlPct * 20))), judge = s.watch ? Math.min(50, s.judgement) : s.judgement; return { pnl, judge, total: pnl + judge, pct }; }
export const sumPoints = (a: DayPoints[]) => a.reduce((x, p) => x + p.total, 0);
/** 合計が同じなら、挑んだほうの勝ち */
export const matchOf = (me: DayPoints[], foe: DayPoints[]): 'win' | 'lose' => (sumPoints(me) >= sumPoints(foe) ? 'win' : 'lose');
