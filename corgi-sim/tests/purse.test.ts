import { describe, expect, it, vi } from 'vitest';
import type { PatternId } from '../src/content/types';
import { Broker, type Side } from '../src/engine/broker';
import { DaySim } from '../src/engine/day';
import { internalEnv } from '../src/engine/env';
import { probUp } from '../src/engine/tape';
import { cashPlan, halfOf, maxOf, purseOf, targetOf } from '../src/ui/game';

// 注文票の計算は画面側にあるので、音や演出が触るものだけ空で用意する
vi.hoisted(() => { const on = () => {}; Object.assign(globalThis, { document: { addEventListener: on, querySelector: () => null, cookie: '' }, addEventListener: on, matchMedia: () => ({ matches: false, addEventListener: on }) }); });

const PATS: PatternId[] = ['range', 'trend_up', 'trend_down'];
const make = (code: string, lev = 1, cap = 3_000_000, rule = {}) => { const s = new DaySim({ code, difficulty: 3, patterns: PATS, env: internalEnv(code), capital: cap }), b = new Broker(s, cap, lev, probUp, false, rule), to = (m: number) => { while (s.minute < m) { s.step(); b.onTick(); } }; to(20); return { s, b, to }; };

describe('お金の見込みは、約定したあとの手元のお金と同じ', () => {
  for (const lev of [1, 2]) for (const side of [1, -1] as Side[]) it(`${lev > 1 ? '信用2倍' : '現物と空売り'}の${side > 0 ? '買い' : '空売り'}: 新しく入る → 増やす → 半分 → 全部`, () => {
    let pnl = 0;
    for (let n = 0; n < 12; n++) {
      const { b, to } = make(`PURSE-${n}`, lev), i = n % 3;
      const go = (sd: Side, q: number, f: () => void) => { const c = cashPlan(b, i, sd, q), was = b.realized; expect(c.before).toBe(purseOf(b).v); f(); expect(purseOf(b).v).toBeCloseTo(c.after, 3); expect(b.realized - was).toBe(c.pnl); return c; };
      // ほかの銘柄の含み損益があっても、ずれない
      b.order({ stock: (i + 1) % 3, side: 1, qty: 100 }); to(24);
      const c0 = go(side, 300, () => expect(b.order({ stock: i, side, qty: 300 })).toBe(true)); expect(c0.out).toBe(true); expect(c0.amount).toBe(c0.fill * 300); if (lev === 1) expect(c0.before - c0.after).toBeCloseTo(c0.amount, 3);
      to(32); go(side, 200, () => expect(b.order({ stock: i, side, qty: 200 })).toBe(true)); to(50);
      const p = b.pos.get(i)!, h = halfOf(p.qty), avg = p.avg; expect(h).toBe(200); const c1 = go(-side as Side, h, () => b.close(i, h)); expect(c1.out).toBe(false); expect(c1.amount).toBeCloseTo(avg * h + c1.pnl, 6);
      // 買いは売った代金、空売りは預けた担保と損益が戻る
      expect(Math.abs(c1.amount - (side > 0 ? c1.fill * h : (2 * avg - c1.fill) * h))).toBeLessThan(0.51); if (lev === 1) expect(c1.after - c1.before).toBeCloseTo(c1.amount, 3);
      to(70); const c2 = go(-side as Side, b.pos.get(i)!.qty, () => b.close(i)); expect(b.pos.has(i)).toBe(false); pnl += Math.abs(c1.pnl) + Math.abs(c2.pnl);
    }
    expect(pnl).toBeGreaterThan(0);
  });
  it('待っている指値は、注文を出した時点でその代金の分が引かれる。逆向きの待ち注文は、株を持つと「減らす注文」に変わってお金が戻る', () => {
    const { s, b } = make('PURSE-L'), st = s.stocks[0]!, low = Math.round(st.last * 0.97), hi = Math.round(st.last * 1.03);
    const a = cashPlan(b, 0, 1, 300, low, true); b.order({ stock: 0, side: 1, qty: 300, price: low }); expect(b.pending).toHaveLength(1); expect(b.wallet).toBeCloseTo(a.after, 3); b.cancel(b.pending[0]!.id);
    b.order({ stock: 0, side: -1, qty: 200, price: hi }); expect(b.pending).toHaveLength(1); const c = cashPlan(b, 0, 1, 100); b.order({ stock: 0, side: 1, qty: 100 }); expect(b.wallet).toBeCloseTo(c.after, 3);
  });
  it('反対売買の注文票は、余力がなくても持っている株数まで選べる。持っている分より多くは数えない', () => {
    const { b } = make('PURSE-R'), q = b.maxQty(0, 1); b.order({ stock: 0, side: 1, qty: q }); expect(b.maxQty(0, -1)).toBeLessThan(q); expect(maxOf(b, 0, { side: -1, limit: null })).toBe(q); expect(maxOf(b, 0, { side: 1, limit: null })).toBe(b.maxQty(0, 1));
    const c = cashPlan(b, 0, -1, q + 500); expect(c.qty).toBe(q); b.order({ stock: 0, side: -1, qty: q }); expect(b.pos.has(0)).toBe(false); expect(b.wallet).toBeCloseTo(c.after, 3);
  });
  it('値段で決めた利確は、その値段のまま使う。入る値段の反対側になったら、倍率に戻る', () => {
    const { s } = make('PURSE-T'), st = s.stocks[0]!, px = st.ask, d = { side: 1 as Side, qty: 100, limit: null, stop: px - 20, rr: 2, tp: px + 33, tag: null, id: 1, stopBy: 'fix' as const, by: 'fix' as const }; expect(targetOf(st, d, px)).toBe(px + 33); expect(targetOf(st, { ...d, tp: null }, px)).toBe(px + 40); expect(targetOf(st, { ...d, tp: px - 5 }, px)).toBe(px + 40); expect(targetOf(st, { ...d, tp: null, rr: 0 }, px)).toBeNull();
  });
});
