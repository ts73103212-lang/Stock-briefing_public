import { beforeEach, describe, expect, it } from 'vitest';
import { BATTLES, battleOf, type BattleKey } from '../src/content/battles';
import { ACHIEVEMENTS } from '../src/content/achievements';
import { ITEMS } from '../src/content/items';
import { JEERS, RIVAL_LINES } from '../src/content/lines';
import { KING, titleNow } from '../src/content/titles';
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
  it('前の相手に勝つと次が開く。鬼は最初から影だけ、ダニエレは鬼に勝つまで存在も知らせない', () => {
    const st = () => BATTLES.map(b => battleState(save.value, b.key)); expect(battleOpen(save.value)).toBe(true); expect(st()).toEqual(['open', 'lock', 'lock', 'lock', 'hint', 'hidden']);
    const win = (k: BattleKey) => update(s => { s.battle = { ...s.battle, win: { ...s.battle.win, [k]: 1 } }; }); win('mirai'); expect(st()[1]).toBe('open'); win('daisuke'); win('kuro'); expect(st().slice(2)).toEqual(['open', 'open', 'hint', 'hidden']); win('frank'); expect(st().slice(4)).toEqual(['open', 'hidden']); win('oni'); expect(st()[5]).toBe('open');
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
    near('frank', 3_000_000, 0); const o = finishSession(day()); expect(o.battle).toMatchObject({ end: 'win', first: true }); expect(o.reward.parts.some(p => p.bones === battleOf('frank').bones)).toBe(true); expect(save.value.owned).toContain(battleOf('frank').item);
    near('frank', 3_000_000, 0); const p = finishSession(day()); expect(p.battle).toMatchObject({ end: 'win', first: false }); expect(p.reward.parts.some(q => q.bones === battleOf('frank').bones / 5)).toBe(true); expect(save.value.owned.filter(i => i === battleOf('frank').item)).toHaveLength(1);
  });
  it('負けは負けとして残り、何度でも挑み直せる', () => { near('kuro', 0, 500); expect(finishSession(day()).battle!.end).toBe('lose'); expect(save.value.battle.lose.kuro).toBe(1); expect(battleState(save.value, 'kuro')).not.toBe('hidden'); startBattle('kuro'); expect(save.value.battle.cur!.me).toEqual([]); });
  it('中断した日は続きから戦える。別の相場を始めたり棄権したりすると負けになる', () => {
    startBattle('mirai'); const x = new Session(battleInit()!); beginSession(x.init); for (let i = 0; i < 300; i++) x.tick(); update(s => { s.active = JSON.parse(JSON.stringify(x.save())); }); const y = Session.resume(save.value.active!); expect(y.init.battle).toEqual(x.init.battle); expect(y.sim.stocks[0]!.last).toBe(x.sim.stocks[0]!.last);
    beginSession(freeInit('FX-1', 2, 1)); expect(save.value.battle.cur).toBeNull(); expect(save.value.battle.lose.mirai).toBe(1); expect(finishSession((playBot('watcher', y), y)).battle).toBeUndefined(); expect(save.value.battle.lose.mirai).toBe(1);
    startBattle('mirai'); quitBattle(); expect(save.value.battle.lose.mirai).toBe(2); expect(battleInit()).toBeNull();
  });
  it('ごほうびの品は着せ替えにあり、店では買えない', () => { for (const b of BATTLES) if (b.item) { const i = ITEMS.find(x => x.id === b.item)!; expect(i, b.item).toBeTruthy(); expect(i.price).toBeFalsy(); } });
  it('フランク先生は平均して勝ちを積み上げ、ダニエレはその倍近くもうける', () => {
    const rate = (k: BattleKey, days: number) => { let sum = 0; for (let i = 0; i < days; i++) { startBattle(k); update(s => { s.battle = { ...s.battle, cur: { ...s.battle.cur!, id: `ST${i}` } }; }); const x = new Session(battleInit()!); playBot('watcher', x); sum += x.rivalScores()[0]!.pnlPct; } return sum / days; };
    const f = rate('frank', 28), d = rate('daniele', 28); expect(f).toBeGreaterThan(1); expect(d).toBeGreaterThan(f + 0.8);
  }, 60000);
  it('ダニエレには、ふつうに上手なだけではまず勝てない', () => {
    let win = 0; for (let n = 0; n < 16; n++) { let me = 0, foe = 0; for (let d = 0; d < 5; d++) { startBattle('daniele'); update(s => { s.battle = { ...s.battle, cur: { ...s.battle.cur!, id: `DN${n}`, me: Array(d).fill(P(Math.round(me / Math.max(1, d)))), foe: Array(d).fill(P(Math.round(foe / Math.max(1, d)))) } }; }); const x = new Session(battleInit()!); playBot('skilled', x); me += x.result().pnl; foe += x.rivalScores()[0]!.score.pnl; } if (me >= foe) win++; }
    expect(win).toBeLessThanOrEqual(2);
  }, 60000);
});

