import { beforeEach, describe, expect, it } from 'vitest';
import { CHAPTERS, chapterOf, PATH, STAGES } from '../src/content/stages';
import { GLOSSARY } from '../src/content/glossary';
import { miniCode, readMini } from '../src/game/mini';
import { freshSave, migrate, type Experience, type SaveData } from '../src/game/save';
import { courseOf, finishSession, judgeGoal, nextStage, onboard, recordInit, resetAll, save, stageInit, stageOpen, update } from '../src/game/store';
import { ENGINE, Session } from '../src/engine/session';
import { preBoard } from '../src/engine/preopen';
import { internalEnv } from '../src/engine/env';

const open = () => PATH.filter(x => stageOpen(save.value, x)).map(x => x.id), done = (...ids: string[]) => update(s => { for (const id of ids) s.stages = { ...s.stages, [id]: { stars: [true, false, false], best: 50, plays: 1 } }; });
const ZERO = ['0-1', '0-2', '0-3', '0-4'], ch = (...n: number[]) => PATH.filter(x => n.includes(x.chapter)).map(x => x.id);
beforeEach(() => resetAll());

describe('決算とグロースの授業', () => {
  it('題材の話だけに、決算の予定とグロースの会社が出る。日誌からやり直しても同じ条件になる', () => {
    onboard('pro'); for (const st of STAGES) { const i = stageInit(st), s = new Session(i).sim.stocks[0]!; expect(!!s.report, st.id).toBe(st.id === '3-6'); expect(s.spec.company.market === 'growth', st.id).toBe(st.id === '5-6'); }
    for (const id of ['3-6', '5-6', '2-6', '1-1']) { const st = STAGES.find(x => x.id === id)!, i = stageInit(st), x = new Session(i); while (!x.sim.closed) x.tick(); finishSession(x); const r = save.value.records[0]!, again = recordInit(r)!; expect(r.e).toBe(ENGINE); expect(again.cfg, id).toEqual(i.cfg); expect(!!again.cash).toBe(!!i.cash); expect(new Session(again).sim.stocks[0]!.report?.minute).toBe(x.sim.stocks[0]!.report?.minute); }
  });
});

