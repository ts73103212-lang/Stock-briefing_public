import { describe, expect, it } from 'vitest';
import { PATTERN_IDS, type Difficulty, type PatternId } from '../src/content/types';
import { Broker } from '../src/engine/broker';
import { DaySim } from '../src/engine/day';
import { internalEnv, parseEnv } from '../src/engine/env';
import { observe } from '../src/engine/observe';
import { Rng, makeCode, sealOf } from '../src/engine/rng';
import { probUp } from '../src/engine/tape';
import { BARS, clock, CONT, limitWidth, roundTick, tickSize } from '../src/engine/tse';

const cfg = (code: string, p: PatternId = 'breakout', d: Difficulty = 3) => ({ code, difficulty: d, patterns: [p], env: internalEnv(code), capital: 3_000_000 });
const run = (code: string, p?: PatternId, d?: Difficulty) => { const s = new DaySim(cfg(code, p, d)); s.runTo(9999); return s; };

describe('東証の制度', () => {
  it('時刻・呼値・値幅制限', () => {
    expect(clock(0)).toBe('9:00'); expect(clock(149)).toBe('11:29'); expect(clock(150)).toBe('12:30'); expect(clock(324)).toBe('15:24'); expect(clock(CONT)).toBe('15:30');
    expect(tickSize(2999, false)).toBe(1); expect(tickSize(3001, false)).toBe(5); expect(tickSize(999, true)).toBe(0.1); expect(tickSize(2500, true)).toBe(0.5);
    expect(roundTick(3002.4, false)).toBe(3000); expect(roundTick(1234.56, true)).toBe(1234.5);
    expect(limitWidth(999)).toBe(150); expect(limitWidth(1000)).toBe(300); expect(limitWidth(1499)).toBe(300); expect(limitWidth(1500)).toBe(400); expect(limitWidth(2500)).toBe(500);
  });
});

describe('相場エンジン', () => {
  it.each(PATTERN_IDS)('%s: ローソク足が整合し、値幅制限と呼値を守る', id => {
    for (let k = 0; k < 6; k++) {
      const s = run(`T${k}${id}`, id, (1 + (k % 5)) as Difficulty).stocks[0]!, b = s.bars;
      expect(b.c.length).toBe(BARS); expect(s.vwap.length).toBe(BARS);
      for (let i = 0; i < BARS; i++) {
        const o = b.o[i]!, h = b.h[i]!, l = b.l[i]!, c = b.c[i]!;
        expect(h).toBeGreaterThanOrEqual(Math.max(o, c)); expect(l).toBeLessThanOrEqual(Math.min(o, c)); expect(h).toBeLessThanOrEqual(s.limitUp); expect(l).toBeGreaterThanOrEqual(s.limitDown);
        expect(Math.abs(roundTick(c, s.spec.large) - c)).toBeLessThan(1e-6); expect(b.v[i]!).toBeGreaterThanOrEqual(0); expect(Number.isFinite(s.vwap[i]!)).toBe(true);
      }
      expect(s.decisions.length).toBeGreaterThan(0); expect(s.beats.length).toBeGreaterThan(0);
      for (const d of s.decisions) { expect(d.p).toBeGreaterThanOrEqual(0.22); expect(d.p).toBeLessThanOrEqual(0.8); expect(d.evidence.length).toBeGreaterThan(0); }
    }
  });
  it('同じ相場コードなら完全に同じ、違えば別の相場になる', () => {
    expect(run('AAAA').stocks[0]!.bars).toEqual(run('AAAA').stocks[0]!.bars); expect(run('AAAA').stocks[0]!.bars.c).not.toEqual(run('AAAB').stocks[0]!.bars.c);
  });
  it('未来は計算されていない: 途中の状態に先の足は存在せず、手がかりは後から見ても変わらない', () => {
    const s = new DaySim(cfg('FUT')); const memo: [number, number][] = [];
    while (!s.closed) { s.step(); const k = s.stocks[0]!; expect(k.bars.c.length).toBe(Math.min(BARS, s.minute + 1)); if (s.sub === 5 && s.minute % 40 === 20) memo.push([s.minute, probUp(k.features(s.minute))]); }
    const v = s.stocks[0]!.view(); for (const [m, p] of memo) { const cut = { ...v, levels: v.levels.filter(l => l.from <= m) }; expect(Math.abs(probUp(observe(cut, m)) - p)).toBeLessThan(0.12); }
  });
  it('パラレル相場: 分岐点までは同一で、その先だけが変わる', () => {
    const a = run('PAR'), b = new DaySim({ ...cfg('PAR'), reseedAt: 100, reseed: 'x' }); b.runTo(9999);
    expect(b.stocks[0]!.bars.c.slice(0, 100)).toEqual(a.stocks[0]!.bars.c.slice(0, 100)); expect(b.stocks[0]!.bars.c.slice(100)).not.toEqual(a.stocks[0]!.bars.c.slice(100));
  });
  it('同じ型でも結果は一定にならない（主役の分岐が両方出る）', () => {
    for (const id of PATTERN_IDS) { let ok = 0; const n = 28; for (let k = 0; k < n; k++) if (run(`V${k}${id}`, id, 3).stocks[0]!.decisions[0]!.ok) ok++; expect(ok, id).toBeGreaterThan(1); expect(ok, id).toBeLessThan(n - 1); }
  });
  it('分岐の成功確率は実際の頻度と一致する（読める人が有利で、しかも正直）', () => {
    const lo: number[] = [], hi: number[] = []; for (const id of PATTERN_IDS) for (let k = 0; k < 14; k++) for (const d of run(`C${k}${id}`, id, (1 + (k % 5)) as Difficulty).stocks[0]!.decisions) (d.p < 0.5 ? lo : hi).push(Number(d.ok) - d.p);
    const m = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length; expect(Math.abs(m(lo))).toBeLessThan(0.06); expect(Math.abs(m(hi))).toBeLessThan(0.06);
  });
  it('封印コードは相場コードから再計算でき、市況ファイルは壊れていても安全', () => {
    const c = makeCode(new Rng('z')); expect(c).toMatch(/^[2-9A-Z]{4}-[2-9A-Z]{4}$/); expect(sealOf(c)).toBe(sealOf(c)); expect(sealOf(c)).not.toBe(sealOf(c + 'x'));
    expect(parseEnv(null)).toBeNull(); expect(parseEnv({ trend: 'x' })).toBeNull(); expect(parseEnv({ trend: 1, vol: 1, asOf: '2020-01-01' })).toBeNull();
    const now = Date.parse('2026-12-24'); expect(parseEnv({ trend: 9, vol: 1, asOf: '2026-12-23', sectors: { semi: 2, bad: 9 } }, now)).toMatchObject({ trend: 2, vol: 1, sectors: { semi: 2 } });
  });
});

