import type { Outcome, Toast } from './store';
import type { FeatureId, PatternId, StatKey } from '../content/types';
import type { Slot } from '../content/items';
import { PATTERN_IDS } from '../content/types';
import { SEAT_IDS, SEATS, type SeatId } from '../engine/rivals';
import type { SavedSession, SessionInit } from '../engine/session';
import { BATTLES, type BattleKey } from '../content/battles';
import type { MarkLog } from '../content/marks';
import type { DayPoints } from '../engine/battle';
import type { Quadrant, Rank } from '../engine/evaluate';
import type { DayConfig, MarketEnv } from '../engine/types';
import { signal } from '@preact/signals';

export type Experience = 'new' | 'some' | 'pro';
/** 進行中のバトル。me と foe は、終わった日の点数 */
/** v は勝負の決まりの版。2 から、フランク先生より上は損益だけの勝負 */
export interface BattleRun { key: BattleKey; id: string; me: DayPoints[]; foe: DayPoints[]; v?: number }
/** 3 から、フランク先生は5日、鬼は5日・ダニエレは7日で持ち越しあり、持ち時間なし */
export const RULES = 4;
/** 途中の連続トレード（フリートレード）。me と foe は、終わった日の損益（円）。foe は仲間ごと */
export interface FreeRun { id: string; days: number; d: 1 | 2 | 3 | 4 | 5; n: number; cap: number; seats: SeatId[]; me: number[]; foe: number[][]; /** 前の日に出た会社。続けて出さない */ prev?: string[]; /** 信用取引か。なければ（1.12.0 で始めたもの）信用 */ margin?: boolean }
export interface BattleBook { cur: BattleRun | null; win: Partial<Record<BattleKey, number>>; lose: Partial<Record<BattleKey, number>>; seen: boolean;
  /** 解放の条件が今より易しかったころに、もう挑めるようになっていた相手。あとから閉じない */ open: BattleKey[];
  /** 賞金を渡し終えた相手と、全話修了の賞金（story）。1.8.0 の画面に新しい欄を消されても残るよう、ここに置く */ paid?: Partial<Record<BattleKey | 'story', number>>;
  /** ダニエレの登場の場面を見たか */ met?: boolean; /** ダニエレをはじめて越えた日と、合計のもうけ（円） */ crown?: { d: string; me: number; foe: number; days?: number } }
