import { describe, expect, it } from 'vitest';
import { COMPANIES, REACT, SECTORS } from '../src/content/companies';
import { GLOSSARY } from '../src/content/glossary';
import { RIVAL_LINES } from '../src/content/lines';
import { STAGES } from '../src/content/stages';
import { STAGES_1_7 } from '../src/content/stages1_7';
import { PATTERN_IDS, type Difficulty, type PatternId } from '../src/content/types';
import { playBot } from '../src/engine/bots';
import { Coach } from '../src/engine/coach';
import { DaySim, GROWTH_SHARE, PATTERN_POOL } from '../src/engine/day';
import { buildDebrief } from '../src/engine/debrief';
import { internalEnv } from '../src/engine/env';
import { drawMacro, macroNews, windsOf } from '../src/engine/macro';
import { forkSpec, runParallel } from '../src/engine/parallel';
import { Rng } from '../src/engine/rng';
import { RIDE } from '../src/engine/rivals';
import { dueIn, reportMove } from '../src/engine/scenarios/report';
import { Session, type SessionInit } from '../src/engine/session';
import { probUp } from '../src/engine/tape';
import { AM, clock } from '../src/engine/tse';
import { SAMPLES } from '../src/ui/lab/samples';
import type { DayConfig } from '../src/engine/types';

const mix = (code: string, d: Difficulty, n: number) => { const r = new Rng('p' + code); return Array.from({ length: n }, () => r.pick(PATTERN_POOL[d])); };
const cfg = (code: string, d: Difficulty, n = 1, more: Partial<DayConfig> = {}): DayConfig => ({ code, difficulty: d, patterns: mix(code, d, n), env: internalEnv(code), capital: 3_000_000, ...more });
const init = (c: DayConfig, more: Partial<SessionInit> = {}): SessionInit => ({ cfg: c, mode: 'free', leverage: 1, coach: true, ...more });
const chars = (s: string) => [...s].length;

describe('会社と市場の区別', () => {
  it('はじめの70社はプライムのまま、末尾の20社がグロース。コードも名前も重ならない', () => {
    expect(COMPANIES).toHaveLength(90); expect(COMPANIES.slice(0, 70).every(c => !c.market)).toBe(true); expect(COMPANIES.slice(70).every(c => c.market === 'growth' && c.cap !== 'large')).toBe(true); expect(COMPANIES[0]!.code).toBe('0101'); expect(COMPANIES[69]!.code).toBe('0755');
    expect(new Set(COMPANIES.map(c => c.code)).size).toBe(90); expect(new Set(COMPANIES.map(c => c.name)).size).toBe(90); for (const c of COMPANIES) { expect(c.code).toMatch(/^0\d{3}$/); expect(chars(c.desc), c.name).toBeLessThanOrEqual(30); expect(chars(c.quirk), c.name).toBeLessThanOrEqual(40); expect(SECTORS[c.sector]).toBeTruthy(); }
  });
  it('難易度1と授業では出ず、難しいほど混ざる。値動きは大きく、売買代金は少ない', () => {
    const share = ([1, 2, 3, 4, 5] as Difficulty[]).map(d => { let g = 0; for (let k = 0; k < 150; k++) g += new DaySim(cfg('GS' + k, d, 3)).stocks.filter(s => s.spec.company.market === 'growth').length; return g / 450; });
    expect(share[0]).toBe(0); for (const d of [2, 3, 4, 5] as const) expect(Math.abs(share[d - 1]! - GROWTH_SHARE[d])).toBeLessThan(0.07); expect(share[4]!).toBeGreaterThan(share[1]! + 0.1);
    for (let k = 0; k < 60; k++) expect(new DaySim(cfg('GL' + k, 5, 3, { lesson: true })).stocks.some(s => s.spec.company.market === 'growth')).toBe(false);
    const all = { g: [0, 0, 0], p: [0, 0, 0] }; for (let k = 0; k < 400; k++) for (const s of new DaySim(cfg('GV' + k, 5, 3)).stocks) if (s.spec.company.cap === 'small') { const a = s.spec.company.market === 'growth' ? all.g : all.p; a[0]!++; a[1]! += s.spec.sigma; a[2]! += s.spec.dayVolume * s.spec.prevClose; }
    expect(all.g[1]! / all.g[0]!).toBeGreaterThan((all.p[1]! / all.p[0]!) * 1.1); expect(all.g[2]! / all.g[0]!).toBeLessThan((all.p[2]! / all.p[0]!) * 0.6);
  });
});

