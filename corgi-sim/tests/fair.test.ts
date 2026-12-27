import { describe, expect, it } from 'vitest';
import { PATTERN_IDS, type Difficulty, type PatternId } from '../src/content/types';
import { buildDebrief } from '../src/engine/debrief';
import { internalEnv } from '../src/engine/env';
import { forkSpec, runParallel } from '../src/engine/parallel';
import { Session, type SessionInit } from '../src/engine/session';
import { roundTick } from '../src/engine/tse';

const init = (code: string, p: PatternId, d: Difficulty = 2, lev: 1 | 2 = 1): SessionInit => ({ cfg: { code, difficulty: d, patterns: [p], env: internalEnv(code), capital: 3e6 }, mode: 'free', leverage: lev, coach: false });
const to = (s: Session, m: number) => { while (!s.sim.closed && s.sim.minute < m) s.tick(); };

describe('約定が、画面で決めた値段と合う', () => {
  it('すぐ約定する指値も、待った指値も、利確も、決めた値段より悪くならない', () => {
    let fills = 0, targets = 0;
    for (let q = 0; q < 60; q++) {
      const s = new Session(init('FAIR' + q, PATTERN_IDS[q % PATTERN_IDS.length]!, (1 + (q % 4)) as Difficulty)), side = q % 2 ? 1 : -1; to(s, 20 + q); const k = s.sim.stocks[0]!, px = side > 0 ? k.ask : k.bid, sg = k.spec.sigma * px;
      s.act({ k: 'order', o: { stock: 0, side, qty: s.broker.maxQty(0, side, px), price: px, stop: roundTick(px - side * sg * 0.5, k.spec.large), target: roundTick(px + side * sg * 0.4, k.spec.large) } }); to(s, 999);
      for (const t of s.broker.trades) { for (const e of t.entries) { fills++; expect(side * (px - e.price)).toBeGreaterThanOrEqual(-1e-9); } for (const x of t.exits) if (x.why === 'target') { targets++; expect(side * (x.price - roundTick(px + side * sg * 0.4, k.spec.large))).toBeGreaterThanOrEqual(-1e-9); } }
    }
    expect(fills).toBeGreaterThan(40); expect(targets).toBeGreaterThan(10);
  });
  it('特別気配の間に出した成行は、寄った値段から同じ幅の損切りと利確になる', () => {
    let n = 0;
    for (let q = 0; q < 40; q++) {
      const s = new Session(init('QUOTE' + q, 'revision_up', 3)); while (!s.sim.closed && !(s.sim.minute >= 0 && s.sim.stocks[0]!.quoting) && s.sim.minute < 3) s.tick(); const k = s.sim.stocks[0]!; if (!k.quoting) continue;
      const px = k.ask; s.act({ k: 'order', o: { stock: 0, side: 1, qty: 100, stop: roundTick(px * 0.99, k.spec.large), target: roundTick(px * 1.02, k.spec.large) } }); while (!s.sim.closed && !s.broker.trades.length) s.tick(); const e = s.broker.trades[0]?.entries[0]; if (!e) continue; n++;
      expect(e.stop!).toBeLessThan(e.price); expect(e.target!).toBeGreaterThan(e.price); expect(e.price - e.stop!).toBeCloseTo(px - roundTick(px * 0.99, k.spec.large), -1);
    }
    expect(n).toBeGreaterThan(5);
  });
  it('含み益は余力に足さず、刻みが変わる値段でも板に同じ値段が並ばない', () => {
    let cross = 0, gain = 0;
    for (let q = 0; q < 1600 && (cross < 3 || gain < 5); q++) {
      const s = new Session(init('BD' + q, PATTERN_IDS[q % 30]!, 3)), k = s.sim.stocks[0]!, near = !k.spec.large && Math.abs(k.spec.prevClose / 3000 - 1) < 0.05; if (!near && gain >= 5) continue;
      to(s, 30); s.act({ k: 'order', o: { stock: 0, side: 1, qty: s.broker.maxQty(0, 1) } });
      while (!s.sim.closed) { s.tick(); if (s.sim.sub) continue; const b = k.board(6).map(x => x.price); expect(new Set(b).size).toBe(b.length); if (b.includes(3000) && b[0]! > 3000) cross++; const p = s.broker.pos.get(0); if (p && s.broker.unrealized() > 3e4) { gain++; expect(s.broker.power).toBeLessThanOrEqual(Math.max(0, 3e6 - p.qty * p.avg) + 1); } }
    }
    expect(cross).toBeGreaterThan(2); expect(gain).toBeGreaterThan(4);
  });
});