/** 1.4.0 までの条件（1つ前の相手に1勝）で、もう挑めた相手 */
export const openedBefore = (w: BattleBook['win']): BattleKey[] => BATTLES.filter((b, i) => i > 0 && !!w[BATTLES[i - 1]!.key]).map(b => b.key);
/** もう勝っている相手の賞金は、渡し終えたことにする */
export const markPaid = (b: BattleBook): BattleBook => { const p = BATTLES.filter(x => x.prize && b.win[x.key]); return p.length ? { ...b, paid: { ...b.paid, ...Object.fromEntries(p.map(x => [x.key, 1])) } } : b; };
/** 1.5.0 までの決まりで、経験に合わせて最初から開いていた章 */
export const openChBefore = (e: Experience) => (e === 'pro' ? 6 : e === 'some' ? 3 : 0);
/** はじめる章の1つ前まで。飛ばした章は開いておく */
export const SKIP: Record<Experience, number> = { new: 0, some: 2, pro: 3 };
/** bgm は音量（0〜100、0で鳴らさない） */
export interface Settings { sound: boolean; bgm: number; haptics: boolean; colors: 'jp' | 'us'; /** 1.9.0 でなくした設定（注文中は時間を止める）。短い控えの並びを守るために、欄だけ残す */ pauseOnOrder: boolean; oneTap: boolean; coach: boolean; speed: number; motion: boolean; rivals: boolean; /** はじめるときに全画面にする */ full: boolean; /** フリートレードに呼んだ仲間の売り買いを、取引中の画面に出す */ live: boolean; /** 信用取引を選んでいるか。フリートレードと、今日の相場で別々に覚える */ margin: boolean; dayMargin: boolean }
export interface PatternStat { n: number; tb: number; bt: number; sumJ: number; pnl: number; drills: number; hits: number }
export interface SessionRecord {
  at: number; /** 相場の作り方の版。1.6.0 までの記録には入っていない */ e?: number; code: string; d: 1 | 2 | 3 | 4 | 5; pat: PatternId; name: string; mode: string; stage?: string; pnl: number; pct: number; cap: number;
  j: number; ax: [number, number, number, number]; rank: Rank; q: Quadrant | 'watch'; n: number; watch: boolean;
  /** 同じ一日を作り直すための条件 */
  pats?: PatternId[]; env?: MarketEnv; lesson?: boolean; /** 信用の倍率と、現物だけだったか。1.12.0 までの記録には入っていない */ lev?: number; cash?: boolean;
}
/** 口座の守りの成績。hi は前の節目からのいちばん高い額、dd は前の節目から、worst はこれまでで、口座がいちばん減った割合（0〜1）。1日の終わりの口座で数え、挑戦料と賞金は入れない */
export interface Guard { hi: number; dd: number; worst: number }
export interface SaveData {
  v: 1; created: number; updated: number;
  onboarded: boolean; exp: Experience; /** これまでに選んだ、いちばん上の経験。開いた難易度や章は、経験を下げても閉じない */ top: Experience; tutorial: boolean;
  settings: Settings;
  xp: number; bones: number; bond: number; account: number; restarts: number;
  stats: Partial<Record<StatKey, number>>;
  owned: string[]; equip: Partial<Record<Slot, string | null>>;
  stages: Record<string, { stars: [boolean, boolean, boolean]; best: number; plays: number }>;
  /** ここまでの章は、順番に関係なく開いている（飛ばした章） */ openCh: number;
  /** 0章から始める人。1.5.0 までに始めた人は false で、0章は案内だけ */ must: boolean;
  features: FeatureId[];
  patterns: Partial<Record<PatternId, PatternStat>>;
  achievements: Record<string, number>;
  missions: { date: string; ids: string[]; prog: Record<string, number>; claimed: string[]; bonus: boolean };
  /** date は記録を付けた日、started は始めた日。途中でやめた日も、もう一度本番にはならない */
  daily: { date: string; best: number; /** 終えた日 */ days: string[]; /** 途中でやめて、清算した日 */ quit?: string[]; started?: string; /** 本番の条件。復習では、これをそのまま作り直す */ cfg?: DayConfig; /** 本番の取引のしかた */ how?: { lev: number; cash?: boolean } };
  /** 授業を始めた回数。同じ一日を下見してからやり直せないよう、始めるたびに増やす */
  tries: Record<string, number>;
  login: { last: string; streak: number };
  pet: { date: string; n: number };
  terms: string[]; proverbs: string[]; stories: number[]; seenItems: string[];
  records: SessionRecord[]; assets: { d: string; v: number }[];
  battle: BattleBook; /** フリートレードに呼んでいる仲間（store.ts の matesOf を通して使う） */ mates: SeatId[]; run: FreeRun | null;
  /** 届いた口座の節目（鍵は額） */ marks: Record<string, MarkLog>; guard: Guard;
  /** 名のる称号。空なら自動（titles.ts の titleNow） */ title: string;
  /** 1.9.0 までの記録。それまでの分の節目と賞金を、まだ渡していない */ owe: boolean;
  /** 感想のお願いを出したか */
  asked: boolean;
  /** ホーム画面に置く案内を見たか */
  guided: boolean;
  active: SavedSession | null; env: MarketEnv | null;
  /** 解説を読み終えていない、直前の一日 */
  last: { s: SavedSession; out: Outcome; /** まだ見せていないお知らせ */ t?: Toast[] } | null;
}
export const START_ACCOUNT = 3_000_000;
export const freshSave = (): SaveData => ({
  v: 1, created: Date.now(), updated: Date.now(), onboarded: false, exp: 'new', top: 'new', tutorial: false,
  settings: { sound: true, bgm: 35, haptics: true, colors: 'jp', pauseOnOrder: true, oneTap: false, coach: true, speed: 1, motion: true, rivals: true, full: false, live: true, margin: true, dayMargin: false },
  xp: 0, bones: 120, bond: 0, account: START_ACCOUNT, restarts: 0, stats: {},
  owned: ['hat_top', 'neck_tie', 'hand_pointer', 'room_study'], equip: { hat: 'hat_top', neck: 'neck_tie', hand: 'hand_pointer', room: 'room_study' },
  stages: {}, openCh: 0, must: true, features: [], patterns: {}, achievements: {}, missions: { date: '', ids: [], prog: {}, claimed: [], bonus: false }, daily: { date: '', best: 0, days: [] },
  login: { last: '', streak: 0 }, pet: { date: '', n: 0 }, terms: [], proverbs: [], stories: [], seenItems: [], records: [], assets: [], active: null, env: null, tries: {}, last: null, battle: { cur: null, win: {}, lose: {}, seen: false, open: [] }, mates: [], run: null, marks: {}, guard: { hi: START_ACCOUNT, dd: 0, worst: 0 }, title: '', owe: false, asked: false, guided: false,
});