describe('朝の外の条件と、業種ごとの反応', () => {
  it('反応の表は、業種の説明と食い違わない', () => {
    expect(REACT.auto.fx).toBeGreaterThan(0.5); expect(REACT.bank.rate).toBeGreaterThan(0.5); expect(REACT.realestate.rate).toBeLessThan(-0.5); expect(REACT.energy.oil).toBeGreaterThan(0.5); expect(REACT.shipping.oil).toBeGreaterThan(0.3); expect(REACT.chemical.oil).toBeLessThan(-0.3); expect(REACT.semi.us).toBeGreaterThan(0.5);
    expect(REACT.food.mkt).toBeLessThan(0.6); expect(REACT.food.own).toBeLessThan(1); expect(REACT.pharma.mkt).toBeLessThan(0.6); expect(REACT.pharma.own).toBe(Math.max(...Object.values(REACT).map(r => r.own))); expect(REACT.semi.mkt).toBe(Math.max(...Object.values(REACT).map(r => r.mkt)));
  });
  it('条件は相場コードで決まり、寄り付き前の文に出る。数字は書かず、授業では出さない', () => {
    let on = 0; for (let k = 0; k < 200; k++) { const t = new DaySim(cfg('MN' + k, 3, 2)), m = t.market.macro, n = t.market.news.find(x => x.minute < 0); expect(m).toEqual(drawMacro('MN' + k, internalEnv('MN' + k).trend)); expect(!!n).toBe(Object.values(m).some(Boolean)); if (!n) continue; on++; expect(n).toEqual(macroNews(m)); expect(n.title + n.body).not.toMatch(/[0-9０-９]/); expect(n.title.length).toBeLessThan(46); expect(n.body.length).toBeLessThan(150); }
    expect(on).toBeGreaterThan(120); expect(on).toBeLessThan(200); const l = new DaySim(cfg('MN1', 3, 1, { lesson: true })); expect(l.market.news).toEqual([]); expect(l.stocks[0]!.spec.react).toMatchObject({ fx: 0, mkt: 1, own: 1 });
    const x = new Session(init(cfg('MN3', 3))); x.tick(); expect(x.drain().some(e => e.type === 'news')).toBe(false); // 朝の知らせは、速報としては流れない
  });
  it('追い風・向かい風は、当たる日のほうが多い傾きで、必ず当たるわけではない', () => {
    let ok = 0, n = 0; for (let k = 0; k < 420; k++) { const t = new DaySim(cfg('WD' + k, (2 + (k % 4)) as Difficulty, 3)); t.runTo(9999); for (const s of t.stocks) { const net = windsOf(s.spec.company, t.market.macro).reduce((a, w) => a + w.dir * w.size, 0); if (Math.abs(net) < 0.5) continue; n++; if (s.u * net > 0) ok++; } }
    expect(n).toBeGreaterThan(300); expect(ok / n).toBeGreaterThan(0.53); expect(ok / n).toBeLessThan(0.72);
  });
});

/** 決算が必ずある日。ふだんのまれさを待たずに、たくさん調べる */
const day = (k: number, d: Difficulty = (2 + (k % 4)) as Difficulty, more: Partial<DayConfig> = {}) => { const c = 'RT' + k, r = new Rng('q' + c), pool = PATTERN_POOL[d].filter(p => !['earnings_surge', 'revision_up', 'sell_the_news', 'bad_news_out', 'offering', 'rumor_spike'].includes(p)); return cfg(c, d, 1, { patterns: [r.pick(pool)], report: true, ...more }); };

