import { DaySim } from '../engine/day';
import { computed, signal } from '@preact/signals';
import { ACHIEVEMENTS, MISSIONS } from '../content/achievements';
import { BATTLES, battleOf, type BattleKey } from '../content/battles';
import { itemById, type Item, type Slot } from '../content/items';
import { guardOf, nextMark, type Mark, type MarkLog } from '../content/marks';
import { PROVERBS } from '../content/proverbs';
import { FIRST, LATER, PATH, stageById, STAGES } from '../content/stages';
import { BOND_STORIES } from '../content/stories';
import { titleNow } from '../content/titles';
import { PATTERN_IDS, type Achievement, type FeatureId, type Goal, type Mission, type MissionKind, type PatternId, type Proverb, type Stage, type StatKey } from '../content/types';
import { battlePoints, matchOf, sumPoints, type DayPoints } from '../engine/battle';
import { PATTERN_POOL } from '../engine/day';
import { wasTextbook } from '../engine/debrief';
import { dayEnv, internalEnv, parseEnv } from '../engine/env';
import { hash32, makeCode, Rng } from '../engine/rng';
import type { Broker, Trade } from '../engine/broker';
import { SEATS, type SeatId } from '../engine/rivals';
import { ENGINE, Session, type SavedSession, type SessionInit } from '../engine/session';
import { levelOf, sessionReward, type Reward } from './economy';
import { cameFrom, forget, mirror, offer, recover } from './keep';
import { dayShut, freshSave, isReal, loadSave, newerSave, markPaid, RULES, SKIP, START_ACCOUNT, wipeSave, writeSave, type Experience, type FreeRun, type SaveData, type SessionRecord, type Settings } from './save';
import { tally } from './tally';

export const save = signal<SaveData>(loadSave());
let timer = 0, dirty = false;
/** 別のタブなどが新しい記録を書いていたら、それを土台にする。古い画面が、新しい記録を消さないため */
export function syncSave() { const n = newerSave(); if (n) { clearTimeout(timer); dirty = false; save.value = n; } }
/** 状態を書き換えて保存する。画面は signal 経由で自動更新される */
export function update(fn: (s: SaveData) => void, now = false) { syncSave(); const s = { ...save.value }; fn(s); save.value = s; dirty = true; clearTimeout(timer); if (now) write(); else timer = setTimeout(() => { if (dirty) write(); }, 250) as unknown as number; }
const write = (now = false) => { clearTimeout(timer); dirty = false; writeSave(save.value); mirror(save.value, now); };
export const flush = () => { if (dirty) write(true); else mirror(save.value, true); };
export const replaceSave = (s: SaveData) => { offer.value = null; save.value = s; write(true); };
export const resetAll = () => { wipeSave(); forget(); save.value = freshSave(); write(); };
/** 起動したとき、いつもの場所に記録がなければ、予備の置き場所から戻す */
export async function wake() {
  if (save.value.onboarded) { offer.value = null; mirror(save.value, true); return; } const r = await recover(); if (!r || save.value.onboarded) return;
  cameFrom.value = r.from; replaceSave(r.s); notify({ t: 'info', text: r.from === 'spare' ? '端末の記録が消えていたので、予備から元に戻しました' : '端末の記録が消えていたので、控えから続きに戻しました（日誌と資産グラフは空になります）' });
}

export const level = computed(() => levelOf(save.value.xp));
export const env = computed(() => dayEnv(save.value.env, today()));
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayDiff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400e3);
const stat = (s: SaveData, k: StatKey) => s.stats[k] ?? 0;
export const bump = (s: SaveData, k: StatKey, n = 1) => { s.stats = { ...s.stats, [k]: stat(s, k) + n }; };
const peak = (s: SaveData, k: StatKey, v: number) => { if (v > stat(s, k)) s.stats = { ...s.stats, [k]: v }; };
export const setting = <K extends keyof Settings>(k: K, v: Settings[K]) => update(s => { s.settings = { ...s.settings, [k]: v }; });

/** 獲得のお知らせ。画面側が順番に表示する */
export type Toast = { t: 'ach'; a: Achievement } | { t: 'mission'; m: Mission } | { t: 'level'; from: number; to: number } | { t: 'feature'; f: FeatureId } | { t: 'item'; i: Item } | { t: 'proverb'; p: Proverb } | { t: 'info'; text: string } | { t: 'mark'; m: Mark; g: MarkLog['g'] } | { t: 'grad'; yen: number };
export const toasts = signal<Toast[]>([]);
export const notify = (x: Toast) => { toasts.value = [...toasts.value, x]; };

export const FEATURE_NAME: Record<FeatureId, { name: string; desc: string }> = {
  free: { name: 'フリートレード', desc: '好きな銘柄で、何度でも練習できる。負けても、口座のお金は減らない' }, daily: { name: '今日の相場', desc: '日替わりの相場に、口座のお金で挑む。1日1回だけの本番' }, limit: { name: '指値注文', desc: '値段を決めて待ちぶせできる' }, indicators: { name: '分析ツール', desc: 'ボリンジャーバンド・RSI・価格帯別出来高' },
  dojo: { name: '先読み道場', desc: '分かれ道の見込みを当てる練習' }, board: { name: '板と歩み値', desc: '注文の並びと約定の流れが見える' }, short: { name: '信用取引と空売り', desc: '値下がりもねらえる取引。損に上限がないので注意。フリートレードと今日の相場で選べる' }, margin: { name: '信用倍率2倍', desc: '信用取引を選ぶと、お金の2倍まで使える。損も2倍' }, multi: { name: '3銘柄同時', desc: 'フリートレードと今日の相場で、3つの銘柄を見比べて売買できる' }, five: { name: '5銘柄同時', desc: 'フリートレードと今日の相場で、5つの銘柄から選んで売買できる' }, oni: { name: '難易度「鬼」', desc: 'フランク先生の本気' },
};
export function unlock(s: SaveData, f: FeatureId, quiet = false) { if (s.features.includes(f)) return; s.features = [...s.features, f]; if (!quiet) notify({ t: 'feature', f }); }
export function grantItem(s: SaveData, id: string, quiet = false) { const i = itemById(id); if (!i || s.owned.includes(id)) return; s.owned = [...s.owned, id]; bump(s, 'itemsOwned'); if (!quiet) notify({ t: 'item', i }); }
export function addXp(s: SaveData, n: number) { const a = levelOf(s.xp).level; s.xp += n; const b = levelOf(s.xp).level; peak(s, 'level', b); if (b > a) { s.bones += 60 * (b - a); notify({ t: 'level', from: a, to: b }); } }