const KEY = 'corgi-sim/save', BAK = 'corgi-sim/save-prev';
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isNum = (x: unknown) => typeof x === 'number' && Number.isFinite(x), nums = (x: unknown): x is number[] => Array.isArray(x) && x.every(isNum);
const strs = (x: unknown) => Array.isArray(x) && x.every(v => typeof v === 'string');
/** 続きから遊べる形の、連続トレードの途中経過か */
const runOk = (q: unknown) => isObj(q) && typeof q.id === 'string' && [3, 5, 7].includes(q.days as number) && [1, 2, 3, 4, 5].includes(q.d as number) && [1, 3, 5].includes(q.n as number) && isNum(q.cap) && (q.cap as number) > 0
  && Array.isArray(q.seats) && q.seats.length <= SEATS && q.seats.every((k, i, a) => SEAT_IDS.includes(k as SeatId) && a.indexOf(k) === i) && !(q.seats.includes('frank') && q.seats.includes('oni')) && nums(q.me) && q.me.length < (q.days as number) && (q.prev === undefined || strs(q.prev)) && (q.margin === undefined || typeof q.margin === 'boolean') && Array.isArray(q.foe) && q.foe.length === q.seats.length && q.foe.every(f => nums(f) && f.length === (q.me as number[]).length);

const only = <V>(x: Record<string, V>, ok: (v: unknown, k: string) => boolean) => Object.fromEntries(Object.entries(x).filter(([k, v]) => ok(v, k)));
/** 続きを開ける形か。中の条件まで見る */
const activeOk = (a: unknown) => { if (!isObj(a) || !Array.isArray(a.log) || !isNum(a.ticks) || !isObj(a.init)) return false; const { cfg: c, battle: b } = a.init; return isObj(c) && typeof c.code === 'string' && isNum(c.capital) && strs(c.patterns) && (!b || (isObj(b) && BATTLES.some(x => x.key === b.key))); };
const daysOk = (x: unknown) => Array.isArray(x) && x.every(p => isObj(p) && isNum(p.total) && isNum(p.pnl));
const recordOk = (r: unknown) => isObj(r) && isNum(r.at) && typeof r.code === 'string' && typeof r.mode === 'string' && (PATTERN_IDS as readonly string[]).includes(r.pat as string) && [r.d, r.pnl, r.pct, r.cap, r.j, r.n].every(isNum) && nums(r.ax);
/** 入れ物の中まで見て、形の違う中身を捨てる。1つ壊れただけで、画面が開けなくならないように */
function tidy(s: SaveData) {
  const f = freshSave() as unknown as Record<string, Record<string, unknown>>, o = s as unknown as Record<string, Record<string, unknown>>;
  for (const k of ['settings', 'missions', 'daily', 'login', 'pet', 'guard', 'battle']) { const a = f[k]!, b = { ...o[k]! }; for (const [n, v] of Object.entries(a)) if (v !== null && (Array.isArray(v) ? !Array.isArray(b[n]) : isObj(v) ? !isObj(b[n]) : typeof b[n] !== typeof v || (typeof v === 'number' && !isNum(b[n])))) b[n] = v; o[k] = b; }
  for (const k of ['stats', 'tries', 'achievements']) o[k] = only(o[k]!, isNum); for (const k of ['win', 'lose']) o.battle![k] = only(o.battle![k] as Record<string, unknown>, isNum);
  s.stages = only(s.stages, v => isObj(v) && Array.isArray(v.stars)); s.patterns = only(s.patterns, v => isObj(v) && isNum(v.n)); s.marks = only(s.marks, isObj); s.records = s.records.filter(recordOk); s.assets = s.assets.filter(a => isObj(a) && typeof a.d === 'string' && isNum(a.v)); s.missions.ids = s.missions.ids.filter(x => typeof x === 'string'); s.daily.days = s.daily.days.filter(x => typeof x === 'string'); if (s.daily.quit && !strs(s.daily.quit)) delete s.daily.quit; if (s.daily.how && !(isObj(s.daily.how) && [1, 2].includes(s.daily.how.lev))) delete s.daily.how;
}

