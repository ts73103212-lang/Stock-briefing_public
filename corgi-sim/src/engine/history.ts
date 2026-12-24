import { Rng } from './rng';
import { BARS, CONT, limitWidth, roundTick, volShape, volumeShape } from './tse';
import { newBars, type Bars, type DailyShape, type Level } from './types';

export const DAYS = 120;

/** 日足の骨格。k=何日前か。最後(k=0)が 0 になるσ単位の位置を返す */
function skeleton(shape: DailyShape, rng: Rng, preRun: number): (k: number) => number {
  const s = rng.range(0.1, 0.18), ph = rng.range(0, 6.28), per = rng.range(16, 26);
  switch (shape) {
    case 'up': return k => -s * Math.min(k, 70) + 0.9 * (Math.sin(ph + k / (per / 6.28)) - Math.sin(ph)) - Math.max(0, k - 70) * 0.02;
    case 'down': return k => s * Math.min(k, 70) + 0.9 * (Math.sin(ph + k / (per / 6.28)) - Math.sin(ph));
    case 'box': { const a = rng.range(1.3, 1.9); return k => a * (Math.cos(k / (per / 6.28)) - 1) - (k > 75 ? (k - 75) * 0.08 : 0); }
    case 'base': return k => (k > 45 ? (k - 45) * 0.16 : 0) + 0.6 * (Math.sin(ph + k / 4) - Math.sin(ph)) - 0.4 * Math.min(k, 6) / 6;
    case 'runup': { const run = 3 + preRun * 6, n = rng.int(9, 15); return k => -run * Math.min(1, k / n) ** 0.8 + 0.5 * (Math.sin(ph + k / 5) - Math.sin(ph)); }
    case 'slump': { const run = 3 + preRun * 5, n = rng.int(7, 13); return k => run * Math.min(1, k / n) ** 0.8 + (k > 40 ? (k - 40) * 0.03 : 0); }
    case 'peak': return k => (k < 12 ? 1.4 * Math.sin((k / 12) * Math.PI * 0.6) : 1.33 - (k - 12) * 0.17);
    default: return k => 0.8 * (Math.sin(ph + k / (per / 6.28)) - Math.sin(ph));
  }
}

export interface History {
  daily: Bars; prev: Bars;
  /** k日前（1=前日、2=前々日…）の1分足。日足の四本値を必ず通る。使うときに初めて作る */
  back: (k: number) => Bars;
}

export function buildHistory(rng: Rng, shape: DailyShape, prevClose: number, sigma: number, dayVol: number, large: boolean, preRun = 0.5): History {
  const f = skeleton(shape, rng, preRun);
  const us: number[] = []; let ar = 0;
  for (let k = DAYS - 1; k >= 0; k--) { ar = ar * 0.7 + rng.normal() * 0.45; us.push(f(k) + ar); }
  const off = us[us.length - 1]!; for (let i = 0; i < us.length; i++) us[i]! -= off;
  const P = (u: number) => Math.max(5, prevClose * Math.exp(u * sigma));
  const rt = (p: number) => roundTick(p, large);
  const daily = newBars(); let pc = us[0]! - 0.2;
  for (let i = 0; i < us.length; i++) {
    const c = us[i]!; const o = pc + rng.normal() * 0.22;
    const hi = Math.max(o, c) + Math.abs(rng.normal()) * 0.35 + 0.05, lo = Math.min(o, c) - Math.abs(rng.normal()) * 0.35 - 0.05;
    daily.o.push(rt(P(o))); daily.h.push(rt(P(hi))); daily.l.push(rt(P(lo))); daily.c.push(rt(P(c)));
    const big = Math.abs(c - pc);
    daily.v.push(Math.round(dayVol * rng.logn(0.28) * (0.7 + 0.35 * big) / 100) * 100);
    pc = c;
  }
  const n = DAYS - 1;
  daily.c[n] = prevClose; daily.h[n] = Math.max(daily.h[n]!, prevClose, daily.o[n]!); daily.l[n] = Math.min(daily.l[n]!, prevClose, daily.o[n]!);
  const w = limitWidth(daily.c[n - 1]!);
  daily.h[n] = Math.min(daily.h[n]!, rt(Math.max(daily.c[n - 1]! + w, prevClose))); daily.l[n] = Math.max(daily.l[n]!, rt(Math.min(daily.c[n - 1]! - w, prevClose)));
  daily.o[n] = Math.min(daily.h[n]!, Math.max(daily.l[n]!, daily.o[n]!));
  const prev = prevDay(rng, daily.o[n]!, daily.h[n]!, daily.l[n]!, prevClose, sigma, dayVol, large), key = rng.next(), old = new Map<number, Bars>([[1, prev]]);
  // 前日を作り終えてから種を取るので、相場そのもの（乱数の並び）には影響しない
  const back = (k: number) => {
    const had = old.get(k); if (had) return had;
    const i = n + 1 - k, H = daily.h[i]!, L = daily.l[i]!, C = daily.c[i]!, sg = Math.min(sigma, ((H - L) / C) * 0.6); let best: Bars | null = null, least = Infinity;
    // 高値や安値に張り付く足がいちばん少ない、自然な一日を選ぶ
    for (let q = 0; q < 6; q++) { const b = prevDay(new Rng(`back|${key}|${k}|${q}`), daily.o[i]!, H, L, C, sg, daily.v[i]!, large); let t = 0; for (let m = 0; m < BARS; m++) { if (b.h[m] === H) t++; if (b.l[m] === L) t++; } if (t < least) { least = t; best = b; } }
    old.set(k, best!); return best!;
  };
  return { daily, prev, back };
}