const EXP: Experience[] = ['new', 'some', 'pro'];
export function onboard(exp: Experience) {
  offer.value = null;
  update(s => {
    if (!s.onboarded) s.must = true; s.openCh = Math.max(s.openCh, SKIP[exp]); s.exp = exp; if (EXP.indexOf(exp) > EXP.indexOf(s.top)) s.top = exp; s.onboarded = true; const F: FeatureId[] = exp === 'new' ? [] : exp === 'some' ? ['free', 'daily', 'limit', 'indicators', 'dojo'] : ['free', 'daily', 'limit', 'indicators', 'dojo', 'board', 'short', 'margin', 'multi']; for (const f of F) unlock(s, f, true);
    s.assets = [{ d: today(), v: s.account }];
  }, true);
  visit();
}
/** 0章の準備運動が終わったか */
export const prepped = (s: SaveData) => PATH.every(x => x.chapter > 0 || s.stages[x.id]);
/** 話の開放。0章 → 経験に合わせて始める章 → その先は1話ずつ。飛ばした章は、0章が終われば好きに選べる。
 *  前から遊んでいる人（must でない）は、0章も足した話も好きなときに。足した話で、先への道はふさがない */
export function stageOpen(s: SaveData, st: Stage): boolean {
  if (s.stages[st.id]) return true; const after = (L: Stage[]) => { const i = L.indexOf(st); return i < 1 || !!s.stages[L[i - 1]!.id]; };
  if (!st.chapter) return !s.must || after(PATH.filter(x => !x.chapter)); if (s.must && !prepped(s)) return false;
  return st.chapter <= s.openCh || after(PATH.filter(x => x.chapter > s.openCh && (s.must || x === st || !LATER.has(x.id))));
}
/** その人にすすめる順番 */
export const courseOf = (s: SaveData): Stage[] => (s.must ? [...PATH.filter(x => !x.chapter), ...PATH.filter(x => x.chapter > s.openCh), ...PATH.filter(x => x.chapter && x.chapter <= s.openCh)] : [...STAGES.slice(0, FIRST), ...PATH.filter(x => x.chapter && LATER.has(x.id)), ...PATH.filter(x => !x.chapter)]);
export const nextStage = computed(() => courseOf(save.value).find(x => !save.value.stages[x.id] && stageOpen(save.value, x)) ?? null);

/** 1日1回の来訪処理。間が空いても責めない（連続は1日までなら途切れない） */
export function visit(): { days: number; bonus: number } | null {
  if (save.value.onboarded && save.value.owe) update(settleOwed, true); if (save.value.onboarded && owesStory(save.value)) update(s => { payStory(s); checkAch(s); }, true); const s0 = save.value, t = today(); if (!s0.onboarded) return null; if (s0.login.last === t) { if (s0.missions.date !== t) update(s => rollMissions(s, t), true); return null; } const gap = s0.login.last ? dayDiff(s0.login.last, t) : 1; let bonus = 0;
  // 端末の日付が戻っている間は、来訪に数えない。大きくずれていたときだけ、数え始めの日を直す
  if (gap < 0) { update(s => { if (gap < -2) s.login = { ...s.login, last: t }; if (s.missions.date !== t) rollMissions(s, t); }, true); return null; }
  update(s => { const streak = gap <= 2 ? s.login.streak + 1 : 1; bonus = 20 + Math.min(7, streak) * 5; s.login = { last: t, streak }; s.bones += bonus; bump(s, 'loginDays'); peak(s, 'bestStreak', streak); rollMissions(s, t); checkAch(s); }, true);
  return { days: gap, bonus };
}
const USABLE: Partial<Record<MissionKind, FeatureId>> = { daily: 'daily', drill: 'dojo' };
function rollMissions(s: SaveData, t: string) { const r = new Rng('mission|' + t); const kinds = new Set<string>(), ids: string[] = []; for (const m of r.shuffle(MISSIONS)) { const f = USABLE[m.kind]; if ((f && !s.features.includes(f)) || kinds.has(m.kind)) continue; if (m.kind === 'stage' && STAGES.every(x => s.stages[x.id])) continue; kinds.add(m.kind); ids.push(m.id); if (ids.length === 3) break; } s.missions = { date: t, ids, prog: {}, claimed: [], bonus: false }; }
export const missions = computed(() => save.value.missions.ids.map(id => MISSIONS.find(m => m.id === id)!).filter(Boolean).map(m => ({ m, n: Math.min(m.need, save.value.missions.prog[m.id] ?? 0), done: (save.value.missions.prog[m.id] ?? 0) >= m.need })));
export function progress(s: SaveData, kind: MissionKind, n = 1, ok: (m: Mission) => boolean = () => true) {
  for (const id of s.missions.ids) { const m = MISSIONS.find(x => x.id === id); if (!m || m.kind !== kind || !ok(m)) continue; const p = s.missions.prog[id] ?? 0; if (p >= m.need) continue; s.missions = { ...s.missions, prog: { ...s.missions.prog, [id]: p + n } }; if (p + n >= m.need && !s.missions.claimed.includes(id)) { s.missions.claimed = [...s.missions.claimed, id]; s.bones += m.bones; notify({ t: 'mission', m }); } }
  if (!s.missions.bonus && s.missions.ids.length && s.missions.claimed.length === s.missions.ids.length) { s.missions = { ...s.missions, bonus: true }; s.bones += 100; s.bond += 2; notify({ t: 'info', text: 'ミッションをすべて達成！ 骨コイン+100' }); }
}
export function checkAch(s: SaveData) {
  s.stats = { ...s.stats, ...tally(s) };
  for (const a of ACHIEVEMENTS) if (!s.achievements[a.id] && stat(s, a.stat) >= a.need) { s.achievements = { ...s.achievements, [a.id]: Date.now() }; s.bones += a.bones; notify({ t: 'ach', a }); if (a.item) grantItem(s, a.item); }
}
export const addBond = (s: SaveData, n: number) => { s.bond += n; };

