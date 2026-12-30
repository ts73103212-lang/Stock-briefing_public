import { existsSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { BATTLES, battleOf } from '../src/content/battles';
import { ITEMS } from '../src/content/items';
import { GUARD_NAME, guardOf, MARKS, nextMark } from '../src/content/marks';
import { titleNow, titlesOf } from '../src/content/titles';
import { playBot } from '../src/engine/bots';
import { Session, type SessionInit } from '../src/engine/session';
import { freshSave, migrate, START_ACCOUNT, type SaveData } from '../src/game/save';
import { battleInit, battleState, beginSession, dailyInit, finishSession, freeInit, moveAccount, myTitle, needsRescue, onboard, openPnl, pickTitle, quitSession, readyInit, replaceSave, rescue, save, startBattle, stocksOf, toasts, update, visit } from '../src/game/store';

beforeEach(() => { replaceSave(freshSave()); toasts.value = []; onboard('pro'); toasts.value = []; });
const start = (i: SessionInit) => { const x = new Session(readyInit(i)); beginSession(x.init); return x; };
const move = (yen: number, flow = false) => update(s => moveAccount(s, yen, flow));
const got = () => MARKS.filter(m => save.value.marks[m.yen]).map(m => m.yen / 10_000);
/** 買ったまま、少し時間を進めて中断する */
const hold = (i: SessionInit) => { const x = start(i); while (x.sim.minute < 20) x.tick(); x.act({ k: 'order', o: { stock: 0, side: 1, qty: x.broker.maxQty(0, 1) } }); while (x.sim.minute < 90) x.tick(); update(s => { s.active = x.save(); }); return x; };

describe('口座の節目', () => {
  it('9つの節目に、称号と品が1つ以上ある。品の絵も、重ねる絵も、置いてある', () => {
    expect(MARKS.map(m => m.yen / 10_000)).toEqual([350, 400, 500, 700, 1000, 2000, 3000, 5000, 10000]); const idx = JSON.parse(readFileSync('public/art/items/index.json', 'utf8')) as Record<string, { front?: boolean; back?: boolean }>;
    expect(new Set(MARKS.map(m => m.title)).size).toBe(9);
    for (const m of MARKS) { expect([...m.title].length).toBeLessThanOrEqual(12); expect([...m.note].length).toBeLessThanOrEqual(30); expect(m.items.length).toBeGreaterThan(0); for (const id of m.items) { const i = ITEMS.find(x => x.id === id)!; expect(i, id).toBeTruthy(); expect(i.secret).toBe(true); expect(i.price).toBe(0); expect(i.how).toContain(m.yen >= 1e8 ? '1億円' : `${(m.yen / 10_000).toLocaleString('ja-JP')}万円`); expect(existsSync(i.slot === 'room' ? `public/art/rooms/${id}.webp` : `public/art/items/${id}.svg`), id).toBe(true); if (i.slot !== 'room') for (const l of ['front', 'back'] as const) if (idx[id]![l]) expect(existsSync(`public/art/items/${id}_${l}.svg`)).toBe(true); } }
    // 短い控えの、場所ごとの番号の幅
    const n = (k: string) => ITEMS.filter(i => i.slot === k).length; expect(ITEMS.length).toBeLessThanOrEqual(64); expect(n('hat')).toBeLessThan(32); for (const k of ['face', 'neck', 'body', 'hand', 'room']) expect(n(k)).toBeLessThan(16);
  });
  it('届いた日に1度だけ、称号と品がもらえる。まとめて越えれば、まとめてもらえる。減っても、取り上げない', () => {
    move(499_999); expect(got()).toEqual([]); move(1); expect(got()).toEqual([350]); expect(save.value.owned).toContain('neck_leaf'); expect(toasts.value.filter(t => t.t === 'mark')).toHaveLength(1);
    move(1_600_000); expect(got()).toEqual([350, 400, 500]); expect(toasts.value.filter(t => t.t === 'mark')).toHaveLength(3); move(-2_000_000); expect(got()).toEqual([350, 400, 500]); move(2_000_000); expect(toasts.value.filter(t => t.t === 'mark')).toHaveLength(3); expect(nextMark(save.value.marks)!.yen).toBe(7_000_000);
  });
  it('今日の相場を終えた日の損益で、節目に届く', () => { update(s => { s.account = 3_499_000; }); let k = 0; for (; k < 40 && !got().length; k++) { const x = start({ ...freeInit(`DAY-MK${k}`, 2, 1), mode: 'daily' }); playBot('textbook', x); const a = save.value.account, o = finishSession(x); expect(o.acct).toEqual({ from: a, to: save.value.account }); expect(save.value.account).toBe(Math.round(a + x.result().pnl)); } expect(got()[0]).toBe(350); expect(save.value.records).toHaveLength(k); });
});

describe('口座が動く道', () => {
  it('今日の相場の本番は、口座のお金で挑んで、損益が口座に入る。復習は動かない', () => {
    update(s => { s.account = 8_000_000; s.marks = Object.fromEntries(MARKS.slice(0, 4).map(m => [m.yen, { d: '', g: 0 as const }])); }); const x = start(dailyInit(2)); expect(x.init.cfg.capital).toBe(8_000_000); playBot('textbook', x); finishSession(x); const v = 8_000_000 + Math.round(x.result().pnl); expect(save.value.account).toBe(v); expect(save.value.assets.at(-1)!.v).toBe(v);
    const y = start(dailyInit(2)); expect(y.init.assisted).toBe(true); playBot('yolo', y); expect(finishSession(y).acct).toBeUndefined(); expect(save.value.account).toBe(v);
  });
  it('フリートレードは、最後まで遊んでも、途中でやめても、口座が動かない', () => {
    for (let k = 0; k < 3; k++) { const x = start(freeInit(`FREE-${k}`, 3, 1)); playBot('churn', x); expect(Math.round(x.result().pnl)).not.toBe(0); const o = finishSession(x); expect(o.acct).toBeUndefined(); expect(save.value.account).toBe(START_ACCOUNT); }
    hold(freeInit('FREE-Q', 3, 1)); quitSession(); expect(save.value.active).toBeNull(); expect(save.value.account).toBe(START_ACCOUNT); hold(freeInit('FREE-R', 3, 1)); start(freeInit('FREE-S', 3, 1)); expect(save.value.account).toBe(START_ACCOUNT); expect(got()).toEqual([]);
  });
  it('今日の相場を途中でやめると、その時の値段で手じまいした損益が口座に入る。見てから、無かったことにはできない', () => {
    for (const make of [() => dailyInit(3)]) { const a = save.value.account; hold(make()); const p = openPnl(); expect(p).not.toBe(0); quitSession(); expect(save.value.active).toBeNull(); expect(save.value.account).toBe(a + p); quitSession(); expect(save.value.account).toBe(a + p); }
  });
  it('今日の相場を中断したまま別の相場を始めても、同じように清算される', () => {
    const next = freeInit('NEXT-01', 3, 1); hold(dailyInit(3)); const p = openPnl(); expect(p).not.toBe(0); const x = start(next); expect(save.value.account).toBe(START_ACCOUNT + p); expect(x.init.cfg.capital).toBe(START_ACCOUNT); expect(save.value.active).toBeNull();
    hold({ ...freeInit('QUIT-03', 3, 1), mode: 'daily' }); const q = openPnl(), a = save.value.account; expect(q).not.toBe(0); startBattle('mirai'); expect(save.value.account).toBe(a + q);
  });
  it('復習と、作り方が変わって開けなくなった相場では、口座は動かない', () => {
    hold({ ...freeInit('QUIT-04', 3, 1), assisted: true, mode: 'replay' }); quitSession(); expect(save.value.account).toBe(START_ACCOUNT); hold({ ...freeInit('QUIT-05', 3, 1), mode: 'daily' }); update(s => { s.active = { ...s.active!, v: 1 }; }); expect(openPnl()).toBe(0); quitSession(); expect(save.value.account).toBe(START_ACCOUNT); expect(save.value.active).toBeNull();
  });
  it('賞金は、フランク先生50万円と「鬼」100万円だけ。はじめて勝ったときだけ', () => {
    expect(BATTLES.map(b => (b.prize ?? 0) / 10_000)).toEqual([0, 0, 0, 50, 100, 0]); update(s => { s.account = 20_000_000; });
    const Y = (yen: number) => ({ pnl: yen, judge: 0, total: yen, pct: 0 });
    for (const [key, prize] of [['mirai', 0], ['frank', 500_000], ['oni', 1_000_000]] as const) for (let k = 0; k < 2; k++) { startBattle(key); update(s => { const n = battleOf(key).days - 1; s.battle = { ...s.battle, cur: { ...s.battle.cur!, me: Array(n).fill(Y(9_000_000)), foe: Array(n).fill(Y(0)) } }; }); const a = save.value.account; const x = new Session(battleInit()!); beginSession(x.init); playBot('watcher', x); const o = finishSession(x), won = k || !prize ? 0 : prize; expect(o.battle).toMatchObject({ end: 'win', first: !k }); expect(o.battle!.prize).toBe(won || undefined); expect(save.value.account).toBe(a + won); }
  });
});

describe('同時に見られる銘柄の数', () => {
  const win = (w: SaveData['battle']['win']) => update(s => { s.battle = { ...s.battle, win: w }; s.owe = true; });
  it('クロさんに挑めるようになると3つ、ダニエレに挑めるようになると5つ。授業 5-2 でも3つになる', () => {
    update(s => { s.features = s.features.filter(f => f !== 'multi'); }); expect(stocksOf(save.value)).toEqual([1]); win({ mirai: 1, daisuke: 1 }); visit(); expect(battleState(save.value, 'kuro')).not.toBe('open'); expect(stocksOf(save.value)).toEqual([1]);
    win({ mirai: 1, daisuke: 2 }); visit(); expect(battleState(save.value, 'kuro')).toBe('open'); expect(stocksOf(save.value)).toEqual([1, 3]); win({ mirai: 1, daisuke: 2, kuro: 2, frank: 3 }); visit(); expect(stocksOf(save.value)).toEqual([1, 3]); win({ mirai: 1, daisuke: 2, kuro: 2, frank: 3, oni: 1 }); visit(); expect(stocksOf(save.value)).toEqual([1, 3, 5]);
  });
  it('5銘柄のフリートレードは、どの難易度でも、ちがう型の5銘柄で最後まで遊べる', () => { for (const d of [1, 2, 3, 4, 5] as const) { const x = start(freeInit(`FIVE-${d}`, d, 5)); expect(x.sim.stocks).toHaveLength(5); expect(new Set(x.init.cfg.patterns).size).toBe(5); expect(new Set(x.sim.stocks.map(s => s.spec.company.code)).size).toBe(5); playBot('textbook', x); expect(x.sim.closed).toBe(true); const a = save.value.account; finishSession(x); expect(save.value.account).toBe(a); } }, 20_000);
});

describe('守りの成績', () => {
  it('節目と節目の間の、いちばん大きな減りで決まる。5%以内は金、10%以内は銀', () => {
    expect([0, 0.05, 0.0501, 0.1, 0.1001, 0.4].map(guardOf).map(g => GUARD_NAME[g])).toEqual(['金の守り', '金の守り', '銀の守り', '銀の守り', '', '']);
    move(300_000); move(-150_000); expect(save.value.guard.dd).toBeCloseTo(150 / 3300); move(400_000); expect(save.value.marks[3_500_000]!.g).toBe(2); expect(save.value.guard).toMatchObject({ hi: 3_550_000, dd: 0 }); expect(save.value.guard.worst).toBeCloseTo(150 / 3300);
    move(-300_000); move(800_000); expect(save.value.marks[4_000_000]!.g).toBe(1); move(-1_000_000); move(2_000_000); expect(save.value.marks[5_000_000]!.g).toBe(0); expect(save.value.guard.dd).toBe(0);
  });
  it('挑戦料と賞金では、守りの成績は悪くも良くもならない', () => { move(1_000_000); move(-200_000); const d = 1 - save.value.account / save.value.guard.hi; move(-1_000_000, true); expect(1 - save.value.account / save.value.guard.hi).toBeCloseTo(d, 5); expect(save.value.guard.dd).toBeCloseTo(d, 5); move(100_000, true); expect(1 - save.value.account / save.value.guard.hi).toBeCloseTo(d, 5); });
  it('再起すると数え直す。これまでの最大の減りは残る', () => { move(-2_200_000); expect(needsRescue.value).toBe(true); rescue(); expect(save.value.guard).toMatchObject({ hi: START_ACCOUNT, dd: 0 }); expect(save.value.guard.worst).toBeCloseTo(2.2 / 3); });
});

describe('前の版の記録', () => {
  const old = (f: (s: SaveData) => void): SaveData => { const s = freshSave(); s.onboarded = true; f(s); const o = JSON.parse(JSON.stringify(s)) as Record<string, unknown>; for (const k of ['marks', 'guard', 'title', 'owe']) delete o[k]; return migrate(o as never)!; };
  it('それまでの資産の動きから、節目と品、減った幅を渡す。勝った相手の賞金も、まとめて1回だけ入る', () => {
    replaceSave(old(s => { s.account = 4_300_000; s.assets = [{ d: '2026-12-20', v: 3_000_000 }, { d: '2026-12-21', v: 3_600_000 }, { d: '2026-12-22', v: 3_420_000 }, { d: '2026-12-23', v: 5_200_000 }, { d: '2026-12-24', v: 4_200_000 }]; s.battle.win = { mirai: 2, daisuke: 2, kuro: 2, frank: 3, oni: 1 }; })); toasts.value = []; expect(save.value.owe).toBe(true); visit();
    expect(got()).toEqual([350, 400, 500]); expect(save.value.marks[3_500_000]).toEqual({ d: '2026-12-21', g: 2 }); expect(save.value.marks[5_000_000]!.d).toBe('2026-12-23'); expect(save.value.account).toBe(4_300_000 + 1_500_000); expect(save.value.guard.worst).toBeCloseTo(0.05, 2); expect(stocksOf(save.value)).toEqual([1, 3, 5]); expect(toasts.value.some(t => t.t === 'info' && t.text.includes('150万円'))).toBe(true); expect(save.value.assets).toHaveLength(6);
    const a = save.value.account; visit(); expect(save.value.account).toBe(a); expect(save.value.owe).toBe(false);
  });
  it('はじめての人には、渡し忘れはない', () => { expect(save.value.owe).toBe(false); const a = save.value.account; visit(); expect(save.value.account).toBe(a); });
});

describe('称号を選ぶ', () => {
  it('選ばなければ、これまでどおり。選ぶと、持っている称号だけを名のれる', () => {
    expect(myTitle.value.title).toBe(titleNow(1, {}).title); pickTitle('M350'); expect(myTitle.value.title).toBe(titleNow(1, {}).title); move(500_000); expect(myTitle.value).toMatchObject({ title: '種をまく人', gold: true }); pickTitle(''); expect(myTitle.value.title).toBe(titleNow(1, {}).title); pickTitle('L99'); expect(myTitle.value.title).toBe(titleNow(1, {}).title);
    expect(titleNow(5, { daniele: 1 }).king).toBe(true); expect(titleNow(5, { daniele: 1 }, 'L1').king).toBe(false); expect(new Set(titlesOf(99, { daniele: 1 }, Object.fromEntries(MARKS.map(m => [m.yen, 1]))).map(t => t.pick)).size).toBe(titlesOf(99, { daniele: 1 }, Object.fromEntries(MARKS.map(m => [m.yen, 1]))).length);
  });
});

describe('見た目の名前', () => {
  it('表の行の名前を、ほかの部品の見た目が使っていない（1.10.0 で、板の「成行」がつぶれた）', async () => {
    const { readdirSync, readFileSync } = await import('node:fs'), read = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e: { name: string; isDirectory(): boolean }) => (e.isDirectory() ? read(`${d}/${e.name}`) : [readFileSync(`${d}/${e.name}`, 'utf8')]));
    const rows = [...new Set(read('src/ui').flatMap(t => [...t.matchAll(/<tr[^>]*? class="([\w -]+)"/g)].flatMap(m => m[1]!.split(' '))))], css = read('src/styles').join('\n'); expect(rows).toContain('mkt');
    for (const r of rows) expect(css, r).not.toMatch(new RegExp(`(^|[},])\\s*\\.${r}\\s*[{,]`, 'm'));
  });
});
