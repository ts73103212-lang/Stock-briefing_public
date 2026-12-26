import { beforeEach, describe, expect, it } from 'vitest';
import { BATTLES, battleOf, type BattleKey } from '../src/content/battles';
import { ITEMS } from '../src/content/items';
import { playBot, type BotId } from '../src/engine/bots';
import { battlePoints, matchOf, sumPoints, type DayPoints } from '../src/engine/battle';
import { dayEnv, internalEnv } from '../src/engine/env';
import { Session } from '../src/engine/session';
import { freshSave, migrate, START_ACCOUNT } from '../src/game/save';
import { battleInit, battleOpen, battleState, beginSession, finishSession, freeInit, onboard, quitBattle, replaceSave, save, startBattle, toasts, update } from '../src/game/store';

beforeEach(() => { replaceSave(freshSave()); toasts.value = []; onboard('pro'); });
const day = (bot: BotId = 'textbook') => { const x = new Session(battleInit()!); beginSession(x.init); playBot(bot, x); return x; };
const P = (total: number): DayPoints => ({ pnl: total, judge: 0, total, pct: 0 });
/** あと1日で決まる所まで進めておく */
const near = (key: BattleKey, me: number, foe: number) => { startBattle(key); update(s => { const n = battleOf(key).days - 1; s.battle = { ...s.battle, cur: { ...s.battle.cur!, me: Array(n).fill(P(me)), foe: Array(n).fill(P(foe)) } }; }); };

describe('バトルの点', () => {
  it('損益点は±0%が50点、1%で20点、0〜200点。見送った日の判断点は50点まで', () => {
    const f = (pnlPct: number, judgement: number, watch = false) => battlePoints({ pnlPct, judgement, watch } as never);
    expect(f(0, 80)).toMatchObject({ pnl: 50, judge: 80, total: 130 }); expect(f(2, 60).total).toBe(150); expect(f(-9, 40).pnl).toBe(0); expect(f(30, 40).pnl).toBe(200); expect(f(0, 85, true)).toMatchObject({ judge: 50, total: 100 });
  });
  it('合計が高いほうの勝ち。同点は挑んだほうの勝ち', () => { expect(matchOf([P(100), P(90)], [P(95), P(95)])).toBe('win'); expect(matchOf([P(100)], [P(101)])).toBe('lose'); expect(sumPoints([P(3), P(4)])).toBe(7); });
});