// ───────── 運用口座 ─────────
/** いま名のる称号 */
export const myTitle = computed(() => titleNow(levelOf(save.value.xp).level, save.value.battle.win, save.value.title, save.value.marks));
export const pickTitle = (pick: string) => update(s => { s.title = pick; }, true);
/** 節目に届いたか。1回で2つ越えることもある。渡したものは、あとで口座が減っても取り上げない */
function reach(s: SaveData, d = today()) { const g = guardOf(s.guard.dd); for (let m = nextMark(s.marks); m && s.account >= m.yen; m = nextMark(s.marks)) { s.marks = { ...s.marks, [m.yen]: { d, g } }; s.guard = { ...s.guard, hi: s.account, dd: 0 }; for (const i of m.items) grantItem(s, i, true); notify({ t: 'mark', m, g }); } }
/** 口座のお金を動かす。売買の損益は、守りの成績に入れる。賞金と挑戦料（flow）は、減った割合が変わらないよう、最高額もいっしょに動かす */
export function moveAccount(s: SaveData, yen: number, flow = false) {
  const was = s.account, G = s.guard, t = today(); s.account = Math.max(0, Math.round(was + yen)); s.assets = [...s.assets.filter(z => z.d !== t), { d: t, v: s.account }].slice(-400);
  if (flow) s.guard = { ...G, hi: Math.max(s.account, was > 0 ? Math.round((G.hi * s.account) / was) : s.account) }; else { const hi = Math.max(G.hi, s.account), dd = 1 - s.account / Math.max(1, hi); s.guard = { hi, dd: Math.max(G.dd, dd), worst: Math.max(G.worst, dd) }; }
  reach(s);
}
export { dayShut, isReal };
/** いま全部を成行で手じまいしたときの、一日の損益（株数が多いときのすべりも入れる） */
export const cutPnl = (b: Broker): number => { let y = b.realized; for (const p of b.pos.values()) y += p.side * (b.quote(p.stock, p.side > 0 ? -1 : 1, p.qty) - p.avg) * p.qty; return Math.round(y); };
/** 値が付いていなくて（特別気配、ストップ高・安）、いまは手じまいできない建玉があるか */
export const waits = (b: Broker) => [...b.pos.values()].some(p => { const s = b.sim.stocks[p.stock]!; return s.quoting || (p.side > 0 ? s.lockedDown : s.lockedUp); });
/** 復元した写しで手じまいする。値の付いていない銘柄は、付いてから（付かなければ大引けで）売る。やめるボタンで、売れないはずの値段から逃げられないように */
function closeOut(x: Session): number {
  if (!waits(x.broker)) return cutPnl(x.broker); const all = () => { for (const i of [...x.broker.pos.keys()]) x.act({ k: 'close', i }); };
  for (const o of [...x.broker.pending]) x.act({ k: 'cancel', id: o.id }); all(); while (x.broker.pos.size && !x.sim.closed) { x.tick(); all(); } return Math.round(x.broker.realized);
}
/** 中断した相場を、いま手じまいしたときの損益。開けない記録（作り方が変わった、壊れた）では 0 */
function openPnlOf(a: SavedSession): number { if ((a.v ?? 1) !== ENGINE) return 0; try { return closeOut(Session.resume(a)); } catch { return 0; } }
/** 中断中の本番に、まだ値の付かない建玉があるか。あるときは、先の値段が分かってしまうので、損益を見せない */
export const openWaits = (): boolean => { const a = save.value.active; if (!a || (a.v ?? 1) !== ENGINE) return false; try { return waits(Session.resume(a).broker); } catch { return false; } };
/** 本番の相場を途中でやめたら、その時の値段で全部を手じまいして、損益を口座に入れる。見てから無かったことにはできない。連続トレードは、途中の日をやめたら、そこで終わり */
function walkOut(s: SaveData) { const a = s.active; if (a?.init.run) { if (s.run?.id === a.init.run.id) s.run = null; s.active = null; return; } if (!a || !isReal(a.init)) return; s.active = null; if (dayShut(s, a.init.cfg.code)) return;
  const yen = openPnlOf(a); s.daily = { ...s.daily, quit: [...(s.daily.quit ?? []), a.init.cfg.code.slice(4)].slice(-60) }; if (yen) { moveAccount(s, yen); checkAch(s); } }
/** いま進んでいる本番・勝負・連続トレードの、今日の分か */
const live = (s: SaveData, i: SessionInit) => (isReal(i) ? !dayShut(s, i.cfg.code) : i.battle ? i.cfg.code.startsWith(`BT-${s.battle.cur?.id}-`) && s.battle.cur!.me.length === i.battle.day : i.run ? i.run.id === s.run?.id && s.run.me.length === i.run.day : false);
/** ほかの画面で進んでいる大事な相場が、保存されているか。古い画面から、上書きも片づけもしない */
const guarded = (s: SaveData, i: SessionInit) => !!s.active && s.active.init.cfg.code !== i.cfg.code && live(s, s.active.init);
/** 途中の相場を保存する。ほかの画面でもう終わったものは、生き返らせない */
export const keepSession = (x: Session) => update(s => { const i = x.init; if (((isReal(i) || i.battle || i.run) && !live(s, i)) || guarded(s, i)) return; const a = x.save(); s.active = isReal(i) ? { ...a, pnl: waits(x.broker) ? openPnlOf(a) : cutPnl(x.broker) } : a; });
/** 画面のメニューから、いまの相場をやめる。ほかの画面で別のものが進んでいたら、そちらには触らない */
export const leaveSession = (i: SessionInit) => { syncSave(); if (!guarded(save.value, i)) { if (i.battle) { if (live(save.value, i)) quitBattle(); } else quitSession(); } };
/** 中断中の本番の、いまの損益 */
export const openPnl = (): number => (save.value.active ? openPnlOf(save.value.active) : 0);
/** 始める直前の条件。中断中の本番を清算し、今日の相場の元手を、いまの口座に合わせる */
export function readyInit(i: SessionInit): SessionInit { if (save.value.active && isReal(save.value.active.init)) quitSession(); return isReal(i) ? { ...i, cfg: { ...i.cfg, capital: Math.round(save.value.account) } } : i; }
/** いまの相場をやめる */
export const quitSession = () => update(s => { walkOut(s); s.active = null; }, true);
/** フリートレードと今日の相場で、同時に見られる銘柄の数。3つは授業 5-2 の修了か、クロさんに挑めるようになったら。5つは、ダニエレに挑めるようになったら */
export const openStocks = (s: SaveData) => { if (battleState(s, 'kuro') === 'open') unlock(s, 'multi'); if (battleState(s, 'daniele') === 'open') { unlock(s, 'multi'); unlock(s, 'five'); } };
export const stocksOf = (s: SaveData): (1 | 3 | 5)[] => (s.features.includes('five') ? [1, 3, 5] : s.features.includes('multi') ? [1, 3] : [1]);
/** フリートレードで選べる元手。1000万円はフランク先生に、1億円はダニエレに挑めるようになったら */
export const CAPS = [START_ACCOUNT, 10_000_000, 100_000_000] as const;
export const capsOf = (s: SaveData): number[] => CAPS.filter((_, i) => !i || battleState(s, i === 1 ? 'frank' : 'daniele') === 'open');
/** 何日つづけて取引できるか。3日はクロさん、5日はフランク先生に挑めるようになったら。7日は、ダニエレに勝ったら */
export const DAYS = [1, 3, 5, 7] as const;
export const daysOf = (s: SaveData): number[] => DAYS.filter(n => n === 1 || (n === 7 ? !!s.battle.win.daniele : battleState(s, n === 3 ? 'kuro' : 'frank') === 'open'));
/** 元手と日数の、いま開いているもの（お知らせ用） */
const perksOf = (s: SaveData) => [...capsOf(s).slice(1).map(c => `元手${c >= 1e8 ? `${c / 1e8}億円` : `${c / 1e4}万円`}`), ...daysOf(s).slice(1).map(n => `${n}日連続`)];
/** 一度でも勝った相手は、フリートレードに呼べる */
export const canCall = (s: SaveData, k: BattleKey) => !!s.battle.win[k];
/** いま呼んでいる仲間。フランク先生と「鬼」は同じ人なので、どちらかだけ */
export const matesOf = (s: SaveData): BattleKey[] => s.mates.filter((k, i, a) => canCall(s, k) && a.indexOf(k) === i && !(k === 'oni' && a.includes('frank'))).slice(0, SEATS);
/** 仲間を呼ぶ・帰す。席がいっぱいなら何もせずに false */
export function callMate(k: BattleKey): boolean {
  const s = save.value, now = matesOf(s); if (now.includes(k)) { update(z => { z.mates = now.filter(x => x !== k); }, true); return true; } const twin = k === 'oni' ? 'frank' : k === 'frank' ? 'oni' : null, rest = now.filter(x => x !== twin);
  if (!canCall(s, k) || rest.length >= SEATS) return false; update(z => { z.mates = [...rest, k]; }, true); return true;
}
/** 1.9.0 までの記録に、それまでの分の節目と、勝った相手の賞金を渡す。減りは資産グラフから数える（ちょうど10万円きざみの減りは挑戦料とみる） */
function settleOwed(s: SaveData) {
  if (!s.owe) return; s.owe = false; const now = s.account, log = s.assets; s.guard = { hi: START_ACCOUNT, dd: 0, worst: 0 }; s.account = START_ACCOUNT;
  for (const a of [...log, { d: today(), v: now }]) { const d = a.v - s.account; if (s.account < 900_000 && a.v === START_ACCOUNT) { s.account = a.v; s.guard = { ...s.guard, hi: a.v, dd: 0 }; continue; } s.account = a.v; const G = s.guard; if (d < 0 && d % 100_000 === 0) s.guard = { ...G, hi: Math.max(a.v, G.hi + d) }; else { const hi = Math.max(G.hi, a.v), dd = 1 - a.v / Math.max(1, hi); s.guard = { hi, dd: Math.max(G.dd, dd), worst: Math.max(G.worst, dd) }; } reach(s, a.d); }
  s.assets = log; const won = BATTLES.filter(b => b.prize && s.battle.win[b.key] && !s.battle.paid?.[b.key]).reduce((n, b) => n + b.prize!, 0); s.battle = markPaid(s.battle); if (won) { notify({ t: 'info', text: `これまでのバトルの賞金、${won / 10_000}万円が口座に入りました` }); moveAccount(s, won, true); } openStocks(s); checkAch(s);
}

