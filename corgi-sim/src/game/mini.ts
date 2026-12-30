import { ACHIEVEMENTS } from '../content/achievements';
import { BATTLES } from '../content/battles';
import { ITEMS, type Slot } from '../content/items';
import { MARKS } from '../content/marks';
import { PROVERBS } from '../content/proverbs';
import { FIRST, STAGES } from '../content/stages';
import { BOND_STORIES } from '../content/stories';
import { TITLES } from '../content/titles';
import { PATTERN_IDS, type FeatureId, type StatKey } from '../content/types';
import { freshSave, markPaid, openChBefore, openedBefore, settledAccount, type Experience, type SaveData } from './save';
import { tally } from './tally';

/**
 * 短い控え（続きのコード）。記録の要点だけを128文字までに詰める。
 * ページのアドレスの末尾（#から後ろ）とクッキーに置き、手で写すのにも使う。日誌・資産グラフ・用語の既読・中断中の相場は入らない。
 *
 * 【守ること】欄の順番と幅は変えない。足すときは必ず末尾に足す（古いコードでは 0 として読める）。
 * 実績・衣装・格言・授業・型・節目・称号の配列も、並びを変えると別の物として戻ってしまうので、新しい物は末尾に足す。
 * k1 は 1.9.0 までの形。読むだけで、もう書かない。k2（1.10.0 から）は、ほかの欄から数え直せる実績を入れず、空いた所に衣装・節目・称号を入れた。
 */
const HEAD = 'k2', ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', T0 = Date.UTC(2026, 0, 1);
const EXP: Experience[] = ['new', 'some', 'pro'], SLOTS: Slot[] = ['hat', 'face', 'neck', 'body', 'hand', 'room'], SPEED = [0.5, 1, 2, 4, 8];
const FEAT: FeatureId[] = ['limit', 'short', 'board', 'indicators', 'margin', 'multi', 'daily', 'dojo', 'free', 'oni'];
/** 数の上限。実績の条件に届けば十分なので、それより少し上で止める */
const STAT: [StatKey, number][] = [['sessions', 1024], ['trades', 64], ['wins', 64], ['sRanks', 16], ['aRanks', 16], ['stopsHonored', 128], ['plannedTrades', 128], ['calmDays', 32], ['goodLosses', 32], ['skillWins', 16], ['watchDays', 16], ['dailyDone', 64], ['drills', 1024], ['drillHits', 1024], ['loginDays', 128], ['bestStreak', 64], ['beatDaisuke', 16], ['beatKuro', 16], ['beatMirai', 16], ['shortTrades', 8], ['limitOrders', 16], ['parallels', 64], ['pets', 128], ['reviews', 16], ['bestScore', 101], ['bigR', 16], ['battleWins', 32], ['battleRank', 8]];