describe('取引時間中の決算', () => {
  it('3銘柄の日で、およそ3日に1回。難易度1と授業では起きず、時刻は10時台から14時台', () => {
    let n = 0; const N = 900; for (let k = 0; k < N; k++) { const s = new DaySim(cfg('RF' + k, (3 + (k % 3)) as Difficulty, 3)).stocks.filter(x => x.report); expect(s.length).toBeLessThanOrEqual(1); if (!s[0]) continue; n++; const m = s[0].report!.minute; expect(m).toBeGreaterThanOrEqual(60); expect(m).toBeLessThan(300); expect(m < 150 || m === AM || m >= 180).toBe(true); expect(['earnings_surge', 'revision_up', 'sell_the_news', 'bad_news_out', 'offering', 'rumor_spike']).not.toContain(s[0].spec.pattern); }
    expect(n / N).toBeGreaterThan(0.27); expect(n / N).toBeLessThan(0.39);
    for (let k = 0; k < 150; k++) { expect(new DaySim(cfg('RF' + k, 1, 3)).stocks.some(s => s.report)).toBe(false); expect(new DaySim(cfg('RF' + k, 4, 3, { lesson: true })).stocks.some(s => s.report)).toBe(false); } expect(new DaySim(day(1, 3, { lesson: true })).stocks[0]!.report).toBeTruthy();
  });
  it('上と下は半々。良い数字で売られることも、悪い数字で買われることもある。値は一気に飛び、出来高が増える', () => {
    let up = 0, good = 0, gd = 0, bu = 0, halt = 0; const N = 700, jump: number[] = [], ratio: number[] = [], vol: number[] = [];
    for (let k = 0; k < N; k++) {
      const t = new DaySim(day(k)), s = t.stocks[0]!, m = s.report!.minute; t.runTo(m - 1); expect(s.report!.res).toBeNull(); const from = s.last, move = reportMove(s), v0 = s.bars.v.slice(m - 10, m).reduce((a, b) => a + b, 0) / 10; t.runTo(m); const r = s.report!.res!; expect(r).not.toBeNull(); expect(r.from).toBe(from); if (s.quoting) expect(r.to).toBeNull(); t.runTo(r.open + 4);
      if (r.dir > 0) up++; if (r.good) { good++; if (r.dir < 0) gd++; } else if (r.dir > 0) bu++; if (r.open > m) { halt++; expect(s.bars.v.slice(m, r.open).every(x => x === 0)).toBe(true); } expect(r.to).toBeGreaterThanOrEqual(s.limitDown); expect(r.to).toBeLessThanOrEqual(s.limitUp);
      const n = s.news.find(x => x.planned)!; expect(n.minute).toBe(m); expect(n.surprise * r.dir).toBeGreaterThan(0); expect(n.title).toContain(r.good ? '+' : '−'); expect(n.title.length).toBeLessThan(46); expect(n.body.length).toBeLessThan(110); jump.push(Math.abs(Math.log(r.to! / from))); ratio.push(jump[jump.length - 1]! / move); vol.push(s.bars.v.slice(r.open, r.open + 4).reduce((a, b) => a + b, 0) / 4 / Math.max(1, v0));
    }
    const mid = (x: number[]) => [...x].sort((a, b) => a - b)[x.length >> 1]!; expect(Math.abs(up / N - 0.5)).toBeLessThan(0.06); expect(Math.abs(good / N - 0.5)).toBeLessThan(0.06); for (const x of [gd / good, bu / (N - good)]) { expect(x).toBeGreaterThan(0.2); expect(x).toBeLessThan(0.4); }
    expect(halt / N).toBeGreaterThan(0.25); expect(halt / N).toBeLessThan(0.75); expect(mid(jump)).toBeGreaterThan(0.02); expect(mid(ratio)).toBeGreaterThan(0.75); expect(mid(ratio)).toBeLessThan(1.25); expect(mid(vol)).toBeGreaterThan(2);
  }, 60000);
  it('発表の前には、どこにも表れない: 直前まで同じ相場から、上にも下にも飛ぶ。読みも五割へ近づく', () => {
    let mixed = 0; for (let k = 0; k < 14; k++) { const c = day(k), base = new DaySim(c), m = base.stocks[0]!.report!.minute; base.runTo(m - 1); const s = base.stocks[0]!, seen = JSON.stringify([s.bars, s.news, s.beats, s.decisions, s.report, s.features()]); expect(seen).toContain('"res":null'); expect(Math.abs(probUp(s.features()) - 0.5)).toBeLessThan(0.02); expect(s.decisions.some(d => d.id === 'report')).toBe(false);
      const dirs = new Set<number>(); for (let j = 0; j < 10; j++) { const t = new DaySim({ ...c, reseedAt: m, reseed: 'z' + j }); t.runTo(m - 1); const x = t.stocks[0]!; expect(JSON.stringify([x.bars, x.news, x.beats, x.decisions, x.report, x.features()])).toBe(seen); t.runTo(m); dirs.add(x.report!.res!.dir); } if (dirs.size > 1) mixed++; }
    expect(mixed).toBeGreaterThanOrEqual(13);
  });
  it('予告なしの好決算（型）とは、見出しで見分けられる。予定つきの日に「買えば当たる」はない', () => {
    let seen = 0; for (let k = 0; k < 6; k++) { const t = new DaySim(cfg('EU' + k, 3, 1, { patterns: ['earnings_surge'] })), s = t.stocks[0]!; expect(s.report).toBeNull(); t.runTo(9999); const n = s.news.find(x => x.kind === 'earnings')!; if (!n) continue; seen++; expect(n.planned).toBe(false); expect(n.title).toMatch(/^【予告なし】/); } expect(seen).toBeGreaterThan(3);
    let pnl = 0, w = 0; const N = 300; for (let k = 0; k < N; k++) { const t = new DaySim(day(k + 5000)), s = t.stocks[0]!; t.runTo(s.report!.minute - 1); const p = s.last; t.runTo(9999); const x = Math.log(s.last / p) / s.spec.sigma; pnl += x; if (x > 0) w++; } expect(Math.abs(pnl / N)).toBeLessThan(0.3); expect(Math.abs(w / N - 0.5)).toBeLessThan(0.09);
  });
  it('損切りを置いていても、決めた値段より悪い所で約定する。途中保存からの復元も一致する', () => {
    let slip = 0, n = 0; for (let k = 0; k < 24; k++) {
      const x = new Session(init(day(k + 900))), s = x.sim.stocks[0]!, m = s.report!.minute; while (x.sim.minute < m - 1 || x.sim.sub < 5) x.tick(); const stop = s.px(s.u - 0.3); x.act({ k: 'order', o: { stock: 0, side: 1, qty: 100, stop } }); for (let i = 0; i < 25; i++) x.tick();
      const y = Session.resume(JSON.parse(JSON.stringify(x.save()))); expect(y.sim.stocks[0]!.report).toEqual(s.report); while (!x.sim.closed) x.tick(); while (!y.sim.closed) y.tick(); expect(y.sim.stocks[0]!.bars).toEqual(s.bars); expect(y.result().total).toBe(x.result().total); expect(y.rivals.map(r => r.broker.realized)).toEqual(x.rivals.map(r => r.broker.realized));
      const e = x.broker.trades[0]!.exits[0]!; if (s.report!.res!.dir < 0 && e.why === 'stop' && e.m <= s.report!.res!.open + 1) { n++; if (e.price < stop - s.spec.prevClose * s.spec.sigma * 0.15) slip++; } }
    expect(n).toBeGreaterThan(6); expect(slip / n).toBeGreaterThan(0.6);
  });
});

