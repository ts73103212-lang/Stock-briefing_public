import { describe, expect, it } from 'vitest';
import type { Difficulty, PatternId } from '../src/content/types';
import { PATTERN_IDS } from '../src/content/types';
import { playBot, type BotId } from '../src/engine/bots';
import { PATTERN_POOL } from '../src/engine/day';
import { buildDebrief, flowReveal } from '../src/engine/debrief';
import { internalEnv } from '../src/engine/env';
import { runParallel } from '../src/engine/parallel';
import { ENGINE, Session, type SessionInit } from '../src/engine/session';
import { levelOf, sessionReward, xpForLevel } from '../src/game/economy';

const init = (code: string, p: PatternId, d: Difficulty = 2): SessionInit => ({ cfg: { code, difficulty: d, patterns: [p], env: internalEnv(code), capital: 3_000_000 }, mode: 'free', leverage: 1, coach: true });
const avg = (id: BotId, n = 60) => { let xp = 0, j = 0, bones = 0; for (let k = 0; k < n; k++) { const d = (1 + (k % 4)) as Difficulty, pool = PATTERN_POOL[d]; const s = playBot(id, new Session(init('E' + k, pool[k % pool.length]!, d))); const r = sessionReward(s, 1, false); xp += r.xp; bones += r.bones; j += s.judgement; } return { xp: xp / n, j: j / n, bones: bones / n }; };

describe('公平さと報酬の設計', () => {
  it('無謀な攻略は、計画的な売買より必ず効率が悪い', () => {
    const good = avg('textbook'); for (const bad of ['yolo', 'chaser', 'nanpin', 'random', 'churn'] as BotId[]) { const b = avg(bad, 40); expect(b.xp, bad).toBeLessThan(good.xp * 0.45); expect(b.bones, bad).toBeLessThan(good.bones * 0.45); expect(b.j, bad).toBeLessThan(good.j - 25); }
    const w = avg('watcher', 30); expect(w.xp).toBeLessThan(good.xp * 0.5); expect(w.j).toBeGreaterThan(50);
  });
  it('誰がどう売買しても、相場そのものは変わらない', () => {
    const a = new Session(init('SAME', 'breakout')), b = new Session(init('SAME', 'breakout')); playBot('watcher', a); playBot('churn', b); expect(a.sim.stocks[0]!.bars).toEqual(b.sim.stocks[0]!.bars);
  });
});

describe('中断と再開', () => {
  it('途中保存から再開すると、続きまで含めて完全に一致する', () => {
    const a = new Session(init('RES', 'double_top', 3)); const last = () => a.sim.stocks[0]!;
    for (let i = 0; i < 300; i++) a.tick(); a.act({ k: 'order', o: { stock: 0, side: 1, qty: 500, stop: last().px(last().u - 0.5), tag: 'pullback' } }); for (let i = 0; i < 200; i++) a.tick(); a.act({ k: 'close', i: 0, q: 200 }); for (let i = 0; i < 77; i++) a.tick();
    const b = Session.resume(JSON.parse(JSON.stringify(a.save()))); expect(b.sim.stocks[0]!.bars).toEqual(a.sim.stocks[0]!.bars); expect(b.broker.realized).toBe(a.broker.realized); expect(b.calmValue).toBe(a.calmValue);
    while (!a.sim.closed) a.tick(); while (!b.sim.closed) b.tick(); expect(b.result().total).toBe(a.result().total); expect(b.broker.realized).toBe(a.broker.realized);
  });
});

describe('解説', () => {
  it('全30型で解説が組み立ち、根拠と種明かしが付く', () => {
    for (const id of PATTERN_IDS) for (const bot of ['textbook', 'chaser', 'watcher'] as BotId[]) {
      const x = new Session(init('DB' + id, id, 3)), s = playBot(bot, x), cards = buildDebrief(x.sim.stocks[0]!, 0, s, x.broker.trades);
      expect(cards[0]!.kind).toBe('truth'); expect(cards[cards.length - 1]!.kind).toBe('lesson'); expect(cards.filter(c => c.kind === 'trade').length).toBe(s.reviews.length); expect(cards.some(c => c.kind === 'fork')).toBe(true); expect(cards.some(c => c.kind === 'watch')).toBe(s.watch);
      expect(JSON.stringify(cards)).not.toMatch(/undefined|NaN|null円/);
      const f = flowReveal(x.sim.stocks[0]!); expect(f.length).toBe(6); for (const a of f) expect(a.bins.length).toBe(65);
    }
  });
  it('結果ではなく判断で採点する: 同じ入り方なら、その後の未来が違っても入口の点は同じ', () => {
    const base = init('HIND', 'range'); const play = (reseed?: string) => { const x = new Session({ ...base, cfg: { ...base.cfg, ...(reseed ? { reseedAt: 62, reseed } : {}) } }); while (x.sim.minute < 60) x.tick(); const s = x.sim.stocks[0]!; x.act({ k: 'order', o: { stock: 0, side: 1, qty: 300, stop: s.px(s.u - 0.5), target: s.px(s.u + 1) } }); while (!x.sim.closed) x.tick(); return x.result(); };
    const rs = ['a', 'b', 'c', 'd', 'e', 'f'].map(k => play(k)); expect(new Set(rs.map(r => r.entry)).size).toBe(1); expect(new Set(rs.map(r => r.pnl)).size).toBeGreaterThan(1);
  });
  it('パラレル相場は勝率と期待値を返す', () => {
    const p = init('PX', 'trend_up'); const r = runParallel({ cfg: p.cfg, stock: 0, m: 60, side: 1, price: 0, stop: null, target: null }, 1); expect(r.paths.length).toBe(1);
  });
});

describe('成長', () => {
  it('必要経験値は単調に増え、レベル計算が合う', () => { for (let n = 1; n < 60; n++) expect(xpForLevel(n + 1)).toBeGreaterThan(xpForLevel(n)); expect(levelOf(0).level).toBe(1); expect(levelOf(70).level).toBe(2); expect(levelOf(69).into).toBe(69); });
});

describe('中断データの互換性', () => {
  it('相場の作り方を変えたら ENGINE を上げる（この指紋が変わったら、ENGINE を1つ増やしてから指紋を更新する）', () => {
    const h = (['trend_up', 'offering', 'inago_tower', 'v_shape'] as PatternId[]).map((p, i) => { const s = new Session(init('PRINT' + i, p, (1 + i) as Difficulty)); playBot('watcher', s); return s.sim.stocks[0]!.last; });
    expect({ ENGINE, h }).toMatchInlineSnapshot(`
      {
        "ENGINE": 2,
        "h": [
          2155.5,
          1828,
          2204,
          1546,
        ],
      }
    `);
  });
});
