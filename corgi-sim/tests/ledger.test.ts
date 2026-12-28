import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session as Sess, SessionInit } from '../src/engine/session';

/** 同じ端末の記録を読み書きする、別々の画面（タブ）を作って確かめる */
class LS { m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } setItem(k: string, v: string) { this.m.set(k, v); } removeItem(k: string) { this.m.delete(k); } clear() { this.m.clear(); } }
beforeEach(() => { (globalThis as unknown as { localStorage: LS }).localStorage = new LS(); return () => { vi.useRealTimers(); }; });
const tab = async () => { vi.resetModules(); return { ...(await import('../src/game/store')), Session: (await import('../src/engine/session')).Session, ...(await import('../src/game/save')) }; };
type T = Awaited<ReturnType<typeof tab>>;
const start = (A: T, i: SessionInit) => { const x = new A.Session(A.readyInit(i)); A.beginSession(x.init); return x; };
const keep = (A: T, x: Sess) => { A.keepSession(x); A.flush(); };
const to = (x: Sess, m: number) => { while (x.sim.minute < m && !x.sim.closed) x.tick(); };
const buy = (x: Sess) => x.act({ k: 'order', o: { stock: 0, side: 1, qty: x.broker.maxQty(0, 1) } } as never);
const wait = () => new Promise(r => setTimeout(r, 4));
/** 途中まで進めた本番 */
const half = async () => { const A = await tab(); A.onboard('pro'); const x = start(A, A.dailyInit(2)); to(x, 20); buy(x); to(x, 60); keep(A, x); return { A, x }; };

describe('今日の相場の損益は、1日に1回だけ口座に入る', () => {
  it('2つの画面で同じ相場を終えても、口座も回数も1回分', async () => {
    const { A, x } = await half(), B = await tab(), y = B.Session.resume(B.save.value.active!), a0 = A.save.value.account;
    to(x, 999); A.finishSession(x); const a1 = A.save.value.account; expect(a1).toBe(a0 + x.result().pnl); expect(a1).not.toBe(a0); await wait();
    to(y, 999); const o = B.finishSession(y); expect(o.acct).toBeUndefined(); expect(B.save.value.account).toBe(a1); expect(B.save.value.stats.dailyDone).toBe(1); expect(B.save.value.records.length).toBe(1);
  });
  it('片方でやめたあと、もう片方の自動保存で中断が生き返らない', async () => {
    const { A, x } = await half(), B = await tab(), p = B.openPnl(); expect(p).not.toBe(0); B.quitSession(); const a1 = B.save.value.account; expect(a1).toBe(3_000_000 + p); await wait();
    keep(A, x); expect(A.save.value.active).toBeNull(); expect(A.save.value.account).toBe(a1); to(x, 999); A.finishSession(x); expect(A.save.value.account).toBe(a1);
    await wait(); B.syncSave(); B.quitSession(); expect(B.save.value.account).toBe(a1);
  });
  it('端末の日付が戻っても、終えた日とやめた日の本番は、もう一度できない', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); const A = await tab(), day = (d: number) => vi.setSystemTime(new Date(2026, 11, d, 10)); day(28); A.onboard('pro');
    const play = (quit: boolean) => { const x = start(A, A.dailyInit(2)); to(x, 20); buy(x); to(x, quit ? 60 : 999); if (quit) { keep(A, x); A.quitSession(); } else A.finishSession(x); return !!x.init.assisted; };
    expect(play(false)).toBe(false); day(27); expect(play(true)).toBe(false); const a = A.save.value.account; day(28); expect(A.dailyOpen()).toBe(false); expect(play(false)).toBe(true); day(27); expect(A.dailyOpen()).toBe(false); expect(play(false)).toBe(true); expect(A.save.value.account).toBe(a); day(29); expect(A.dailyOpen()).toBe(true);
  });
});

describe('賞金は、相手ごとに1回だけ', () => {
  it('1.8.0 の画面が欄を消しても、もう一度は入らない', async () => {
    const A = await tab(), old = { ...A.freshSave(), onboarded: true, account: 3_300_000, battle: { cur: null, win: { mirai: 1, daisuke: 1, kuro: 1, frank: 1, oni: 1 }, lose: {}, seen: true, open: [] } } as unknown as Record<string, unknown>;
    // 1.8.0 の画面は、知らない欄を一番上からだけ捨てて書き直す
    const strip = (s: unknown) => { const o = JSON.parse(JSON.stringify(s)) as Record<string, unknown>; for (const k of ['marks', 'guard', 'owe', 'title', 'mates', 'run']) delete o[k]; return o; };
    A.replaceSave(A.migrate(strip(old))!); A.visit(); expect(A.save.value.account).toBe(4_800_000);
    for (let i = 0; i < 3; i++) { A.replaceSave(A.migrate(strip(A.save.value))!); A.visit(); expect(A.save.value.account).toBe(4_800_000); }
  });
  it('1.10 と 1.11 の記録には足さない。短い控えから戻しても増えない', async () => {
    const A = await tab(), { miniCode, readMini } = await import('../src/game/mini'), s = { ...A.freshSave(), onboarded: true, account: 4_100_000, marks: { 3500000: { d: '', g: 0 } }, battle: { cur: null, win: { frank: 1 }, lose: {}, seen: true, open: [] } };
    A.replaceSave(A.migrate(JSON.parse(JSON.stringify(s)))!); A.visit(); expect(A.save.value.account).toBe(4_100_000); expect(A.save.value.battle.paid).toEqual({ frank: 1 });
    A.replaceSave(readMini(miniCode(A.save.value))!); A.visit(); expect(A.save.value.account).toBe(4_100_000); expect(A.save.value.battle.paid).toEqual({ frank: 1 });
  });
});

