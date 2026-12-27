import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACHIEVEMENTS } from '../src/content/achievements';
import { BATTLES } from '../src/content/battles';
import { ITEMS } from '../src/content/items';
import { PROVERBS } from '../src/content/proverbs';
import { STAGES } from '../src/content/stages';
import { BOND_STORIES } from '../src/content/stories';
import { PATTERN_IDS } from '../src/content/types';
import { miniCode, readMini, saveId } from '../src/game/mini';
import { freshSave, type SaveData } from '../src/game/save';

const T = Date.UTC(2026, 11, 20, 3, 0);
const some = (): SaveData => { const s = freshSave(); s.created = 1_797_000_123_456; s.updated = T; s.onboarded = true; s.exp = 'some'; s.top = 'pro'; s.tutorial = true; s.xp = 4321; s.bones = 987; s.bond = 41; s.account = 3_456_000; s.features = ['free', 'daily', 'limit', 'short']; s.stages = { '1-1': { stars: [true, true, true], best: 91, plays: 2 }, '1-2': { stars: [true, false, true], best: 60, plays: 1 }, '1-3': { stars: [false, false, false], best: 10, plays: 1 } }; s.owned = [...s.owned, 'face_round', 'hat_bull']; s.equip = { ...s.equip, hat: 'hat_bull', face: 'face_round', body: null }; s.battle = { cur: null, win: { mirai: 2 }, lose: { daisuke: 1 }, seen: true, open: ['daisuke', 'kuro'], met: true }; s.achievements = { [ACHIEVEMENTS[0]!.id]: 5, [ACHIEVEMENTS[60]!.id]: 5 }; s.stories = [BOND_STORIES[0]!.bond]; s.proverbs = [PROVERBS[0]!.id, PROVERBS[47]!.id]; s.patterns = { trend_up: { n: 3, tb: 2, bt: 0, sumJ: 200, pnl: 1, drills: 0, hits: 0 }, [PATTERN_IDS[29]!]: { n: 1, tb: 0, bt: 1, sumJ: 1, pnl: 1, drills: 0, hits: 0 } }; s.stats = { sessions: 12, bestScore: 91, drills: 40, drillHits: 25 }; s.settings = { ...s.settings, sound: false, bgm: 20, colors: 'us', speed: 4 }; s.login = { last: '2026-12-20', streak: 6 }; return s; };
const full = (): SaveData => { const s = some(); s.xp = 9e9; s.bones = 9e9; s.bond = 9e9; s.account = 9e12; s.restarts = 99; s.features = ['limit', 'short', 'board', 'indicators', 'margin', 'multi', 'daily', 'dojo', 'free', 'oni']; s.exp = 'pro'; for (const x of STAGES) s.stages[x.id] = { stars: [true, true, true], best: 99, plays: 9 }; s.owned = ITEMS.map(i => i.id); s.equip = { hat: 'hat_silver', face: 'face_star', neck: 'neck_medal', body: 'body_silver', hand: 'hand_balloon', room: 'room_sakura' }; for (const b of BATTLES) { s.battle.win[b.key] = 99; s.battle.lose[b.key] = 99; } for (const a of ACHIEVEMENTS) { s.achievements[a.id] = 1; s.stats[a.stat] = 99999; } s.stories = BOND_STORIES.map(b => b.bond); s.proverbs = PROVERBS.map(p => p.id); for (const p of PATTERN_IDS) s.patterns[p] = { n: 9, tb: 9, bt: 9, sumJ: 9, pnl: 9, drills: 9, hits: 9 }; s.login = { last: '', streak: 9999 }; s.asked = s.guided = true; s.settings = { sound: false, bgm: 100, haptics: false, colors: 'us', pauseOnOrder: false, oneTap: true, coach: false, speed: 8, motion: false, rivals: false, full: true }; return s; };

