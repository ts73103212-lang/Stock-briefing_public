import { beforeEach, describe, expect, it, vi } from 'vitest';

/** 端末の保存場所の代わり。2つのタブが同じ場所を使う様子を再現する */
const disk = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => { disk.set(k, v); }, removeItem: (k: string) => { disk.delete(k); } });
type Store = typeof import('../src/game/store'); type Env = typeof import('../src/engine/env');
const tab = async (): Promise<Store> => { vi.resetModules(); return import('../src/game/store'); };
const at = (t: string) => vi.setSystemTime(new Date(t));
beforeEach(() => { disk.clear(); vi.useFakeTimers(); at('2026-12-21T10:00:00'); });

describe('記録が消えない', () => {
  it('古いタブを閉じても、触っても、新しいタブの記録は残る', async () => {
    const a = await tab(); a.onboard('new'); at('2026-12-21T10:01:00');
    const b = await tab(); b.update(s => { s.xp = 500; s.bones = 900; }, true); at('2026-12-21T10:02:00');
    a.flush(); expect(JSON.parse(disk.get('corgi-sim/save')!).xp).toBe(500);
    a.pet(); a.flush(); const now = JSON.parse(disk.get('corgi-sim/save')!); expect(now.xp).toBe(500); expect(now.bones).toBeGreaterThanOrEqual(900); expect(now.pet.n).toBe(1); expect(a.save.value.xp).toBe(500);
    b.pet(); b.flush(); expect(JSON.parse(disk.get('corgi-sim/save')!).pet.n).toBe(2);
  });
  it('保存に失敗しても、その場の記録で遊び続けられ、知らせが出せる', async () => {
    const a = await tab(), sv = await import('../src/game/save'); a.onboard('new'); const w = vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    a.update(s => { s.xp = 300; }, true); expect(sv.storageOk.value).toBe(false); a.update(s => { s.xp += 1; }, true); expect(a.save.value.xp).toBe(301); w.mockRestore(); a.update(s => { s.xp += 1; }, true); expect(sv.storageOk.value).toBe(true); expect(JSON.parse(disk.get('corgi-sim/save')!).xp).toBe(302);
  });
  it('経験を下げても、開いた章は閉じない。記録を消すと最初に戻る', async () => {
    const a = await tab(), { stageById } = await import('../src/content/stages'), ch3 = stageById('3-5')!, prep = () => a.update(s => { for (const n of [1, 2, 3, 4]) s.stages = { ...s.stages, [`0-${n}`]: { stars: [true, false, false], best: 50, plays: 1 } }; }); a.onboard('pro'); prep(); expect(a.stageOpen(a.save.value, ch3)).toBe(true); a.onboard('new'); expect(a.stageOpen(a.save.value, ch3)).toBe(true); expect(a.save.value.exp).toBe('new'); a.resetAll(); a.onboard('new'); prep(); expect(a.stageOpen(a.save.value, ch3)).toBe(false);
  });
});