describe('挑戦料', () => {
  it('中断中の本番を清算すると足りなくなるときは、清算せずに知らせる', async () => {
    const { A } = await half(), p = A.openPnl(); A.update(s => { s.features = [...s.features, 'oni']; s.battle = { ...s.battle, win: { mirai: 1, daisuke: 1, kuro: 1, frank: 1 }, open: ['oni'] }; s.account = 3_100_000 + (p < 0 ? 0 : -p) + (p < 0 ? 1 : -1); }); const a = A.save.value.account;
    A.toasts.value = []; expect(A.startBattle('oni')).toBe(false); expect(A.save.value.active).not.toBeNull(); expect(A.save.value.account).toBe(a); expect(A.toasts.value.length).toBe(1);
  });
  it('短い控えには途中の勝負が入らないので、払った挑戦料を戻しておく', async () => {
    const A = await tab(), { miniCode, readMini } = await import('../src/game/mini'); A.onboard('pro'); A.update(s => { s.account = 4_400_000; s.battle = { ...s.battle, win: { mirai: 1, daisuke: 1, kuro: 1, frank: 1, oni: 1 }, open: ['daniele'] }; });
    expect(A.startBattle('daniele')).toBe(true); expect(A.save.value.account).toBe(3_400_000); expect(readMini(miniCode(A.save.value))!.account).toBe(4_400_000);
  });
});

describe('節目', () => {
  it('途中でやめた損益で届いたときも、実績がその場で付く', async () => {
    const A = await tab(); A.onboard('pro'); const x = start(A, A.dailyInit(2)); to(x, 20); buy(x); while (A.cutPnl(x.broker) <= 3000 && !x.sim.closed) x.tick(); expect(x.sim.closed).toBe(false); keep(A, x); const p = A.openPnl(); expect(p).toBeGreaterThan(0);
    A.update(s => { s.account = 3_500_000 - p + 1; }); A.quitSession(); expect(Object.keys(A.save.value.marks)).toEqual(['3500000']); expect(A.save.value.achievements['guard_1']).toBeTruthy();
  });
});

describe('壊れた記録でも、開ける形に直す', () => {
  const bad: [string, Record<string, unknown>][] = [
    ['assets', { assets: [null, {}, { d: 5, v: 'x' }, { d: '2026-12-01', v: 3_300_000 }] }], ['records', { records: [null, {}, 5] }], ['stages', { stages: { '1-1': null, '1-2': {} } }], ['missions', { missions: { date: '', ids: null, prog: null, claimed: 'x', bonus: 1 } }],
    ['active 中身なし', { active: { log: [], ticks: 5 } }], ['active 条件なし', { active: { init: {}, log: [], ticks: 5, v: 4 } }], ['active 知らない相手', { active: { init: { cfg: { code: 'BT-x-1', difficulty: 3, patterns: [], env: null, capital: 3e6 }, mode: 'battle', battle: { key: 'zzz', day: 0 } }, log: [], ticks: 5, v: 4 } }],
    ['cur', { battle: { cur: { key: 'mirai', id: 'A', me: [null], foe: [null], v: 4 }, win: {}, lose: {}, seen: true, open: [] } }], ['win', { battle: { cur: null, win: null, lose: null, seen: true, open: null } }],
    ['run 同じ仲間', { run: { id: 'A', days: 3, d: 3, n: 1, cap: 3e6, seats: ['mirai', 'mirai'], me: [1], foe: [[1], [2]] } }], ['run 先生が2人', { run: { id: 'A', days: 3, d: 3, n: 1, cap: 3e6, seats: ['frank', 'oni'], me: [1], foe: [[1], [2]] } }], ['patterns', { patterns: { breakout: null } }], ['marks', { marks: { 3500000: null } }],
  ];
  it.each(bad)('%s', async (_n, x) => {
    const A = await tab(), f = A.freshSave(), s = A.migrate({ ...f, onboarded: true, ...x })!; expect(s).toBeTruthy(); expect(s.active).toBeNull(); expect(s.run).toBeNull(); expect(s.battle.cur).toBeNull(); expect(s.records).toEqual([]); expect(s.stages).toEqual({}); expect(s.patterns).toEqual({}); expect(s.marks).toEqual({});
    expect(s.battle.win).toEqual({}); expect(Array.isArray(s.battle.open)).toBe(true); expect(Array.isArray(s.missions.ids)).toBe(true); expect(s.assets.every(a => typeof a.d === 'string' && Number.isFinite(a.v))).toBe(true);
    A.replaceSave({ ...s, owe: true }); expect(() => { A.visit(); A.quitSession(); }).not.toThrow();
  });
});
