import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STAGES } from '../src/content/stages';
import { playBot, type BotId } from '../src/engine/bots';
import { DaySim, PATTERN_POOL } from '../src/engine/day';
import { Rng } from '../src/engine/rng';
import { Session, type SessionInit } from '../src/engine/session';
import { exportCode, freshSave, importCode, migrate, START_ACCOUNT, type SaveData } from '../src/game/save';
import { battleInit, battleState, beginSession, canCall, capsOf, dailyInit, dailyOpen, daysOf, finishSession, freeInit, moveAccount, onboard, recordInit, replaceSave, runInit, save, setting, stageInit, startBattle, startRun, stocksOf, STORY_PRIZE, toasts, update, visit } from '../src/game/store';

const play = (i: SessionInit, bot: BotId = 'textbook') => { const x = new Session(i); beginSession(x.init); playBot(bot, x); return x; };
const how = (i: SessionInit) => [i.leverage, !!i.cash];
const star = (n = 1): [boolean, boolean, boolean] => [n > 0, n > 1, n > 2];
/** 全部の話で★を1つ取った記録。skip は★のない話 */
const grads = (...skip: string[]) => Object.fromEntries(STAGES.map(x => [x.id, { stars: star(skip.includes(x.id) ? 0 : 1), best: 60, plays: 1 }]));
const got = () => toasts.value.filter(t => t.t === 'grad').length;
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-28T10:00:00')); replaceSave(freshSave()); toasts.value = []; onboard('pro'); toasts.value = []; });
afterEach(() => { vi.useRealTimers(); });

describe('取引のしかた（現物か信用か）', () => {
  it('フリートレードも今日の相場も、えらんだとおりになる。難易度では変わらない', () => {
    for (const d of [1, 3, 5] as const) { expect(how(freeInit('H-1', d, 1, undefined, { margin: true }))).toEqual([2, false]); expect(how(freeInit('H-1', d, 1, undefined, { margin: false }))).toEqual([1, true]); }
    for (const d of [1, 4] as const) { expect(how(dailyInit(d, 1, true))).toEqual([2, false]); expect(how(dailyInit(d, 1, false))).toEqual([1, true]); }
  });
  it('えらび方は別々に覚えておく。はじめは、フリートレードが信用、今日の相場が現物', () => {
    expect([how(freeInit('H-2', 2, 1)), how(dailyInit(2))]).toEqual([[2, false], [1, true]]); setting('margin', false); setting('dayMargin', true); expect([how(freeInit('H-2', 2, 1)), how(dailyInit(2))]).toEqual([[1, true], [2, false]]);
  });
  it('空売りの授業が終わるまでは、信用をえらんであっても現物。信用2倍の授業が終わるまでは、倍率は1倍', () => {
    update(s => { s.features = ['free', 'daily']; }); expect(how(freeInit('H-3', 3, 1, undefined, { margin: true }))).toEqual([1, true]); expect(how(dailyInit(3, 1, true))).toEqual([1, true]); update(s => { s.features = [...s.features, 'short']; }); expect(how(freeInit('H-3', 3, 1, undefined, { margin: true }))).toEqual([1, false]); expect(how(dailyInit(3, 1, true))).toEqual([1, false]);
  });
  it('同じコードなら、現物でも信用でも同じ値動き', () => {
    const run = (margin: boolean) => { const x = new Session(freeInit('H-4', 3, 3, undefined, { margin })); while (!x.sim.closed) x.tick(); return x.sim.stocks.map(k => [k.spec.company.code, k.last]); }; expect(run(true)).toEqual(run(false));
  });
  it('日誌の一日は、その日と同じ取引のしかたで作り直す。前の版の記録も開ける', () => {
    for (const margin of [true, false]) { const x = play(freeInit(`H-5${margin}`, 2, 1, undefined, { margin })); finishSession(x); setting('margin', !margin); expect(how(recordInit(save.value.records[0]!)!)).toEqual(how(x.init)); }
    const { lev: _l, cash: _c, ...old } = save.value.records[0]!; expect(how(recordInit(old)!)).toEqual([2, false]);
  });
  it('連続トレードは、始めたときの取引のしかたで、最後の日まで続く', () => {
    startRun({ days: 3, d: 2, n: 1, cap: START_ACCOUNT, seats: [], margin: false }); setting('margin', true); for (let k = 0; k < 3; k++) { const i = runInit()!; expect(how(i)).toEqual([1, true]); finishSession(play(i)); update(s => { s.last = null; }); } expect(save.value.run).toBeNull();
    startRun({ days: 3, d: 2, n: 1, cap: START_ACCOUNT, seats: [] }); expect(how(runInit()!)).toEqual([2, false]); const s = JSON.parse(JSON.stringify(save.value)) as SaveData; delete s.run!.margin; expect(migrate(s)!.run).not.toBeNull(); expect(migrate({ ...s, run: { ...s.run!, margin: 'x' } })!.run).toBeNull();
  });
});