// ───────── 相場の用意 ─────────
/** 信用取引（空売りか信用2倍）がまだ開いていなければ、現物だけの口座。同じ日に、同じお金で同じ銘柄を買い直せない */
export const cashOnly = (s: SaveData) => !s.features.includes('short') && !s.features.includes('margin');
const cashOf = (s: SaveData) => (cashOnly(s) ? { cash: true } : {});
/** えらんだ取引のしかた。現物は、持っているお金の分の買いだけ。信用は、空売りができて、「信用倍率2倍」が開いていればお金の2倍まで */
const howOf = (s: SaveData, margin: boolean): Pick<SessionInit, 'leverage' | 'cash'> => (margin && !cashOnly(s) ? { leverage: s.features.includes('margin') ? 2 : 1 } : { leverage: 1, cash: true });
/** 前に遊んだ日の、取引のしかた */
const howWas = (h: { lev?: number; cash?: boolean }): Pick<SessionInit, 'leverage' | 'cash'> => ({ leverage: h.lev === 2 ? 2 : 1, ...(h.cash ? { cash: true } : {}) });
const howNow = (i: SessionInit) => ({ lev: i.leverage, ...(i.cash ? { cash: true } : {}) });
let salt = 0; export const newCode = () => makeCode(new Rng(`${Date.now()}|${performance.now()}|${salt++}`));
/** cap は元手、seats は一緒に取引する仲間、margin は信用取引か（なければ、いまの選び方）。型の練習（forced）では、どれも使わない */
export function freeInit(code: string, d: SessionInit['cfg']['difficulty'], n: number, forced?: PatternId, { cap = START_ACCOUNT, seats = [] as SeatId[], margin = save.value.settings.margin } = {}): SessionInit {
  const s = save.value, r = new Rng('pick|' + code), pool = PATTERN_POOL[d]; const pats = forced ? [forced] : r.shuffle(pool).slice(0, n);
  return { cfg: { code, difficulty: d, patterns: pats, env: env.value, capital: forced ? START_ACCOUNT : cap }, mode: forced ? 'replay' : 'free', coach: s.settings.coach, assisted: !!forced, ...(seats.length && !forced ? { seats } : {}), ...howOf(s, margin || !!forced) };
}
// ───────── 連続トレード（フリートレードの、何日かを通した勝負） ─────────
const sumY = (a: number[]) => a.reduce((x, y) => x + y, 0);
/** 新しく始める。途中のものは終わりになる */
export function startRun(o: { days: number; d: FreeRun['d']; n: number; cap: number; seats: SeatId[]; margin?: boolean }) { if (save.value.active?.init.run) quitSession(); update(s => { s.run = { margin: s.settings.margin, ...o, id: newCode(), me: [], foe: o.seats.map(() => []) }; }, true); }
export const quitRun = () => update(s => { if (s.active?.init.run) s.active = null; s.run = null; }, true);
/** 今日の分。日が変わると、銘柄も地合いも変わる。もうけも損も、次の日の持ち金に持ち越す */
export function runInit(): SessionInit | null {
  const R = save.value.run; if (!R) return null; const day = R.me.length, purse = (p: number[]) => Math.max(100_000, R.cap + sumY(p)), pats = new Rng('rn|' + R.id).shuffle(PATTERN_POOL[R.d]), patterns = Array.from({ length: R.n }, (_, k) => pats[(day * R.n + k) % pats.length]!), of = (code: string) => { const i = freeInit(code, R.d, R.n, undefined, { cap: purse(R.me), seats: R.seats, margin: R.margin ?? true }); return { ...i, cfg: { ...i.cfg, env: internalEnv(code), patterns } }; };
  // 前の日と同じ会社が出たら、コードの末尾に文字を足して引き直す。続けて出ると、値段がつながらないのが変に見える
  let i = of(`RN-${R.id}-${day + 1}`); for (const x of 'ABCDEFGHJKLM') { if (!R.prev?.length || !new DaySim(i.cfg).stocks.some(k => R.prev!.includes(k.spec.company.code))) break; i = of(`RN-${R.id}-${day + 1}${x}`); }
  return { ...i, run: { id: R.id, day, days: R.days, base: R.cap, purses: R.foe.map(purse) } };
}
/** 順位。同じ額なら、君が上 */
export const placeOf = (me: number, foe: number[]) => 1 + foe.filter(f => f > me).length;
export interface RunOut { day: number; days: number; base: number; seats: SeatId[]; me: number[]; foe: number[][]; end: boolean; /** 合計での順位 */ place: number }
function settleRun(s: SaveData, x: Session, reward: Reward): RunOut | null {
  const r = x.init.run, R = s.run; if (!r || !R || R.id !== r.id || R.me.length !== r.day) return null;
  const me = [...R.me, Math.round(x.result().pnl)], foe = R.foe.map((f, i) => [...f, Math.round(x.rivals[i]!.broker.realized)]), end = me.length >= R.days, place = placeOf(sumY(me), foe.map(sumY));
  s.run = end ? null : { ...R, me, foe, prev: x.sim.stocks.map(k => k.spec.company.code) }; if (end && place === 1 && foe.length) { const n = R.days * 20, e = Math.round(n * 0.6); reward.parts.push({ name: `${R.days}日勝負で1位`, xp: e, bones: n }); reward.xp += e; reward.bones += n; }
  return { day: r.day, days: R.days, base: R.cap, seats: R.seats, me, foe, end, place };
}
/** 本番を終えたあとの復習。難易度を選び直しても、地合いが新しくなっても、本番とまったく同じ一日 */
const dailyDone = (): SessionInit | null => { const { cfg: c, how: h } = save.value.daily; return !dailyOpen() && c && c.code === 'DAY-' + today() ? { cfg: c, mode: 'daily', leverage: 1, coach: save.value.settings.coach, assisted: true, ...(h ? howWas(h) : cashOf(save.value)) } : null; };
/** n は銘柄の数、margin は信用取引か */
export function dailyInit(d: SessionInit['cfg']['difficulty'], n = 1, margin = save.value.settings.dayMargin): SessionInit { const was = dailyDone(); if (was) return was; const t = today(), code = 'DAY-' + t; const r = new Rng(code + d), pool = PATTERN_POOL[d], one = r.pick(pool); return { cfg: { code, difficulty: d, patterns: [one, ...r.shuffle(pool.filter(p => p !== one))].slice(0, n), env: env.value, capital: Math.round(save.value.account) }, mode: 'daily', coach: save.value.settings.coach, assisted: !dailyOpen(), ...howOf(save.value, margin) }; }
/** 今日の相場にまだ挑んでいないか（始めた時点で、その日の本番は使ったことになる） */
export const dailyOpen = () => { const t = today(), d = save.value.daily; return d.date !== t && d.started !== t && !dayShut(save.value, 'DAY-' + t); };
/** 授業の相場の条件。決算・グロースは、それが題材の話だけに出る */
const lessonOf = (st?: Stage) => ({ lesson: true, ...(st?.report ? { report: true } : {}), ...(st?.growth ? { growth: true } : {}) });
export function stageInit(st: Stage): SessionInit { const n = save.value.tries[st.id] ?? 0; return { cfg: { code: `ST${st.id}-${makeCode(new Rng(`${st.id}|${n}|${save.value.created}`))}`, difficulty: st.difficulty, patterns: [st.scenario], env: internalEnv('stage' + st.id), capital: START_ACCOUNT, ...lessonOf(st) }, mode: 'stage', stageId: st.id, leverage: 1, coach: save.value.settings.coach, ...(st.cash ? { cash: true } : cashOf(save.value)) }; }
// ───────── バトル ─────────
/** 授業の全部の話で、★を1つ以上取ったか */
export const starred = (s: SaveData, id: string) => !!s.stages[id]?.stars.some(Boolean);
export const starsAll = (s: SaveData) => STAGES.every(x => starred(s, x.id));
/** 全話修了の賞金。0章から6章までの全部の話で★を1つ以上取ると、1度だけ口座に入る */
export const STORY_PRIZE = 1_000_000;
const owesStory = (s: SaveData) => !s.battle.paid?.story && starsAll(s);
function payStory(s: SaveData) { if (!owesStory(s)) return; s.battle = { ...s.battle, paid: { ...s.battle.paid, story: 1 } }; notify({ t: 'grad', yen: STORY_PRIZE }); moveAccount(s, STORY_PRIZE, true); }
/** hidden=まだ存在を知らせない / hint=影だけ / lock=前の相手に勝つと開く / open。
 *  「鬼」は影だけ見せて先の楽しみにする（フランク先生に3勝＋全部の話で★1つ以上。条件は画面に書かない）。ダニエレは、鬼に勝った瞬間にはじめてあらわれる。それまでは影も出さない。もう勝負をした人には、鬼に勝った記録がなくても見せる。
 *  一度でも挑めるようになった相手は、条件が変わっても閉じない */
