import { ACHIEVEMENTS } from '../content/achievements';
import { BATTLES } from '../content/battles';
import { ITEMS, type Slot } from '../content/items';
import { PROVERBS } from '../content/proverbs';
import { FIRST, STAGES } from '../content/stages';
import { BOND_STORIES } from '../content/stories';
import { PATTERN_IDS, type FeatureId, type StatKey } from '../content/types';
import { freshSave, openChBefore, openedBefore, type Experience, type SaveData } from './save';

/**
 * 短い控え（続きのコード）。記録の要点だけを128文字までに詰める。
 * ページのアドレスの末尾（#から後ろ）とクッキーに置き、手で写すのにも使う。日誌・資産グラフ・用語の既読・中断中の相場は入らない。
 *
 * 【守ること】欄の順番と幅は変えない。足すときは必ず末尾に足す（古いコードでは 0 として読める）。
 * 実績・衣装・格言・授業・型の配列も、並びを変えると別の物として戻ってしまうので、新しい物は末尾に足す。
 */
const HEAD = 'k1', ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', T0 = Date.UTC(2026, 0, 1);
const EXP: Experience[] = ['new', 'some', 'pro'], SLOTS: Slot[] = ['hat', 'face', 'neck', 'body', 'hand', 'room'], SPEED = [0.5, 1, 2, 4, 8];
const FEAT: FeatureId[] = ['limit', 'short', 'board', 'indicators', 'margin', 'multi', 'daily', 'dojo', 'free', 'oni'];
/** 数の上限。実績の条件に届けば十分なので、それより少し上で止める */
const STAT: [StatKey, number][] = [['sessions', 1024], ['trades', 64], ['wins', 64], ['sRanks', 16], ['aRanks', 16], ['stopsHonored', 128], ['plannedTrades', 128], ['calmDays', 32], ['goodLosses', 32], ['skillWins', 16], ['watchDays', 16], ['dailyDone', 64], ['drills', 1024], ['drillHits', 1024], ['loginDays', 128], ['bestStreak', 64], ['beatDaisuke', 16], ['beatKuro', 16], ['beatMirai', 16], ['shortTrades', 8], ['limitOrders', 16], ['parallels', 64], ['pets', 128], ['reviews', 16], ['bestScore', 101], ['bigR', 16], ['battleWins', 32], ['battleRank', 8]];

interface Port { n(get: () => number, set: (v: number) => void, radix: number): void; bits(len: number, get: (i: number) => boolean, set: (i: number) => void): void }
/** 書くときも読むときも、同じ順番でここを通す */
function layout(s: SaveData, p: Port) {
  const st = s.settings;
  p.n(() => Math.round((s.updated - T0) / 60e3), v => { s.updated = T0 + v * 60e3; }, 2 ** 24);
  p.n(() => saveId(s), v => { s.created = v; }, 4096);
  p.n(() => EXP.indexOf(s.exp), v => { s.exp = EXP[v] ?? 'new'; }, 3); p.n(() => EXP.indexOf(s.top), v => { s.top = EXP[v] ?? 'new'; }, 3); p.n(() => Number(s.tutorial), v => { s.tutorial = !!v; }, 2);
  p.n(() => s.xp, v => { s.xp = v; }, 2 ** 20); p.n(() => s.bones, v => { s.bones = v; }, 2 ** 17); p.n(() => s.bond, v => { s.bond = v; }, 4096); p.n(() => Math.round(s.account / 1000), v => { s.account = v * 1000; }, 2 ** 22); p.n(() => s.restarts, v => { s.restarts = v; }, 16);
  p.bits(10, i => s.features.includes(FEAT[i]!), i => { s.features = [...s.features, FEAT[i]!]; });
  const stage = (i: number) => p.n(() => { const x = STAGES[i] && s.stages[STAGES[i]!.id]; return x ? 1 + (x.stars[0] ? 1 : 0) + (x.stars[1] ? 2 : 0) + (x.stars[2] ? 4 : 0) : 0; }, v => { if (v && STAGES[i]) s.stages = { ...s.stages, [STAGES[i]!.id]: { stars: [!!((v - 1) & 1), !!((v - 1) & 2), !!((v - 1) & 4)], best: 0, plays: 1 } }; }, 9);
  for (let i = 0; i < FIRST; i++) stage(i);
  p.bits(48, i => !!ITEMS[i] && s.owned.includes(ITEMS[i]!.id), i => { if (ITEMS[i]) s.owned = [...new Set([...s.owned, ITEMS[i]!.id])]; });
  for (const k of SLOTS) p.n(() => 1 + ITEMS.findIndex(x => x.id === s.equip[k]), v => { s.equip = { ...s.equip, [k]: ITEMS[v - 1]?.slot === k ? ITEMS[v - 1]!.id : k === 'room' ? 'room_study' : null }; }, 49);
  for (let i = 0; i < 6; i++) for (const w of ['win', 'lose'] as const) p.n(() => s.battle[w][BATTLES[i]!.key] ?? 0, v => { if (v) s.battle = { ...s.battle, [w]: { ...s.battle[w], [BATTLES[i]!.key]: v } }; }, 8);
  p.bits(64, i => !!ACHIEVEMENTS[i] && !!s.achievements[ACHIEVEMENTS[i]!.id], i => { if (ACHIEVEMENTS[i]) s.achievements = { ...s.achievements, [ACHIEVEMENTS[i]!.id]: s.updated }; });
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
}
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
  const m = /(?:^|#)k1([\w-]{2})([\w-]{8,124})$/.exec(text.replace(/\s+/g, '')); if (!m || check(m[2]!) !== m[1]) return null;
  let n = 0n; for (let i = m[2]!.length - 1; i >= 0; i--) n = (n << 6n) | BigInt(ABC.indexOf(m[2]![i]!)); const take = (r: number) => { const R = BigInt(r), x = Number(n % R); n /= R; return x; };
  const s = freshSave(); layout(s, { n: (_g, set, r) => set(take(r)), bits: (len, _g, set) => { for (let i = 0; i < len; i++) if (take(2)) set(i); } });
  if (s.updated > Date.now() + 2 * 86400e3) return null; s.onboarded = true; s.assets = [{ d: dayOf(s.updated), v: s.account }]; return s;
}