describe('決算への構えと、採点', () => {
  it('ミライ・クロは発表の前に手じまい、またがない。フランク先生も同じ。鬼とダニエレは小さくする', () => {
    let held = 0; for (let k = 0; k < 60; k++) for (const foe of ['frank', 'daniele', null] as const) {
      const x = new Session(init(day(k + 300), foe ? { mode: 'battle', battle: { foe, day: 0, days: 5, key: foe, short: true, money: true, rule: { cap: 0.5 }, chase: foe === 'daniele' } } : {})), s = x.sim.stocks[0]!, m = s.report!.minute, big: number[] = []; while (x.sim.minute < m - 1 || x.sim.sub < 5) { x.tick(); for (const r of x.rivals) if (r.id === 'daniele') big.push(r.broker.pos.get(0)?.qty ?? 0); }
      for (const r of x.rivals) if (r.id === 'daniele') { if (r.broker.pos.has(0)) { held++; expect(r.broker.pos.get(0)!.qty).toBeLessThanOrEqual(Math.max(...big) * 0.35); } } else if (r.id !== 'daisuke') expect(r.broker.pos.has(0), r.id).toBe(false); }
    expect(held).toBeGreaterThan(0);
  });
  it('ダイスケは、ときどき全力でまたぐ', () => { let n = 0; for (let k = 0; k < 40; k++) { const x = new Session(init(day(k + 700))), m = x.sim.stocks[0]!.report!.minute; while (x.sim.minute < m - 1 || x.sim.sub < 5) x.tick(); if (x.rivals.find(r => r.id === 'daisuke')!.broker.pos.has(0)) n++; } expect(n).toBeGreaterThan(8); expect(n).toBeLessThan(36); });
  it('君が決算の前に大きく張ると、鬼とダニエレは読みに関係なく0.5〜0.8倍で乗る。発表の寸前でも間に合い、フランク先生は乗らない', () => {
    for (const foe of ['frank', 'daniele'] as const) for (const before of [15, 6, 1]) for (const side of [1, -1] as const) for (let k = 0; k < 4; k++) {
      const x = new Session(init(day(k + 40), { mode: 'battle', leverage: 1, battle: { foe, day: 0, days: 5, key: foe === 'frank' ? 'frank' : 'oni', short: true, money: true, rule: { cap: 0.5 }, chase: foe === 'daniele' } })), s = x.sim.stocks[0]!, m = s.report!.minute; while (x.sim.minute < m - before || x.sim.sub < 5) x.tick();
      const q = x.broker.maxQty(0, side); x.act({ k: 'order', o: { stock: 0, side, qty: q } }); while (x.sim.minute < m - 1 || x.sim.sub < 5) x.tick(); const R = x.rivals[0]!, p = R.broker.pos.get(0); if (foe === 'frank') { expect(p).toBeUndefined(); expect(R.rides.size).toBe(0); continue; }
      expect(p?.side).toBe(side); expect(p!.qty / q).toBeGreaterThan(RIDE.lo - 0.08); expect(p!.qty / q).toBeLessThanOrEqual(RIDE.hi + 0.01); expect(R.rides.get(p!.trade.id)).toMatchObject({ report: true }); }
  });
  it('またいだことは、当たり外れではなく、逆へ飛んだときの見込みの損で採点する', () => {
    const play = (k: number, frac: number, reseed: string) => { const c = day(k), m0 = new DaySim(c).stocks[0]!.report!.minute, x = new Session(init({ ...c, reseedAt: m0, reseed })), s = x.sim.stocks[0]!; while (x.sim.minute < m0 - 40) x.tick(); const q = Math.max(100, Math.floor((x.broker.maxQty(0, 1) * frac) / 100) * 100); x.act({ k: 'order', o: { stock: 0, side: 1, qty: q, stop: s.px(s.u - 2.4) } }); while (!x.sim.closed) x.tick(); return { x, r: x.result().reviews[0]!, s }; };
    let n = 0; for (let k = 100; k < 112; k++) { const a = ['a', 'b', 'c', 'd'].map(z => play(k, 1, z)), held = a.filter(z => z.r.straddle); if (new Set(held.map(z => z.r.straddle!.right)).size < 2) continue; n++; expect(new Set(held.map(z => z.r.risk)).size).toBe(1); const small = play(k, 0.1, held[0]!.r.straddle!.right ? 'a' : 'b'); if (small.r.straddle) { expect(small.r.straddle.pct).toBeLessThan(held[0]!.r.straddle!.pct); expect(small.r.risk).toBeGreaterThanOrEqual(held[0]!.r.risk); }
      const cards = buildDebrief(held[0]!.s, 0, held[0]!.x.result(), held[0]!.x.broker.trades), f = cards.find(z => z.kind === 'fork' && z.p === 0.5); expect(f).toBeTruthy(); expect(JSON.stringify(cards)).toContain('決算を'); expect(JSON.stringify(cards)).not.toMatch(/undefined|NaN|null円/); }
    expect(n).toBeGreaterThan(3);
  });
  it('発表の前に手じまったのは、手がかりが崩れていなくても「良い撤退」。あとの動きでは変わらない', () => {
    const play = (k: number, z: string) => { const c = day(k), m = new DaySim(c).stocks[0]!.report!.minute, x = new Session(init({ ...c, reseedAt: m, reseed: z })), s = x.sim.stocks[0]!; while (x.sim.minute < m - 30) x.tick(); x.act({ k: 'order', o: { stock: 0, side: 1, qty: 300, stop: s.px(s.u - 1.1) } }); while (x.sim.minute < m - 6) x.tick(); x.act({ k: 'close', i: 0 }); while (!x.sim.closed) x.tick(); const r = x.result().reviews[0]!; expect(r.straddle).toBeNull(); return { r, text: JSON.stringify(buildDebrief(s, 0, x.result(), x.broker.trades)) }; };
    let n = 0; for (let k = 0; k < 8; k++) { const a = ['a', 'b', 'c'].map(z => play(k, z)); expect(new Set(a.map(z => z.r.process)).size).toBe(1); const kind = a[0]!.r.exit.kind; expect(['cutEarly', 'panic', 'takeEarly']).not.toContain(kind); if (kind !== 'cutGood' && kind !== 'takeGood') continue; n++; for (const z of a) expect(z.text).toContain('の決算の前に手じまった'); } expect(n).toBeGreaterThan(4);
  });
  it('パラレル相場で引き直すと、発表の向きはほぼ半々になる', () => { let up = 0, n = 0; for (let k = 60; k < 64; k++) { const c = day(k), t = new DaySim(c); t.runTo(9999); const s = t.stocks[0]!, r = runParallel(forkSpec(c, s, s.report!.minute, 1), 30); n += 30; up += r.paths.filter(p => p.u[4 + s.report!.res!.open - s.report!.minute]! > 0).length; } expect(up / n).toBeGreaterThan(0.36); expect(up / n).toBeLessThan(0.64); });
  it('パラレル相場でも、飛んだ先で損切りになる。決算またぎが得に見えない', () => { let sum = 0, n = 0, worst = 0; for (let k = 60; k < 72; k++) { const c = day(k), t = new DaySim(c); t.runTo(9999); const s = t.stocks[0]!; for (const side of [1, -1] as const) { const r = runParallel(forkSpec(c, s, s.report!.minute, side), 12); sum += r.avgR; n++; worst = Math.min(worst, ...r.paths.map(p => p.r)); } } expect(worst).toBeLessThan(-2); expect(Math.abs(sum / n)).toBeLessThan(0.25); });
  it('先生は時刻と考え方だけを話し、向きは言わない', () => { const said = new Set<string>(); for (let k = 0; k < 20; k++) { const t = new DaySim(day(k, 2)), s = t.stocks[0]!, c = new Coach(s, 2); t.runTo(9999, () => { if (t.sub !== 5) return; const x = c.onMinute((k % 2) as 0 | 1); if (x && dueIn(s) !== null && /決算/.test(x.text)) said.add(x.text); }); } expect(said.size).toBeGreaterThan(2); for (const t of said) { expect(t).not.toMatch(/上がり|下がり|買い時|売り時|良い決算|悪い決算/); expect(t.length).toBeLessThanOrEqual(45); } });
});

