import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { RUN_END } from '../src/content/runs';
import { playBot, type BotId } from '../src/engine/bots';
import type { RivalFill, SeatId } from '../src/engine/rivals';
import { Session, type SessionInit } from '../src/engine/session';
import { freshSave, migrate, START_ACCOUNT, type SaveData } from '../src/game/save';
import { battleInit, beginSession, callMate, canCall, capsOf, dailyInit, daysOf, finishSession, freeInit, matesOf, onboard, placeOf, quitRun, quitSession, recordInit, replaceSave, runInit, save, startBattle, startRun, stocksOf, toasts, update } from '../src/game/store';

const ALL: SeatId[] = ['mirai', 'daisuke', 'kuro', 'frank', 'oni', 'daniele'];
const win = (n: number) => update(s => { s.battle = { ...s.battle, win: Object.fromEntries(ALL.slice(0, n).map(k => [k, 3])) }; });
const text = () => toasts.value.map(t => (t.t === 'info' ? t.text : '')).join('');
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const play = (i: SessionInit, bot: BotId = 'textbook') => { const x = new Session(i); beginSession(x.init); playBot(bot, x); return x; };
beforeEach(() => { replaceSave(freshSave()); toasts.value = []; onboard('pro'); toasts.value = []; });

describe('フリートレードの条件', () => {
  it('バトルで勝ち進むほど、銘柄・元手・日数が開く。7日はダニエレに勝ってから', () => {
    update(s => { s.features = s.features.filter(f => f !== 'multi'); }); const at = (n: number) => { win(n); return [stocksOf(save.value), capsOf(save.value).map(c => c / 10_000), daysOf(save.value)]; };
    expect(at(0)).toEqual([[1], [300], [1]]); expect(at(2)[2]).toEqual([1, 3]); expect(at(3)).toEqual([[1], [300, 1000], [1, 3, 5]]); expect(at(5).slice(1)).toEqual([[300, 1000, 10_000], [1, 3, 5]]); expect(at(6)[2]).toEqual([1, 3, 5, 7]);
  });
  it('開いたときに、何が選べるようになったかを一度だけ知らせる', () => {
    win(5); update(s => { s.account = 9_000_000; }); startBattle('daniele'); const Y = (yen: number) => ({ pnl: yen, judge: 0, total: yen, pct: 0 }); const last = () => { update(s => { s.battle = { ...s.battle, cur: { ...s.battle.cur!, me: Array(6).fill(Y(9_000_000)), foe: Array(6).fill(Y(-90_000_000)) } }; }); toasts.value = []; finishSession(play(battleInit()!, 'watcher')); };
    expect(daysOf(save.value)).not.toContain(7); last(); expect(daysOf(save.value)).toContain(7); expect(text()).toContain('7日連続'); expect(text()).toContain('呼べるように'); startBattle('daniele'); last(); expect(text()).not.toContain('7日連続'); expect(text()).not.toContain('呼べるように');
  });
  it('元手はえらんだ額。口座の額は関係ない。今日の相場だけは、口座のお金', () => {
    update(s => { s.account = 5_670_000; }); expect(freeInit('CAP-1', 3, 1).cfg.capital).toBe(START_ACCOUNT); expect(freeInit('CAP-1', 3, 5, undefined, { cap: 1e8 }).cfg.capital).toBe(1e8); expect(dailyInit(2).cfg.capital).toBe(5_670_000);
  });
});

