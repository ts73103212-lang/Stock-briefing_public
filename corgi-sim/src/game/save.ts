import type { Outcome } from './store';
import type { FeatureId, PatternId, StatKey } from '../content/types';
import type { Slot } from '../content/items';
import type { SavedSession } from '../engine/session';
import { BATTLES, type BattleKey } from '../content/battles';
import type { DayPoints } from '../engine/battle';
import type { Quadrant, Rank } from '../engine/evaluate';
import type { MarketEnv } from '../engine/types';

export type Experience = 'new' | 'some' | 'pro';
/** 進行中のバトル。me と foe は、終わった日の点数 */
export interface BattleRun { key: BattleKey; id: string; me: DayPoints[]; foe: DayPoints[] }
export interface BattleBook { cur: BattleRun | null; win: Partial<Record<BattleKey, number>>; lose: Partial<Record<BattleKey, number>>; seen: boolean }
/** bgm は音量（0〜100、0で鳴らさない） */
export interface Settings { sound: boolean; bgm: number; haptics: boolean; colors: 'jp' | 'us'; pauseOnOrder: boolean; oneTap: boolean; coach: boolean; speed: number; motion: boolean; rivals: boolean }
export interface PatternStat { n: number; tb: number; bt: number; sumJ: number; pnl: number; drills: number; hits: number }
export interface SessionRecord {
  at: number; code: string; d: 1 | 2 | 3 | 4 | 5; pat: PatternId; name: string; mode: string; stage?: string; pnl: number; pct: number; cap: number;
  j: number; ax: [number, number, number, number]; rank: Rank; q: Quadrant | 'watch'; n: number; watch: boolean;
  /** 同じ一日を作り直すための条件 */
  pats?: PatternId[]; env?: MarketEnv; lesson?: boolean;
}
export interface SaveData {
  v: 1; created: number; updated: number;
  onboarded: boolean; exp: Experience; tutorial: boolean;
  settings: Settings;
  xp: number; bones: number; bond: number; account: number; restarts: number;
  stats: Partial<Record<StatKey, number>>;
  owned: string[]; equip: Partial<Record<Slot, string | null>>;
  stages: Record<string, { stars: [boolean, boolean, boolean]; best: number; plays: number }>;
  features: FeatureId[];
  patterns: Partial<Record<PatternId, PatternStat>>;
  achievements: Record<string, number>;
  missions: { date: string; ids: string[]; prog: Record<string, number>; claimed: string[]; bonus: boolean };
  /** date は記録を付けた日、started は始めた日。途中でやめた日も、もう一度本番にはならない */
  daily: { date: string; best: number; days: string[]; started?: string };
  /** 授業を始めた回数。同じ一日を下見してからやり直せないよう、始めるたびに増やす */
  tries: Record<string, number>;
  login: { last: string; streak: number };
  pet: { date: string; n: number };
  terms: string[]; proverbs: string[]; stories: number[]; seenItems: string[];
  records: SessionRecord[]; assets: { d: string; v: number }[];
  battle: BattleBook;
  /** 感想のお願いを出したか */
  asked: boolean;
  active: SavedSession | null; env: MarketEnv | null;
  /** 解説を読み終えていない、直前の一日 */
  last: { s: SavedSession; out: Outcome } | null;
}
export const START_ACCOUNT = 3_000_000;
export const freshSave = (): SaveData => ({
  v: 1, created: Date.now(), updated: Date.now(), onboarded: false, exp: 'new', tutorial: false,
  settings: { sound: true, bgm: 35, haptics: true, colors: 'jp', pauseOnOrder: true, oneTap: false, coach: true, speed: 1, motion: true, rivals: true },
  xp: 0, bones: 120, bond: 0, account: START_ACCOUNT, restarts: 0, stats: {},
  owned: ['hat_top', 'neck_tie', 'hand_pointer', 'room_study'], equip: { hat: 'hat_top', neck: 'neck_tie', hand: 'hand_pointer', room: 'room_study' },
  stages: {}, features: [], patterns: {}, achievements: {}, missions: { date: '', ids: [], prog: {}, claimed: [], bonus: false }, daily: { date: '', best: 0, days: [] },
  login: { last: '', streak: 0 }, pet: { date: '', n: 0 }, terms: [], proverbs: [], stories: [], seenItems: [], records: [], assets: [], active: null, env: null, tries: {}, last: null, battle: { cur: null, win: {}, lose: {}, seen: false }, asked: false,
});

