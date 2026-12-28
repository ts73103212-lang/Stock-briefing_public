import { beforeEach, describe, expect, it } from 'vitest';
import { ITEMS, itemById } from '../src/content/items';
import { PATH, STAGES } from '../src/content/stages';
import { MISSIONS } from '../src/content/achievements';
import type { Difficulty } from '../src/content/types';
import { playBot } from '../src/engine/bots';
import { parseEnv } from '../src/engine/env';
import { Session, type SessionInit } from '../src/engine/session';
import { ANSWERS, drillScore, makeDrill } from '../src/game/drill';
import { itemState } from '../src/game/entitlements';
import { exportCode, freshSave, importCode, migrate, START_ACCOUNT } from '../src/game/save';
import { beginSession, buy, codeInit, dailyInit, dailyOpen, judgeGoal, recordInit, finishSession, freeInit, level, nextStage, onboard, progress, replaceSave, rescue, save, setting, stageInit, stageOpen, today, toasts, update, visit, weakPatterns } from '../src/game/store';

const fresh = () => { replaceSave(freshSave()); toasts.value = []; };
beforeEach(fresh);
const playBot2 = (id: Parameters<typeof playBot>[0], i: SessionInit) => { const x = new Session(i); playBot(id, x); return x; };

describe('保存データ', () => {
  it('バックアップを書き出して読み戻すと、記録が同じになる（日本語を含む）', () => {
    onboard('some'); finishSession(playBot2('textbook', freeInit('BK-1', 2, 1))); const code = exportCode(save.value), back = importCode(code)!; expect(back.records).toEqual(save.value.records); expect(back.xp).toBe(save.value.xp); expect(back.owned).toEqual(save.value.owned);
    expect(importCode(code.slice(0, -9))).toBeNull(); expect(importCode(code.replace('CORGI1', 'CORGI9'))).toBeNull(); expect(importCode('')).toBeNull(); expect(importCode('  ' + code.replace(/(.{60})/g, '$1\n') + ' ')!.xp).toBe(back.xp);
  });
  it('壊れた値や知らない項目があっても、初期値で補って開ける', () => {
    const s = migrate({ v: 1, xp: 120, bones: 'たくさん', stages: null, settings: { sound: false }, records: 'x', account: Infinity, 謎: 1 })!; const f = freshSave();
    expect(s.xp).toBe(120); expect(s.bones).toBe(f.bones); expect(s.records).toEqual([]); expect(s.account).toBe(f.account); expect(s.settings.sound).toBe(false); expect(s.settings.speed).toBe(f.settings.speed); expect(migrate({ v: 9, xp: 1 })).toBeNull(); expect(migrate(null)).toBeNull();
  });
});

