import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PatternId } from '../src/content/types';
import { internalEnv } from '../src/engine/env';
import { Session } from '../src/engine/session';
import { onboard, save, update } from '../src/game/store';
import { entryPx, Game, qtyOf } from '../src/ui/game';
import { addSheet, term } from '../src/ui/nav';

// 画面の時計を、テストから1コマずつ進める
const T = vi.hoisted(() => { const on = () => {}, t = { now: 0, f: null as ((n: number) => void) | null }; Object.assign(globalThis, { document: { hidden: false, addEventListener: on, removeEventListener: on, querySelector: () => null, cookie: '' }, addEventListener: on, removeEventListener: on, innerWidth: 390, innerHeight: 844, matchMedia: () => ({ matches: false, addEventListener: on }), requestAnimationFrame: (f: (n: number) => void) => { t.f = f; return 1; }, cancelAnimationFrame: () => { t.f = null; } }); globalThis.performance.now = () => t.now; return t; });
const run = (sec: number) => { for (let i = 0; i < sec * 20; i++) { T.now += 50; T.f?.(T.now); } };
const make = (code: string, at = 30, pats: PatternId[] = ['trend_up'], speed = 1) => { update(s => { s.settings = { ...s.settings, speed }; }); const s = new Session({ cfg: { code, difficulty: 3, patterns: pats, env: internalEnv(code), capital: 3_000_000 }, mode: 'free', leverage: 1, coach: false }); while (s.sim.minute < at) s.tick(); const g = new Game(s); g.start(); return { s, g, at: () => s.sim.minute }; };