export function battleState(s: SaveData, k: BattleKey): 'hidden' | 'hint' | 'lock' | 'open' {
  const w = s.battle.win; if (k === 'daniele') return w.oni || w.daniele || s.battle.lose.daniele || s.battle.cur?.key === 'daniele' ? 'open' : 'hidden';
  if (w[k] || s.battle.lose[k] || s.battle.cur?.key === k || s.battle.open.includes(k)) return 'open'; const i = BATTLES.findIndex(b => b.key === k), ok = i === 0 || (w[BATTLES[i - 1]!.key] ?? 0) >= (BATTLES[i]!.need ?? 1);
  return k === 'oni' ? (ok && starsAll(s) ? 'open' : 'hint') : ok ? 'open' : 'lock';
}
/** 挑めるようになるまで、1つ前の相手にあと何勝か */
export const winsLeft = (s: SaveData, k: BattleKey) => { const i = BATTLES.findIndex(b => b.key === k); return i < 1 ? 0 : Math.max(0, (BATTLES[i]!.need ?? 1) - (s.battle.win[BATTLES[i - 1]!.key] ?? 0)); };
/** 挑戦料。口座から、挑むたびに払う。はじめのお金（300万円）を超えた分からしか払えない。再起プログラムで戻したお金を使って、何度でも挑めないように */
export const feeOf = (k: BattleKey) => battleOf(k).money?.fee ?? 0;
export const canPay = (s: SaveData, k: BattleKey) => !feeOf(k) || s.account >= START_ACCOUNT + feeOf(k);
/** 0章から始める人は、準備運動の4話が終わるまで、バトルに出られない。もう勝負をしたことがある人は、そのまま続けられる */
export const battleOpen = (s: SaveData) => s.features.includes('free') && (!s.must || prepped(s) || !!s.battle.cur || [s.battle.win, s.battle.lose].some(o => Object.values(o).some(n => n)));
/** バトルに出るまでに、終える授業 */
export const battleNeed = (s: SaveData) => (s.features.includes('free') ? '0章' : '1-3');
/** 今日の分の相場。1つの勝負の中では、地合いも型も日ごとに変わる */
export function battleInit(): SessionInit | null {
  const R = save.value.battle.cur; if (!R) return null; const B = battleOf(R.key), $ = B.money, day = R.me.length, purse = (p: DayPoints[]) => Math.max(100_000, $!.capital + ($!.carry ? sumPoints(p) : 0)), code = `BT-${R.id}-${day + 1}`, pats = new Rng('bt|' + R.id).shuffle(PATTERN_POOL[B.d]);
  return { cfg: { code, difficulty: B.d, patterns: Array.from({ length: B.stocks }, (_, i) => pats[(day * B.stocks + i) % pats.length]!), env: internalEnv(code), capital: $ ? purse(R.me) : START_ACCOUNT }, mode: 'battle', leverage: B.leverage, coach: false, ...(B.short ? {} : { cash: true }), battle: { foe: B.foe, day, days: B.days, key: R.key, short: B.short, ...($ ? { money: true, rule: { cap: $.cap }, chase: !!$.chase, lead: sumPoints(R.me) - sumPoints(R.foe), ...($.carry ? { carry: true, foeCapital: purse(R.foe) } : {}) } : {}) } };
}
const drop = (s: SaveData) => { const R = s.battle.cur; if (!R) return; s.battle = { ...s.battle, cur: null, lose: { ...s.battle.lose, [R.key]: (s.battle.lose[R.key] ?? 0) + 1 } }; };
/** 新しい勝負を始める。挑戦料が払えなければ、何もせずに false */
export function startBattle(key: BattleKey): boolean { const a = save.value.active; const fee = feeOf(key), real = !!a && isReal(a.init);
  if (!canPay({ ...save.value, account: save.value.account + (real ? openPnl() : 0) }, key)) { notify({ t: 'info', text: real ? '中断中の今日の相場を手じまいすると、挑戦料に足りなくなります。先に、今日の相場を終えてください' : '口座のお金が、挑戦料に足りません' }); return false; }
  if (real || a?.init.run) quitSession(); update(s => { drop(s); if (fee) moveAccount(s, -fee, true); if (s.active?.init.battle) s.active = null; s.battle = { ...s.battle, seen: true, cur: { key, id: makeCode(new Rng(`${Date.now()}|${performance.now()}|${salt++}`)), me: [], foe: [], v: RULES } }; }, true); return true; }