/** 過ぎた一日の1分足。始値・高値・安値・終値を必ず通る */
function prevDay(rng: Rng, O: number, H: number, L: number, C: number, sigma: number, dayVol: number, large: boolean): Bars {
  const up = C >= O; let a = rng.int(8, 120), b = rng.int(150, 300); if (rng.chance(0.3)) [a, b] = [rng.int(5, 40), rng.int(60, 200)];
  const pts: [number, number][] = [[0, O], [a, up ? L : H], [b, up ? H : L], [BARS - 1, C]];
  const line: number[] = [];
  for (let s = 0; s < 3; s++) {
    const [x0, y0] = pts[s]!, [x1, y1] = pts[s + 1]!; let z = 0; const n = x1 - x0; const zs = [0];
    for (let i = 1; i <= n; i++) { z += rng.normal() * sigma * 0.05 * volShape(x0 + i); zs.push(z); }
    for (let i = s ? 1 : 0; i <= n; i++) { const t = i / n; line.push((y0 + (y1 - y0) * t) * Math.exp(zs[i]! - z * t)); }
  }
  const bars = newBars(); const cl = (p: number) => roundTick(Math.min(H, Math.max(L, p)), large);
  for (let m = 0; m < BARS; m++) {
    const o = m ? bars.c[m - 1]! : O, c = m === BARS - 1 ? C : cl(line[m]!); const j = Math.abs(rng.normal()) * sigma * 0.02 * volShape(m) * c;
    bars.o.push(o); bars.c.push(c); bars.h.push(cl(Math.max(o, c) + j)); bars.l.push(cl(Math.min(o, c) - j));
    bars.v.push(Math.round((dayVol / BARS) * (m < CONT ? volumeShape(m) : 9) * rng.logn(0.4) / 100) * 100);
  }
  return bars;
}

export function sma(c: number[], n: number, i = c.length - 1): number {
  const s = Math.max(0, i - n + 1); let t = 0; for (let k = s; k <= i; k++) t += c[k]!; return t / (i - s + 1);
}

/** 日足から見える節目を拾う。画面に引く線と、参加者が意識する線は同じもの */
export function dailyLevels(h: History, prevClose: number, sigma: number, large: boolean): Level[] {
  const d = h.daily, n = d.c.length; const U = (p: number) => Math.log(p / prevClose) / sigma;
  const out: Level[] = [];
  const add = (id: string, price: number, strength: number, label: string) => {
    const u = U(price); if (Math.abs(u) > 6) return;
    out.push({ id, kind: u >= 0 ? 'R' : 'S', u, price: roundTick(price, large), strength, label, tests: 0, broken: false, brokenAt: -1, from: -1, near: false });
  };
  add('prevHigh', d.h[n - 1]!, 0.5, '前日高値'); add('prevLow', d.l[n - 1]!, 0.5, '前日安値');
  const hi = Math.max(...d.h.slice(n - 26, n - 1)), lo = Math.min(...d.l.slice(n - 26, n - 1));
  if (hi > d.h[n - 1]! * (1 + sigma * 0.12)) add('high25', hi, 0.8, '25日高値');
  if (lo < d.l[n - 1]! * (1 - sigma * 0.12)) add('low25', lo, 0.8, '25日安値');
  add('ma25', sma(d.c, 25), 0.45, '25日線');
  const step = prevClose < 500 ? 50 : prevClose < 1000 ? 100 : prevClose < 3000 ? 250 : prevClose < 10000 ? 500 : 1000;
  for (const r of [Math.ceil(prevClose / step) * step, Math.floor(prevClose / step) * step]) if (Math.abs(U(r)) < 2.6 && Math.abs(U(r)) > 0.05) add('round' + r, r, 0.35, `節目 ${r.toLocaleString()}円`);
  // 近すぎる線は強い方だけ残す
  out.sort((a, b) => b.strength - a.strength);
  const keep: Level[] = [];
  for (const l of out) if (!keep.some(k => Math.abs(k.u - l.u) < 0.16)) keep.push(l);
  return keep;
}