describe('今日の相場の銘柄の数', () => {
  it('1銘柄のときの題材は、前の版と同じ。3銘柄と5銘柄は、それに足した別々の型', () => {
    for (const d of [1, 2, 3, 4] as const) { const one = new Rng('DAY-2026-12-28' + d).pick(PATTERN_POOL[d]); expect(dailyInit(d).cfg.patterns).toEqual([one]); for (const n of [3, 5]) { const p = dailyInit(d, n).cfg.patterns; expect(p).toHaveLength(n); expect(new Set(p).size).toBe(n); expect(p[0]).toBe(one); expect(new DaySim(dailyInit(d, n).cfg).stocks).toHaveLength(n); } }
  });
  it('終えたあとの復習は、選び直しても、本番とまったく同じ一日', () => {
    const i = dailyInit(3, 5, true), x = play(i, 'churn'), o = finishSession(x); expect(o.acct!.to - o.acct!.from).toBe(x.result().pnl); expect(dailyOpen()).toBe(false); setting('dayMargin', false); const r = dailyInit(1, 1, false);
    expect(r.assisted).toBe(true); expect(r.cfg.patterns).toEqual(i.cfg.patterns); expect(r.cfg.difficulty).toBe(3); expect(how(r)).toEqual([2, false]); const y = new Session(r); while (!y.sim.closed) y.tick(); expect(y.sim.stocks.map(k => k.last)).toEqual(x.sim.stocks.map(k => k.last));
    const a = save.value.account; finishSession(play(dailyInit(1, 3, true), 'yolo')); expect(save.value.account).toBe(a);
  });
  it('本番の取引のしかたの記録が壊れていても、復習は開ける', () => { finishSession(play(dailyInit(2, 1, true), 'watcher')); const s = migrate({ ...JSON.parse(JSON.stringify(save.value)), daily: { ...save.value.daily, how: { lev: 'x' } } })!; expect(s.daily.how).toBeUndefined(); replaceSave(s); expect(dailyInit(2).cfg.code).toBe('DAY-2026-12-28'); });
  it('現物の日は、資金をこえて買えない。信用の日は、2倍まで買える', () => {
    const max = (margin: boolean) => { const x = new Session(dailyInit(2, 1, margin)); for (let k = 0; k < 12; k++) x.tick(); return (x.broker.maxQty(0, 1) * x.sim.stocks[0]!.ask) / x.init.cfg.capital; }; expect(max(false)).toBeLessThanOrEqual(1); expect(max(true)).toBeGreaterThan(1.6); expect(max(true)).toBeLessThanOrEqual(2);
  });
});

describe('ダニエレがあらわれるまで', () => {
  const wins = (o: SaveData['battle']['win'], lose = {}) => update(s => { s.battle = { ...s.battle, win: o, lose }; });
  it('鬼に勝つ前は、1億円も7日も選べず、ダニエレは隠れている', () => { wins({ mirai: 3, daisuke: 3, kuro: 3, frank: 3 }); expect(battleState(save.value, 'daniele')).toBe('hidden'); expect(capsOf(save.value)).not.toContain(1e8); expect(daysOf(save.value)).not.toContain(7); });
  it('鬼に勝った知らせに、1億円の話を先に出さない（あらわれてから出す）', () => {
    wins({ mirai: 3, daisuke: 3, kuro: 3, frank: 3 }); update(s => { s.stages = grads(); s.battle = { ...s.battle, paid: { story: 1 } }; s.account = 9_000_000; }); expect(startBattle('oni')).toBe(true); const Y = (yen: number) => ({ pnl: yen, judge: 0, total: yen, pct: 0 }); update(s => { s.battle = { ...s.battle, cur: { ...s.battle.cur!, me: Array(4).fill(Y(9e6)), foe: Array(4).fill(Y(-9e6)) } }; }); toasts.value = [];
    finishSession(play(battleInit()!, 'watcher')); expect(save.value.battle.win.oni).toBe(1); expect(JSON.stringify(toasts.value)).not.toContain('1億円'); expect(capsOf(save.value)).toContain(1e8); expect(stocksOf(save.value)).toEqual([1, 3, 5]);
  });
  it('ダニエレと勝負した記録があれば、鬼に勝った記録がなくても、名前が出て、勝っていれば呼べる', () => {
    wins({ daniele: 1 }); expect(battleState(save.value, 'daniele')).toBe('open'); expect(canCall(save.value, 'daniele')).toBe(true); expect(daysOf(save.value)).toContain(7); wins({}, { daniele: 1 }); expect(battleState(save.value, 'daniele')).toBe('open'); expect(canCall(save.value, 'daniele')).toBe(false);
  });
});