describe('進行と報酬', () => {
  it('初めての人は0-1だけが開き、修了すると順に開いて機能が増える', () => {
    onboard('new'); expect(STAGES.filter(s => stageOpen(save.value, s)).map(s => s.id)).toEqual(['0-1']); expect(save.value.features).toEqual([]);
    for (const st of PATH.slice(0, 9)) { expect(nextStage.value!.id).toBe(st.id); const o = finishSession(playBot2('textbook', stageInit(st))); expect(o.firstClear).toBe(true); expect(o.goals!.length).toBe(3); }
    expect(save.value.features).toContain('free'); expect(save.value.features).toContain('daily'); expect(nextStage.value!.id).toBe('2-1'); expect(save.value.account).toBe(START_ACCOUNT);
  });
  it('今日の相場の損益は口座に正確に反映され、フリー・授業・復習では動かない', () => {
    onboard('pro'); const x = playBot2('churn', dailyInit(3)), sum = x.broker.trades.reduce((a, t) => a + t.pnl, 0); finishSession(x); expect(sum).not.toBe(0); expect(save.value.account).toBe(Math.round(START_ACCOUNT + sum)); const a = save.value.account;
    finishSession(playBot2('churn', stageInit(STAGES[0]!))); expect(save.value.account).toBe(a); finishSession(playBot2('churn', freeInit('AC-1', 3, 1))); expect(save.value.account).toBe(a); finishSession(playBot2('churn', { ...freeInit('AC-2', 3, 1), mode: 'replay', assisted: true })); expect(save.value.account).toBe(a);
  });
  it('答えを知った復習では、ごほうびも成績記録も増やせない', () => {
    onboard('some'); const i = freeInit('RP-1', 2, 1); finishSession(playBot2('textbook', i)); const n = save.value.records.length, before = save.value.xp, sess = save.value.stats.sessions; const o = finishSession(playBot2('textbook', { ...i, mode: 'replay', assisted: true })); expect(save.value.records.length).toBe(n); expect(save.value.stats.sessions).toBe(sess); expect(save.value.xp - before).toBe(o.reward.xp); expect(o.reward.xp).toBeLessThanOrEqual(15);
  });
  it('今日の相場は同じ日なら同じ内容で、記録に残るのは1回目だけ', () => {
    onboard('some'); const a = dailyInit(2), b = dailyInit(2); expect(a.cfg.patterns).toEqual(b.cfg.patterns); expect(a.assisted).toBe(false); finishSession(playBot2('watcher', a)); expect(save.value.daily.date).toBe(today()); expect(dailyInit(2).assisted).toBe(true); expect(save.value.stats.dailyDone).toBe(1); finishSession(playBot2('textbook', dailyInit(2))); expect(save.value.stats.dailyDone).toBe(1);
  });
  it('来訪ボーナスは1日1回。1日空いても連続は続き、長く空くと1から', () => {
    onboard('new'); expect(save.value.login.streak).toBe(1); expect(visit()).toBeNull(); const back = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return today(d); };
    update(s => { s.login = { last: back(2), streak: 4 }; }); expect(visit()!.days).toBe(2); expect(save.value.login.streak).toBe(5); update(s => { s.login = { last: back(9), streak: 5 }; }); expect(visit()!.days).toBe(9); expect(save.value.login.streak).toBe(1);
  });
  it('ミッションは3つで種類が重ならず、達成の報酬は1度だけ', () => {
    onboard('new'); const ids = save.value.missions.ids, kinds = ids.map(i => MISSIONS.find(m => m.id === i)!.kind); expect(ids.length).toBe(3); expect(new Set(kinds).size).toBe(3); expect(kinds).not.toContain('drill'); expect(kinds).not.toContain('daily');
    const m = MISSIONS.find(x => x.id === ids[0])!, b0 = save.value.bones; for (let k = 0; k < m.need + 4; k++) update(s => progress(s, m.kind)); expect(save.value.bones).toBe(b0 + m.bones);
  });
  it('買い物は骨コインの範囲だけ。二重に買えず、口座が減っても再起できる', () => {
    onboard('new'); const i = ITEMS.find(x => itemState(save.value, x, 1, 5).state === 'buy')!; update(s => { s.bones = i.price - 1; }); expect(buy(i)).toBe(false); update(s => { s.bones = i.price + 5; }); expect(buy(i)).toBe(true); expect(save.value.bones).toBe(5); expect(save.value.equip[i.slot]).toBe(i.id); update(s => { s.bones = 99999; }); expect(buy(i)).toBe(false);
    update(s => { s.account = 1000; }); rescue(); expect(save.value.account).toBe(START_ACCOUNT); expect(itemById('hat_top')).toBeTruthy();
  });
  it('設定変更は保存される', () => { onboard('pro'); setting('colors', 'us'); expect(save.value.settings.colors).toBe('us'); });
  it('すべての授業を最後まで進められる', () => {
    onboard('new'); for (const st of PATH) { expect(stageOpen(save.value, st), st.id).toBe(true); finishSession(playBot2('textbook', stageInit(st))); } expect(nextStage.value).toBeNull(); expect(Object.keys(save.value.stages).length).toBe(STAGES.length); expect(save.value.features.length).toBeGreaterThanOrEqual(9); expect(level.value.level).toBeGreaterThan(8);
  });
});

describe('先読み道場', () => {
  it('どの難しさでも出題でき、見込みは確率の範囲に入る', () => {
    for (const d of [1, 2, 3, 4] as Difficulty[]) for (let k = 0; k < 8; k++) { const q = makeDrill(`T${d}${k}`, d); expect(q.decision.p).toBeGreaterThan(0.05); expect(q.decision.p).toBeLessThan(0.95); expect(q.decision.question.length).toBeGreaterThan(5); expect(q.sim.stocks[0]!.bars.c.length).toBeLessThanOrEqual(q.m + 1); }
  });
  it('正しい見込みを選べば高得点、逆なら低得点', () => { for (const p of [0.25, 0.41, 0.5, 0.62, 0.75]) { const best = ANSWERS.map((_, i) => drillScore(i, p).pts); expect(Math.max(...best)).toBeGreaterThan(85); expect(best[p > 0.5 ? 0 : 4]!).toBeLessThan(60); } });
  it('点の低い型ほど苦手として先に並ぶ', () => { update(s => { const z = { tb: 1, bt: 0, pnl: 0, drills: 0, hits: 0 }; s.patterns = { range: { ...z, n: 2, sumJ: 160 }, breakout: { ...z, n: 2, sumJ: 80 } }; }); expect(weakPatterns(save.value).map(x => x.id)).toEqual(['breakout', 'range']); });
});