describe('一緒に取引する仲間', () => {
  it('呼べるのは、一度でも勝った相手だけ。ダニエレは、勝つまで呼べない', () => {
    win(5); expect(ALL.map(k => canCall(save.value, k))).toEqual([true, true, true, true, true, false]); callMate('daniele'); expect(matesOf(save.value)).toEqual([]); win(6); expect(callMate('daniele')).toBe(true); expect(matesOf(save.value)).toEqual(['daniele']);
  });
  it('3人まで。フランク先生と「鬼」は、どちらか1人。もう一度押すと帰る', () => {
    win(6); for (const k of ['mirai', 'daisuke', 'frank'] as const) callMate(k); expect(callMate('kuro')).toBe(false); expect(matesOf(save.value)).toHaveLength(3); callMate('oni'); expect(matesOf(save.value)).toContain('oni'); expect(matesOf(save.value)).not.toContain('frank'); expect(matesOf(save.value)).toHaveLength(3); callMate('mirai'); expect(matesOf(save.value)).toEqual(expect.not.arrayContaining(['mirai'])); expect(matesOf(save.value)).toHaveLength(2);
  });
  it('こわれた記録や、勝っていない相手が混ざっていても、呼べる相手だけになる', () => {
    win(2); update(s => { s.mates = ['daniele', 'mirai', 'mirai', 'だれか' as SeatId, 'frank', 'oni']; }); expect(matesOf(save.value)).toEqual(['mirai']);
    for (const bad of [null, 'x', 7, { a: 1 }]) { const s = migrate({ ...JSON.parse(JSON.stringify(freshSave())), mates: bad } as never)!; expect(Array.isArray(s.mates)).toBe(true); expect(matesOf(s)).toEqual([]); }
  });
  it('呼んだ人だけが、同じ元手で席につく。だれも呼ばなければ、いつもの3人', () => {
    const x = new Session(freeInit('SEAT-1', 3, 3, undefined, { cap: 1e7, seats: ['oni', 'daniele'] })); expect(x.rivals.map(r => [r.id, !!r.rule.oni, r.broker.capital])).toEqual([['frank', true, 1e7], ['daniele', false, 1e7]]); const y = new Session(freeInit('SEAT-1', 3, 3)); expect(y.rivals.map(r => r.id)).toEqual(['mirai', 'daisuke', 'kuro']);
  });
  it('仲間がいても、値動きは同じ', () => {
    const a = new Session(freeInit('SAME-1', 4, 3)), b = new Session(freeInit('SAME-1', 4, 3, undefined, { seats: ['frank', 'daniele', 'kuro'] })); while (!a.sim.closed) { a.tick(); b.tick(); } expect(b.sim.stocks.map(s => s.bars)).toEqual(a.sim.stocks.map(s => s.bars));
  });
  it('売り買いの知らせは、仲間の取引とぴったり合う。君の口座には影響しない', () => {
    let n = 0; for (const seats of [['mirai', 'daisuke', 'kuro'], ['oni', 'daniele'], ['frank']] as SeatId[][]) {
      const x = new Session(freeInit('LIVE-' + seats.length, 4, 5, undefined, { cap: 1e8, seats })), got: { i: number; f: RivalFill }[] = []; while (!x.sim.closed) { x.tick(); for (const e of x.drain()) if (e.type === 'mate') got.push({ i: e.i, f: e.f }); }
      x.rivals.forEach((r, i) => { const mine = got.filter(g => g.i === i).map(g => g.f), T = r.broker.trades, open = mine.filter(f => f.act === 'buy' || f.act === 'short'), shut = mine.filter(f => f.act === 'sell' || f.act === 'cover'); n += mine.length; expect(open).toHaveLength(T.flatMap(t => t.entries).length); expect(shut).toHaveLength(T.flatMap(t => t.exits).length); expect(sum(shut.map(f => f.pnl ?? 0))).toBeCloseTo(r.broker.realized, 0); expect(T.every(t => open.some(f => f.stock === t.stock && f.act === (t.side > 0 ? 'buy' : 'short')))).toBe(true); }); expect(x.broker.trades).toHaveLength(0); expect(x.broker.equity).toBe(1e8);
    } expect(n).toBeGreaterThan(20);
  });
  it('だれも呼んでいない日と、バトルと授業では、売り買いの知らせは出ない', () => { win(1); startBattle('daisuke'); for (const i of [freeInit('NONE-1', 4, 3), battleInit()!, dailyInit(2)]) { const x = new Session(i); let n = 0; while (!x.sim.closed) { x.tick(); n += x.drain().filter(e => e.type === 'mate').length; } expect(n).toBe(0); } });
  it('中断して開き直しても、仲間の売り買いは同じ', () => {
    const i = freeInit('BACK-1', 4, 3, undefined, { cap: 1e7, seats: ['oni', 'mirai'] }), a = new Session(i), b = new Session(i); while (a.sim.minute < 150) a.tick(); while (b.sim.minute < 150) b.tick(); const c = Session.resume(JSON.parse(JSON.stringify(b.save()))); while (!a.sim.closed) a.tick(); while (!c.sim.closed) c.tick(); expect(c.rivals.map(r => [r.broker.realized, r.broker.trades.length])).toEqual(a.rivals.map(r => [r.broker.realized, r.broker.trades.length]));
  });
  it('結果の表には「鬼」の印がつく', () => { const x = new Session(freeInit('ONI-1', 3, 1, undefined, { seats: ['oni', 'mirai'] })); playBot('watcher', x); expect(x.rivalScores().map(r => [r.id, !!r.oni])).toEqual(expect.arrayContaining([['frank', true], ['mirai', false]])); });
});

