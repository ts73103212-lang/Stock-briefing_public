import { REACT } from '../content/companies';
import { MACROS, type Company, type Macro, type MacroKey, type React } from '../content/types';
import { Rng } from './rng';
import type { News } from './types';

/**
 * 朝の外の条件（為替・金利・原油・米国株）。相場コードから決め、寄り付き前に画面へ出す。
 * 業種ごとの反応の表は content/companies.ts の REACT。効き目は「傾き」で、そのとおりに動かない日も多い（測定は tools/market-check.ts）。
 */
export const CALM_MACRO: Macro = { fx: 0, rate: 0, oil: 0, us: 0 };
/** 追い風1つ分の大きさ。gap は寄り付きの窓（銘柄のσ単位）、day は一日かけた業種の流れ（値幅の割合）。us は米国株高1つ分が、指数の窓に効く大きさ */
export const WIND = { gap: 0.2, day: 0.0042, us: 0.28 };
const DRAW: [number, number][] = [[0, 5], [1, 2], [-1, 2], [2, 0.5], [-2, 0.5]];
export function drawMacro(code: string, trend = 0): Macro {
  const r = new Rng('macro|' + code), m = { ...CALM_MACRO }; for (const k of MACROS) m[k] = r.weighted(DRAW, x => x[1])[0];
  // 地合いが強い日は米国株も高いことが多い。食い違う日もある
  if (!m.us && trend && r.chance(0.3 * Math.min(1, Math.abs(trend) / 2))) m.us = Math.sign(trend); return m;
}
export const reactOf = (c: Company): React => ({ ...REACT[c.sector], ...c.tilt });
/** その会社の業種にとって、今朝の条件がどちら向きか。+ なら追い風 */
export const pushOf = (r: React, m: Macro) => MACROS.reduce((a, k) => a + r[k] * m[k], 0);

const NAME: Record<MacroKey, [down: string, up: string]> = { fx: ['円高', '円安'], rate: ['金利の低下', '金利の上昇'], oil: ['原油安', '原油高'], us: ['米国株安', '米国株高'] };
const BIG: Record<MacroKey, [down: string, up: string]> = { fx: ['大きな円高', '大きな円安'], rate: ['金利の大きな低下', '金利の大きな上昇'], oil: ['原油の大幅安', '原油の大幅高'], us: ['米国株の大幅安', '米国株の大幅高'] };
export const macroName = (k: MacroKey, v: number) => (Math.abs(v) > 1 ? BIG : NAME)[k][v > 0 ? 1 : 0];
const TELL: Record<MacroKey, [down: string, up: string]> = {
  fx: ['円高は、自動車や機械の向かい風、食品や小売の追い風になりやすい。', '円安は、自動車や機械の追い風、食品や小売の向かい風になりやすい。'],
  rate: ['金利の低下は、不動産の追い風、銀行の向かい風になりやすい。', '金利の上昇は、銀行の追い風、不動産の向かい風になりやすい。'],
  oil: ['原油安は、素材の追い風、エネルギーや海運の向かい風になりやすい。', '原油高は、エネルギーや海運の追い風、素材の向かい風になりやすい。'],
  us: ['米国株が下げた翌朝は、安く始まりやすい。半導体はとくに敏感。', '米国株が上げた翌朝は、高く始まりやすい。半導体はとくに敏感。'],
};
/** 寄り付き前に出す知らせ。動いた条件がなければ null */
export function macroNews(m: Macro): News | null {
  const on = MACROS.filter(k => m[k]); if (!on.length) return null;
  return { minute: -1, kind: 'market', scope: 'market', surprise: 0, tone: 0, title: `朝の外の動き: ${on.map(k => macroName(k, m[k])).join('、')}`, body: on.map(k => TELL[k][m[k] > 0 ? 1 : 0]).join('') + 'どれも傾きで、そのとおりに動かない日も多い。' };
}

export interface Wind { key: MacroKey; name: string; dir: 1 | -1; /** 効き目の大きさ（0.3 で弱く、1 でふつう、2 で強い） */ size: number }
/** その会社にとっての、今朝の追い風（dir=1）と向かい風（dir=-1）。効き目の大きい順。寄り付き前から出してよい */
export function windsOf(c: Company, m: Macro): Wind[] {
  const r = reactOf(c); return MACROS.map(k => { const x = m[k] * (r[k] + (k === 'us' ? 0.3 * r.mkt : 0)); return { key: k, name: macroName(k, m[k]), dir: x < 0 ? -1 : 1, size: Math.abs(x) } as Wind; }).filter(w => w.size >= 0.25).sort((a, b) => b.size - a.size);
}