describe('授業の順番', () => {
  it('並びは章と番号の順。はじめの30話は、控えの都合で配列の頭から動かさない', () => {
    expect(PATH.map(x => x.id)).toEqual([...PATH.map(x => x.id)].sort()); expect(STAGES.slice(0, 30).map(x => x.id)).toEqual([1, 2, 3, 4, 5, 6].flatMap(c => [1, 2, 3, 4, 5].map(n => `${c}-${n}`))); expect(STAGES.slice(30).map(x => x.id)).toEqual([...ZERO, '2-6', '3-6', '5-6']);
    for (const x of STAGES) { expect(chapterOf(x.chapter).no).toBe(x.chapter); for (const t of x.terms) expect(GLOSSARY.some(g => g.id === t), `${x.id} ${t}`).toBe(true); } expect(CHAPTERS.map(c => c.no)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
  it.each([['new', 1, []], ['some', 3, ch(1, 2)], ['pro', 4, ch(1, 2, 3)]] as [Experience, number, string[]][])('%s: 0章 → 第%i章から。飛ばした章は0章のあとに開き、先は1話ずつ', (exp, from, skipped) => {
    onboard(exp); expect(open()).toEqual(['0-1']); done('0-1'); expect(open()).toEqual(['0-1', '0-2']); done('0-2', '0-3', '0-4');
    const first = `${from}-1`; expect(open()).toEqual([...ZERO, ...skipped, first]); expect(nextStage.value!.id).toBe(first); done(first); expect(nextStage.value!.id).toBe(`${from}-2`); expect(open()).not.toContain(`${from}-3`);
    // 始まる章から最後まで終えると、次は飛ばした章をすすめる
    done(...courseOf(save.value).filter(x => x.chapter >= from).map(x => x.id)); expect(nextStage.value?.id).toBe(skipped[0]); done(...skipped); expect(nextStage.value).toBeNull();
  });
  it('新しく始めた人は、足した話も順番に入る。章の終わりの次は、次の章', () => { onboard('new'); const C = courseOf(save.value).map(x => x.id); expect(C[C.indexOf('0-4') + 1]).toBe('1-1'); expect(C[C.indexOf('2-5') + 1]).toBe('2-6'); expect(C[C.indexOf('2-6') + 1]).toBe('3-1'); });
  it('経験を上げると始まる章が進み、下げても開いた章は閉じない', () => { onboard('new'); done(...ZERO); expect(open()).toEqual([...ZERO, '1-1']); onboard('pro'); expect(open()).toEqual([...ZERO, ...ch(1, 2, 3), '4-1']); onboard('new'); expect(open()).toContain('3-5'); });
});
describe('前の版から遊んでいる人', () => {
  const old = (top: Experience, stages: string[]): SaveData => { const { openCh, must, ...s } = freshSave(); void openCh; void must; return migrate({ ...s, onboarded: true, exp: top, top, stages: Object.fromEntries(stages.map(i => [i, { stars: [true, true, true], best: 90, plays: 1 }])) })!; };
  it('開いていた章は閉じず、0章は必修にならない。すすめる順番では、足した話と0章は最後', () => {
    const p = old('pro', []); expect(p.must).toBe(false); expect(STAGES.every(x => stageOpen(p, x))).toBe(true); expect(courseOf(p)[0]!.id).toBe('1-1'); expect(courseOf(p).slice(-4).map(x => x.id)).toEqual(ZERO);
    const s = old('some', []); expect(PATH.filter(x => stageOpen(s, x)).map(x => x.id)).toEqual([...ZERO, ...ch(1, 2, 3), '4-1']); const n = old('new', ['1-1', '1-2']); expect(PATH.filter(x => stageOpen(n, x)).map(x => x.id)).toEqual([...ZERO, '1-1', '1-2', '1-3']);
  });
  it('2-5まで終えていれば、足した2-6を飛ばして3-1へ進める', () => { const s = old('new', STAGES.slice(0, 10).map(x => x.id)), O = (id: string) => stageOpen(s, STAGES.find(x => x.id === id)!); expect([O('2-6'), O('3-1'), O('3-2')]).toEqual([true, true, false]); });
  it('はじめる前だった記録は、新しい決まりで始まる', () => { const { openCh, must, ...s } = freshSave(); void openCh; void must; expect(migrate(s)!.must).toBe(true); });
  it('短い控えにも入る。前の版の控えは、開いていた章をそのまま開く', () => { onboard('some'); done(...ZERO, '2-6'); const b = readMini(miniCode(save.value))!; expect([b.openCh, b.must]).toEqual([2, true]); expect(Object.keys(b.stages).sort()).toEqual([...ZERO, '2-6']); });
});
describe('寄り付き前', () => {
  const make = (code: string, d: 1 | 2 | 3 = 3) => new Session({ cfg: { code, difficulty: d, patterns: ['range', 'gap_fill', 'trend_up'], env: internalEnv(code), capital: 3_000_000 }, mode: 'free', leverage: 1, coach: false } as never);
  it('気配は寄り値の近く。たいてい少しずれ、ずれる向きに偏りがない', () => {
    let up = 0, n = 0, far = 0, same = 0; for (let i = 0; i < 150; i++) { const s = make('PRE-' + i), q = s.sim.stocks.map(x => x.last); expect(s.sim.minute).toBe(-1); s.tick(); s.sim.stocks.forEach((x, k) => { if (x.openAt) return; const o = x.px(x.spec.setup.gap); if (q[k] === o) { same++; return; } n++; if (q[k]! > o) up++; far = Math.max(far, Math.abs(x.toU(q[k]!) - x.spec.setup.gap)); }); }
    expect(same / (n + same)).toBeLessThan(0.3); expect(up / n).toBeGreaterThan(0.42); expect(up / n).toBeLessThan(0.58); expect(far).toBeLessThan(1);
  });
  it('気配の板: 上に売り、下に買いが並び、気配の値段には両方が出る', () => { for (let i = 0; i < 60; i++) { const s = make('PB-' + i); for (const x of s.sim.stocks) { const b = preBoard(x), at = b.rows.findIndex(r => r.at); expect(b.rows[at]!.price).toBe(x.last); b.rows.forEach((r, k) => { if (k) expect(r.price).toBeLessThan(b.rows[k - 1]!.price); expect(r.sell > 0).toBe(k <= at); expect(r.buy > 0).toBe(k >= at); expect(r.price).toBeLessThanOrEqual(x.limitUp); expect(r.price).toBeGreaterThanOrEqual(x.limitDown); }); expect(preBoard(x)).toEqual(b); } } });
  it('成行は寄り付きの値段で約定し、取り消せば何も起きない。途中保存からも同じに戻る', () => {
    const s = make('ORD-1'), q = (i: number) => s.sim.stocks[i]!; s.act({ k: 'order', o: { stock: 0, side: 1, qty: 100, stop: q(0).last - 40, target: q(0).last + 60 } }); s.act({ k: 'order', o: { stock: 1, side: 1, qty: 100 } }); s.act({ k: 'order', o: { stock: 2, side: 1, qty: 100, price: q(2).last * 0.8 } });
    expect(s.broker.pending).toHaveLength(3); expect(s.broker.trades).toHaveLength(0); expect(s.broker.wallet).toBeLessThan(3_000_000); s.act({ k: 'cancel', id: s.broker.pending[1]!.id });
    const back = Session.resume(JSON.parse(JSON.stringify(s.save()))); for (const x of [s, back]) for (let i = 0; i < 200; i++) x.tick(); expect(s.broker.trades.map(t => t.stock)).toEqual([0]); const e = s.broker.trades[0]!.entries[0]!; expect([e.m, e.at]).toEqual([0, -1]); expect(e.price - e.stop!).toBeGreaterThan(0); expect(back.broker.trades[0]!.entries[0]).toEqual(e); expect(s.broker.pending).toHaveLength(1); expect(back.broker.equity).toBe(s.broker.equity);
  });
  it('寄り付き前の注文は「寄り付きから◯分は注文しない」に数える。あとで約定しても同じ', () => {
    const wait = { id: 'wait', minutes: 15, text: '' } as const, pre = { id: 'pre_order', text: '' } as const; let late = 0;
    for (let i = 0; i < 40 && !late; i++) { const s = make('LATE-' + i), x = s.sim.stocks[0]!; s.act({ k: 'order', o: { stock: 0, side: 1, qty: 100, price: x.px(x.toU(x.last) - 0.35) } }); while (!s.sim.closed) s.tick(); const e = s.broker.trades[0]?.entries[0]; if (!e || e.m < 15) continue; late++; expect(e.at).toBe(-1); expect(judgeGoal(wait, s)).toBe(false); expect(judgeGoal(pre, s)).toBe(true); }
    expect(late).toBe(1); const s = make('NONE'); while (!s.sim.closed) s.tick(); expect([judgeGoal(wait, s), judgeGoal(pre, s)]).toEqual([true, false]);
  });
  it('寄り付き前の成行は、飛び乗りに数えない', () => { for (let i = 0; i < 60; i++) { const s = make('CH-' + i); for (const x of s.sim.stocks) s.act({ k: 'order', o: { stock: x.idx, side: 1, qty: 100, stop: x.last * 0.98 } }); while (!s.sim.closed) s.tick(); for (const r of s.result().reviews) if (r.entry.chase) expect(s.sim.stocks.some(x => x.openAt)).toBe(true); } });
  it('差金決済の授業は、信用取引が開いている人でも現物だけ', () => { onboard('pro'); expect(stageInit(STAGES.find(x => x.id === '2-6')!).cash).toBe(true); expect(stageInit(STAGES[0]!).cash).toBeUndefined(); });
});