describe('1.7.0 の授業とことば', () => {
  it('2話の書式がほかの授業とそろい、最後まで進められる', () => {
    expect(STAGES_1_7.map(s => s.id)).toEqual(['3-6', '5-6']); const ids = new Set(GLOSSARY.map(g => g.id)); for (const st of STAGES_1_7) {
      expect(STAGES.filter(s => s.id === st.id)).toEqual([st]); expect(PATTERN_IDS).toContain(st.scenario); expect(chars(st.title)).toBeLessThanOrEqual(12); expect(chars(st.teach)).toBeLessThanOrEqual(30); expect(st.intro.length).toBeGreaterThanOrEqual(4); expect(st.intro.length).toBeLessThanOrEqual(7); for (const l of [...st.intro, ...st.outro]) expect(chars(l.text), l.text).toBeLessThanOrEqual(60); expect(st.points).toHaveLength(3); for (const p of st.points) expect(chars(p)).toBeLessThanOrEqual(30); expect(st.goals).toHaveLength(3); for (const t of st.terms) expect(ids.has(t), t).toBe(true);
      const c: DayConfig = { code: 'ST' + st.id, difficulty: st.difficulty, patterns: [st.scenario as PatternId], env: internalEnv('stage'), capital: 3_000_000, lesson: true, report: st.report, growth: st.growth }, x = new Session(init(c, { mode: 'stage' })), s = x.sim.stocks[0]!; expect(!!s.report).toBe(!!st.report); expect(s.spec.company.market === 'growth').toBe(!!st.growth); playBot('textbook', x); expect(buildDebrief(s, 0, x.result(), x.broker.trades).length).toBeGreaterThan(2); }
  });
  it('用語のつながりが切れておらず、つぶやきは25字以内', () => { const ids = GLOSSARY.map(g => g.id); expect(new Set(ids).size).toBe(ids.length); for (const g of GLOSSARY) for (const r of g.related) expect(ids, `${g.id}→${r}`).toContain(r); for (const w of Object.values(RIVAL_LINES)) for (const t of Object.values(w).flat()) expect(chars(t), t).toBeLessThanOrEqual(25); });
});