describe('連続トレード', () => {
  const begin = (days = 3, seats: SeatId[] = ['mirai', 'frank'], n = 3, cap = 1e7) => { win(6); startRun({ days, d: 3, n, cap, seats }); };
  it('決めた日数だけ続き、もうけも損も次の日の持ち金になる。口座は動かず、最後の日に順位がつく', () => {
    begin(); const codes = new Set<string>(), pats: string[] = []; let me = 0; const foe = [0, 0];
    for (let d = 0; d < 3; d++) {
      const i = runInit()!; expect(i.run).toMatchObject({ day: d, days: 3, base: 1e7 }); expect(i.cfg.capital).toBe(1e7 + me); expect(i.mode).toBe('free'); expect(i.assisted).toBeFalsy(); codes.add(i.cfg.code); pats.push(...i.cfg.patterns); const x = play(i, d === 1 ? 'churn' : 'textbook'); expect(x.rivals.map(r => r.broker.capital)).toEqual(foe.map(f => 1e7 + f));
      const o = finishSession(x); me += Math.round(x.result().pnl); x.rivals.forEach((r, k) => { foe[k]! += Math.round(r.broker.realized); }); expect(sum(o.run!.me)).toBe(me); expect(o.run!.foe.map(sum)).toEqual(foe); expect(o.run!.end).toBe(d === 2); expect(o.acct).toBeUndefined(); if (d === 2) expect(o.run!.place).toBe(placeOf(me, foe));
    } expect(codes.size).toBe(3); expect(new Set(pats).size).toBeGreaterThan(3); expect(save.value.run).toBeNull(); expect(runInit()).toBeNull(); expect(save.value.account).toBe(START_ACCOUNT); expect(save.value.records).toHaveLength(3);
  });
  it('7日・5銘柄・1億円でも最後まで進む。ダニエレとフランク先生が並んで競う', () => { begin(7, ['frank', 'daniele'], 5, 1e8); let o; for (let d = 0; d < 7; d++) { const x = play(runInit()!, 'watcher'); expect(x.rivals.map(r => r.id)).toEqual(['frank', 'daniele']); o = finishSession(x); } expect(o!.run).toMatchObject({ end: true, days: 7 }); expect(o!.run!.foe.every(f => f.length === 7 && f.some(v => v !== 0))).toBe(true); expect(save.value.account).toBe(START_ACCOUNT); }, 30_000);
  it('同じ結果を二度数えない。同じ額なら、君が上', () => { begin(); const x = play(runInit()!); finishSession(x); finishSession(x); expect(save.value.run!.me).toHaveLength(1); expect(placeOf(5, [5, 3])).toBe(1); expect(placeOf(5, [6, 5, 7])).toBe(3); expect(placeOf(0, [])).toBe(1); });
  it('仲間がいるときの1位には、ごほうびがつく。ひとりのときと、2位から下には、つかない', () => {
    const last = (seats: SeatId[], mine: number, theirs: number) => { begin(3, seats, 1); update(s => { s.run = { ...s.run!, me: [mine, mine], foe: seats.map(() => [theirs, theirs]) }; }); return finishSession(play(runInit()!, 'watcher')); };
    const a = last(['mirai'], 3_000_000, 0); expect(a.run!.place).toBe(1); expect(a.reward.parts.some(p => p.name.includes('1位'))).toBe(true); const b = last(['mirai'], -3_000_000, 0); expect(b.run!.place).toBe(2); expect(b.reward.parts.some(p => p.name.includes('1位'))).toBe(false); expect(last([], 3_000_000, 0).reward.parts.some(p => p.name.includes('1位'))).toBe(false);
  });
  it('中断した日は続きから。その日をやめるか、別の相場を始めると、連続トレードは終わる', () => {
    begin(); finishSession(play(runInit()!)); const hold = () => { const x = new Session(runInit()!); beginSession(x.init); while (x.sim.minute < 30) x.tick(); update(s => { s.active = x.save(); }); };
    hold(); expect(save.value.run!.me).toHaveLength(1); quitSession(); expect(save.value.run).toBeNull(); expect(save.value.active).toBeNull(); expect(save.value.account).toBe(START_ACCOUNT);
    begin(); hold(); play(freeInit('OTHER-1', 2, 1)); expect(save.value.run).toBeNull(); begin(); hold(); startBattle('mirai'); expect(save.value.run).toBeNull(); begin(); hold(); quitRun(); expect([save.value.run, save.value.active]).toEqual([null, null]);
    begin(); hold(); const was = save.value.run!.id; begin(5); expect(save.value.run!.id).not.toBe(was); expect(save.value.run!.days).toBe(5); expect(save.value.active).toBeNull();
  });
  it('日と日の間なら、別の相場を遊んでも、続きが残る', () => { begin(); finishSession(play(runInit()!)); finishSession(play(freeInit('BETWEEN', 2, 1))); expect(save.value.run!.me).toHaveLength(1); expect(runInit()!.run!.day).toBe(1); });
  it('前の版の記録には、仲間も連続トレードも無い。こわれた途中経過は捨てる', () => {
    const o = JSON.parse(JSON.stringify(freshSave())) as Record<string, unknown>; delete o.mates; delete o.run; delete (o.settings as Record<string, unknown>).live; const s = migrate(o as never) as SaveData; expect([s.mates, s.run, s.settings.live]).toEqual([[], null, true]);
    begin(); const R = save.value.run!; for (const bad of ['x', 1, [], { ...R, me: null }, { ...R, foe: [[1]] }, { ...R, foe: [] }, { ...R, me: [1, 2, 3], foe: [[1, 2, 3], [1, 2, 3]] }, { ...R, days: 'a' }, { ...R, me: ['a'], foe: [['b'], [1]] }, { ...R, n: 99 }, { ...R, d: 9 }, { ...R, cap: null }, { ...R, seats: ['だれか', 'mirai'] }]) expect(migrate({ ...JSON.parse(JSON.stringify(freshSave())), run: bad } as never)!.run, JSON.stringify(bad)).toBeNull();
    expect(migrate(JSON.parse(JSON.stringify(save.value)) as never)!.run).toEqual(R);
  });
  it('前の日と同じ会社は、続けて出ない。日誌からも、同じ一日を作り直せる', () => {
    win(6); let n = 0; for (let k = 0; k < 6; k++) { startRun({ days: 7, d: 3, n: 5, cap: 100_000_000, seats: [] }); let last: string[] = []; for (let d = 0; d < 7; d++) { const x = new Session(runInit()!), now = x.sim.stocks.map(z => z.spec.company.code); expect(now.filter(c => last.includes(c))).toEqual([]); if (!/-\d$/.test(x.init.cfg.code)) n++; last = now; beginSession(x.init); x.tick(); while (!x.sim.closed) x.tick(); finishSession(x); const y = new Session(recordInit(save.value.records[0]!)!); expect(y.sim.stocks.map(z => [z.spec.company.code, z.spec.prevClose])).toEqual(x.sim.stocks.map(z => [z.spec.company.code, z.spec.prevClose])); } }
    expect(n).toBeGreaterThan(0);
  });
  it('だれが最後に勝っても、ひとことがある', () => { for (const k of ALL) for (const l of [RUN_END[k].top, RUN_END[k].beaten]) { expect([...l.text].length).toBeLessThanOrEqual(45); expect(l.who).toBe(k === 'oni' ? 'frank' : k); } expect(existsSync('src/content/runs.ts')).toBe(true); });
});