describe('場中は、時間が流れ続ける', () => {
  beforeEach(() => { onboard('pro'); term.value = null; });
  it('等倍は1秒で市場の1分。注文票を開いて考えている間も、同じ速さで流れる', () => {
    const { g, at } = make('FLOW-1'), a = at(); run(10); expect(at() - a).toBeGreaterThanOrEqual(9); expect(at() - a).toBeLessThanOrEqual(11);
    g.openDraft(1); expect(g.draft.value).not.toBeNull(); const b = at(); run(10); expect(at() - b).toBeGreaterThanOrEqual(9); expect(at() - b).toBeLessThanOrEqual(11); g.stop();
  });
  it('昔の設定（注文中は時間を止める）が残っていても、止まらない', () => { const { g, at } = make('FLOW-1'); update(s => { s.settings = { ...s.settings, pauseOnOrder: true }; }); g.openDraft(-1); const b = at(); run(5); expect(at() - b).toBeGreaterThanOrEqual(4); g.stop(); });
  it('速くしていても、注文票や小窓の間は等倍まで。0.5倍はそのまま。閉じると、元の速さに戻る', () => {
    const { g, at } = make('FLOW-2', 30, ['range'], 8); let a = at(); run(3); expect(at() - a).toBeGreaterThanOrEqual(22); g.openDraft(1); a = at(); run(6); expect(at() - a).toBeLessThanOrEqual(7); g.cancelDraft(); a = at(); run(3); expect(at() - a).toBeGreaterThanOrEqual(22);
    const off = addSheet(() => true); a = at(); run(4); expect(at() - a).toBeGreaterThanOrEqual(3); expect(at() - a).toBeLessThanOrEqual(5); off(); g.setSpeed(0.5); g.openDraft(1); a = at(); run(6); expect(at() - a).toBeLessThanOrEqual(4); expect(at() - a).toBeGreaterThanOrEqual(2); g.stop();
  });
  it('早送りの途中で注文票を開くと、早送りは終わる', () => { const { g } = make('FLOW-3'); g.fast.value = true; g.openDraft(1); expect(g.fast.value).toBe(false); g.stop(); });
  it('止まるのは、ひと休みのメニュー・先生の案内・用語の説明だけ。終わると、また流れる', () => {
    const { g, at } = make('FLOW-4'), still = (on: () => void, off: () => void) => { on(); const a = at(); run(3); expect(at()).toBe(a); off(); run(3); expect(at()).toBeGreaterThan(a); };
    still(() => (g.rest = true), () => (g.rest = false)); still(() => g.pause(true), () => g.pause(false)); still(() => (term.value = 'vwap'), () => (term.value = null)); g.stop();
  });
  it('寄り付きの前は、始める合図まで待つ', () => { const { g, at } = make('FLOW-5', -1); expect(at()).toBe(-1); run(3); expect(at()).toBe(-1); g.pause(false); run(3); expect(at()).toBeGreaterThan(-1); g.stop(); });
  it('株を持って早送りすると、決算の5分前で止まる。「再開する」か速さのボタンで、また動く', () => {
    let seen = 0;
    for (let n = 0; n < 60 && seen < 4; n++) {
      const { s, g, at } = make(`FLOWR-${n}`, 10, ['earnings_surge', 'range', 'trend_up']), x = s.sim.stocks.find(k => k.report && k.report.minute > 40); if (!x || x.lockedUp || x.lockedDown) { g.stop(); continue; }
      s.act({ k: 'order', o: { stock: x.idx, side: 1, qty: 100 } }); if (!s.broker.pos.has(x.idx)) { g.stop(); continue; } g.afterAct(); g.fast.value = true; for (let i = 0; i < 400 && !g.hold.value && !g.done && s.broker.pos.has(x.idx); i++) run(0.05);
      if (g.hold.value) { seen++; const a = at(); expect(x.report!.minute - a).toBeGreaterThanOrEqual(5); expect(g.fast.value).toBe(false); run(3); expect(at()).toBe(a); if (seen % 2) g.resume(); else g.setSpeed(2); run(2); expect(at()).toBeGreaterThan(a); } g.stop();
    }
    expect(seen).toBeGreaterThanOrEqual(2);
  });
});
describe('注文票を開いたまま、値段が動いたとき', () => {
  beforeEach(() => { onboard('pro'); term.value = null; });
  it('おすすめと「近・中・遠」の損切りは、いつも入る値段の先にある。割合で決めた株数も合わせ直す', () => {
    for (let n = 0; n < 12; n++) for (const side of [1, -1] as const) for (const by of ['auto', 0.5] as const) {
      const { s, g } = make(`FOLLOW-${n}`, 20, [n % 2 ? 'trend_down' : 'trend_up']); g.openDraft(side); if (by !== 'auto') g.patch({ stopBy: by }); g.patch({ by: 'risk' });
      for (let k = 0; k < 20 && !g.done; k++) { run(2); const d = g.draft.value!; expect(d).not.toBeNull(); if (g.stock.quoting || g.stock.lockedUp || g.stock.lockedDown) continue; if (s.sim.sub === 0) { expect(side * (entryPx(g.stock, d) - d.stop!), `${n} ${side} ${by} ${s.sim.minute}`).toBeGreaterThan(0); expect(d.qty).toBe(qtyOf(s, g.stock, d)); } } g.stop();
    }
  });
  it('自分で決めた損切りと株数は動かない。値段が損切りを追いこしたら、注文は通らない', () => {
    let over = 0;
    for (let n = 0; n < 30; n++) {
      const { s, g } = make(`FIX-${n}`, 20, ['trend_down']); g.openDraft(1); const p = entryPx(g.stock, g.draft.value!), v = p - g.stock.tickYen * 2; g.patch({ stop: v, qty: 200 }); run(30); const d = g.draft.value!; expect(d.stop).toBe(v); expect(d.qty).toBe(200);
      if (entryPx(g.stock, d) <= v) { over++; g.submit(d, true); expect(s.broker.pos.size).toBe(0); expect(g.draft.value).not.toBeNull(); } g.stop();
    }
    expect(over).toBeGreaterThan(3);
  });
  it('指値で待つ注文は、開いたときの損切りのまま', () => { const { g } = make('LIM-1'); g.openDraft(1); g.patch({ limit: g.stock.bid - g.stock.tickYen * 5 }); const a = g.draft.value!.stop; run(20); expect(g.draft.value!.stop).toBe(a); g.stop(); });
  it('大引けになったら、注文票は閉じる', () => { const { g } = make('END-1', 320); g.openDraft(1); run(20); expect(g.done).toBe(true); expect(g.draft.value).toBeNull(); expect(save.value.records.length).toBe(1); g.stop(); });
});