interface Port { n(get: () => number, set: (v: number) => void, radix: number): void; bits(len: number, get: (i: number) => boolean, set: (i: number) => void): void }
/** 書くときも読むときも、同じ順番でここを通す */
function layout(s: SaveData, p: Port, old = false) {
  const st = s.settings;
  p.n(() => Math.round((s.updated - T0) / 60e3), v => { s.updated = T0 + v * 60e3; }, 2 ** 24);
  p.n(() => saveId(s), v => { s.created = v; }, 4096);
  p.n(() => EXP.indexOf(s.exp), v => { s.exp = EXP[v] ?? 'new'; }, 3); p.n(() => EXP.indexOf(s.top), v => { s.top = EXP[v] ?? 'new'; }, 3); p.n(() => Number(s.tutorial), v => { s.tutorial = !!v; }, 2);
  p.n(() => s.xp, v => { s.xp = v; }, 2 ** 20); p.n(() => s.bones, v => { s.bones = v; }, 2 ** 17); p.n(() => s.bond, v => { s.bond = v; }, 4096); /* 途中の勝負は入らないので、払った挑戦料は戻しておく */ p.n(() => Math.round((settledAccount(s) + (s.battle.cur ? BATTLES.find(b => b.key === s.battle.cur!.key)?.money?.fee ?? 0 : 0)) / 1000), v => { s.account = v * 1000; }, 2 ** 22); p.n(() => s.restarts, v => { s.restarts = v; }, 16);
  p.bits(10, i => s.features.includes(FEAT[i]!), i => { s.features = [...s.features, FEAT[i]!]; });
  const stage = (i: number) => p.n(() => { const x = STAGES[i] && s.stages[STAGES[i]!.id]; return x ? 1 + (x.stars[0] ? 1 : 0) + (x.stars[1] ? 2 : 0) + (x.stars[2] ? 4 : 0) : 0; }, v => { if (v && STAGES[i]) s.stages = { ...s.stages, [STAGES[i]!.id]: { stars: [!!((v - 1) & 1), !!((v - 1) & 2), !!((v - 1) & 4)], best: 0, plays: 1 } }; }, 9);
  for (let i = 0; i < FIRST; i++) stage(i);
  p.bits(old ? 48 : 64, i => !!ITEMS[i] && s.owned.includes(ITEMS[i]!.id), i => { if (ITEMS[i]) s.owned = [...new Set([...s.owned, ITEMS[i]!.id])]; });
  // 着ている物。k2 では、その場所の品だけで数えた番号
  for (const k of SLOTS) { const L = old ? ITEMS : ITEMS.filter(x => x.slot === k); p.n(() => 1 + L.findIndex(x => x.id === s.equip[k]), v => { const it = L[v - 1]; s.equip = { ...s.equip, [k]: it?.slot === k ? it.id : k === 'room' ? 'room_study' : null }; }, old ? 49 : k === 'hat' ? 32 : 16); }
  for (let i = 0; i < 6; i++) for (const w of ['win', 'lose'] as const) p.n(() => s.battle[w][BATTLES[i]!.key] ?? 0, v => { if (v) s.battle = { ...s.battle, [w]: { ...s.battle[w], [BATTLES[i]!.key]: v } }; }, 8);
  const won = (id: string) => { s.achievements = { ...s.achievements, [id]: s.updated }; };
  if (old) p.bits(64, i => !!ACHIEVEMENTS[i] && !!s.achievements[ACHIEVEMENTS[i]!.id], i => { if (ACHIEVEMENTS[i]) won(ACHIEVEMENTS[i]!.id); }); else p.bits(4, i => !!READ[i] && !!s.achievements[READ[i]!.id], i => { if (READ[i]) won(READ[i]!.id); });
  p.bits(10, i => s.stories.includes(BOND_STORIES[i]!.bond), i => { s.stories = [...s.stories, BOND_STORIES[i]!.bond]; });
  p.bits(48, i => !!PROVERBS[i] && s.proverbs.includes(PROVERBS[i]!.id), i => { s.proverbs = [...s.proverbs, PROVERBS[i]!.id]; });
  p.bits(60, i => !!s.patterns[PATTERN_IDS[i >> 1]!]?.[i & 1 ? 'bt' : 'tb'], i => { const k = PATTERN_IDS[i >> 1]!; s.patterns = { ...s.patterns, [k]: { ...(s.patterns[k] ?? { n: 0, tb: 0, bt: 0, sumJ: 0, pnl: 0, drills: 0, hits: 0 }), [i & 1 ? 'bt' : 'tb']: 1 } }; });
  for (const [k, r] of STAT) p.n(() => s.stats[k] ?? 0, v => { if (v) s.stats = { ...s.stats, [k]: v }; }, r);
  p.n(() => Math.round(st.bgm / 5), v => { st.bgm = v * 5; }, 21); p.n(() => SPEED.indexOf(st.speed), v => { st.speed = SPEED[v] ?? 1; }, 5);
  // 初期値と違うものだけを1にする。まっさらな記録ほど短くなる
  const f = freshSave().settings; for (const k of ['sound', 'haptics', 'pauseOnOrder', 'oneTap', 'coach', 'motion', 'rivals', 'full'] as const) p.n(() => Number(st[k] !== f[k]), v => { st[k] = v ? !f[k] : f[k]; }, 2); p.n(() => Number(st.colors === 'us'), v => { st.colors = v ? 'us' : 'jp'; }, 2);
  p.n(() => s.login.streak, v => { s.login = { last: v ? dayOf(s.updated) : '', streak: v }; }, 256);
  p.n(() => Number(s.daily.date === dayOf(s.updated) || s.daily.started === dayOf(s.updated)), v => { if (v) s.daily = { ...s.daily, date: dayOf(s.updated) }; }, 2);
  p.n(() => Number(s.battle.seen), v => { s.battle = { ...s.battle, seen: !!v }; }, 2); p.n(() => Number(s.asked), v => { s.asked = !!v; }, 2); p.n(() => Number(s.guided), v => { s.guided = !!v; }, 2);
  // 1.5.0 から。古いコードでは印が 0 なので、そのころの条件で、挑めた相手を開いておく
  p.n(() => 1, v => { s.battle = { ...s.battle, open: v ? [] : openedBefore(s.battle.win) }; }, 2); p.bits(6, i => s.battle.open.includes(BATTLES[i]!.key), i => { s.battle = { ...s.battle, open: [...new Set([...s.battle.open, BATTLES[i]!.key])] }; }); p.n(() => Number(!!s.battle.met), v => { if (v) s.battle = { ...s.battle, met: true }; }, 2);
  // 1.6.0 から。0 は古いコード（そのころの条件で開いていた章を、そのまま開いておく）。足した授業は7話分の欄を取ってある
  p.n(() => s.openCh + 1, v => { s.openCh = v ? v - 1 : openChBefore(s.top); }, 8); p.n(() => Number(s.must), v => { s.must = !!v; }, 2); for (let i = FIRST; i < FIRST + 7; i++) stage(i);
  if (old) return;
  // 1.10.0 から。節目は小さい順にしか届かないので、数だけでよい。守りは12個分の欄を取ってある
  p.n(() => MARKS.filter(m => s.marks[m.yen]).length, v => { s.marks = Object.fromEntries(MARKS.slice(0, v).map(m => [m.yen, { d: '', g: 0 as const }])); }, 16);
  for (let i = 0; i < 12; i++) p.n(() => (MARKS[i] && s.marks[MARKS[i]!.yen]?.g) ?? 0, v => { const m = MARKS[i]; if (v && m && s.marks[m.yen]) s.marks = { ...s.marks, [m.yen]: { d: '', g: v as 1 | 2 } }; }, 3);
  p.n(() => PICKS.indexOf(s.title) + 1, v => { s.title = PICKS[v - 1] ?? ''; }, 64);
  // 割合は、減りを小さく見せないよう切り上げる
  const pc = (x: number) => Math.min(100, Math.ceil(x * 100 - 1e-6)); p.n(() => pc(s.guard.dd), v => { s.guard = { ...s.guard, dd: v / 100 }; }, 101); p.n(() => pc(s.guard.worst), v => { s.guard = { ...s.guard, worst: v / 100 }; }, 101);
  p.n(() => Math.min(100, Math.round((s.account / Math.max(1, s.guard.hi)) * 100)), v => { s.guard = { ...s.guard, hi: Math.round(s.account / Math.max(0.01, v / 100)) }; }, 101);
  // 1.13.0 から。全話修了の賞金を、もう受け取ったか
  p.n(() => Number(!!s.battle.paid?.story), v => { if (v) s.battle = { ...s.battle, paid: { ...s.battle.paid, story: 1 } }; }, 2);
}
/** 読んだ用語は控えに入らないので、その数の実績だけは、もらったかどうかを入れる */
const READ = ACHIEVEMENTS.filter(a => a.stat === 'termsRead');
/** 称号の番号。レベルの称号に40、節目に20、相場の王に最後の1つ */
const PICKS = [...Array.from({ length: 40 }, (_, i) => (TITLES[i] ? `L${TITLES[i]!.level}` : '-')), ...Array.from({ length: 20 }, (_, i) => (MARKS[i] ? `M${MARKS[i]!.yen / 10_000}` : '-')), 'K'];
/** k2 には入れていない実績を、ほかの記録から数え直す */
function regain(s: SaveData) { const n = { ...s.stats, ...tally(s) }; for (const a of ACHIEVEMENTS) if (a.stat !== 'termsRead' && !s.achievements[a.id] && (n[a.stat] ?? 0) >= a.need) s.achievements = { ...s.achievements, [a.id]: s.updated }; }
const dayOf = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** 同じ人の記録かを見分ける、短い番号。作った時刻から決まり、短い控えから戻しても変わらない */
export const saveId = (s: SaveData) => (s.created < 4096 ? s.created : Math.floor(s.created / 7) % 4096);
const check = (t: string) => { let h = 11; for (let i = 0; i < t.length; i++) h = (Math.imul(h, 31) + t.charCodeAt(i)) >>> 0; return ABC[h & 63]! + ABC[(h >>> 7) & 63]!; };