/** 欠けた項目は初期値で補い、型の違う項目は捨てる。版が上がったらここに移行処理を足す */
export function migrate(x: unknown): SaveData | null {
  if (!isObj(x) || x.v !== 1 || typeof x.xp !== 'number') return null; const f = freshSave() as unknown as Record<string, unknown>, out: Record<string, unknown> = { ...f };
  for (const k of Object.keys(f)) { const a = f[k], b = x[k]; if (b === undefined) continue; if (a === null || (k === 'active' || k === 'env' || k === 'last')) out[k] = b; else if (Array.isArray(a)) { if (Array.isArray(b)) out[k] = b; } else if (isObj(a)) { if (isObj(b)) out[k] = { ...a, ...b }; } else if (typeof a === typeof b && (typeof b !== 'number' || Number.isFinite(b))) out[k] = b; }
  const s = out as unknown as SaveData; tidy(s); if (x.top === undefined) s.top = s.exp; if (typeof x.openCh !== 'number') { s.openCh = openChBefore(s.top); s.must = !s.onboarded; } s.xp = Math.max(0, s.xp); s.bones = Math.max(0, Math.round(s.bones)); if (!activeOk(s.active)) s.active = null; if (s.last && (!isObj(s.last) || !isObj(s.last.s) || !isObj(s.last.out))) s.last = null;
  const R = s.battle.cur; if (R && (!isObj(R) || typeof R.id !== 'string' || !BATTLES.some(b => b.key === R.key) || !daysOk(R.me) || !daysOk(R.foe) || R.me.length !== R.foe.length)) s.battle = { ...s.battle, cur: null };
  // 決まりが変わった相手との途中の勝負は、負けにせずに取り消す
  const C = s.battle.cur; if (C && C.v !== RULES && BATTLES.findIndex(b => b.key === C.key) >= 2) { s.battle = { ...s.battle, cur: null }; if (s.active?.init?.battle) s.active = null; }
  if (!runOk(s.run)) s.run = null;
  if (!isObj(x.battle) || !Array.isArray(x.battle.open)) s.battle = { ...s.battle, open: openedBefore(s.battle.win) };
  if (!isObj(x.marks)) s.owe = s.onboarded;
  // 1.10.0 と 1.11.0 の記録には、渡した印がない。勝っている相手の分は、もう渡してある
  if (!isObj(s.battle.paid)) { delete s.battle.paid; if (isObj(x.marks)) s.battle = markPaid(s.battle); }
  // 前の版で「鬼」に勝っている人にも、あとから足した品を渡す
  if (s.battle.win.oni) s.owned = [...new Set([...s.owned, ...(BATTLES.find(b => b.key === 'oni')!.gifts ?? [])])];
  if (![0.5, 1, 2, 4, 8].includes(s.settings.speed)) s.settings = { ...s.settings, speed: s.settings.speed < 0.5 ? 0.5 : 1 }; delete (s.settings as unknown as Record<string, unknown>)['music']; return s;
}
let mem: string | null = null; // localStorage が使えない環境用
/** 保存できているか。だめなら、ホームと設定で知らせる */
export const storageOk = signal(true);
/** 端末にある記録の日時（先頭だけ読む）。自分が最後に読み書きしたものと違えば、ほかの画面が書いている */
const stampNow = () => { try { const t = localStorage.getItem(KEY); return t ? /"updated":(\d+)/.exec(t.slice(0, 160))?.[1] ?? '?' : ''; } catch { return ''; } };
let stamp = '';
/** ほかの画面（別のタブなど）が書いた、より新しい記録があれば返す */
export function newerSave(): SaveData | null { const n = stampNow(); if (!n || n === '?' || n === stamp) return null; stamp = n; try { return migrate(JSON.parse(localStorage.getItem(KEY)!)); } catch { return null; } }
export function loadSave(): SaveData { stamp = stampNow(); for (const k of [KEY, BAK]) { try { const t = localStorage.getItem(k); if (t) { const s = migrate(JSON.parse(t)); if (s) return s; } } catch { storageOk.value = false; } } if (mem) { const s = migrate(JSON.parse(mem)); if (s) return s; } return freshSave(); }
let writes = 0;
export function writeSave(s: SaveData) {
  s.updated = Math.max(Date.now(), s.updated + 1); const t = JSON.stringify(s); mem = t;
  try { if (writes++ % 20 === 0) { const old = localStorage.getItem(KEY); if (old) localStorage.setItem(BAK, old); } localStorage.setItem(KEY, t); stamp = String(s.updated); storageOk.value = true; } catch { storageOk.value = false; }
}
export function wipeSave() { mem = null; try { localStorage.removeItem(KEY); localStorage.removeItem(BAK); } catch { /* 使えない環境では何もしない */ } }