describe('短い控え', () => {
  it('遊んで得たものが、そのまま戻る', () => {
    const a = some(), b = readMini(miniCode(a))!; for (const k of ['exp', 'top', 'tutorial', 'xp', 'bones', 'bond', 'account', 'updated', 'proverbs', 'stories', 'equip', 'stats', 'settings'] as const) expect(b[k], k).toEqual(a[k]);
    expect(new Set(b.features)).toEqual(new Set(a.features)); expect(new Set(b.owned)).toEqual(new Set(a.owned)); expect(Object.keys(b.achievements)).toEqual(Object.keys(a.achievements)); expect(Object.fromEntries(Object.entries(b.stages).map(([k, v]) => [k, v.stars]))).toEqual(Object.fromEntries(Object.entries(a.stages).map(([k, v]) => [k, v.stars]))); expect(b.battle).toEqual(a.battle); expect(b.patterns.trend_up).toMatchObject({ tb: 1, bt: 0 }); expect(b.login.streak).toBe(6); expect(b.onboarded).toBe(true); expect(saveId(b)).toBe(saveId(a)); expect(miniCode(b)).toBe(miniCode(a));
  });
  it('挑めるようになった相手は、控えから戻しても閉じない。前の版の控えは、そのころの条件で開いておく', () => {
    expect(readMini(miniCode(some()))!.battle).toMatchObject({ open: ['daisuke', 'kuro'], met: true }); const s = freshSave(); s.battle.win = { mirai: 1, daisuke: 1 }; const b = readMini(miniCode(s))!; expect(b.battle.open).toEqual([]); expect(b.battle.met).toBeFalsy(); expect(readMini(GOLD)!.battle.open).toEqual(['daisuke']);
  });
  it('どれだけ遊んでも、アドレスに入る128文字に収まり、使える文字だけでできている', () => { const c = miniCode(full()); expect(c.length).toBeLessThanOrEqual(128); expect('#' + c).toMatch(/^#[A-Za-z0-9._:~-]{1,128}$/); const b = readMini(c)!; expect(b.owned).toHaveLength(ITEMS.length); expect(Object.keys(b.stages)).toHaveLength(STAGES.length); expect(b.settings.full).toBe(true); });
  it('写し間違い、途中で切れたもの、別の文字列は受け付けない。アドレスごと貼っても読める', () => {
    const c = miniCode(some()); expect(readMini(`https://example.com/x/y#${c}`)?.xp).toBe(4321); expect(readMini(` ${c.slice(0, 40)}\n${c.slice(40)} `)?.xp).toBe(4321); expect(readMini(c.slice(0, -1))).toBeNull(); const i = 30, z = c[i] === 'B' ? 'C' : 'B'; expect(readMini(c.slice(0, i) + z + c.slice(i + 1))).toBeNull(); for (const t of ['', '#', 'k1', 'CORGI1.a.b', 'section-2', '#top']) expect(readMini(t)).toBeNull();
  });
  it('前の版が作ったコードを、ずっと同じ内容で読める（欄の順番や配列の並びを変えたら、ここで気づく）', () => {
    const b = readMini(GOLD)!; expect(b).toBeTruthy(); expect([b.xp, b.bones, b.account, b.bond]).toEqual([4321, 987, 3_456_000, 41]); expect(b.equip).toMatchObject({ hat: 'hat_bull', face: 'face_round', room: 'room_study' }); expect(b.owned).toContain('hat_bull'); expect(b.battle.win).toEqual({ mirai: 2 }); expect(b.stats).toEqual({ sessions: 12, bestScore: 91, drills: 40, drillHits: 25 }); expect(b.proverbs).toEqual(['atama_to_shippo', 'frank_kubiwa']);
  });
});
const GOLD = 'k1kLUJ8B2di_SYWREXAYeAwWLMxvfSj4Dcbtpp1xuB9dAJZ5NX8sNsDtFZdi7IOMF8VHlbE6TNqG4NmsJMVGcm14QeqtFSETQgbKNT6ijrdoKB-5r8Krm_EWU';

/** 端末の置き場所をまねる。gone で「ブラウザを閉じたら消えた」を作る */
const world = async (o: { cookie?: string; hash?: string }) => {
  vi.resetModules(); const jar = new Map<string, string>(); if (o.cookie) jar.set('corgi-keep', o.cookie); const loc = { hash: o.hash ? '#' + o.hash : '', pathname: '/', search: '' }, ls = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => { ls.set(k, v); }, removeItem: (k: string) => { ls.delete(k); } }); vi.stubGlobal('location', loc); vi.stubGlobal('history', { state: null, replaceState: (_: unknown, __: string, u: string) => { loc.hash = u.startsWith('#') ? u : ''; } });
  vi.stubGlobal('document', { querySelector: (q: string) => (q.includes('corgi-embed') ? {} : null), get cookie() { return [...jar].map(([k, v]) => `${k}=${v}`).join('; '); }, set cookie(t: string) { const [kv, ...a] = t.split('; '), [k, v] = kv!.split('='); if (a.includes('max-age=0')) jar.delete(k!); else jar.set(k!, v!); } });
  const st = await import('../src/game/store'), kp = await import('../src/game/keep'), mn = await import('../src/game/mini'); return { st, kp, mn, jar, loc, ls };
};
describe('消えたときの戻り方', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('遊ぶと、クッキーとアドレスに同じ控えが置かれる。すべて消すと、どこにも残らない', async () => { const w = await world({}); await w.st.wake(); w.st.onboard('new'); w.st.flush(); const c = w.jar.get('corgi-keep')!; expect(w.mn.readMini(c)).toBeTruthy(); expect(w.loc.hash).toBe('#' + c); w.st.resetAll(); expect(w.jar.has('corgi-keep')).toBe(false); expect(w.loc.hash).toBe(''); });
  it('端末の中が空でも、クッキーに控えがあれば、確かめずに続きへ戻る', async () => { const w = await world({ cookie: miniCode(some()) }); await w.st.wake(); expect(w.st.save.value.xp).toBe(4321); expect(w.kp.cameFrom.value).toBe('cookie'); expect(w.kp.offer.value).toBeNull(); });
  it('アドレスだけに控えがあるときは、本人に確かめるまで記録にしない（人からもらったリンクかもしれない）', async () => { const w = await world({ hash: miniCode(some()) }); await w.st.wake(); expect(w.st.save.value.onboarded).toBe(false); expect(w.kp.offer.value?.xp).toBe(4321); w.st.onboard('new'); w.st.flush(); expect(w.kp.offer.value).toBeNull(); expect(w.mn.readMini(w.loc.hash)!.xp).toBe(0); });
  it('同じ人の控えなら、新しいほうから戻る。別の人のリンクを開いても、自分のものが勝つ', async () => { const n = some(); n.updated = T + 3600e3; n.xp = 5000; const w = await world({ cookie: miniCode(some()), hash: miniCode(n) }); await w.st.wake(); expect(w.st.save.value.xp).toBe(5000); const m = { ...n, created: 1_797_111_999_999, xp: 77 }; const v = await world({ cookie: miniCode(some()), hash: miniCode(m) }); await v.st.wake(); expect(v.st.save.value.xp).toBe(4321); });
  it('端末に記録が残っていれば、アドレスの控えは見ない', async () => { const w = await world({}); w.st.onboard('new'); w.st.update(s => { s.xp = 10; }, true); w.loc.hash = '#' + miniCode(some()); await w.st.wake(); expect(w.st.save.value.xp).toBe(10); expect(w.kp.offer.value).toBeNull(); });
});