/** 途中でやめたら、その勝負は負け */
export const quitBattle = () => update(s => { drop(s); if (s.active?.init.battle) s.active = null; }, true);
export interface BattleOut { /** 口座に入った賞金 */ prize?: number; key: BattleKey; day: number; days: number; me: DayPoints[]; foe: DayPoints[]; end: 'win' | 'lose' | null; first: boolean; /** 戴冠の場面を見せるか */ crown?: boolean }
function settleBattle(s: SaveData, x: Session, reward: Reward): BattleOut | null {
  const b = x.init.battle, R = s.battle.cur, rv = x.rivalScores()[0]; if (!b || !R || !rv || R.key !== b.key || R.me.length !== b.day || !x.init.cfg.code.startsWith(`BT-${R.id}-`)) return null;
  const B = battleOf(R.key), me = [...R.me, battlePoints(x.result(), !!B.money)], foe = [...R.foe, battlePoints(rv.score, !!B.money)], end = me.length >= B.days ? matchOf(me, foe) : null, first = end === 'win' && !s.battle.win[B.key];
  if (!end) { s.battle = { ...s.battle, cur: { ...R, me, foe } }; return { key: B.key, day: b.day, days: B.days, me, foe, end, first }; }
  const perks = perksOf(s); s.battle = { ...s.battle, cur: null, [end]: { ...s.battle[end], [B.key]: (s.battle[end][B.key] ?? 0) + 1 } };
  const crown = end === 'win' && B.key === 'daniele' && !s.battle.crown; if (crown) s.battle = { ...s.battle, crown: { d: today(), me: sumPoints(me), foe: sumPoints(foe), days: B.days } };
  if (end === 'win') { const n = first ? B.bones : Math.round(B.bones / 5), e = Math.round(n * 0.6); reward.parts.push({ name: `${B.name}に勝利${first ? '（はじめて）' : ''}`, xp: e, bones: n }); reward.xp += e; reward.bones += n; bump(s, 'battleWins'); peak(s, 'battleRank', BATTLES.indexOf(B) + 1); if (first && B.item) grantItem(s, B.item); if (first) for (const g of B.gifts ?? []) grantItem(s, g); if (first && B.prize) { moveAccount(s, B.prize, true); s.battle = markPaid(s.battle); } openStocks(s);
    if (first) notify({ t: 'info', text: `${B.name}を、フリートレードに呼べるようになりました` }); /* 鬼に勝った日の分は、ダニエレがあらわれてから知らせる（metDaniele） */ const more = B.key === 'oni' ? [] : perksOf(s).filter(p => !perks.includes(p)); if (more.length) notify({ t: 'info', text: `フリートレードで「${more.join('」「')}」が選べるようになりました` }); }
  return { key: B.key, day: b.day, days: B.days, me, foe, end, first, ...(first && B.prize ? { prize: B.prize } : {}), ...(crown ? { crown } : {}) };
}
/** 取引を始めるときの記録。下見してからのやり直しを、本番として数えないため */
export function beginSession(i: SessionInit) { update(s => { s.last = null; walkOut(s); if (s.active?.init.battle && !i.battle) { drop(s); s.active = null; } if (i.mode === 'daily' && !i.assisted) s.daily = { ...s.daily, started: i.cfg.code.slice(4), cfg: { ...i.cfg, env: { ...i.cfg.env, notes: [] } }, how: howNow(i) }; if (i.stageId) s.tries = { ...s.tries, [i.stageId]: (s.tries[i.stageId] ?? 0) + 1 }; }, true); }
/** 日誌に残っている一日を、そのまま作り直す */
export function recordInit(r: SessionRecord): SessionInit | null { const st = r.stage ? stageById(r.stage) : undefined; return r.pats && r.env ? { cfg: { code: r.code, difficulty: r.d, patterns: r.pats, env: r.env, capital: r.cap, ...(r.lesson ? lessonOf(st) : {}) }, mode: 'replay', coach: save.value.settings.coach, assisted: true, ...(r.lev ? howWas(r) : st?.cash ? howOf(save.value, false) : howOf(save.value, true)) } : null; }
/** 相場コードの書き方のゆれ（全角、小文字、いろいろな横棒、横棒の抜け）をそろえる */
export const normCode = (t: string) => { const c = t.normalize('NFKC').trim().toUpperCase().replace(/([0-9A-Z])[\u2010-\u2015\u2212\u30fc](?=[0-9A-Z])/g, '$1-'); return /^[2-9A-Z]{8}$/.test(c) ? `${c.slice(0, 4)}-${c.slice(4)}` : c; };
/** 相場コードから始める。日誌にあれば同じ一日、なければ今日の地合いで作る。授業と日替わりのコードは日誌にあるときだけ使える */
export function codeInit(code: string, d: SessionInit['cfg']['difficulty'], n: number, more: { cap?: number; seats?: SeatId[] } = {}): SessionInit | null { const r = save.value.records.find(x => x.code === code), i = r && recordInit(r); if (i) return i; return /^(ST\d|DAY-)/.test(code) ? null : { ...freeInit(code, d, n, undefined, more), mode: 'replay', assisted: true }; }
/** 苦手な型を優先して出題する */
export function weakPatterns(s: SaveData): { id: PatternId; score: number; n: number }[] { return PATTERN_IDS.map(id => { const p = s.patterns[id]; const n = p?.n ?? 0, dr = p?.drills ?? 0; return { id, n: n + dr, score: n ? p!.sumJ / n : dr ? (p!.hits / dr) * 100 : 60 }; }).filter(x => x.n > 0).sort((a, b) => a.score - b.score); }

