import { seasonOf, type Season } from '../content/seasons';
import type { SectorId } from '../content/types';
import { Rng } from './rng';
import type { MarketEnv } from './types';

export const SECTOR_IDS: SectorId[] = ['semi', 'tech', 'game', 'auto', 'bank', 'trading', 'pharma', 'retail', 'food', 'energy', 'shipping', 'realestate', 'machinery', 'chemical'];
const LABEL = ['かなり弱気', 'やや弱気', '中立', 'やや強気', 'かなり強気'];
export const VOL_LABEL = ['とても静か', 'ふつう', 'やや荒い', '大荒れ'];
export const envLabel = (trend: number) => LABEL[Math.max(0, Math.min(4, Math.round(trend) + 2))]!;

/** 季節のクセの効かせ方。過去の月ごとの平均から決め、遊びとして感じられるよう少しだけ強める */
export const seasonBias = (s: Season) => Math.max(-0.4, Math.min(0.5, s.avg * 0.22));
/** 外の情報がなくても、日付から「その日らしい」地合いを作る。季節を渡すと、その月のクセが混ざる */
export function internalEnv(seed: string, asOf = '', season?: Season): MarketEnv {
  const r = new Rng('env|' + seed), q = season?.rough ?? 1; const trend = Math.max(-2, Math.min(2, Math.round(r.normal() * 0.95 + (season ? seasonBias(season) : 0)) || 0));
  const vol = r.weighted([0, 1, 2, 3], v => [2 / q, 5, 3 * q, q * q][v]!); const s: MarketEnv['sectors'] = {};
  const mix = r.shuffle(SECTOR_IDS); mix.slice(0, 3).forEach(k => (s[k] = r.int(1, 2))); mix.slice(3, 6).forEach(k => (s[k] = -r.int(1, 2)));
  if (season) for (const k of season.hot) if (r.chance(0.6)) s[k] = Math.min(2, (s[k] ?? 0) + 1);
  return { source: 'internal', asOf, trend, vol, label: envLabel(trend), sectors: s, notes: [] };
}

/** market-env.json の読み込み。壊れていたり古すぎたりすれば null（内部生成に切り替える） */
export function parseEnv(x: unknown, now = Date.now()): MarketEnv | null {
  if (!x || typeof x !== 'object') return null; const o = x as Record<string, unknown>;
  const num = (v: unknown, a: number, b: number) => (typeof v === 'number' && isFinite(v) ? Math.max(a, Math.min(b, v)) : null);
  const trend = num(o.trend, -2, 2), vol = num(o.vol, 0, 3); if (trend === null || vol === null || typeof o.asOf !== 'string') return null;
  const at = Date.parse(o.asOf); if (!isFinite(at) || now - at > 9 * 86400e3 || at - now > 2 * 86400e3) return null;
  const sectors: MarketEnv['sectors'] = {};
  if (o.sectors && typeof o.sectors === 'object') for (const id of SECTOR_IDS) { const v = num((o.sectors as Record<string, unknown>)[id], -2, 2); if (v !== null && v !== 0) sectors[id] = v; }
  const notes = Array.isArray(o.notes) ? o.notes.filter((n): n is string => typeof n === 'string').slice(0, 4).map(n => n.slice(0, 60)) : [];
  return { source: 'live', asOf: o.asOf, trend, vol, label: envLabel(trend), sectors, notes };
}

/** 東証の休み（土日・祝日・振替休日・12/31〜1/3）。day は YYYY-MM-DD */
export function closedDay(day: string): boolean {
  const t = Date.parse(day), D = new Date(t), w = D.getUTCDay(); if (w === 0 || w === 6) return true; const md = day.slice(5); if (md >= '12-31' || md <= '01-03') return true;
  const holiday = (x: number) => { const d = new Date(x), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, k = d.getUTCDate(), nth = d.getUTCDay() === 1 ? Math.ceil(k / 7) : 0, eq = (a: number) => Math.floor(a + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
    return ['1/1', '2/11', '2/23', '4/29', '5/3', '5/4', '5/5', '8/11', '11/3', '11/23'].includes(`${m}/${k}`) || (m === 1 && nth === 2) || (m === 7 && nth === 3) || (m === 9 && nth === 3) || (m === 10 && nth === 2) || (m === 3 && k === eq(20.8431)) || (m === 9 && k === eq(23.2488)); };
  if (holiday(t)) return true; if (holiday(t - 86400e3) && holiday(t + 86400e3)) return true; let b = t - 86400e3; while (holiday(b)) { if (new Date(b).getUTCDay() === 0) return true; b -= 86400e3; } return false;
}

/** その日の地合い。実際の市況は、次の営業日までそのまま使う。それより古ければ、日付と季節のクセから作る */
export function dayEnv(live: MarketEnv | null, day: string): MarketEnv {
  if (!live) return internalEnv(day, '', seasonOf(day)); const at = Date.parse(live.asOf.slice(0, 10)), now = Date.parse(day); if (!isFinite(at) || !isFinite(now)) return internalEnv(day, '', seasonOf(day));
  let n = 0; for (let t = at + 86400e3; t <= now; t += 86400e3) if (!closedDay(new Date(t).toISOString().slice(0, 10))) n++; return n <= 1 ? live : internalEnv(day, '', seasonOf(day));
}
