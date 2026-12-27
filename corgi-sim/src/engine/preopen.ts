import type { StockSim } from './stock';
import { CONT, roundTick, tickSize } from './tse';

export interface PreRow { price: number; sell: number; buy: number; /** 気配の値段 */ at: boolean }
export interface PreBoard { /** 値段を決めない注文（成行） */ sell: number; buy: number; rows: PreRow[] }
/** 寄り付き前の気配の板。値段ごとに、出ている売りと買いの株数を並べる。
 *  数は、前日の売買の多さと気配の高さだけから作る。始まったあとの値動きは、まだどこにも決まっていないので、手がかりにはならない */
export function preBoard(s: StockSim, n = 3): PreBoard {
  const S = s.spec, L = S.large, base = (S.dayVolume / CONT) * (S.setup.liquidity ?? 1), h = (k: number) => Math.abs(Math.sin(S.prevClose * 12.9898 + S.dayVolume * 0.017 + k * 78.233) * 43758.5453) % 1, lot = (x: number) => Math.max(100, Math.round(x / 100) * 100);
  const tilt = Math.max(-0.6, Math.min(0.6, (s.setupGapPct / 100 / S.sigma) * 0.45 + (h(1) - 0.5) * 0.24)), rows: PreRow[] = [], c = s.last;
  const up = (p: number) => roundTick(p + tickSize(p + 0.05, L), L), dn = (p: number) => roundTick(p - tickSize(p - 0.05, L), L), size = (k: number) => lot(base * (0.5 + h(k) * 1.3));
  const a: number[] = [], b: number[] = []; for (let p = c, i = 0; i < n; i++) { p = up(p); if (p > s.limitUp) break; a.unshift(p); } for (let p = c, i = 0; i < n; i++) { p = dn(p); if (p < s.limitDown || p <= 0) break; b.push(p); }
  a.forEach((price, i) => rows.push({ price, sell: size(10 + a.length - i), buy: 0, at: false })); rows.push({ price: c, sell: lot(base * (1.2 + h(2)) * (1 - tilt)), buy: lot(base * (1.2 + h(3)) * (1 + tilt)), at: true }); b.forEach((price, i) => rows.push({ price, sell: 0, buy: size(20 + i), at: false }));
  return { sell: lot(base * (3 + h(4) * 1.5) * (1 - tilt)), buy: lot(base * (3 + h(5) * 1.5) * (1 + tilt)), rows };
}
