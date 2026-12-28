import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { BATTLES, battleOf, STARE, type BattleKey } from '../src/content/battles';
import { ACHIEVEMENTS } from '../src/content/achievements';
import { ITEMS } from '../src/content/items';
import FOE from '../src/content/foe.json';
import { CUTS, JEERS, RIVAL_LINES } from '../src/content/lines';
import { KING, titleNow } from '../src/content/titles';
import { playBot, type BotId } from '../src/engine/bots';
import { battlePoints, matchOf, sumPoints, type DayPoints } from '../src/engine/battle';
import { dayEnv, internalEnv } from '../src/engine/env';
import { Session } from '../src/engine/session';
import { freshSave, migrate, RULES, START_ACCOUNT } from '../src/game/save';
import { STAGES } from '../src/content/stages';
import { BOND_STORIES } from '../src/content/stories';
import { RIDE } from '../src/engine/rivals';
import { battleInit, battleOpen, battleState, beginSession, canPay, feeOf, finishSession, freeInit, onboard, quitBattle, replaceSave, save, startBattle, toasts, update, winsLeft } from '../src/game/store';

beforeEach(() => { replaceSave(freshSave()); toasts.value = []; onboard('pro'); });
/** 挑戦料を払っても困らないだけのお金 */
const rich = (v = 50_000_000) => update(s => { s.account = v; });
const allStars = (n = STAGES.length) => update(s => { s.stages = Object.fromEntries(STAGES.slice(0, n).map(x => [x.id, { stars: [true, false, false] as [boolean, boolean, boolean], best: 50, plays: 1 }])); });
const day = (bot: BotId = 'textbook') => { const x = new Session(battleInit()!); beginSession(x.init); playBot(bot, x); return x; };
const P = (total: number): DayPoints => ({ pnl: total, judge: 0, total, pct: 0 });
/** あと1日で決まる所まで進めておく */
const near = (key: BattleKey, me: number, foe: number) => { rich(); startBattle(key); update(s => { const n = battleOf(key).days - 1; s.battle = { ...s.battle, cur: { ...s.battle.cur!, me: Array(n).fill(P(me)), foe: Array(n).fill(P(foe)) } }; }); };

describe('バトルの点', () => {
  it('損益点は±0%が50点、1%で20点、0〜200点。見送った日の判断点は50点まで', () => {
    const f = (pnlPct: number, judgement: number, watch = false) => battlePoints({ pnlPct, judgement, watch } as never);
    expect(f(0, 80)).toMatchObject({ pnl: 50, judge: 80, total: 130 }); expect(f(2, 60).total).toBe(150); expect(f(-9, 40).pnl).toBe(0); expect(f(30, 40).pnl).toBe(200); expect(f(0, 85, true)).toMatchObject({ judge: 50, total: 100 });
  });
  it('合計が高いほうの勝ち。同点は挑んだほうの勝ち', () => { expect(matchOf([P(100), P(90)], [P(95), P(95)])).toBe('win'); expect(matchOf([P(100)], [P(101)])).toBe('lose'); expect(sumPoints([P(3), P(4)])).toBe(7); });
});