describe('確認用の見本', () => {
  it('見本の相場では、書いてあるとおりのことが起きる', () => {
    for (const x of SAMPLES) for (const env of [internalEnv(x.code), internalEnv('today')]) {
      const t = new DaySim({ code: x.code, difficulty: x.d, patterns: [x.pat], env, capital: 3_000_000 }), s = t.stocks[0]!; t.runTo(9999); const at = x.t.match(/^\d+:\d+/)?.[0];
      if (x.k === 'up' || x.k === 'down') { const e = s.event!; expect(e.dir, x.code).toBe(x.k === 'up' ? 1 : -1); expect(clock(e.minute)).toBe(at); expect(e.lock).toBeGreaterThan(0); expect(e.peel >= 0).toBe(/はがれる/.test(x.t)); if (/一度寄って/.test(x.t)) { expect(e.open).toBeGreaterThanOrEqual(0); expect(e.open).toBeLessThan(e.lock); } }
      else if (x.k === 'report') { const r = s.report!; expect(clock(r.minute)).toBe(at); expect(r.res!.good, x.code).toBe(/良い数字/.test(x.t)); expect(r.res!.dir, x.code).toBe(/上へ/.test(x.t) ? 1 : -1); expect(r.res!.open > r.minute).toBe(/特別気配/.test(x.t)); }
      else { expect(s.spec.company.market).toBe('growth'); expect(x.t).toContain(s.spec.company.name); }
    }
  });
});
