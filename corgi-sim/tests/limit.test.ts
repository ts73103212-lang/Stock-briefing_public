import { describe, expect, it } from 'vitest';
import { COMPANIES } from '../src/content/companies';
import { PATTERN_IDS, type Difficulty } from '../src/content/types';
import { BOTS, playBot, type BotId } from '../src/engine/bots';
import { DaySim, PATTERN_POOL } from '../src/engine/day';
import { buildDebrief, flowReveal, wasTextbook } from '../src/engine/debrief';
import { internalEnv } from '../src/engine/env';
import { bigNews } from '../src/engine/news';
import { forkSpec, runParallel } from '../src/engine/parallel';
import type { RivalId } from '../src/engine/rivals';
import { hash32, Rng } from '../src/engine/rng';
import { Session, type SessionInit } from '../src/engine/session';
import { BARS, CONT, limitWidth } from '../src/engine/tse';
import type { DayConfig, LimitEvent } from '../src/engine/types';

const cfgOf = (d: Difficulty, k: number, n = 1): DayConfig => { const code = `LM${d}-${k}`, r = new Rng('p' + code); return { code, difficulty: d, patterns: Array.from({ length: n }, () => r.pick(PATTERN_POOL[d])), env: internalEnv(code), capital: 3_000_000 }; };
const init = (cfg: DayConfig, x: Partial<SessionInit> = {}): SessionInit => ({ cfg, mode: 'free', leverage: 1, coach: false, ...x });
interface Hit { cfg: DayConfig; d: Difficulty; e: LimitEvent | null; up: boolean; dn: boolean }
/** 難易度1〜5を260日ずつ、計1300日 */
const DAYS: Hit[] = ([1, 2, 3, 4, 5] as Difficulty[]).flatMap(d => Array.from({ length: 260 }, (_, k) => { const cfg = cfgOf(d, k), s = new DaySim(cfg); s.runTo(9999); const x = s.stocks[0]!; return { cfg, d, e: x.event, up: Math.max(...x.bars.h) >= x.limitUp, dn: Math.min(...x.bars.l) <= x.limitDown }; }));
const EV = DAYS.filter(x => x.e), stuck = (dir: 1 | -1, peeled: boolean) => EV.filter(x => x.e!.dir === dir && x.e!.lock >= 0 && x.e!.peel >= 0 === peeled && (peeled || x.e!.lock < CONT - 10));
const tickTo = (s: Session, m: number, sub = 5) => { while (!s.sim.closed && !(s.sim.minute === m && s.sim.sub === sub)) s.tick(); };
const JP = (x: unknown) => expect(JSON.stringify(x)).not.toMatch(/undefined|NaN|null円|Infinity|\[object/);

describe('値幅制限に届く日の多さ', () => {
  it('1300日で、ストップ高もストップ安も50回前後。入門ではほとんど出ない', () => {
    const up = DAYS.filter(x => x.up).length, dn = DAYS.filter(x => x.dn).length; for (const n of [up, dn]) { expect(n).toBeGreaterThan(28); expect(n).toBeLessThan(76); }
    const by = (d: number) => DAYS.filter(x => x.d === d && (x.up || x.dn)).length; expect(by(1)).toBeLessThan(9); expect(by(2)).toBeLessThan(by(3) + by(4) + by(5)); expect(by(5)).toBeGreaterThan(10);
  });
  it('張り付いたまま引ける日と、途中ではがれる日の両方がある。届かずに終わる発表もある', () => {
    const lock = EV.filter(x => x.e!.lock >= 0), peel = lock.filter(x => x.e!.peel >= 0).length / lock.length; expect(peel).toBeGreaterThan(0.2); expect(peel).toBeLessThan(0.55); expect(EV.some(x => x.e!.lock < 0)).toBe(true); expect(new Set(EV.map(x => x.e!.kind)).size).toBe(2);
  });
  it('何銘柄あっても、一大事は1日に多くて1つ', () => { let n = 0; for (let k = 0; k < 90; k++) { const s = new DaySim(cfgOf(5, 1000 + k, 3)); s.runTo(9999); const e = s.stocks.filter(x => x.event).length; expect(e).toBeLessThanOrEqual(1); n += e; } expect(n).toBeGreaterThan(2); expect(n).toBeLessThan(32); });
});

describe('授業と再現性', () => {
  it('授業では一度も起きず、1円も変わらない（この指紋は、一大事を入れる前の相場と同じ値）', () => {
    let all = ''; for (const id of PATTERN_IDS) for (let k = 0; k < 6; k++) { const s = new DaySim({ code: `LES${k}${id}`, difficulty: (1 + (k % 5)) as Difficulty, patterns: [id], env: internalEnv(id + k), capital: 3e6, lesson: true }); s.runTo(9999); expect(s.stocks[0]!.event).toBeNull(); all += JSON.stringify(s.stocks[0]!.bars); }
    for (const x of EV) { const s = new DaySim({ ...x.cfg, lesson: true }); s.runTo(9999); expect(s.stocks[0]!.event).toBeNull(); }
    expect(hash32(all)).toMatchInlineSnapshot(`1032790954`);
  });
  it('同じ相場コードなら同じように起き、発表の前の値動きには何も表れない', () => {
    for (const x of EV.slice(0, 40)) { const a = new DaySim(x.cfg), b = new DaySim(x.cfg); a.runTo(9999); b.runTo(x.e!.minute - 1); expect(b.stocks[0]!.event).toBeNull(); expect(b.stocks[0]!.news.length).toBeLessThanOrEqual(a.stocks[0]!.news.length - (x.e!.kind === 'ir' ? 1 : 0)); b.runTo(9999); expect(a.stocks[0]!.event).toEqual(x.e); expect(b.stocks[0]!.bars).toEqual(a.stocks[0]!.bars); }
  });
  it('張り付きの途中で中断しても、続きから同じ相場になる', () => {
    for (const x of [stuck(1, true)[0]!, stuck(-1, false)[0]!]) { const a = new Session(init(x.cfg)); tickTo(a, x.e!.lock + 1, 2); a.act({ k: 'order', o: { stock: 0, side: x.e!.dir, qty: 100 } }); a.tick(); const b = Session.resume(JSON.parse(JSON.stringify(a.save()))); while (!a.sim.closed) { a.tick(); b.tick(); } expect(b.sim.stocks[0]!.bars).toEqual(a.sim.stocks[0]!.bars); expect(b.broker.realized).toBe(a.broker.realized); expect(b.broker.trades.length).toBe(a.broker.trades.length); }
  });
  it('パラレル相場: まだ起きていない一大事は、引き直すとふだんと同じまれさに戻る', () => {
    let again = 0, n = 0; for (const x of EV.filter(y => y.e!.kind === 'ir' && y.e!.minute > 60).slice(0, 12)) for (let k = 0; k < 6; k++) { const s = new DaySim({ ...x.cfg, reseedAt: 40, reseed: 'p' + k }); s.runTo(9999); n++; if (s.stocks[0]!.event) again++; } expect(again / n).toBeLessThan(0.4);
    for (const x of [stuck(1, false)[0]!, stuck(-1, true)[0]!]) { const s = new DaySim(x.cfg); s.runTo(9999); const k = s.stocks[0]!; for (const d of k.decisions.filter(z => z.id.startsWith('limit_'))) { const r = runParallel(forkSpec(x.cfg, k, d.minute, d.dir), 8); for (const p of r.paths) { expect(Number.isFinite(p.r)).toBe(true); expect(p.u.every(Number.isFinite)).toBe(true); } } }
  });
});

describe('張り付きと特別気配の約定', () => {
  it('一大事の日も、ローソク足は値幅制限と刻みを守り、張り付きの間は制限いっぱいの値段だけになる', () => {
    for (const x of EV) { const s = new DaySim(x.cfg); const k = s.stocks[0]!, e = x.e!; while (!s.closed) { s.step(); if (k.pin) { const b = k.board(6); expect(b.every(r => r.side === (k.pin > 0 ? -1 : 1))).toBe(true); expect(new Set(b.map(r => r.price)).size).toBe(b.length); expect(b.every(r => Number.isFinite(r.size) && r.size >= 100)).toBe(true); expect(k.pin > 0 ? k.lockedUp : k.lockedDown).toBe(true); } }
      const b = k.bars, lim = e.dir > 0 ? k.limitUp : k.limitDown; expect(b.c.length).toBe(BARS); expect(Math.max(...b.h)).toBeLessThanOrEqual(k.limitUp); expect(Math.min(...b.l)).toBeGreaterThanOrEqual(k.limitDown); expect(k.limitUp - k.spec.prevClose).toBeLessThanOrEqual(limitWidth(k.spec.prevClose) + 1e-6);
      if (e.lock >= 0) { const to = e.peel < 0 ? BARS : e.peel; for (let i = e.lock; i < to; i++) expect(b.c[i]).toBe(lim); if (e.peel < 0) expect(k.last).toBe(lim); else expect(k.last).not.toBe(e.dir > 0 ? Infinity : 0); } expect(b.v.every(v => Number.isFinite(v) && v >= 0)).toBe(true); }
  });
  it('張り付いた側へは待たされ、はがれた瞬間に約定する。反対側へは制限いっぱいの値段で約定する', () => {
    for (const dir of [1, -1] as const) for (const x of stuck(dir, true).slice(0, 6)) {
      const e = x.e!, s = new Session(init(x.cfg)), k = s.sim.stocks[0]!, lim = dir > 0 ? k.limitUp : k.limitDown; tickTo(s, e.lock); s.act({ k: 'order', o: { stock: 0, side: dir, qty: 100 } }); expect(s.broker.pending.length).toBe(1); tickTo(s, e.peel - 1); expect(s.broker.trades.length).toBe(0); while (!s.broker.trades.length && !s.sim.closed) s.tick(); expect(s.broker.trades[0]!.entries[0]!.m).toBeLessThanOrEqual(e.peel + 1);
      const o = new Session(init(x.cfg)); tickTo(o, e.lock); o.act({ k: 'order', o: { stock: 0, side: -dir as 1 | -1, qty: 100 } }); expect(o.broker.trades[0]!.entries[0]!.price).toBe(lim);
    }
  });
  it('逆側に持っていると、特別気配と張り付きの間は損切りが発動しない。張り付いて引ければ終値で決済される', () => {
    let forced = 0, slipped = 0;
    for (const dir of [1, -1] as const) for (const x of [...stuck(dir, false), ...stuck(dir, true)].filter(y => y.e!.kind === 'ir').slice(0, 40)) {
      const e = x.e!, s = new Session(init(x.cfg)), k = s.sim.stocks[0]!, side = -dir as 1 | -1; tickTo(s, e.minute - 1); s.act({ k: 'order', o: { stock: 0, side, qty: 100, stop: k.px(k.toU(k.last) + dir * 1.1) } }); if (!s.broker.pos.size) continue;
      while (!s.sim.closed) { const n = s.broker.pos.size; s.tick(); if (!s.sim.closed && (k.quoting || k.pin)) expect(s.broker.pos.size).toBe(n); } const t = s.broker.trades[0]!, q = t.exits[t.exits.length - 1]!; expect(s.broker.pos.size).toBe(0); expect(Number.isFinite(t.pnl)).toBe(true);
      if (q.why === 'close') { forced++; expect(q.price).toBe(k.last); if (e.peel < 0) expect(q.price).toBe(dir > 0 ? k.limitUp : k.limitDown); } else if (e.open >= 0 && q.m >= e.open) { slipped++; expect(side * (t.stop0! - q.price)).toBeGreaterThan(0); }
    }
    expect(forced).toBeGreaterThan(5); expect(slipped).toBeGreaterThan(3);
  });
  it('相手もボットも、一大事の日に止まらず、建玉を残さない', () => {
    const days = [...stuck(1, false).slice(0, 3), ...stuck(-1, false).slice(0, 3), ...stuck(1, true).slice(0, 2), ...stuck(-1, true).slice(0, 2)], fine = (b: Session['broker']) => { expect(b.pos.size).toBe(0); expect(b.pending.length).toBe(0); expect(b.trades.every(t => !t.open && Number.isFinite(t.pnl))).toBe(true); expect(Number.isFinite(b.equity)).toBe(true); };
    for (const x of days) { for (const id of Object.keys(BOTS) as BotId[]) { const s = new Session(init(x.cfg)), r = playBot(id, s); fine(s.broker); JP(r.total); for (const v of s.rivals) fine(v.broker); expect(r.judgement).toBeGreaterThanOrEqual(0); expect(r.judgement).toBeLessThanOrEqual(100); }
      for (const foe of ['mirai', 'daisuke', 'kuro', 'frank', 'daniele'] as RivalId[]) { const s = new Session(init(x.cfg, { mode: 'battle', battle: { foe, day: 0, days: 1, key: foe, short: true } })); while (!s.sim.closed) { s.tick(); s.events.length = 0; } fine(s.rivals[0]!.broker); JP(s.rivalScores()); } }
  });
});

describe('発表の文と解説', () => {
  it('どの会社でも文が組み立ち、先の値動きをほのめかさず、朝のニュースと食い違わない', () => {
    const r = new Rng('news'); for (const c of COMPANIES) for (const dir of [1, -1] as const) for (let k = 0; k < 14; k++) { const b = bigNews(r, c, dir, 100, 1200, 1200 + dir * 300, []); JP(b); expect(b.news.title.startsWith(c.name)).toBe(true); expect(b.news.title + b.news.body).not.toMatch(/ストップ高|ストップ安|張り付|急騰|急落|特別気配/); expect(Math.sign(b.news.surprise)).toBe(dir); expect(b.news.title.length).toBeLessThan(46); expect(b.news.body.length).toBeLessThan(110); }
    const had = [{ minute: -1, kind: 'earnings' as const, scope: 'stock' as const, surprise: 0.5, tone: 1 as const, title: '', body: '' }]; for (const c of COMPANIES) for (const dir of [1, -1] as const) for (let k = 0; k < 8; k++) expect(bigNews(r, c, dir, 100, 1200, 1200 + dir * 300, had).news.kind).not.toBe('revision');
  });
  it('一大事の日の解説は、何が起きたかと教訓を伝え、分かれ道が途中でも壊れない', () => {
    const ways: [string, (e: LimitEvent) => number, number][] = [['前から', e => e.minute - 2, 1], ['前から', e => e.minute - 2, -1], ['後から', e => (e.open >= 0 ? e.open + 2 : e.lock + 1), 1], ['後から', e => (e.open >= 0 ? e.open + 2 : e.lock + 1), -1], ['見送り', () => -1, 0]];
    let gone = 0, luck = 0, shut = 0; for (const x of EV) for (const [, at, side] of ways) {
      const e = x.e!, s = new Session(init(x.cfg)), k = s.sim.stocks[0]!; if (side) { tickTo(s, Math.max(1, at(e))); s.act({ k: 'order', o: { stock: 0, side: side as 1 | -1, qty: 300, stop: k.px(k.toU(k.last) - side * 0.45) } }); } while (!s.sim.closed) s.tick();
      const cards = buildDebrief(k, 0, s.result(), s.broker.trades), all = JSON.stringify(cards); JP(cards); expect(cards[0]!.kind).toBe('truth'); expect(cards[cards.length - 1]!.kind).toBe('lesson'); expect(cards.some(c => c.kind === 'fork')).toBe(true); expect(cards.some(c => c.kind === 'watch')).toBe(s.result().watch); expect(flowReveal(k).every(f => f.bins.every(Number.isFinite))).toBe(true);
      const head = cards[0]! as { title: string; text: string; textbook: boolean | null }; if (e.kind === 'ir') { expect(head.title).toContain('突発のIR'); expect(head.text).toContain(e.title); expect(wasTextbook(k)).toBe(false); expect(head.textbook).toBe(false); } if (e.lock >= 0) expect(head.text).toContain(e.dir > 0 ? 'ストップ高' : 'ストップ安');
      if (/逆風になった/.test(all)) gone++; if (/味方した/.test(all)) luck++; if (/手じまえなかった|翌日へ持ち越し/.test(all)) shut++;
      for (const c of cards) if (c.kind === 'trade') for (const a of c.alts) expect(Math.abs(a.pnl)).toBeLessThan(300 * limitWidth(k.spec.prevClose) * 2.2);
    }
    expect(gone).toBeGreaterThan(20); expect(luck).toBeGreaterThan(20); expect(shut).toBeGreaterThan(8);
  });
});
