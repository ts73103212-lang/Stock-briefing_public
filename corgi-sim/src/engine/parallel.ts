import type { Side } from './broker';
import { DaySim } from './day';
import { BARS } from './tse';
import type { DayConfig } from './types';

export interface ParallelSpec { cfg: DayConfig; stock: number; m: number; side: Side; price: number; stop: number | null; target: number | null }
export interface ParallelPath { u: number[]; r: number; win: boolean }
export interface ParallelResult { paths: ParallelPath[]; winRate: number; avgR: number; up: number; from: number }

/**
 * パラレル相場: m 分までまったく同じ相場を再現し、その先の乱数だけを変えて何度もやり直す。
 * 「あの判断は、くじ引きを何十回引いたら得だったのか」を見せる。
 */
export function* parallel(p: ParallelSpec, n: number): Generator<ParallelPath, ParallelResult, void> {
  const paths: ParallelPath[] = [];
  for (let k = 0; k < n; k++) {
    const sim = new DaySim({ ...p.cfg, reseedAt: p.m + 1, reseed: `p${k}` }); sim.runTo(9999); const s = sim.stocks[p.stock]!, b = s.bars;
    const U = (x: number) => s.toU(x), risk = p.stop === null ? 0.5 : Math.max(0.08, Math.abs(U(p.price) - U(p.stop))), tgt = p.target === null ? null : Math.abs(U(p.target) - U(p.price));
    let r: number | null = null;
    for (let i = p.m + 1; i < BARS && r === null; i++) {
      const adverse = p.side * (U(p.side > 0 ? b.l[i]! : b.h[i]!) - U(p.price)), good = p.side * (U(p.side > 0 ? b.h[i]! : b.l[i]!) - U(p.price));
      if (p.stop !== null && adverse <= -risk) r = -1.05; else if (tgt !== null && good >= tgt) r = tgt / risk;
    }
    r ??= (p.side * (U(b.c[BARS - 1]!) - U(p.price))) / risk;
    const path = { u: b.c.slice(p.m).map(c => U(c) - U(b.c[p.m]!)), r, win: r > 0 }; paths.push(path); yield path;
  }
  return { paths, winRate: paths.filter(x => x.win).length / n, avgR: paths.reduce((a, x) => a + x.r, 0) / n, up: paths.filter(x => x.u[x.u.length - 1]! > 0).length / n, from: p.m };
}
export function runParallel(p: ParallelSpec, n: number): ParallelResult { const g = parallel(p, n); for (;;) { const x = g.next(); if (x.done) return x.value; } }
