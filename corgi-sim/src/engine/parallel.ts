import type { Side } from './broker';
import { DaySim } from './day';
import type { StockSim } from './stock';
import { BARS } from './tse';
import type { DayConfig } from './types';

export interface ParallelSpec { cfg: DayConfig; stock: number; m: number; side: Side; price: number; stop: number | null; target: number | null }
export interface ParallelPath { u: number[]; r: number; win: boolean }
export interface ParallelResult { paths: ParallelPath[]; winRate: number; avgR: number; up: number; from: number }

/**
 * 分かれ道を引き直すための条件。決着の抽選は m 分の頭で済んでいるので、その1分前から始める
 * （m 分から始めると、もう決まった結果を何度も見せることになる）
 */
export function forkSpec(cfg: DayConfig, s: StockSim, m: number, side: Side, stopU = 0.45, targetU = 0.9): ParallelSpec {
  const from = Math.max(0, m - 1), price = s.bars.c[from] ?? s.last, sg = s.spec.sigma; return { cfg, stock: s.idx, m: from, side, price, stop: price * Math.exp(-side * sg * stopU), target: price * Math.exp(side * sg * targetU) };
}

/**
 * パラレル相場: m 分までまったく同じ相場を再現し、その先の乱数だけを変えて何度もやり直す。
 * 「あの判断は、くじ引きを何十回引いたら得だったのか」を見せる。
 */
export function* parallel(p: ParallelSpec, n: number): Generator<ParallelPath, ParallelResult, void> {
  const paths: ParallelPath[] = [];
  for (let k = 0; k < n; k++) {
    const sim = new DaySim({ ...p.cfg, reseedAt: p.m + 1, reseed: `p${k}` }), s = sim.stocks[p.stock]!, b = s.bars, U = (x: number) => s.toU(x);
    const risk = p.stop === null ? 0.5 : Math.max(0.08, Math.abs(U(p.price) - U(p.stop))), tgt = p.target === null ? null : Math.abs(U(p.target) - U(p.price));
    // 約定のしかたは Broker と同じ。値が飛べば、損切りも利確も飛んだ先の値段になる。特別気配や張り付きの間は約定しない
    let r: number | null = null;
    sim.runTo(9999, () => {
      if (r !== null || sim.minute <= p.m || s.quoting) return; const v = p.side * (U(s.last) - U(p.price));
      if (p.stop !== null && v <= -risk) { if (!(p.side > 0 ? s.lockedDown : s.lockedUp)) r = v / risk - 0.05; } else if (tgt !== null && v >= tgt && !(p.side > 0 ? s.lockedUp : s.lockedDown)) r = v / risk;
    });
    r ??= (p.side * (U(b.c[BARS - 1]!) - U(p.price))) / risk;
    const path = { u: b.c.slice(p.m).map(c => U(c) - U(b.c[p.m]!)), r, win: r > 0 }; paths.push(path); yield path;
  }
  return { paths, winRate: paths.filter(x => x.win).length / n, avgR: paths.reduce((a, x) => a + x.r, 0) / n, up: paths.filter(x => x.u[x.u.length - 1]! > 0).length / n, from: p.m };
}
export function runParallel(p: ParallelSpec, n: number): ParallelResult { const g = parallel(p, n); for (;;) { const x = g.next(); if (x.done) return x.value; } }