describe('損益だけの勝負（フランク先生から上）', () => {
  /** 寄り付いて、値が付いている所まで進める */
  const run = (k: BattleKey, m = 20, me: number[] = [], foe: number[] = []) => { startBattle(k); update(s => { s.battle = { ...s.battle, cur: { ...s.battle.cur!, id: 'MONEY1', me: me.map(P), foe: foe.map(P) } }; }); const x = new Session(battleInit()!); while (x.sim.minute < m || x.sim.stocks[0]!.quoting) x.tick(); return x; };
  it('持ち金は500万円。フランク先生・鬼・ダニエレだけで、クロさんまでは今までどおり300万円', () => {
    for (const B of BATTLES) { startBattle(B.key); const i = battleInit()!, top = ['frank', 'oni', 'daniele'].includes(B.key); expect(i.cfg.capital).toBe(top ? 5_000_000 : START_ACCOUNT); expect(!!i.battle!.money).toBe(top); expect(!!i.battle!.rule).toBe(top); }
  });
  it('点は、もうけた金額そのもの。判断の点は付かず、合計の円で決まる', () => {
    const p = battlePoints({ pnlPct: 2.468, pnl: 123_400, judgement: 90, watch: false } as never, true); expect(p).toEqual({ pnl: 123_400, judge: 0, total: 123_400, pct: 2.47 }); expect(matchOf([P(-5000), P(8000)], [P(1000), P(1999)])).toBe('win'); expect(matchOf([P(-5000)], [P(-4999)])).toBe('lose');
    near('frank', 900_000, 0); const x = day('watcher'), o = finishSession(x); expect(o.battle!.me[3]).toMatchObject({ judge: 0, total: 0 }); expect(o.battle!.foe[3]!.total).toBe(x.rivals[0]!.broker.realized);
  });
  it('1つの銘柄に使えるのは持ち金の半分（ダニエレとは信用枠の3分の1）まで。相手も同じ', () => {
    for (const [k, cap] of [['frank', 0.5], ['daniele', 1 / 3]] as const) {
      const x = run(k), b = x.broker, q = b.maxQty(0, 1), px = x.sim.stocks[0]!.ask, lim = b.capital * b.leverage * cap; expect(q * px).toBeLessThanOrEqual(lim); expect((q + 100) * px * 1.002).toBeGreaterThan(lim);
      expect(b.order({ stock: 0, side: 1, qty: q + 100 })).toBe(false); expect(b.drain().some(e => e.type === 'reject' && /1つの銘柄に使えるのは/.test(e.why))).toBe(true); expect(b.order({ stock: 0, side: 1, qty: q })).toBe(true); expect(b.maxQty(0, 1)).toBe(0); expect(b.maxQty(1, 1)).toBeGreaterThan(0); expect(x.rivals[0]!.broker.rule).toMatchObject({ cap, hold: 90 });
    }
  });
  it('建玉は90分で自動の手じまい。買い直しても、時計は新しく始まる', () => {
    const x = run('frank'), b = x.broker; b.order({ stock: 0, side: 1, qty: 100 }); const m = b.pos.get(0)!.trade.entries[0]!.m; expect(b.timeLeft(0)).toBe(90); while (x.sim.minute < m + 89) x.tick(); expect(b.pos.has(0)).toBe(true); expect(b.timeLeft(0)).toBe(1); while (x.sim.minute < m + 91 || x.sim.stocks[0]!.quoting) x.tick();
    expect(b.pos.has(0)).toBe(false); expect(b.trades[0]!.exits[0]).toMatchObject({ why: 'time' }); expect(b.timeLeft(0)).toBeNull(); b.order({ stock: 0, side: 1, qty: 100 }); expect(b.timeLeft(0)).toBe(90); while (!x.sim.closed) x.tick(); for (const t of x.rivals[0]!.broker.trades) expect(t.exits[t.exits.length - 1]!.m - t.entries[0]!.m).toBeLessThanOrEqual(92);
  });
  it('ふだんの相場とクロさんまでの勝負には、上限も持ち時間もない', () => { const x = run('kuro'); expect(x.broker.capLeft(0)).toBe(Infinity); x.broker.order({ stock: 0, side: 1, qty: 100 }); expect(x.broker.timeLeft(0)).toBeNull(); });
  it('前の日までの差を持って始まり、中断しても同じ勝負に戻る', () => {
    const x = run('oni', 60, [900_000], [100_000]); expect(x.init.battle).toMatchObject({ day: 1, lead: 800_000, chase: true, money: true }); const y = Session.resume(JSON.parse(JSON.stringify(x.save()))), T = (s: Session) => s.rivals[0]!.broker.trades.map(t => [t.stock, t.side, t.entries[0]!.m, t.maxQty, t.pnl]); expect(T(y)).toEqual(T(x)); expect(y.rivals[0]!.broker.equity).toBe(x.rivals[0]!.broker.equity);
    const total = (lead: number) => { const z = run('oni', 20, [lead], [0]); while (!z.sim.closed) z.tick(); return z.rivals[0]!.broker.trades.reduce((a, t) => a + t.maxQty * t.entries[0]!.price, 0); }; expect(total(900_000)).toBeGreaterThan(total(0) * 1.15);
  });
  it('手元のお金は、買った代金の分だけへり、売ると戻る。含み損益では動かない', () => {
    const x = run('frank'), b = x.broker; expect(b.wallet).toBe(5_000_000); b.order({ stock: 0, side: 1, qty: 100 }); const cost = b.trades[0]!.entries[0]!.price * 100, left = b.wallet; expect(left).toBe(5_000_000 - cost); for (let i = 0; i < 40; i++) x.tick(); expect(b.wallet).toBe(left); b.close(0); expect(b.wallet).toBe(5_000_000 + b.realized);
  });
  it('ダニエレをはじめて越えた日だけ戴冠があり、日付と合計が残る', () => {
    near('daniele', 9_000_000, 0); const o = finishSession(day('watcher')); expect(o.battle).toMatchObject({ end: 'win', first: true, crown: true }); expect(save.value.battle.crown).toMatchObject({ me: 36_000_000 }); expect(titleNow(3, save.value.battle.win)).toMatchObject({ title: KING.title, king: true }); expect(titleNow(3, {}).king).toBe(false);
    near('daniele', 9_000_000, 0); expect(finishSession(day('watcher')).battle!.crown).toBeUndefined();
  });
  it('1.3.0までの途中の勝負は、クロさんから上だけ、負けにせずに取り消す', () => {
    const old = (key: string) => migrate({ v: 1, xp: 0, battle: { cur: { key, id: 'a', me: [], foe: [] }, win: {}, lose: {}, seen: true }, active: { init: { battle: { key } } } })!; expect(old('mirai').battle.cur).toBeTruthy(); for (const k of ['kuro', 'frank', 'oni', 'daniele']) { const s = old(k); expect(s.battle.cur, k).toBeNull(); expect(s.battle.lose).toEqual({}); expect(s.active).toBeNull(); }
    startBattle('frank'); expect(migrate(JSON.parse(JSON.stringify(save.value)))!.battle.cur).toMatchObject({ key: 'frank' });
  });
  it('ダニエレの名前や姿は、鬼に勝つ場面より前のセリフ・品物・実績に出てこない', () => {
    const early = [...BATTLES.slice(0, 4).flatMap(b => [...b.intro, ...b.win, ...b.lose, ...(b.again ?? []), ...b.ahead, ...b.behind]), ...battleOf('oni').intro, ...battleOf('oni').lose, ...battleOf('oni').ahead, ...battleOf('oni').behind]; expect(early.some(l => l.who === 'daniele' || /ダニエレ|兄/.test(l.text))).toBe(false); expect(BATTLES.slice(0, 5).some(b => /ダニエレ|兄/.test(b.style + b.title + b.name))).toBe(false);
    const w = battleOf('oni').win, i = w.findIndex(l => l.fx === 'dark'); expect(w.slice(0, i).some(l => l.who === 'daniele')).toBe(false); expect(w[i]).toMatchObject({ who: 'daniele', as: '？？？' }); expect(w[i + 1]!.fx).toBe('bolt'); expect(ACHIEVEMENTS.some(a => /ダニエレ/.test(a.name + a.desc))).toBe(false);
  });
  it('セリフは60字以内、挑発とつぶやきは25字以内', () => { for (const b of BATTLES) for (const l of [...b.intro, ...b.win, ...b.lose, ...(b.again ?? []), ...b.ahead, ...b.behind]) expect(l.text.length, l.text).toBeLessThanOrEqual(60); for (const t of [...Object.values(JEERS).flat(), ...Object.values(RIVAL_LINES.daniele).flat()]) expect(t.length, t).toBeLessThanOrEqual(25); });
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