describe('証券会社（約定と損益）', () => {
  const setup = (code = 'BRK', lev = 1) => { const s = new DaySim(cfg(code, 'trend_up', 2)); s.runTo(20); return { s, b: new Broker(s, 3_000_000, lev, probUp) }; };
  it('買って売ると、損益が約定価格と一致する', () => {
    const { s, b } = setup(); b.order({ stock: 0, side: 1, qty: 300 }); const e = b.trades[0]!.entries[0]!; expect(e.price).toBeGreaterThanOrEqual(s.stocks[0]!.bid);
    for (let i = 0; i < 200; i++) { s.step(); b.onTick(); } b.close(0); const x = b.trades[0]!.exits[0]!; expect(b.realized).toBe(Math.round((x.price - e.price) * 300)); expect(b.equity).toBe(3_000_000 + b.realized); expect(b.pos.size).toBe(0);
  });
  it('空売りは下がると利益、上がると損', () => {
    const { s, b } = setup('SHT'); b.order({ stock: 0, side: -1, qty: 200 }); const e = b.trades[0]!.entries[0]!.price; for (let i = 0; i < 300; i++) { s.step(); b.onTick(); } b.close(0); const x = b.trades[0]!.exits[0]!.price; expect(b.realized).toBe(Math.round((e - x) * 200));
  });
  it('余力を超える注文は通らず、信用倍率で増える', () => {
    const { s, b } = setup(); const q = b.maxQty(0, 1); expect(q * s.stocks[0]!.ask).toBeLessThanOrEqual(3_000_000); expect(b.order({ stock: 0, side: 1, qty: q + 100 })).toBe(false); expect(b.drain()[0]!.type).toBe('reject'); expect(setup('BRK', 3).b.maxQty(0, 1)).toBeGreaterThan(q * 2.8);
  });
  it('損切りは必ず発動し、分割決済でも合計が合う。大引けでは強制決済される', () => {
    let stops = 0; for (let k = 0; k < 25; k++) {
      const { s, b } = setup('STP' + k); const p = s.stocks[0]!.last; b.order({ stock: 0, side: 1, qty: 600, stop: Math.floor(p * 0.995) }); b.close(0, 200);
      while (!s.closed) { s.step(); b.onTick(); if (b.pos.size) expect(b.pos.get(0)!.qty).toBe(400); } const t = b.trades[0]!; expect(b.pos.size).toBe(0); expect(t.exits.reduce((a, x) => a + x.qty, 0)).toBe(600); expect(t.pnl).toBe(t.exits.reduce((a, x) => a + x.pnl, 0));
      const last = t.exits[t.exits.length - 1]!; if (last.why === 'stop') { stops++; expect(last.price).toBeLessThanOrEqual(Math.floor(p * 0.995)); } else expect(last.why).toBe('close');
    } expect(stops).toBeGreaterThan(5);
  });
  it('指値は指定値段かそれより有利にしか約定しない', () => {
    let hit = 0; for (let k = 0; k < 20; k++) { const { s, b } = setup('LIM' + k); const L = roundTick(s.stocks[0]!.last * 0.996, s.stocks[0]!.spec.large, 'down'); b.order({ stock: 0, side: 1, qty: 100, price: L }); while (!s.closed && !b.trades.length) { s.step(); b.onTick(); } if (b.trades.length) { hit++; expect(b.trades[0]!.entries[0]!.price).toBeLessThanOrEqual(L); expect(b.trades[0]!.limitEntry).toBe(true); } } expect(hit).toBeGreaterThan(5);
  });
});
