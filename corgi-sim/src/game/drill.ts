import { PATTERN_IDS, type Difficulty, type PatternId } from '../content/types';
import { DaySim, PATTERN_POOL } from '../engine/day';
import { internalEnv } from '../engine/env';
import { FEATURE_TEXT } from '../engine/observe';
import { Rng } from '../engine/rng';
import type { Decision } from '../engine/types';
import type { Fact } from '../engine/debrief';
import { addXp, bump, checkAch, progress, save, update, weakPatterns } from './store';

export interface Drill { sim: DaySim; pattern: PatternId; decision: Decision; m: number }
/** 分岐点の直前で時間を止めた問題を作る。答えの確率は、その場で見えている材料から計算されたもの */
export function makeDrill(seed: string, d: Difficulty, pattern?: PatternId): Drill {
  for (let k = 0; ; k++) {
    const r = new Rng(`${seed}|${k}`), id = pattern ?? r.pick(PATTERN_POOL[d]); const sim = new DaySim({ code: `DR${seed}${k}`, difficulty: d, patterns: [id], env: internalEnv(seed + k), capital: 3e6, lesson: true }), s = sim.stocks[0]!; const want = id === 'trend_up' || id === 'trend_down' || id === 'vwap_battle' || id === 'range' ? r.int(1, 2) : 1;
    sim.runTo(300, () => s.decisions.length >= want); const q = s.decisions[want - 1]; if (q && sim.minute > 8) return { sim, pattern: id, decision: q, m: sim.minute }; if (k > 12) return makeDrill(seed + 'z', d, 'breakout');
  }
}
export function drillSet(seed: string, d: Difficulty, weak: boolean, n = 5): (PatternId | undefined)[] { const w = weak ? weakPatterns(save.value).slice(0, 6).map(x => x.id) : []; const r = new Rng('set' + seed); return Array.from({ length: n }, () => (w.length ? r.pick(w) : undefined)); }
/** 5段階の答え */
export const ANSWERS = [{ p: 0.27, name: 'かなり低い' }, { p: 0.4, name: 'やや低い' }, { p: 0.5, name: '五分五分' }, { p: 0.6, name: 'やや高い' }, { p: 0.73, name: 'かなり高い' }] as const;
export function drillScore(answer: number, p: number): { pts: number; hit: boolean } { const e = Math.abs(ANSWERS[answer]!.p - p); return { pts: Math.max(0, Math.round(100 - Math.max(0, e - 0.05) * 330)), hit: e <= 0.115 }; }
export function drillFacts(d: Decision): Fact[] { return d.evidence.map(e => ({ e, c: e.v * e.w })).filter(x => Math.abs(x.c) > 0.05).sort((a, b) => Math.abs(b.c) - Math.abs(a.c)).slice(0, 5).map(({ e, c }) => { const signed = !['rvol', 'tests', 'late'].includes(e.key), raw = signed ? e.v * d.dir : e.v, T = FEATURE_TEXT[e.key]; return { text: e.note ?? T[raw > 0 ? 'pos' : 'neg'], good: c > 0, term: T.term }; }); }
export function recordDrill(id: PatternId, hit: boolean, pts: number) { update(s => { const p = s.patterns[id] ?? { n: 0, tb: 0, bt: 0, sumJ: 0, pnl: 0, drills: 0, hits: 0 }; s.patterns = { ...s.patterns, [id]: { ...p, drills: p.drills + 1, hits: p.hits + (hit ? 1 : 0) } }; bump(s, 'drills'); if (hit) bump(s, 'drillHits'); addXp(s, 4 + Math.round(pts / 14)); s.bones += hit ? 5 : 1; progress(s, 'drill'); checkAch(s); }); }
export { PATTERN_IDS };