describe('バトルの進み方', () => {
  it('日数は、ミライとダイスケが3日、クロが4日、フランク先生と鬼が5日、ダニエレが7日', () => { expect(Object.fromEntries(BATTLES.map(b => [b.key, b.days]))).toEqual({ mirai: 3, daisuke: 3, kuro: 4, frank: 5, oni: 5, daniele: 7 }); expect(battleOf('daisuke').leverage).toBe(2); });
  it('次の相手は、前の相手に決まった数だけ勝つと開く（ダイスケ1勝・クロ2勝・フランク先生3勝）', () => {
    const st = () => BATTLES.map(b => battleState(save.value, b.key)), win = (k: BattleKey, n: number) => update(s => { s.battle = { ...s.battle, win: { ...s.battle.win, [k]: n } }; }); expect(battleOpen(save.value)).toBe(false); /* 0章の準備運動が終わると出られる */ update(s => { s.stages = Object.fromEntries(['0-1', '0-2', '0-3', '0-4'].map(i => [i, { stars: [true, false, false] as [boolean, boolean, boolean], best: 60, plays: 1 }])); }); expect(battleOpen(save.value)).toBe(true); expect(st()).toEqual(['open', 'lock', 'lock', 'lock', 'hint', 'hidden']);
    win('mirai', 1); expect(st()[1]).toBe('open'); win('daisuke', 1); expect(st()[2]).toBe('lock'); expect(winsLeft(save.value, 'kuro')).toBe(1); win('daisuke', 2); expect(st()[2]).toBe('open'); win('kuro', 2); expect(st()[3]).toBe('lock'); win('kuro', 3); expect(st().slice(3)).toEqual(['open', 'hint', 'hidden']);
  });
  it('鬼は、フランク先生に3勝して、全部の話で★を1つ以上取ると開く。それまでは影だけ', () => {
    const oni = () => battleState(save.value, 'oni'), win = (n: number) => update(s => { s.battle = { ...s.battle, win: { mirai: 1, daisuke: 2, kuro: 3, frank: n } }; }); win(3); expect(oni()).toBe('hint'); allStars(STAGES.length - 1); expect(oni()).toBe('hint'); allStars(); expect(oni()).toBe('open'); win(2); expect(oni()).toBe('hint');
    update(s => { s.battle = { ...s.battle, win: { ...s.battle.win, oni: 1 } }; }); expect(battleState(save.value, 'daniele')).toBe('open');
  });
  it('鬼があらわれた日は、理由を言わずに知らせる。条件は画面の文に出てこない', () => {
    allStars(); update(s => { s.battle = { ...s.battle, win: { mirai: 1, daisuke: 2, kuro: 3, frank: 2 }, open: [] }; }); near('frank', 3_000_000, 0); toasts.value = []; finishSession(day('watcher')); const m = toasts.value.map(x => (x.t === 'info' ? x.text : '')).join(''); expect(m).toMatch(/鬼/); expect(m).not.toMatch(/3勝|★/);
  });
  it('一度挑めるようになった相手は、条件が変わっても閉じない', () => {
    const s = migrate({ v: 1, xp: 0, battle: { cur: null, win: { mirai: 1, daisuke: 1, kuro: 1, frank: 1 }, lose: {}, seen: true } })!; expect(s.battle.open).toEqual(['daisuke', 'kuro', 'frank', 'oni']); replaceSave(s); expect(BATTLES.map(b => battleState(save.value, b.key))).toEqual(['open', 'open', 'open', 'open', 'open', 'hidden']);
    const n = migrate(JSON.parse(JSON.stringify({ ...freshSave(), battle: { ...freshSave().battle, win: { mirai: 1, daisuke: 1 } } })))!; expect(n.battle.open).toEqual([]); replaceSave(n); expect(battleState(save.value, 'kuro')).toBe('lock');
  });
  it('クロさんから3銘柄、ダニエレは5銘柄。1日の中で同じ型は重ならず、相手も同じ銘柄を見る', () => {
    expect(Object.fromEntries(BATTLES.map(b => [b.key, b.stocks]))).toEqual({ mirai: 1, daisuke: 1, kuro: 3, frank: 3, oni: 3, daniele: 5 });
    rich(); for (const B of BATTLES) { startBattle(B.key); const i = battleInit()!; expect(new Set(i.cfg.patterns).size).toBe(B.stocks); const x = new Session(i); expect(x.sim.stocks).toHaveLength(B.stocks); expect(new Set(x.sim.stocks.map(s => s.spec.company.code)).size).toBe(B.stocks); expect(x.rivals[0]!.broker.sim).toBe(x.sim); expect(!!i.cash).toBe(B.key === 'mirai'); }
  });
  it('3日間を最後まで戦うと勝敗が一度だけ付き、勝負の損益は口座に入らない', () => {
    startBattle('mirai'); const codes = new Set<string>(); let last: Session | null = null;
    for (let d = 0; d < 3; d++) { const x = day(); expect(x.init.battle).toMatchObject({ foe: 'mirai', day: d, days: 3 }); expect(x.rivals.map(r => r.id)).toEqual(['mirai']); expect(x.init.cfg.capital).toBe(START_ACCOUNT); codes.add(x.init.cfg.code); const o = finishSession(x); expect(o.battle!.day).toBe(d); expect(!!o.battle!.end).toBe(d === 2); expect(o.battle!.me).toHaveLength(d + 1); last = x; }
    expect(codes.size).toBe(3); const b = save.value.battle; expect(b.cur).toBeNull(); expect((b.win.mirai ?? 0) + (b.lose.mirai ?? 0)).toBe(1); expect(save.value.account).toBe(START_ACCOUNT); expect(battleOf('mirai').prize).toBeUndefined();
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
  it('フランク先生は平均して勝ちを積み上げ、ダニエレはその倍以上の金額をもうける', () => {
    rich(1e9); const rate = (k: BattleKey, days: number) => { let sum = 0; for (let i = 0; i < days; i++) { startBattle(k); update(s => { s.battle = { ...s.battle, cur: { ...s.battle.cur!, id: `ST${i}` } }; }); const x = new Session(battleInit()!); playBot('watcher', x); sum += x.rivalScores()[0]!.score.pnl; } return sum / days; };
    const f = rate('frank', 28), d = rate('daniele', 28); expect(f).toBeGreaterThan(50_000); expect(d).toBeGreaterThan(f * 2);
  }, 60000);
  it('ダニエレには、ふつうに上手なだけではまず勝てない', () => {
    rich(1e9); let win = 0; for (let n = 0; n < 12; n++) { const me: DayPoints[] = [], foe: DayPoints[] = []; for (let d = 0; d < 7; d++) { startBattle('daniele'); update(s => { s.battle = { ...s.battle, cur: { ...s.battle.cur!, id: `DN${n}`, me: [...me], foe: [...foe] } }; }); const x = new Session(battleInit()!); playBot('skilled', x); me.push(P(x.result().pnl)); foe.push(P(x.rivalScores()[0]!.score.pnl)); } if (sumPoints(me) >= sumPoints(foe)) win++; }
    expect(win).toBeLessThanOrEqual(1);
  }, 60000);
});

describe('損益だけの勝負（フランク先生から上）', () => {
  /** 寄り付いて、値が付いている所まで進める */
  const run = (k: BattleKey, m = 20, me: number[] = [], foe: number[] = [], id = 'MONEY1') => { rich(); startBattle(k); update(s => { s.battle = { ...s.battle, cur: { ...s.battle.cur!, id, me: me.map(P), foe: foe.map(P) } }; }); const x = new Session(battleInit()!); while (x.sim.minute < m || x.sim.stocks[0]!.quoting) x.tick(); return x; };
  it('持ち金は、クロさんまで300万円、フランク先生と鬼が1000万円、ダニエレが1億円。信用2倍は鬼とダニエレだけ', () => {
    rich(); for (const B of BATTLES) { startBattle(B.key); const i = battleInit()!, top = ['frank', 'oni', 'daniele'].includes(B.key); expect(i.cfg.capital).toBe(B.key === 'daniele' ? 100_000_000 : top ? 10_000_000 : START_ACCOUNT); if (top) expect(new Session(i).broker.leverage).toBe(B.key === 'frank' ? 1 : 2); expect(new Session(i).rivals[0]!.broker.capital).toBe(i.cfg.capital); expect(!!i.battle!.money).toBe(top); expect(!!i.battle!.rule).toBe(top); }
  });
  it('点は、もうけた金額そのもの。判断の点は付かず、合計の円で決まる', () => {
    const p = battlePoints({ pnlPct: 2.468, pnl: 123_400, judgement: 90, watch: false } as never, true); expect(p).toEqual({ pnl: 123_400, judge: 0, total: 123_400, pct: 2.47 }); expect(matchOf([P(-5000), P(8000)], [P(1000), P(1999)])).toBe('win'); expect(matchOf([P(-5000)], [P(-4999)])).toBe('lose');
    near('frank', 900_000, 0); const x = day('watcher'), o = finishSession(x); expect(o.battle!.me[4]).toMatchObject({ judge: 0, total: 0 }); expect(o.battle!.foe[4]!.total).toBe(x.rivals[0]!.broker.realized);
  });
  it('1つの銘柄に使えるのは持ち金の半分まで。信用2倍でも、持ち金そのものの半分。相手も同じ', () => {
    for (const k of ['frank', 'oni', 'daniele'] as const) {
      const x = run(k), b = x.broker, q = b.maxQty(0, 1), px = x.sim.stocks[0]!.ask, lim = b.capital * 0.5; expect(q * px).toBeLessThanOrEqual(lim); expect((q + 100) * px * 1.002).toBeGreaterThan(lim);
      expect(b.order({ stock: 0, side: 1, qty: q + 100 })).toBe(false); expect(b.drain().some(e => e.type === 'reject' && /1つの銘柄に使えるのは/.test(e.why))).toBe(true); expect(b.order({ stock: 0, side: 1, qty: q })).toBe(true); expect(b.maxQty(0, 1)).toBe(0); expect(b.maxQty(1, 1)).toBeGreaterThan(0); expect(x.rivals[0]!.broker.rule.cap).toBe(0.5); expect(b.rule).toEqual({ cap: 0.5 });
    }
  });
  it('持ち時間はない。買った株は、決めた値段か大引けまで持っていられて、大引けの値段で清算される', () => {
    const x = run('frank'), b = x.broker; b.order({ stock: 0, side: 1, qty: 100 }); const m = b.pos.get(0)!.trade.entries[0]!.m; while (x.sim.minute < m + 200) x.tick(); expect(b.pos.has(0)).toBe(true); while (!x.sim.closed) x.tick(); expect(b.pos.has(0)).toBe(false); expect(b.trades[0]!.exits[0]).toMatchObject({ why: 'close', price: x.sim.stocks[0]!.last }); expect(b.equity).toBe(b.capital + b.realized);
  });
  it('ふだんの相場とクロさんまでの勝負には、上限がない', () => { expect(run('kuro').broker.capLeft(0)).toBe(Infinity); });
  it('鬼とダニエレは、その日のもうけと損を次の日の持ち金に持ち越す。フランク先生は毎日1000万円から', () => {
    const cap = (k: BattleKey, me: number[], foe: number[]) => { const x = run(k, 20, me, foe); return [x.broker.capital, x.rivals[0]!.broker.capital]; };
    expect(cap('frank', [300_000], [-200_000])).toEqual([10_000_000, 10_000_000]); expect(cap('oni', [300_000, 100_000], [-200_000, 0])).toEqual([10_400_000, 9_800_000]); expect(cap('daniele', [-1_000_000], [2_000_000])).toEqual([99_000_000, 102_000_000]); expect(cap('oni', [-11_000_000], [0])).toEqual([100_000, 10_000_000]);
    const x = run('oni', 20, [1_000_000], [0]), b = x.broker; expect(b.maxQty(0, 1) * x.sim.stocks[0]!.ask).toBeLessThanOrEqual(5_500_000); expect((b.maxQty(0, 1) + 100) * x.sim.stocks[0]!.ask * 1.002).toBeGreaterThan(5_500_000);
  });
  it('挑戦料は、挑むたびに口座から払う。はじめの300万円を超えた分からしか払えず、やめても勝っても戻らない（勝ったときに入るのは、はじめての賞金だけ）', () => {
    expect(BATTLES.map(b => feeOf(b.key))).toEqual([0, 0, 0, 0, 100_000, 1_000_000]); rich(3_099_999); expect(canPay(save.value, 'oni')).toBe(false); expect(startBattle('oni')).toBe(false); expect(save.value.battle.cur).toBeNull(); expect(save.value.account).toBe(3_099_999); expect(startBattle('frank')).toBe(true); expect(save.value.account).toBe(3_099_999); quitBattle();
    rich(3_200_000); expect(startBattle('oni')).toBe(true); expect(save.value.account).toBe(3_100_000); expect(save.value.assets[save.value.assets.length - 1]!.v).toBe(3_100_000); quitBattle(); expect(save.value.account).toBe(3_100_000); expect(startBattle('oni')).toBe(true); expect(startBattle('oni')).toBe(false); expect(save.value.account).toBe(START_ACCOUNT); expect(save.value.battle.cur).toBeTruthy();
    near('oni', 9_000_000, 0); const v = save.value.account; expect(finishSession(day('watcher')).battle!.end).toBe('win'); expect(save.value.account).toBe(v + 1_000_000); near('oni', 9_000_000, 0); const w = save.value.account; expect(finishSession(day('watcher')).battle!.end).toBe('win'); expect(save.value.account).toBe(w);
  });
  it('鬼に勝つと、羽織と面と「鬼の間」をもらえる。前の版で勝っていた人にも渡す', () => {
    const G = battleOf('oni').gifts!; expect(G).toEqual(['hat_oni', 'body_oni', 'room_oni']); for (const g of G) expect(ITEMS.find(i => i.id === g), g).toMatchObject({ rarity: 4, price: 0 }); near('oni', 9_000_000, 0); finishSession(day('watcher')); expect(save.value.owned).toEqual(expect.arrayContaining([...G, 'hat_silver']));
    expect(migrate({ v: 1, xp: 0, battle: { cur: null, win: { oni: 1 }, lose: {}, seen: true } })!.owned).toEqual(expect.arrayContaining(G)); expect(migrate({ v: 1, xp: 0, battle: { cur: null, win: { frank: 1 }, lose: {}, seen: true } })!.owned).not.toContain(G[0]);
  });
  it('鬼とダニエレは、君が1つに大きく張って少したつと、読みが同じ側のときだけ0.5〜0.8倍で乗る。フランク先生は乗らない', () => {
    const rides = (k: BattleKey, all: boolean) => { let n = 0; for (let i = 0; i < 10; i++) { const x = run(k, 20, [], [], `RIDE${i}`), b = x.broker, q = b.maxQty(0, 1); if (all && !b.order({ stock: 0, side: 1, qty: q })) continue; const at = x.sim.minute; while (!x.sim.closed) x.tick(); const R = x.rivals[0]!; for (const [id, r] of R.rides) { const t = R.broker.trades.find(z => z.id === id)!; n++; expect(t.stock).toBe(0); expect(t.side).toBe(1); expect(r.k).toBeGreaterThanOrEqual(RIDE.lo); expect(r.k).toBeLessThanOrEqual(RIDE.hi); expect(r.m).toBeGreaterThanOrEqual(at + RIDE.after); expect(t.maxQty).toBeLessThanOrEqual(Math.max(q * RIDE.hi + 100, t.entries.filter(e => e.m < r.m).reduce((a, e) => a + e.qty, 0))); for (const e of t.entries) if (e.m >= r.m) expect(e.pUp).toBeGreaterThan(RIDE.off - 0.01); } } return n; };
    expect(rides('oni', true)).toBeGreaterThan(1); expect(rides('daniele', true)).toBeGreaterThan(1); expect(rides('oni', false)).toBe(0); expect(rides('frank', true)).toBe(0);
  }, 60000);
  it('相手の信用の倍率と1銘柄の上限は、いつも君と同じ。君より大きくは張れない', () => {
    for (const k of ['frank', 'oni', 'daniele'] as const) for (const lead of [-3_000_000, 3_000_000]) { const x = run(k, 1, [lead], [0], 'SAME'), f = x.rivals[0]!.broker; expect(f.leverage).toBe(x.broker.leverage); let top = 0, one = 0; while (!x.sim.closed) { x.tick(); const v = [...f.pos.values()].map(p => p.qty * p.avg); top = Math.max(top, v.reduce((a, z) => a + z, 0) / f.equity); one = Math.max(one, ...v.map(z => z / f.equity)); } expect(one).toBeLessThan(0.56); expect(top).toBeLessThan(x.broker.leverage * 1.06); expect(top).toBeGreaterThan(0.25); }
  }, 30000);
  it('相手は、自分の注文で値段が動く分を引いて、もうけの見込みがいちばん大きい株数を選ぶ', () => {
    let cut = 0, all = 0; for (let i = 0; i < 6; i++) { const x = run('daniele', 1, [], [], `BIG${i}`), R = x.rivals[0]!, f = R.broker; while (!x.sim.closed) x.tick(); for (const t of f.trades) { if (R.rides.has(t.id)) continue; all++; const v = t.entries[0]!.price * t.entries[0]!.qty; if (v < f.capital * 0.3) cut++; expect(t.entries[0]!.qty / x.sim.stocks[t.stock]!.spec.dayVolume).toBeLessThan(0.2); } } expect(all).toBeGreaterThan(50); expect(cut / all).toBeGreaterThan(0.2);
  }, 60000);
  it('相乗りするのは、相手が先にいるときだけ、一度に1つまで（決算の前は別）', () => {
    const n = (lead: number) => { let c = 0; for (let i = 0; i < 10; i++) { const x = run('oni', 20, [lead], [0], `RIDE${i}`), b = x.broker; for (const s of [0, 1]) b.order({ stock: s, side: 1, qty: b.maxQty(s, 1) }); while (!x.sim.closed) x.tick(); c += [...x.rivals[0]!.rides.values()].filter(r => !r.report).length; } return c; }; expect(n(-2_000_000)).toBeGreaterThan(n(4_000_000));
  }, 60000);
  it('前の日までの差を持って始まり、中断しても同じ勝負に戻る', () => {
    const x = run('oni', 60, [900_000], [100_000]); expect(x.init.battle).toMatchObject({ day: 1, lead: 800_000, chase: true, money: true }); const y = Session.resume(JSON.parse(JSON.stringify(x.save()))), T = (s: Session) => s.rivals[0]!.broker.trades.map(t => [t.stock, t.side, t.entries[0]!.m, t.maxQty, t.pnl]); expect(T(y)).toEqual(T(x)); expect(y.rivals[0]!.broker.equity).toBe(x.rivals[0]!.broker.equity);
    const total = (lead: number) => { const z = run('oni', 20, [lead], [0]); while (!z.sim.closed) z.tick(); return z.rivals[0]!.broker.trades.reduce((a, t) => a + t.maxQty * t.entries[0]!.price, 0); }; expect(total(900_000)).toBeGreaterThan(total(-900_000) * 1.15);
  });
  it('手元のお金は、買った代金の分だけへり、売ると戻る。含み損益では動かない', () => {
    const x = run('frank'), b = x.broker; expect(b.wallet).toBe(10_000_000); b.order({ stock: 0, side: 1, qty: 100 }); const cost = b.trades[0]!.entries[0]!.price * 100, left = b.wallet; expect(left).toBe(10_000_000 - cost); for (let i = 0; i < 40; i++) x.tick(); expect(b.wallet).toBe(left); b.close(0); expect(b.wallet).toBe(10_000_000 + b.realized);
  });
  it('ダニエレをはじめて越えた日だけ戴冠があり、日付と合計が残る', () => {
    near('daniele', 9_000_000, 0); const o = finishSession(day('watcher')); expect(o.battle).toMatchObject({ end: 'win', first: true, crown: true }); expect(save.value.battle.crown).toMatchObject({ me: 54_000_000, days: 7 }); expect(titleNow(3, save.value.battle.win)).toMatchObject({ title: KING.title, king: true }); expect(titleNow(3, {}).king).toBe(false);
    near('daniele', 9_000_000, 0); expect(finishSession(day('watcher')).battle!.crown).toBeUndefined();
  });
  it('決まりが変わる前の途中の勝負は、クロさんから上だけ、負けにせずに取り消す', () => {
    const old = (key: string) => migrate({ v: 1, xp: 0, battle: { cur: { key, id: 'a', me: [], foe: [] }, win: {}, lose: {}, seen: true }, active: { init: { battle: { key } } } })!; expect(old('mirai').battle.cur).toBeTruthy(); for (const k of ['kuro', 'frank', 'oni', 'daniele']) { const s = old(k); expect(s.battle.cur, k).toBeNull(); expect(s.battle.lose).toEqual({}); expect(s.active).toBeNull(); }
    for (const [v, ok] of [[2, false], [RULES, true]] as const) expect(!!migrate({ v: 1, xp: 0, battle: { cur: { key: 'oni', id: 'a', me: [], foe: [], v }, win: {}, lose: {}, seen: true } })!.battle.cur).toBe(ok); startBattle('frank'); expect(migrate(JSON.parse(JSON.stringify(save.value)))!.battle.cur).toMatchObject({ key: 'frank' });
  });
  it('ダニエレの名前や姿は、鬼に勝つ場面より前のセリフ・品物・実績に出てこない', () => {
    const early = [...BATTLES.slice(0, 4).flatMap(b => [...b.intro, ...b.win, ...b.lose, ...(b.again ?? []), ...b.ahead, ...b.behind]), ...battleOf('oni').intro, ...battleOf('oni').lose, ...battleOf('oni').ahead, ...battleOf('oni').behind]; expect(early.some(l => l.who === 'daniele' || /ダニエレ|兄/.test(l.text))).toBe(false); expect(BATTLES.slice(0, 5).some(b => /ダニエレ|兄/.test(b.style + b.title + b.name))).toBe(false);
    const w = battleOf('oni').win, i = w.findIndex(l => l.fx === 'dark'); expect(i).toBe(w.length - 1); expect(w.slice(0, i).some(l => l.who === 'daniele')).toBe(false); expect(w[i]).toMatchObject({ who: 'daniele', as: '？？？' }); expect(battleOf('oni').after!.length).toBeGreaterThan(1); expect(ITEMS.some(x => /ダニエレ/.test(x.name + (x.how ?? '')))).toBe(false); expect(ACHIEVEMENTS.some(a => /ダニエレ/.test(a.name + a.desc))).toBe(false);
  });
  it('5日目のひとことは、1行12字以内。兄の匂わせには、名前を出さない', () => {
    for (const x of Object.values(STARE)) { const L = x.split('\n'); expect(L).toHaveLength(2); for (const l of L) expect(l.length, l).toBeLessThanOrEqual(12); }
    const said = [...BOND_STORIES.flatMap(s => s.lines), ...STAGES.flatMap(s => [...s.intro, ...s.outro])]; expect(said.filter(l => /ダニエレ/.test(l.text) || l.who === 'daniele')).toEqual([]); expect(said.filter(l => /兄|弟|下の子/.test(l.text)).length).toBeGreaterThanOrEqual(4);
  });
  it('割り込みの一言は16字以内で、絵がある。場面の表情にも、すべて絵がある', () => {
    for (const k of ['oni', 'daniele'] as const) for (const c of [...CUTS[k].up, ...CUTS[k].down]) { expect(c.text.length, c.text).toBeLessThanOrEqual(16); expect(FOE).toHaveProperty(c.pose); }
    for (const b of BATTLES) for (const l of [...b.intro, ...b.win, ...b.lose, ...(b.again ?? []), ...(b.after ?? []), ...b.ahead, ...b.behind]) { if (l.pose) expect(FOE).toHaveProperty(`oni_${l.pose}`); if (l.who === 'daniele') expect(existsSync(`public/art/chars/daniele_${l.mood ?? 'normal'}.webp`), l.mood).toBe(true); }
  });
  it('セリフは60字以内、挑発とつぶやきは25字以内', () => { for (const b of BATTLES) for (const l of [...b.intro, ...b.win, ...b.lose, ...(b.again ?? []), ...(b.after ?? []), ...b.ahead, ...b.behind]) expect(l.text.length, l.text).toBeLessThanOrEqual(60); for (const t of [...Object.values(JEERS).flat(), ...Object.values(RIVAL_LINES.daniele).flat()]) expect(t.length, t).toBeLessThanOrEqual(25); });
});

describe('日ごとの地合い', () => {
  it('実際の市況は次の営業日まで。古くなったら、日付ごとに違う地合いを作る', () => {
    const live = { ...internalEnv('x'), asOf: '2026-12-18T15:30:00+09:00', source: 'live' } as ReturnType<typeof internalEnv>; expect(dayEnv(live, '2026-12-18')).toBe(live); expect(dayEnv(live, '2026-12-20')).toBe(live); expect(dayEnv(live, '2026-12-21')).toBe(live); expect(dayEnv(live, '2026-12-22')).not.toBe(live);
    const s = new Set(Array.from({ length: 20 }, (_, i) => JSON.stringify(dayEnv(null, `2026-11-${String(i + 1).padStart(2, '0')}`)))); expect(s.size).toBeGreaterThan(15); expect(dayEnv(null, '2026-11-02')).toEqual(dayEnv(null, '2026-11-02'));
  });
});

describe('前の版の記録', () => {
  it('BGMを切っていた記録も小さめの音で始まり、なくなった0.25倍速は0.5倍速になる', () => {
    const s = migrate({ v: 1, xp: 500, settings: { sound: true, music: false, speed: 0.25 } })!; expect(s.settings.bgm).toBe(35); expect(s.settings.speed).toBe(0.5); expect('music' in s.settings).toBe(false); expect(s.battle).toEqual({ cur: null, win: {}, lose: {}, seen: false, open: [] }); expect(migrate({ v: 1, xp: 0, settings: { bgm: 0 } })!.settings.bgm).toBe(0);
    expect(migrate({ v: 1, xp: 0, battle: { cur: { key: 'nobody', id: 'a', me: [], foe: [] }, win: { mirai: 1 }, lose: {}, seen: true } })!.battle).toEqual({ cur: null, win: { mirai: 1 }, lose: {}, seen: true, open: ['daisuke'] });
  });
});
