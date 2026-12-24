import { describe, expect, it } from 'vitest';
import { SEASONS, SEASON_YEARS, seasonOf } from '../src/content/seasons';
import { DaySim } from '../src/engine/day';
import { dayEnv, internalEnv, SECTOR_IDS, seasonBias } from '../src/engine/env';
import { BARS } from '../src/engine/tse';

const sim = (code: string) => new DaySim({ code, difficulty: 3, patterns: ['trend_up'], env: internalEnv(code), capital: 3e6 }).stocks[0]!;

describe('過ぎた日の値動き', () => {
  it('前々日より前も、日足の始値・高値・安値・終値にぴったり合う', () => {
    for (let q = 0; q < 12; q++) { const h = sim('BK' + q).hist, d = h.daily, n = d.c.length; expect(h.back(1)).toBe(h.prev);
      for (let k = 1; k <= 5; k++) { const b = h.back(k), i = n - k; expect(b.c).toHaveLength(BARS); expect([b.o[0], b.c.at(-1)]).toEqual([d.o[i], d.c[i]]); expect(Math.max(...b.h)).toBe(d.h[i]); expect(Math.min(...b.l)).toBe(d.l[i]); expect(b.v.every(v => v >= 0 && isFinite(v))).toBe(true); expect(b.h.every((x, m) => x >= Math.max(b.o[m]!, b.c[m]!) && b.l[m]! <= Math.min(b.o[m]!, b.c[m]!))).toBe(true); } }
  });
  it('見る順番や回数が違っても同じで、今日の値動きには影響しない', () => {
    const a = sim('ORD'), b = sim('ORD'), x = a.hist.back(4), y = a.hist.back(2); expect(b.hist.back(2)).toEqual(y); expect(b.hist.back(4)).toEqual(x); expect(x).not.toEqual(y);
    const run = (peek: boolean) => { const s = new DaySim({ code: 'PEEK', difficulty: 3, patterns: ['breakout'], env: internalEnv('p'), capital: 3e6 }); if (peek) for (let k = 5; k > 0; k--) s.stocks[0]!.hist.back(k); for (let i = 0; i < 900; i++) s.step(); return s.stocks[0]!.bars.c; }; expect(run(true)).toEqual(run(false));
  });
});

describe('季節のクセ', () => {
  it('12か月そろい、数字と業種が正しい範囲にある', () => { expect(SEASONS.map(s => s.month)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1)); for (const s of SEASONS) { expect(s.up).toBeGreaterThan(0); expect(s.up).toBeLessThan(SEASON_YEARS); expect(Math.abs(seasonBias(s))).toBeLessThanOrEqual(0.5); expect(s.hot.every(k => SECTOR_IDS.includes(k))).toBe(true); } expect(seasonOf('2026-12-24').name).toBe('掉尾の一振'); expect(seasonOf('2027-01-04').month).toBe(1); });
  it('地合いは毎日変わりつつ、強い月は強気に、弱い月は弱気に少しだけ寄る', () => {
    const avg = (m: number) => { let t = 0, n = 0; for (let y = 2000; y < 2040; y++) for (let d = 1; d <= 28; d++) { const e = dayEnv(null, `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`); expect(Math.abs(e.trend)).toBeLessThanOrEqual(2); expect(Object.is(e.trend, -0)).toBe(false); expect(Object.values(e.sectors).every(v => Math.abs(v!) <= 2)).toBe(true); t += e.trend; n++; } return t / n; };
    const nov = avg(11), aug = avg(8), may = avg(5); expect(nov).toBeGreaterThan(may + 0.25); expect(aug).toBeLessThan(may - 0.15); expect(nov).toBeLessThan(0.8); expect(Object.is(dayEnv(null, '2026-11-01').trend, -0)).toBe(false); expect(aug).toBeGreaterThan(-0.6);
  });
});