describe('全話修了の賞金', () => {
  const last = (stage: string, bot: BotId = 'watcher') => finishSession(play(stageInit(STAGES.find(x => x.id === stage)!), bot));
  it('最後の1話で★を取った日に、100万円が口座に入る。2度目はない', () => {
    update(s => { s.stages = grads('0-1'); }); const a = save.value.account; last('0-1'); expect(save.value.stages['0-1']!.stars.some(Boolean)).toBe(true); expect(save.value.account).toBe(a + STORY_PRIZE); expect(got()).toBe(1); last('0-1'); visit(); expect(save.value.account).toBe(a + STORY_PRIZE); expect(got()).toBe(1);
  });
  it('★のない話が1つでも残っていれば、入らない', () => { update(s => { s.stages = grads('0-1', '6-5'); }); const a = save.value.account; last('0-1'); visit(); expect(save.value.account).toBe(a); expect(got()).toBe(0); });
  it('もう全話を終えている人には、次に開いたときに1度だけ入る。守りの成績は変わらない', () => {
    update(s => { s.stages = grads(); s.account = 2_800_000; s.guard = { hi: 3_000_000, dd: 0.0667, worst: 0.0667 }; }); visit(); expect(save.value.account).toBe(3_800_000); expect([save.value.guard.dd, save.value.guard.worst]).toEqual([0, 0.0667]); visit(); expect(save.value.account).toBe(3_800_000); expect(got()).toBe(1); expect(save.value.marks[3_500_000]).toBeTruthy();
  });
  it('控えから戻しても、賞金の決まりを知らない版がはさまっても、2度は入らない', () => {
    update(s => { s.stages = grads(); }); visit(); const a = save.value.account; const b = importCode(exportCode(save.value))!; replaceSave(b); visit(); expect(save.value.account).toBe(a);
    const old = JSON.parse(JSON.stringify(save.value)); replaceSave(migrate(old)!); visit(); expect(save.value.account).toBe(a);
  });
  it('1.8.0 の記録でも、節目とバトルの賞金を渡したあとに、1度だけ入る', () => {
    const s = JSON.parse(JSON.stringify(save.value)); delete s.marks; delete s.guard; s.stages = grads(); s.battle = { cur: null, win: { mirai: 1, daisuke: 1, kuro: 1, frank: 1 }, lose: {}, seen: true, open: [] }; replaceSave(migrate(s)!); expect(save.value.owe).toBe(true); toasts.value = []; visit(); expect(save.value.account).toBe(START_ACCOUNT + 500_000 + STORY_PRIZE); expect(save.value.battle.paid).toMatchObject({ frank: 1, story: 1 }); visit(); expect(save.value.account).toBe(START_ACCOUNT + 500_000 + STORY_PRIZE);
  });
  it('中断した今日の相場の損益とは、混ざらない', () => { update(s => { s.stages = grads('0-1'); }); const x = new Session(dailyInit(2)); beginSession(x.init); for (let k = 0; k < 60; k++) x.tick(); update(s => { s.active = x.save(); }); const a = save.value.account; last('0-1'); expect(save.value.account).toBe(a + STORY_PRIZE); });
  it('賞金で口座の節目に届いたら、その場で受け取れる', () => { update(s => { s.stages = grads(); moveAccount(s, 0); }); toasts.value = []; visit(); expect(toasts.value.filter(t => t.t === 'mark').length).toBe(2); });
});
