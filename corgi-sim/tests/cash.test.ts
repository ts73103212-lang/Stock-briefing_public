import { beforeEach, describe, expect, it } from 'vitest';
import { STAGES } from '../src/content/stages';
import type { PatternId } from '../src/content/types';
import { Broker } from '../src/engine/broker';
import { DaySim } from '../src/engine/day';
import { internalEnv } from '../src/engine/env';
import { Session } from '../src/engine/session';
import { probUp } from '../src/engine/tape';
import { freshSave } from '../src/game/save';
import { battleInit, dailyInit, freeInit, onboard, replaceSave, stageInit, startBattle } from '../src/game/store';

const make = (cash: boolean, pats: PatternId[] = ['range', 'trend_up'], cap = 3_000_000) => { const s = new DaySim({ code: 'CASH-1', difficulty: 2, patterns: pats, env: internalEnv('c'), capital: cap }); s.runTo(20); return { s, b: new Broker(s, cap, 1, probUp, cash) }; };
const why = (b: Broker) => b.drain().map(e => (e.type === 'reject' ? e.why : e.type)).pop();

describe('差金決済の禁止（現物だけの口座）', () => {
  it('全力で買って売ったら、その日は同じ銘柄を買えない。別の銘柄は買える', () => {
    const { b } = make(true); const q = b.maxQty(0, 1); expect(b.order({ stock: 0, side: 1, qty: q })).toBe(true); b.close(0); expect(b.power).toBeGreaterThan(2_900_000); expect(b.powerOf(0)).toBeLessThan(120_000);
    b.drain(); expect(b.order({ stock: 0, side: 1, qty: q })).toBe(false); expect(why(b)).toContain('同じ銘柄に使えない'); expect(b.maxQty(1, 1)).toBeGreaterThan(0); expect(b.order({ stock: 1, side: 1, qty: b.maxQty(1, 1) })).toBe(true);
  });
  it('使っていないお金があれば、同じ銘柄も買える。繰り返すほど残りが減り、元手の合計を超えて買うことはない', () => {
    const { b } = make(true); let bought = 0, n = 0; while (b.maxQty(0, 1) >= 500 && n < 50) { expect(b.order({ stock: 0, side: 1, qty: 500 })).toBe(true); const e = b.trades[b.trades.length - 1]!.entries[0]!; bought += e.price * e.qty; b.close(0); n++; }
    expect(n).toBeGreaterThan(1); expect(n).toBeLessThan(10); expect(bought).toBeLessThanOrEqual(3_000_000); expect(b.maxQty(0, 1)).toBeLessThan(500);
  });
  it('持っている間の買い増しと、一部だけ売ったときも、売った分だけが使えなくなる', () => {
    const { b } = make(true); b.order({ stock: 0, side: 1, qty: 600 }); b.close(0, 200); const x = b.trades[0]!.exits[0]!; expect(b.lockedOf(0)).toBe(x.price * 200); expect(b.lockedOf(1)).toBe(0); expect(b.order({ stock: 0, side: 1, qty: 100 })).toBe(true);
  });
  it('信用取引の口座では、何度でも回せる', () => { const { b } = make(false); for (let i = 0; i < 6; i++) { expect(b.order({ stock: 0, side: 1, qty: b.maxQty(0, 1) })).toBe(true); b.close(0); } expect(b.lockedOf(0)).toBe(0); expect(b.trades).toHaveLength(6); });
});

describe('どの相場に当てはまるか', () => {
  beforeEach(() => { replaceSave(freshSave()); });
  it('空売りか信用2倍が開くまでは、授業もフリーも今日の相場も現物だけ。開いたあとは外れる', () => {
    onboard('some'); expect([freeInit('A', 2, 1), dailyInit(2), stageInit(STAGES[3]!)].map(i => !!i.cash)).toEqual([true, true, true]); onboard('pro'); expect([freeInit('A', 2, 1), dailyInit(2, 1, true), stageInit(STAGES[3]!)].map(i => !!i.cash)).toEqual([false, false, false]); /* 今日の相場は、信用を選ばなければ現物のまま */ expect(dailyInit(2).cash).toBe(true);
  });
  it('ミライちゃんとの勝負は、だれが挑んでも現物だけ。相手にも同じ決まりがかかる', () => {
    onboard('pro'); startBattle('mirai'); const x = new Session(battleInit()!); expect(x.broker.cash).toBe(true); expect(x.rivals[0]!.broker.cash).toBe(true); startBattle('daisuke'); const y = new Session(battleInit()!); expect(y.broker.cash).toBe(false); expect(y.rivals[0]!.broker.cash).toBe(false);
  });
  it('中断しても、使えないお金は同じまま戻る', () => {
    onboard('some'); const x = new Session(freeInit('RES-1', 2, 1)); while (x.sim.minute < 15) x.tick(); x.act({ k: 'order', o: { stock: 0, side: 1, qty: 200 } }); while (x.sim.minute < 25) x.tick(); x.act({ k: 'close', i: 0 }); while (x.sim.minute < 30) x.tick(); expect(x.broker.lockedOf(0)).toBeGreaterThan(0); expect(Session.resume(JSON.parse(JSON.stringify(x.save()))).broker.lockedOf(0)).toBe(x.broker.lockedOf(0));
  });
});