describe('バトルの進み方', () => {
  it('日数は、ミライとダイスケが3日、クロとフランク先生が4日、ダニエレが5日', () => { expect(Object.fromEntries(BATTLES.map(b => [b.key, b.days]))).toEqual({ mirai: 3, daisuke: 3, kuro: 4, frank: 4, oni: 4, daniele: 5 }); expect(battleOf('daisuke').leverage).toBe(2); });
  it('前の相手に勝つと次が開く。鬼は最初から影だけ、ダニエレはフランク先生に勝つまで存在も知らせない', () => {
    const st = () => BATTLES.map(b => battleState(save.value, b.key)); expect(battleOpen(save.value)).toBe(true); expect(st()).toEqual(['open', 'lock', 'lock', 'lock', 'hint', 'hidden']);
    const win = (k: BattleKey) => update(s => { s.battle = { ...s.battle, win: { ...s.battle.win, [k]: 1 } }; }); win('mirai'); expect(st()[1]).toBe('open'); win('daisuke'); win('kuro'); expect(st().slice(2)).toEqual(['open', 'open', 'hint', 'hidden']); win('frank'); expect(st().slice(4)).toEqual(['open', 'hint']); win('oni'); expect(st()[5]).toBe('open');
  });
  it('クロさんから3銘柄、ダニエレは5銘柄。1日の中で同じ型は重ならず、相手も同じ銘柄を見る', () => {
    expect(Object.fromEntries(BATTLES.map(b => [b.key, b.stocks]))).toEqual({ mirai: 1, daisuke: 1, kuro: 3, frank: 3, oni: 3, daniele: 5 });
    for (const B of BATTLES) { startBattle(B.key); const i = battleInit()!; expect(new Set(i.cfg.patterns).size).toBe(B.stocks); const x = new Session(i); expect(x.sim.stocks).toHaveLength(B.stocks); expect(new Set(x.sim.stocks.map(s => s.spec.company.code)).size).toBe(B.stocks); expect(x.rivals[0]!.broker.sim).toBe(x.sim); expect(!!i.cash).toBe(B.key === 'mirai'); }
  });
  it('3日間を最後まで戦うと勝敗が一度だけ付き、口座のお金は動かない', () => {
    startBattle('mirai'); const codes = new Set<string>(); let last: Session | null = null;
    for (let d = 0; d < 3; d++) { const x = day(); expect(x.init.battle).toMatchObject({ foe: 'mirai', day: d, days: 3 }); expect(x.rivals.map(r => r.id)).toEqual(['mirai']); expect(x.init.cfg.capital).toBe(START_ACCOUNT); codes.add(x.init.cfg.code); const o = finishSession(x); expect(o.battle!.day).toBe(d); expect(!!o.battle!.end).toBe(d === 2); expect(o.battle!.me).toHaveLength(d + 1); last = x; }
    expect(codes.size).toBe(3); const b = save.value.battle; expect(b.cur).toBeNull(); expect((b.win.mirai ?? 0) + (b.lose.mirai ?? 0)).toBe(1); expect(save.value.account).toBe(START_ACCOUNT);
    const k = JSON.stringify([save.value.battle, save.value.bones, save.value.xp, save.value.records.length]); finishSession(last!); expect(JSON.stringify([save.value.battle, save.value.bones, save.value.xp, save.value.records.length])).toBe(k);
  });
  it('はじめて勝つと大きなごほうびと特別な品。2回目は5分の1', () => {
    near('frank', 300, 0); const o = finishSession(day()); expect(o.battle).toMatchObject({ end: 'win', first: true }); expect(o.reward.parts.some(p => p.bones === battleOf('frank').bones)).toBe(true); expect(save.value.owned).toContain(battleOf('frank').item);
    near('frank', 300, 0); const p = finishSession(day()); expect(p.battle).toMatchObject({ end: 'win', first: false }); expect(p.reward.parts.some(q => q.bones === battleOf('frank').bones / 5)).toBe(true); expect(save.value.owned.filter(i => i === battleOf('frank').item)).toHaveLength(1);
  });
  it('負けは負けとして残り、何度でも挑み直せる', () => { near('kuro', 0, 500); expect(finishSession(day()).battle!.end).toBe('lose'); expect(save.value.battle.lose.kuro).toBe(1); expect(battleState(save.value, 'kuro')).not.toBe('hidden'); startBattle('kuro'); expect(save.value.battle.cur!.me).toEqual([]); });
  it('中断した日は続きから戦える。別の相場を始めたり棄権したりすると負けになる', () => {
    startBattle('mirai'); const x = new Session(battleInit()!); beginSession(x.init); for (let i = 0; i < 300; i++) x.tick(); update(s => { s.active = JSON.parse(JSON.stringify(x.save())); }); const y = Session.resume(save.value.active!); expect(y.init.battle).toEqual(x.init.battle); expect(y.sim.stocks[0]!.last).toBe(x.sim.stocks[0]!.last);
    beginSession(freeInit('FX-1', 2, 1)); expect(save.value.battle.cur).toBeNull(); expect(save.value.battle.lose.mirai).toBe(1); expect(finishSession((playBot('watcher', y), y)).battle).toBeUndefined(); expect(save.value.battle.lose.mirai).toBe(1);
    startBattle('mirai'); quitBattle(); expect(save.value.battle.lose.mirai).toBe(2); expect(battleInit()).toBeNull();
  });
  it('ごほうびの品は着せ替えにあり、店では買えない', () => { for (const b of BATTLES) if (b.item) { const i = ITEMS.find(x => x.id === b.item)!; expect(i, b.item).toBeTruthy(); expect(i.price).toBeFalsy(); } });
  it('相手の強さは、フランク先生 → 鬼 → ダニエレの順に上がる', () => {
    const rate = (k: BattleKey, n = 5) => { let me = 0, foe = 0; const B = battleOf(k); for (let i = 0; i < n * B.days; i++) { startBattle(k); update(s => { s.battle = { ...s.battle, cur: { ...s.battle.cur!, id: `ST${i}` } }; }); const x = new Session(battleInit()!); playBot('textbook', x); me += battlePoints(x.result()).total; foe += battlePoints(x.rivalScores()[0]!.score).total; } return (foe - me) / (n * B.days); };
    const m = rate('mirai', 7), d = rate('daniele', 7); expect(d).toBeGreaterThan(m + 25);
  }, 40000);
});

describe('日ごとの地合い', () => {
  it('実際の市況は次の営業日まで。古くなったら、日付ごとに違う地合いを作る', () => {
    const live = { ...internalEnv('x'), asOf: '2026-12-18T15:30:00+09:00', source: 'live' } as ReturnType<typeof internalEnv>; expect(dayEnv(live, '2026-12-18')).toBe(live); expect(dayEnv(live, '2026-12-20')).toBe(live); expect(dayEnv(live, '2026-12-21')).toBe(live); expect(dayEnv(live, '2026-12-22')).not.toBe(live);
    const s = new Set(Array.from({ length: 20 }, (_, i) => JSON.stringify(dayEnv(null, `2026-11-${String(i + 1).padStart(2, '0')}`)))); expect(s.size).toBeGreaterThan(15); expect(dayEnv(null, '2026-11-02')).toEqual(dayEnv(null, '2026-11-02'));
  });
});

describe('前の版の記録', () => {
  it('BGMを切っていた記録も小さめの音で始まり、なくなった0.25倍速は0.5倍速になる', () => {
    const s = migrate({ v: 1, xp: 500, settings: { sound: true, music: false, speed: 0.25 } })!; expect(s.settings.bgm).toBe(35); expect(s.settings.speed).toBe(0.5); expect('music' in s.settings).toBe(false); expect(s.battle).toEqual({ cur: null, win: {}, lose: {}, seen: false }); expect(migrate({ v: 1, xp: 0, settings: { bgm: 0 } })!.settings.bgm).toBe(0);
    expect(migrate({ v: 1, xp: 0, battle: { cur: { key: 'nobody', id: 'a', me: [], foe: [] }, win: { mirai: 1 }, lose: {}, seen: true } })!.battle).toEqual({ cur: null, win: { mirai: 1 }, lose: {}, seen: true });
  });
});
