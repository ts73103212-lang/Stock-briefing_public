import { describe, expect, it, vi } from 'vitest';
import type { PatternId } from '../src/content/types';
import { internalEnv } from '../src/engine/env';
import { judgeExit } from '../src/engine/judge';
import { Session } from '../src/engine/session';
import { stopRoom, suggestStop, targetOf } from '../src/ui/game';

// 注文票の計算は画面側にあるので、音や演出が触るものだけ空で用意する
vi.hoisted(() => { const on = () => {}; Object.assign(globalThis, { document: { addEventListener: on, querySelector: () => null, cookie: '' }, addEventListener: on, matchMedia: () => ({ matches: false, addEventListener: on }) }); });

describe('張り付いた日の注文と採点', () => {
  const to = (code: string, d: 1 | 2 | 3 | 4 | 5, pat: PatternId, m: number) => { const s = new Session({ cfg: { code, difficulty: d, patterns: [pat], env: internalEnv(code), capital: 3_000_000 }, mode: 'free', leverage: 1, coach: false }); while (s.sim.minute < m) s.tick(); return s; };
  it('ストップ安に張り付いた日の買いは、損切りが「なし」で始まり、注文できる。上に張り付いた日の利確も同じ', () => {
    const s = to('STOP-60', 4, 'sector_rotation', 90), st = s.sim.stocks[0]!; expect(st.lockedDown).toBe(true); expect(stopRoom(st, 1, st.ask, suggestStop(st, 1))).toBeNull(); expect(stopRoom(st, -1, st.bid, suggestStop(st, -1))).toBeGreaterThan(st.last);
    const u = to('STOP-344', 3, 'double_bottom', 220), su = u.sim.stocks[0]!; expect(su.lockedUp).toBe(true); expect(targetOf(su, { side: 1, qty: 100, limit: null, stop: suggestStop(su, 1), rr: 2, tp: null, tag: null, touched: false, by: 'fix' }, su.ask)).toBeNull();
  });
  it('買い注文が並ぶストップ高では、株数が多くても制限いっぱいの値段で売れる', () => { const s = to('STOP-344', 3, 'double_bottom', 30); s.act({ k: 'order', o: { stock: 0, side: 1, qty: s.broker.maxQty(0, 1) } }); while (s.sim.minute < 220) s.tick(); s.act({ k: 'close', i: 0 }); expect(s.broker.trades[0]!.exits[0]!.price).toBe(s.sim.stocks[0]!.limitUp); });
  it('味方の張り付きで引けまで待っても、「強制決済」として下げない。逆側なら下げる', () => {
    const end = (side: 1 | -1) => { const s = to('STOP-344', 3, 'double_bottom', 30); s.act({ k: 'order', o: { stock: 0, side, qty: 100 } }); while (!s.sim.closed) s.tick(); const t = s.broker.trades[0]!; expect(t.exits[0]!.why).toBe('close'); return [judgeExit(t, s.sim.stocks[0]!).score, s.calm.some(c => c.key === 'forced')]; }; expect(end(1)).toEqual([74, false]); expect(end(-1)).toEqual([25, true]);
  });
});