describe('日付', () => {
  it('端末の日付を戻して進めても、来訪ボーナスは増えない。日付が大きくずれていたら数え直せる', async () => {
    const a = await tab(); a.onboard('new'); const n = a.save.value.login.streak, b = a.save.value.bones;
    for (let i = 0; i < 3; i++) { at('2026-12-20T10:00:00'); expect(a.visit()).toBeNull(); at('2026-12-21T10:00:00'); expect(a.visit()).toBeNull(); } expect(a.save.value.login.streak).toBe(n); expect(a.save.value.bones).toBe(b);
    at('2026-12-22T10:00:00'); expect(a.visit()?.bonus).toBeGreaterThan(0); at('2025-01-10T10:00:00'); expect(a.visit()).toBeNull(); at('2025-01-11T10:00:00'); expect(a.visit()?.bonus).toBeGreaterThan(0);
  });
  it('「今日の相場」の復習は、難易度や地合いが変わっても本番と同じ一日。次の日は新しい一日', async () => {
    const a = await tab(); a.onboard('pro'); const i = a.dailyInit(3); a.beginSession(i); expect(a.dailyOpen()).toBe(false);
    a.update(s => { s.env = { source: 'live', asOf: '2026-12-21T15:30:00+09:00', trend: 2, vol: 3, label: '強い追い風', sectors: { semi: 2 }, notes: [] }; }); const r = a.dailyInit(1);
    expect(r.assisted).toBe(true); expect(r.cfg.difficulty).toBe(3); expect(r.cfg.patterns).toEqual(i.cfg.patterns); expect(r.cfg.env.trend).toBe(i.cfg.env.trend); at('2026-12-22T10:00:00'); const n = a.dailyInit(1); expect(n.cfg.code).toBe('DAY-2026-12-22'); expect(n.assisted).toBe(false); expect(n.cfg.difficulty).toBe(1);
  });
  it('祝日と年末年始をはさんでも、実際の市況は次の営業日まで使う', async () => {
    const { closedDay, dayEnv, internalEnv }: Env = await import('../src/engine/env');
    for (const d of ['2026-12-31', '2027-01-01', '2027-01-03', '2027-01-11', '2027-02-11', '2027-02-23', '2027-03-21', '2027-03-22', '2027-04-29', '2027-05-03', '2027-05-05', '2027-07-19', '2027-08-11', '2027-09-20', '2027-09-23', '2027-10-11', '2027-11-03', '2027-11-23', '2026-09-22', '2026-05-06']) expect([d, closedDay(d)]).toEqual([d, true]);
    for (const d of ['2026-12-30', '2027-01-04', '2027-01-12', '2027-03-23', '2027-05-06', '2027-07-20', '2027-09-21', '2027-09-24', '2026-12-24']) expect([d, closedDay(d)]).toEqual([d, false]);
    const live = { ...internalEnv('x'), asOf: '2026-12-30T15:30:00+09:00', source: 'live' as const }; for (const d of ['2026-12-31', '2027-01-02', '2027-01-04']) expect(dayEnv(live, d)).toBe(live); expect(dayEnv(live, '2027-01-05')).not.toBe(live);
  });
});

describe('相場コードと目標', () => {
  it('全角・小文字・横棒の違いや抜けがあっても、同じコードになる', async () => {
    const { normCode } = await tab(); for (const t of ['7K2F-QX9A', ' 7k2f-qx9a ', '７Ｋ２Ｆ－ＱＸ９Ａ', '7K2FーQX9A', '7K2F‐QX9A', '7K2F−QX9A', '7k2fqx9a']) expect(normCode(t)).toBe('7K2F-QX9A'); expect(normCode('コーギー')).toBe('コーギー'); expect(normCode('DAY-2026-12-24')).toBe('DAY-2026-12-24');
  });
  it('画面の「2倍」どおりに利確したら、2倍と数える', async () => {
    const { wonR } = await tab(), { Session } = await import('../src/engine/session'), { internalEnv } = await import('../src/engine/env'), { roundTick } = await import('../src/engine/tse'), { PATTERN_IDS } = await import('../src/content/types'); let hit = 0, ok = 0;
    for (let q = 0; q < 150; q++) { const code = 'RR' + q, s = new Session({ cfg: { code, difficulty: 2, patterns: [PATTERN_IDS[q % 30]!], env: internalEnv(code), capital: 3e6 }, mode: 'free', leverage: 1, coach: false }), k = s.sim.stocks[0]!, side = q % 2 ? 1 : -1; while (s.sim.minute < 25) s.tick(); const px = side > 0 ? k.ask : k.bid, stop = roundTick(px * (1 - side * k.spec.sigma * 0.4), k.spec.large), r = Math.abs(px - stop); s.act({ k: 'order', o: { stock: 0, side, qty: Math.max(100, Math.floor(3e4 / r / 100) * 100), stop, target: roundTick(px + side * 2 * r, k.spec.large) } }); while (!s.sim.closed) s.tick(); const t = s.broker.trades[0]; if (t?.exits[0]?.why === 'target') { hit++; if (wonR(t) >= 2) ok++; } else if (t && t.pnl < 0) expect(wonR(t)).toBeLessThan(0.2); }
    expect(hit).toBeGreaterThan(20); expect(ok / hit).toBeGreaterThan(0.9);
  });
});