// ───────── 終了処理 ─────────
/** もうけが、注文のときに見えていた「想定損失」の何倍だったか。画面の「2倍」どおりに利確したら2倍と数える（すべりの分だけ甘く見る） */
export const wonR = (t: Trade) => (t.risk0 ? t.pnl / (t.risk0 * t.maxQty) + 0.1 : 0);
export function judgeGoal(g: Goal, x: Session): boolean {
  const s = x.result(), T = x.broker.trades, E = T.flatMap(t => t.entries), R = s.reviews;
  switch (g.id) {
    case 'finish': return true; case 'score': return s.judgement >= g.min; case 'profit': return s.pnl > 0; case 'max_loss_pct': return s.pnlPct >= -g.pct;
    case 'min_trades': return T.length >= g.n; case 'max_trades': return T.length <= g.n; case 'use_stop': return T.length > 0 && E.every(e => e.stop !== null); case 'risk_under': return T.length > 0 && R.every(r => r.entry.riskPct <= g.pct + 0.05);
    case 'no_chase': return T.length > 0 && R.every(r => !r.entry.chase); case 'no_nanpin': return T.length > 0 && R.every(r => !r.adds.some(a => a.nanpin)); case 'win_r': return T.some(t => wonR(t) >= g.r); case 'tag_all': return T.length > 0 && T.every(t => t.tag && t.tag !== 'none');
    case 'wait': return T.every(t => Math.min(t.entries[0]!.m, t.entries[0]!.at) >= g.minutes); /* 寄り付き前や早い時間に出した注文は、あとで約定しても数える */ case 'use_target': return T.length > 0 && T.every(t => t.target0 !== null); case 'pre_order': return x.log.some(l => l.a.k === 'order' && l.t === 0); case 'flat_by_close': return T.length > 0 && T.every(t => t.exits.every(e => e.why !== 'close')); case 'use_limit': return x.log.some(l => l.a.k === 'order' && l.a.o.price != null); case 'use_short': return T.some(t => t.side < 0);
    case 'beat': return s.judgement > (x.rivalScores().find(r => r.id === g.rival)?.score.judgement ?? 0);
  }
}
/** 一度も売買しなかった日には、達成にならない目標 */
const NEED_TRADE: Goal['id'][] = ['no_chase', 'no_nanpin', 'use_stop', 'use_target', 'risk_under', 'tag_all', 'flat_by_close'];
export interface Outcome { reward: Reward; goals: { text: string; ok: boolean; fresh: boolean }[] | null; firstClear: boolean; proverb: Proverb | null; stamps: { id: PatternId; tb: boolean; fresh: boolean }[]; xpFrom: number; rescued: boolean; rivals: ReturnType<Session['rivalScores']>; battle?: BattleOut; run?: RunOut; /** 口座の動き */ acct?: { from: number; to: number } }