describe('市況データ', () => {
  const now = Date.parse('2030-01-10');
  it('正しい形だけを受け取り、古い・壊れたデータは使わない', () => {
    const ok = { asOf: '2030-01-09', trend: 1, vol: 2, sectors: { semi: 2, bank: -9, 謎: 1 }, notes: ['a', 3, 'b'] }; const e = parseEnv(ok, now)!; expect(e.trend).toBe(1); expect(e.sectors).toEqual({ semi: 2, bank: -2 }); expect(e.notes).toEqual(['a', 'b']);
    for (const bad of [null, 'x', {}, { ...ok, asOf: '2029-12-01' }, { ...ok, asOf: '2030-03-01' }, { ...ok, trend: 'up' }, { ...ok, vol: NaN }]) expect(parseEnv(bad, now)).toBeNull();
  });
});

describe('点検で見つかった不具合の再発防止', () => {
  it('同じ取引を二度清算しても、報酬・記録・口座は1回分だけ', () => {
    onboard('pro'); const x = playBot2('churn', { ...freeInit('TW-1', 3, 1), mode: 'daily' }), a = finishSession(x), k = () => { const s = save.value; return [s.xp, s.bones, s.account, s.records.length, s.stats.sessions]; }, was = k();
    expect(finishSession(x)).toBe(a); expect(k()).toEqual(was);
  });
  it('終わった一日は、保存した操作から同じ成績で開き直せる', () => {
    onboard('pro'); const x = playBot2('textbook', freeInit('RE-1', 3, 3)); finishSession(x); const L = JSON.parse(JSON.stringify(save.value.last!)) as NonNullable<typeof save.value.last>, y = Session.resume(L.s);
    expect(y.sim.closed).toBe(true); expect(y.result().judgement).toBe(x.result().judgement); expect(y.broker.realized).toBe(x.broker.realized); expect(y.rivalScores().map(r => r.pnlPct)).toEqual(x.rivalScores().map(r => r.pnlPct));
    beginSession(freeInit('RE-2', 3, 1)); expect(save.value.last).toBeNull();
  });
  it('今日の相場は、始めた時点で本番を使ったことになる', () => {
    onboard('some'); const a = dailyInit(2); expect(a.assisted).toBe(false); beginSession(a); expect(dailyOpen()).toBe(false); expect(dailyInit(2).assisted).toBe(true); finishSession(playBot2('watcher', a)); expect(save.value.daily.date).toBe(today());
  });
  it('前の日に始めた「今日の相場」を翌日に終えても、今日の分は残る', () => {
    onboard('some'); const a = dailyInit(2); a.cfg = { ...a.cfg, code: 'DAY-2020-01-06' }; finishSession(playBot2('watcher', a)); expect(dailyOpen()).toBe(true); expect(save.value.daily.days).toContain('2020-01-06');
  });
  it('授業は始めるたびに別の一日になり、下見ができない', () => { onboard('new'); const a = stageInit(STAGES[0]!); beginSession(a); expect(stageInit(STAGES[0]!).cfg.code).not.toBe(a.cfg.code); });
  it('3銘柄の日の損益は、型ごとに分けて数える（合計が一日の損益に合う）', () => {
    onboard('pro'); const x = playBot2('churn', freeInit('MU-1', 3, 3)); finishSession(x); const P = Object.values(save.value.patterns), sum = P.reduce((a, p) => a + p!.pnl, 0); expect(P.length).toBe(3); expect(Math.round(sum)).toBe(Math.round(x.broker.realized));
    for (const p of P) if (p!.n) expect(p!.sumJ / p!.n).toBeLessThanOrEqual(100);
  });
  it('日誌の一日は、そのまま同じ値動きで作り直せる', () => {
    onboard('pro'); const x = playBot2('watcher', freeInit('SAMEDAY', 4, 3)); finishSession(x); const y = playBot2('watcher', recordInit(save.value.records[0]!)!); expect(y.sim.stocks.map(s => s.bars.c)).toEqual(x.sim.stocks.map(s => s.bars.c));
    expect(codeInit('SAMEDAY', 1, 1)!.cfg.difficulty).toBe(4); expect(codeInit('DAY-2020-01-06', 1, 1)).toBeNull(); expect(codeInit('ST1-1-ABCD', 1, 1)).toBeNull(); expect(codeInit('フランク', 1, 1)!.assisted).toBe(true);
  });
  it('売買しなかった日に「飛び乗りをしない」は数えず、「待つ」は数える', () => {
    onboard('some'); const x = playBot2('watcher', stageInit(STAGES[4]!)); expect(judgeGoal({ id: 'no_chase', text: '' }, x)).toBe(false); expect(judgeGoal({ id: 'wait', minutes: 15, text: '' }, x)).toBe(true);
  });
});