export function miniCode(s: SaveData): string {
  const v: [bigint, bigint][] = []; const num = (x: number, r: number) => v.push([BigInt(Math.max(0, Math.min(r - 1, Math.floor(Number.isFinite(x) ? x : 0)))), BigInt(r)]);
  layout(s, { n: (get, _s, r) => { num(get(), r); }, bits: (len, get) => { for (let i = 0; i < len; i++) num(get(i) ? 1 : 0, 2); } });
  let n = 0n; for (let i = v.length - 1; i >= 0; i--) n = n * v[i]![1] + v[i]![0]; let t = ''; while (n > 0n) { t += ABC[Number(n & 63n)]!; n >>= 6n; } return HEAD + check(t) + t;
}
/** 短い控えを記録に戻す。コードだけでも、アドレスごと貼り付けられても読める */
export function readMini(text: string): SaveData | null {
  const h = /(?:^|#)k([12])([\w-]{2})([\w-]{8,124})$/.exec(text.replace(/\s+/g, '')), m = h?.slice(1), old = h?.[1] === '1'; if (!m || check(m[2]!) !== m[1]) return null;
  let n = 0n; for (let i = m[2]!.length - 1; i >= 0; i--) n = (n << 6n) | BigInt(ABC.indexOf(m[2]![i]!)); const take = (r: number) => { const R = BigInt(r), x = Number(n % R); n /= R; return x; };
  const s = freshSave(); layout(s, { n: (_g, set, r) => set(take(r)), bits: (len, _g, set) => { for (let i = 0; i < len; i++) if (take(2)) set(i); } }, old); if (old) s.owe = true; else { regain(s); s.battle = markPaid(s.battle); }
  if (s.updated > Date.now() + 2 * 86400e3) return null; s.onboarded = true; if (s.battle.win.oni) s.features = [...new Set<FeatureId>([...s.features, 'five'])]; s.assets = [{ d: dayOf(s.updated), v: s.account }]; return s;
}
