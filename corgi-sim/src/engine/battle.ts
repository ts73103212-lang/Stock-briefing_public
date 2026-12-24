import type { Score } from './evaluate';

/** バトルの1日の点。損益点（±0%で50点、1%で20点、0〜200点）と判断点（0〜100点）の合計。
 *  見送った日の判断点は50点までとし、待つだけでは勝てないようにする */
export interface DayPoints { pnl: number; judge: number; total: number; pct: number }
export function battlePoints(s: Score): DayPoints { const pnl = Math.max(0, Math.min(200, Math.round(50 + s.pnlPct * 20))), judge = s.watch ? Math.min(50, s.judgement) : s.judgement; return { pnl, judge, total: pnl + judge, pct: Math.round(s.pnlPct * 100) / 100 }; }
export const sumPoints = (a: DayPoints[]) => a.reduce((x, p) => x + p.total, 0);
/** 合計が同じなら、挑んだほうの勝ち */
export const matchOf = (me: DayPoints[], foe: DayPoints[]): 'win' | 'lose' => (sumPoints(me) >= sumPoints(foe) ? 'win' : 'lose');