const KEY = 'corgi-sim/save', BAK = 'corgi-sim/save-prev';
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** 欠けた項目は初期値で補い、型の違う項目は捨てる。版が上がったらここに移行処理を足す */
export function migrate(x: unknown): SaveData | null {
  if (!isObj(x) || x.v !== 1 || typeof x.xp !== 'number') return null; const f = freshSave() as unknown as Record<string, unknown>, out: Record<string, unknown> = { ...f };
  for (const k of Object.keys(f)) { const a = f[k], b = x[k]; if (b === undefined) continue; if (a === null || (k === 'active' || k === 'env' || k === 'last')) out[k] = b; else if (Array.isArray(a)) { if (Array.isArray(b)) out[k] = b; } else if (isObj(a)) { if (isObj(b)) out[k] = { ...a, ...b }; } else if (typeof a === typeof b && (typeof b !== 'number' || Number.isFinite(b))) out[k] = b; }
  const s = out as unknown as SaveData; s.xp = Math.max(0, s.xp); s.bones = Math.max(0, Math.round(s.bones)); if (s.active && (!isObj(s.active) || !Array.isArray(s.active.log))) s.active = null; if (s.last && (!isObj(s.last) || !isObj(s.last.s) || !isObj(s.last.out))) s.last = null;
  const R = s.battle.cur; if (R && (!isObj(R) || typeof R.id !== 'string' || !BATTLES.some(b => b.key === R.key) || !Array.isArray(R.me) || !Array.isArray(R.foe) || R.me.length !== R.foe.length)) s.battle = { ...s.battle, cur: null };
  if (![0.5, 1, 2, 4, 8].includes(s.settings.speed)) s.settings = { ...s.settings, speed: s.settings.speed < 0.5 ? 0.5 : 1 }; delete (s.settings as unknown as Record<string, unknown>)['music']; return s;
}
let mem: string | null = null; // localStorage が使えない環境用
export let storageOk = true;
export function loadSave(): SaveData { for (const k of [KEY, BAK]) { try { const t = localStorage.getItem(k); if (t) { const s = migrate(JSON.parse(t)); if (s) return s; } } catch { storageOk = false; } } if (mem) { const s = migrate(JSON.parse(mem)); if (s) return s; } return freshSave(); }
let writes = 0;
export function writeSave(s: SaveData) {
  s.updated = Date.now(); const t = JSON.stringify(s); mem = t;
  try { if (writes++ % 20 === 0) { const old = localStorage.getItem(KEY); if (old) localStorage.setItem(BAK, old); } localStorage.setItem(KEY, t); storageOk = true; } catch { storageOk = false; }
}
export function wipeSave() { mem = null; try { localStorage.removeItem(KEY); localStorage.removeItem(BAK); } catch { /* 使えない環境では何もしない */ } }

/** バックアップ: 改ざん防止ではなく、写し間違いに気づくための検査記号つき */
const sum = (t: string) => { let h = 7; for (let i = 0; i < t.length; i++) h = (Math.imul(h, 31) + t.charCodeAt(i)) >>> 0; return h.toString(36); };
const b64 = (t: string) => { const b = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return btoa(s); };
const unb64 = (t: string) => new TextDecoder().decode(Uint8Array.from(atob(t), c => c.charCodeAt(0)));
export function exportCode(s: SaveData): string { const j = JSON.stringify({ ...s, active: null, last: null }); return `CORGI1.${sum(j)}.${b64(j)}`; }
export function importCode(code: string): SaveData | null { try { const [h, c, b] = code.replace(/\s+/g, '').split('.'); if (h !== 'CORGI1' || !c || !b) return null; const j = unb64(b); if (sum(j) !== c) return null; return migrate(JSON.parse(j)); } catch { return null; } }