/** バックアップ: 改ざん防止ではなく、写し間違いに気づくための検査記号つき */
const sum = (t: string) => { let h = 7; for (let i = 0; i < t.length; i++) h = (Math.imul(h, 31) + t.charCodeAt(i)) >>> 0; return h.toString(36); };
const b64 = (t: string) => { const b = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return btoa(s); };
const unb64 = (t: string) => new TextDecoder().decode(Uint8Array.from(atob(t), c => c.charCodeAt(0)));
/** その日の本番を、もう清算したか（終えたか、途中でやめたか）。ほかのタブで終えた相場を、二重に数えないため */
export const dayShut = (s: SaveData, code: string) => { const t = code.slice(4); return s.daily.days.includes(t) || !!s.daily.quit?.includes(t); };
/** 損益が口座に残る相場か。今日の相場の本番だけ（フリートレード、復習、授業、バトルは残らない） */
export const isReal = (i: SessionInit) => !i.assisted && i.mode === 'daily';
/** 途中の本番を手じまいした形の口座。控えには途中の相場が入らないので、負けている途中の控えで損を消せないようにする */
export const settledAccount = (s: SaveData) => { const a = s.active; return a && isReal(a.init) && !dayShut(s, a.init.cfg.code) && Number.isFinite(a.pnl) ? Math.max(0, s.account + a.pnl!) : s.account; };
export function exportCode(s: SaveData): string { const a = s.active, real = !!a && isReal(a.init) && !dayShut(s, a.init.cfg.code), j = JSON.stringify({ ...s, account: settledAccount(s), ...(real ? { daily: { ...s.daily, quit: [...(s.daily.quit ?? []), a.init.cfg.code.slice(4)] } } : {}), active: null, last: null }); return `CORGI1.${sum(j)}.${b64(j)}`; }
export function importCode(code: string): SaveData | null { try { const [h, c, b] = code.replace(/\s+/g, '').split('.'); if (h !== 'CORGI1' || !c || !b) return null; const j = unb64(b); if (sum(j) !== c) return null; return migrate(JSON.parse(j)); } catch { return null; } }