/** 清算は1つの取引につき1回だけ。もう一度呼ばれても、前の結果を返す */
const settled = new WeakMap<Session, Outcome>();
export function finishSession(x: Session): Outcome {
  const was = settled.get(x); if (was) return was; syncSave(); const twice = isReal(x.init) && dayShut(save.value, x.init.cfg.code);
  // ほかの画面でもう清算した本番は、復習として扱う
  const sc = x.result(), I: SessionInit = twice ? { ...x.init, assisted: true, mode: 'replay' } : x.init, rv = x.rivalScores(), reward = sessionReward(sc, I.cfg.difficulty, !!I.assisted), out: Outcome = { reward, goals: null, firstClear: false, proverb: null, stamps: [], xpFrom: save.value.xp, rescued: false, rivals: rv }, main = x.sim.stocks[x.broker.trades[0]?.stock ?? 0]!, multi = x.sim.stocks.length > 1;
  const oni = battleState(save.value, 'oni'); if (twice) notify({ t: 'info', text: 'この日の本番は、ほかの画面で清算ずみです。口座のお金は動きません' });
  update(s => {
    if (!guarded(s, x.init)) s.active = null; const T = x.broker.trades;
    if (I.stageId) {
      const st = stageById(I.stageId)!, prev = s.stages[st.id], now = st.goals.map(g => judgeGoal(g, x)); out.goals = st.goals.map((g, i) => ({ text: !T.length && NEED_TRADE.includes(g.id) ? `${g.text}（売買した日だけ数えます）` : g.text, ok: now[i]!, fresh: now[i]! && !prev?.stars[i] })); out.firstClear = !prev;
      s.stages = { ...s.stages, [st.id]: { stars: st.goals.map((_, i) => now[i]! || !!prev?.stars[i]) as [boolean, boolean, boolean], best: Math.max(prev?.best ?? 0, sc.judgement), plays: (prev?.plays ?? 0) + 1 } };
      const fresh = out.goals.filter(g => g.fresh).length; if (fresh) { reward.parts.push({ name: `新しい★ ×${fresh}`, xp: fresh * 15, bones: fresh * 25 }); reward.xp += fresh * 15; reward.bones += fresh * 25; }
      if (!prev) { reward.parts.push({ name: 'はじめての修了', xp: 30, bones: 40 }); reward.xp += 30; reward.bones += 40; if (st.unlock) unlock(s, st.unlock); if (st.id === '3-5') grantItem(s, 'hat_cap'); if (st.id === '6-5') grantItem(s, 'hat_crown'); }
      payStory(s);
      progress(s, 'stage');
    }
    if (I.battle) { const b = settleBattle(s, x, reward); if (b) out.battle = b; }
    if (I.run) { const r = settleRun(s, x, reward); if (r) out.run = r; }
    s.bones += reward.bones; addXp(s, reward.xp); s.bond += I.assisted ? 0 : 1;
    if (isReal(I)) { const from = s.account; moveAccount(s, sc.pnl); out.acct = { from, to: s.account }; }
    if (I.mode === 'daily' && !I.assisted) { const t = I.cfg.code.slice(4); s.daily = { ...s.daily, ...(t === today() ? { date: t, best: sc.judgement } : {}), days: [...s.daily.days.filter(d => d !== t), t].slice(-400) }; bump(s, 'dailyDone'); progress(s, 'daily'); }
    if (!I.assisted) {
      bump(s, 'sessions'); bump(s, 'trades', T.length); bump(s, 'wins', T.filter(t => t.pnl > 0).length); if (!sc.watch && sc.rank === 'S') bump(s, 'sRanks'); if (!sc.watch && sc.rank === 'A') bump(s, 'aRanks');
      bump(s, 'stopsHonored', x.calm.filter(c => c.key === 'honored').length); bump(s, 'plannedTrades', T.filter(t => t.stop0 !== null && t.tag && t.tag !== 'none').length); if (T.length && sc.calm >= 85) bump(s, 'calmDays');
      bump(s, 'goodLosses', sc.reviews.filter(r => r.quadrant === 'goodLoss').length); bump(s, 'skillWins', sc.reviews.filter(r => r.quadrant === 'skillWin').length); if (sc.watch) bump(s, 'watchDays');
      bump(s, 'shortTrades', T.filter(t => t.side < 0).length); bump(s, 'limitOrders', T.filter(t => t.limitEntry).length); if (!sc.watch) peak(s, 'bestScore', sc.judgement); peak(s, 'bigR', Math.floor(Math.max(0, ...T.map(wonR))));
      if (!sc.watch) for (const r of rv) if (sc.judgement > r.score.judgement) { const k = ({ mirai: 'beatMirai', daisuke: 'beatDaisuke', kuro: 'beatKuro' } as Partial<Record<string, StatKey>>)[r.id]; if (k) bump(s, k); }
      const ax: [number, number, number, number] = [sc.entry, sc.risk, sc.exit, sc.discipline];
      s.records = [{ at: Date.now(), e: ENGINE, code: I.cfg.code, d: I.cfg.difficulty, pat: main.spec.pattern, name: main.spec.company.name, pats: I.cfg.patterns, env: { ...I.cfg.env, notes: [] }, ...(I.cfg.lesson ? { lesson: true } : {}), ...howNow(I), mode: I.mode, ...(I.stageId ? { stage: I.stageId } : {}), pnl: sc.pnl, pct: Math.round(sc.pnlPct * 100) / 100, cap: I.cfg.capital, j: sc.judgement, ax, rank: sc.rank, q: sc.quadrant, n: T.length, watch: sc.watch }, ...s.records].slice(0, 300);
      progress(s, 'play'); progress(s, 'score', 1, m => !sc.watch && sc.judgement >= (m.param ?? 0)); if (T.length) { if (T.every(t => t.stop0 !== null)) progress(s, 'use_stop'); progress(s, 'low_risk', 1, m => sc.reviews.every(r => r.entry.riskPct <= (m.param ?? 1) + 0.05)); if (T.every(t => t.tag && t.tag !== 'none')) progress(s, 'tag_all'); if (sc.reviews.every(r => !r.entry.chase)) progress(s, 'no_chase'); progress(s, 'win_r', 1, m => T.some(t => wonR(t) >= (m.param ?? 1.5))); } progress(s, 'few_trades', 1, m => T.length <= (m.param ?? 3));
      const left = PROVERBS.filter(p => !s.proverbs.includes(p.id)); if (left.length && hash32(I.cfg.code) % 100 < 60) { const p = new Rng('pv' + I.cfg.code).weighted(left, q => [0, 6, 3, 1][q.rarity]!); s.proverbs = [...s.proverbs, p.id]; out.proverb = p; }
    }
    for (const k of x.sim.stocks) { const id = k.spec.pattern, tb = wasTextbook(k), p = s.patterns[id] ?? { n: 0, tb: 0, bt: 0, sumJ: 0, pnl: 0, drills: 0, hits: 0 }; const fresh = tb ? !p.tb : !p.bt; out.stamps.push({ id, tb, fresh }); 
      // 3銘柄の日は、売買した銘柄だけに、その銘柄の損益と判断点を付ける
      const R = sc.reviews.filter(r => r.trade.stock === k.idx), on = !I.assisted && (!multi || R.length > 0), j = multi ? R.reduce((a, r) => a + r.process, 0) / Math.max(1, R.length) : sc.judgement;
      s.patterns = { ...s.patterns, [id]: { ...p, n: p.n + (on ? 1 : 0), tb: p.tb + (tb ? 1 : 0), bt: p.bt + (tb ? 0 : 1), sumJ: p.sumJ + (on ? j : 0), pnl: p.pnl + (on ? R.reduce((a, r) => a + r.trade.pnl, 0) : 0) } }; }
    if (stat(s, 'beatKuro') >= 10) grantItem(s, 'hand_loupe'); checkAch(s); if (oni === 'hint' && battleState(s, 'oni') === 'open') notify({ t: 'info', text: '笑わない影が、顔を上げた。バトルに、フランク先生「鬼」があらわれた' }); s.last = { s: x.save(), out: { ...out, rivals: [] }, t: toasts.value };
  }, true);
  settled.set(x, out); return out;
}
export const closeLast = () => { if (save.value.last) update(s => { s.last = null; }); };
/** 解説を最後まで読んだごほうび */
export function finishReview() { let n = 0; update(s => { n = 12; s.bones += n; bump(s, 'reviews'); progress(s, 'review'); checkAch(s); }); return n; }
export const needsRescue = computed(() => save.value.account < 900_000);
export function rescue() { update(s => { s.account = START_ACCOUNT; s.guard = { ...s.guard, hi: START_ACCOUNT, dd: 0 }; s.restarts++; s.assets = [...s.assets, { d: today(), v: s.account }]; }, true); }

export function buy(i: Item): boolean { if (save.value.bones < i.price || save.value.owned.includes(i.id)) return false; update(s => { s.bones -= i.price; grantItem(s, i.id, true); s.equip = { ...s.equip, [i.slot]: i.id }; s.bond += 1; checkAch(s); }, true); return true; }
export const equip = (slot: Slot, id: string | null) => update(s => { s.equip = { ...s.equip, [slot]: slot === 'room' ? id ?? 'room_study' : id }; });
/** 先生との絆の物語で、つぎに読む話 */
export const nextBond = (s: SaveData) => BOND_STORIES.find(b => !s.stories.includes(b.bond));
/** 物語を読み終えた。はじめての話だけ、骨コインがもらえる。読んだ話は「思い出」に残る */
export function readBond(bond: number) { const b = BOND_STORIES.find(x => x.bond === bond); if (!b || save.value.stories.includes(bond)) return; update(z => { z.stories = [...z.stories, bond]; if (bond === 30) grantItem(z, 'neck_scarf'); z.bones += 30; }, true); notify({ t: 'info', text: `「${b.title}」を、思い出のアルバムに貼りました。骨コイン+30` }); }
export function pet(): boolean { const t = today(); let first = false; update(s => { const p = s.pet.date === t ? s.pet : { date: t, n: 0 }; first = p.n === 0; if (first) { s.bond += 1; } s.pet = { date: t, n: p.n + 1 }; bump(s, 'pets'); progress(s, 'pet'); checkAch(s); }); return first; }
export const readTerm = (id: string) => { if (!save.value.terms.includes(id)) update(s => { s.terms = [...s.terms, id]; addXp(s, 2); progress(s, 'read_terms'); checkAch(s); }); };
export const usedParallel = () => update(s => { bump(s, 'parallels'); progress(s, 'parallel'); checkAch(s); });

/** 市況ファイルを取りに行く。取れなければ内部生成のまま */
export async function fetchEnv() { try { const r = await fetch('./market-env.json?d=' + today(), { cache: 'no-cache' }); if (!r.ok) throw 0; const e = parseEnv(await r.json()); update(s => { s.env = e; }); } catch { const e = save.value.env; if (e && !parseEnv({ ...e })) update(s => { s.env = null; }); } }