describe('採点と解説が、事実と合う', () => {
  it('買い増しで損切りを遠ざけたら「守った」にしない', () => {
    const s = new Session(init('LOOSE', 'trend_down')); to(s, 40); const k = s.sim.stocks[0]!, px = k.last, sg = k.spec.sigma * px, R = (x: number) => roundTick(x, k.spec.large);
    s.act({ k: 'order', o: { stock: 0, side: 1, qty: 100, stop: R(px - sg * 0.3) } }); s.act({ k: 'order', o: { stock: 0, side: 1, qty: 100, stop: R(px - sg * 0.6) } });
    expect(s.broker.trades[0]!.stopMoves.some(m => m.worse)).toBe(true); expect(s.calm.some(c => c.key === 'loosen')).toBe(true); to(s, 999); expect(s.calm.some(c => c.key === 'honored')).toBe(false);
  });
  it('損切りのない取引を「損切り」の言葉で解説せず、損した取引を「利益を確定」と言わない', () => {
    for (let q = 0; q < 90; q++) {
      const s = new Session(init('SAY' + q, PATTERN_IDS[q % 30]!, 2)), stop = q % 3 === 0; to(s, 25 + (q % 50)); const k = s.sim.stocks[0]!, side = q % 2 ? 1 : -1, px = k.last; s.act({ k: 'order', o: { stock: 0, side, qty: 200, stop: stop ? roundTick(px * (1 - side * 0.01), k.spec.large) : null } }); to(s, 60 + q * 2); if (s.broker.pos.size) s.act({ k: 'close', i: 0 }); to(s, 999);
      for (const c of buildDebrief(k, 0, s.result(), s.broker.trades)) if (c.kind === 'trade') { const t = c.review.trade, all = [...c.good, ...c.better].join(''); if (t.stop0 === null) expect(all).not.toMatch(/損切り(の線)?に届く前|計画より遅れた|決めた場所で損切り/); if (t.pnl <= 0) expect(all).not.toMatch(/利益を確定|自分で決めて確定|半分だけ確定/); for (const r of [c.review.entry.score, c.review.exit.score, c.review.process]) { expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(100); } if (c.review.entry.chase) expect(c.review.entry.score).toBeLessThanOrEqual(60); }
    }
  });
  it('パラレル相場は、分かれ道の結果が決まる前から引き直す（決まったあとの結果を何度も見せない）', () => {
    const rate = { ok: [] as number[], ng: [] as number[] };
    for (let q = 0; q < 40; q++) { const s = new Session(init('PAR' + q, PATTERN_IDS[(q * 7) % 30]!, 3)); to(s, 999); const k = s.sim.stocks[0]!, d = k.decisions.find(x => x.minute > 1 && x.minute < 300); if (d) rate[d.ok ? 'ok' : 'ng'].push(runParallel(forkSpec(s.init.cfg, k, d.minute, d.dir), 10).winRate); }
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length; expect(rate.ok.length).toBeGreaterThan(8); expect(rate.ng.length).toBeGreaterThan(8); expect(avg(rate.ok) - avg(rate.ng)).toBeLessThan(0.35); expect(avg(rate.ng)).toBeGreaterThan(0.2);
  });
});
