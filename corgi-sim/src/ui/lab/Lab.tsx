import { signal } from '@preact/signals';
import { ACHIEVEMENTS } from '../../content/achievements';
import { BATTLES, battleOf, type BattleKey } from '../../content/battles';
import { GLOSSARY } from '../../content/glossary';
import { ITEMS } from '../../content/items';
import { MARKS } from '../../content/marks';
import { PROVERBS } from '../../content/proverbs';
import { stageById, STAGES } from '../../content/stages';
import { BOND_STORIES, OPENING, SEATED } from '../../content/stories';
import { PATTERN_IDS, type FeatureId, type Line, type PatternId } from '../../content/types';
import type { DayPoints } from '../../engine/battle';
import type { SeatId } from '../../engine/rivals';
import { Session } from '../../engine/session';
import { DIFF_NAME } from '../../game/economy';
import { battleInit, beginSession, checkAch, finishSession, freeInit, moveAccount, newCode, notify, openStocks, resetAll, runInit, save, stageInit, startBattle, startRun, toasts, today, update, visit } from '../../game/store';
import { Btn, Icon, Sheet } from '../components/ui';
import { playRun } from '../components/Runs';
import { WAYS_SEEN } from '../components/Ways';
import { startSession } from '../game';
import { sfx } from '../lib/audio';
import { go, play, route, type CineKey } from '../nav';
import { finale, overture, playDay } from '../screens/Battle';
import { SAMPLES } from './samples';
import { RULES } from '../../game/save';
/** 挑戦料を払えるお金がある状態にしてから始める */
const rich = () => { if (save.value.account < 5_000_000) update(s => { s.account = 5_000_000; }, true); };

/**
 * 作った人が中身を確かめるための画面。`vite build --mode lab` で作った版だけに入る（ふつうの版の配布物には含まれない）。
 */
const open = signal(false);
const ALL: FeatureId[] = ['free', 'daily', 'limit', 'indicators', 'dojo', 'board', 'short', 'margin', 'multi', 'oni', 'five'];
const LADDER: BattleKey[] = ['mirai', 'daisuke', 'kuro', 'frank', 'oni', 'daniele'];
const quiet = (f: () => void) => { const n = toasts.value.length; f(); toasts.value = toasts.value.slice(0, n); };
/** 何人目まで勝ったことにするか */
const wins = (n: number) => Object.fromEntries(LADDER.slice(0, n).map(k => [k, 3]));
export function unlockAll() {
  quiet(() => update(s => {
    s.onboarded = true; s.exp = s.top = 'pro'; s.tutorial = true; s.features = [...ALL]; s.xp = Math.max(s.xp, 60_000); s.bones = Math.max(s.bones, 99_999); s.bond = Math.max(s.bond, 300); if (s.account < 5_000_000) s.account = 5_000_000;
    s.stages = Object.fromEntries(STAGES.map(x => [x.id, s.stages[x.id] ?? { stars: [true, true, true] as [boolean, boolean, boolean], best: 90, plays: 1 }]));
    s.owned = ITEMS.map(i => i.id); s.proverbs = PROVERBS.map(p => p.id); s.terms = GLOSSARY.map(t => t.id); s.patterns = Object.fromEntries(PATTERN_IDS.map(p => [p, { n: 2, sumJ: 150, pnl: 0, drills: 2, hits: 1, ...s.patterns[p], tb: Math.max(1, s.patterns[p]?.tb ?? 0), bt: Math.max(1, s.patterns[p]?.bt ?? 0) }]));
    s.achievements = Object.fromEntries(ACHIEVEMENTS.map(a => [a.id, s.achievements[a.id] ?? Date.now()])); s.battle = { ...s.battle, seen: true, win: { ...wins(5), ...s.battle.win }, paid: { ...s.battle.paid, story: 1 } }; openStocks(s); s.asked = s.guided = true; if (!s.assets.length) s.assets = [{ d: today(), v: s.account }]; checkAch(s);
  }, true)); quiet(() => { visit(); });
}
const P = (pnl: number, judge: number): DayPoints => ({ pnl, judge, total: pnl + judge, pct: Math.round((pnl - 50) / 2) / 10 });
/** 損益だけの勝負の1日分（円） */
const Y = (yen: number): DayPoints => ({ pnl: yen, judge: 0, total: yen, pct: yen / 50_000 });
/** k の前の相手までは勝ったことにする。end があれば、k との勝負の結果も記録に残す（場面だけ見て、仲間に呼べないままにならないように） */
const upTo = (k: BattleKey, end?: 'win' | 'lose') => quiet(() => update(s => { const b = s.battle; s.battle = { ...b, seen: true, win: { ...wins(LADDER.indexOf(k)), ...b.win } }; if (end) s.battle = { ...s.battle, [end]: { ...s.battle[end], [k]: (s.battle[end][k] ?? 0) + 1 } }; openStocks(s); }, true));
/** 最終日だけを残した勝負にする。勝ち負けは、ほぼ決まっている */
function lastDay(k: BattleKey, win: boolean) { const n = battleOf(k).days - 1, money = !!battleOf(k).money, hi = money ? Y(3_000_000) : P(130, 90), lo = money ? Y(-300_000) : P(30, 60); if (!save.value.onboarded) unlockAll(); upTo(k); update(s => { s.active = null; s.last = null; s.battle = { ...s.battle, seen: true, cur: { key: k, id: newCode(), me: Array(n).fill(win ? hi : lo), foe: Array(n).fill(win ? lo : hi), v: RULES } }; }, true); playDay(); }
const back = () => { go({ n: 'home' }); open.value = true; };
const scene = (title: string, lines: Line[], room = 'room_study_evening') => go({ n: 'story', title, lines, room, then: back, back });
const out = (k: BattleKey, end: 'win' | 'lose', first: boolean) => { if (!save.value.onboarded) unlockAll(); upTo(k, end); finale({ key: k, day: 0, days: 1, me: [], foe: [], end, first, ...(k === 'daniele' && first ? { crown: true } : {}) }, back); };
const cine = (k: CineKey) => go({ n: 'cine', k, then: back, back });
/** 途中の日の朝（n日目）。前の日までの差は小さいので、売買を始めると、抜きつ抜かれつの割り込みも見やすい */
function midway(k: BattleKey, n = 3) { const D = (a: number, b: number) => Array.from({ length: n - 1 }, (_, i) => Y(i % 2 ? b : a)); if (!save.value.onboarded) unlockAll(); upTo(k); update(s => { s.active = null; s.battle = { ...s.battle, seen: true, cur: { key: k, id: newCode(), me: D(120_000, -40_000), foe: D(60_000, -10_000), v: RULES } }; }, true); playDay(); }
/** 1日分をその場で最後まで進めて、成績の画面を開く。君は一度も売買しない */
function skipDay(k: BattleKey) { if (!save.value.onboarded) unlockAll(); upTo(k); rich(); startBattle(k); const x = new Session(battleInit()!); beginSession(x.init); while (!x.sim.closed) x.tick(); x.drain(); play.s = x; play.out = finishSession(x); go({ n: 'result' }); }
/** 授業を、はじめの会話から */
function lesson(id: string) { if (!save.value.onboarded) unlockAll(); const st = stageById(id)!; go({ n: 'story', title: `${st.id} ${st.title}`, lines: st.intro, then: () => startSession(stageInit(st), () => stageInit(st)), back }); }
/** 新しく始めた人のアカデミーの開き方。遊んだ記録は変わるので、最後に「全機能を開放」で戻す */
function academy(exp: 'new' | 'some' | 'pro', zero: boolean) { update(s => { s.onboarded = s.must = true; s.exp = s.top = exp; s.openCh = { new: 0, some: 2, pro: 3 }[exp]; s.stages = zero ? Object.fromEntries(['0-1', '0-2', '0-3', '0-4'].map(i => [i, { stars: [true, true, true] as [boolean, boolean, boolean], best: 90, plays: 1 }])) : {}; }, true); go({ n: 'academy' }); }
/** 節目をまだ1つも受け取っていない口座にする */
const bare = (yen: number, n = 0) => { if (!save.value.onboarded) unlockAll(); const ids = new Set(MARKS.flatMap(m => m.items)); update(s => { s.active = null; s.owe = false; s.title = ''; s.account = yen; s.marks = Object.fromEntries(MARKS.slice(0, n).map((m, i) => [m.yen, { d: today(), g: (i % 3) as 0 | 1 | 2 }])); s.guard = { hi: yen, dd: 0, worst: 0.12 }; s.owned = [...s.owned.filter(i => !ids.has(i)), ...MARKS.slice(0, n).flatMap(m => m.items)]; if (ids.has(s.equip.room ?? '')) s.equip = { ...s.equip, room: 'room_study' }; }, true); };
/** i番目の節目に届いたところ */
function mark(i: number, silent = false) { bare(Math.round(MARKS[i]!.yen * 0.97), i); go({ n: 'home' }); const f = () => update(s => { moveAccount(s, Math.round(MARKS[i]!.yen * 1.004) - s.account); }, true); if (silent) quiet(f); else f(); }
/** 節目がまだ無かった版で、520万円まで行ってから減り、鬼まで勝っている人が、はじめてこの版を開いたとき */
function owed() { bare(4_300_000); update(s => { s.owe = true; s.assets = [3_000_000, 3_600_000, 3_420_000, 5_200_000, 4_300_000].map((v, i) => ({ d: `2026-12-2${i}`, v })); s.battle = { ...s.battle, win: wins(5) }; }, true); go({ n: 'home' }); visit(); }
function day(code: string, d: 1 | 2 | 3 | 4 | 5, pat: PatternId) { const i = freeInit(code, d, 1, pat); startSession({ ...i, mode: 'free', assisted: false }, null); }

/** 思い出のアルバム */
function album(bond: number, n: number) { if (!save.value.onboarded) unlockAll(); update(s => { s.bond = bond; s.stories = BOND_STORIES.slice(0, n).map(b => b.bond); }, true); go({ n: 'memories' }); }
/** 相場の画面を、はじめて開いたとき */
function market(exp: 'new' | 'some' | 'pro', zero: boolean) { academy(exp, zero); update(s => { s.active = null; s.seenItems = s.seenItems.filter(x => x !== WAYS_SEEN); s.features = exp === 'new' ? [] : exp === 'some' ? ['free', 'daily', 'limit', 'indicators', 'dojo'] : ['free', 'daily', 'limit', 'indicators', 'dojo', 'board', 'short', 'margin', 'multi']; s.battle = { ...s.battle, cur: null, win: {}, lose: {}, open: [], seen: false }; }, true); go({ n: 'market' }); }

/** 何人目まで勝ったことにして、フリートレードの条件を見る */
function perks(n: number) { if (!save.value.onboarded) unlockAll(); update(s => { s.active = s.run = null; s.mates = []; s.features = s.features.filter(f => f !== 'five' && (f !== 'multi' || n > 1)); s.battle = { ...s.battle, cur: null, seen: true, win: wins(n), lose: {}, open: [], met: n > 4 }; const q = toasts.value; openStocks(s); toasts.value = q; }, true); go({ n: 'market' }); }
const all6 = () => { if (!save.value.onboarded) unlockAll(); update(s => { s.active = s.run = null; s.battle = { ...s.battle, cur: null, seen: true, win: wins(6), met: true }; }, true); };
/** 全話修了の賞金。left は、★のない話。なければ、もらう場面 */
function grad(left: string[]) { if (!save.value.onboarded) unlockAll(); update(s => { s.active = null; const { story: _, ...paid } = s.battle.paid ?? {}; s.battle = { ...s.battle, paid }; s.stages = Object.fromEntries(STAGES.filter(x => !left.includes(x.id)).map(x => [x.id, { stars: [true, true, true] as [boolean, boolean, boolean], best: 90, plays: 1 }])); }, true); if (left.length) go({ n: 'academy', chapter: Number(left[0]![0]) }); else { go({ n: 'home' }); visit(); } }
/** 今日の相場を、まだ挑んでいないことにする */
const fresh = () => { if (!save.value.onboarded) unlockAll(); update(s => { s.active = null; s.daily = { ...s.daily, date: '', started: '', days: s.daily.days.filter(d => d !== today()), quit: [] }; }, true); go({ n: 'market' }); };
/** 仲間を呼んで、フリートレードを1日 */
function withMates(seats: SeatId[], n: number, cap: number) { all6(); update(s => { s.mates = seats; }, true); startSession(freeInit(newCode(), 3, n, undefined, { cap, seats }), null); }
/** 連続トレードの、いちばん後の日。はじめから最後の日の結果まで進めておくこともできる */
function runAt(days: number, seats: SeatId[], done: number, mine: number, theirs: number, to: 'card' | 'play' | 'result') {
  all6(); startRun({ days, d: 3, n: 3, cap: 10_000_000, seats }); const V = (y: number) => Array.from({ length: done }, (_, i) => Math.round(y * (1 + (i % 3) * 0.4 - (i % 2)))); update(s => { s.run = { ...s.run!, me: V(mine), foe: seats.map((_, i) => V(theirs - i * 90_000)) }; }, true);
  if (to === 'card') go({ n: 'market' }); else if (to === 'play') playRun(); else { const x = new Session(runInit()!); beginSession(x.init); while (!x.sim.closed) x.tick(); x.drain(); play.s = x; play.out = finishSession(x); go({ n: 'result' }); }
}

const Row = ({ t, children }: { t: string; children: preact.ComponentChildren }) => <div class="row" style={{ flexWrap: 'wrap', gap: 6, padding: '6px 0', borderTop: '1px solid var(--line)' }}><b class="sm" style={{ width: 96, flex: 'none' }}>{t}</b><div class="row grow" style={{ flexWrap: 'wrap', gap: 6 }}>{children}</div></div>;
export function LabButton() {
  if (route.value.n === 'story' || route.value.n === 'cine') return null; const B = ({ n, on }: { n: string; on: () => void }) => <Btn small kind="sub" onClick={() => { open.value = false; on(); }}>{n}</Btn>, s = save.value, done = s.features.length >= ALL.length && s.owned.length >= ITEMS.length;
  return <><button type="button" aria-label="確認用の道具" onClick={() => { sfx('tap'); open.value = true; }} style={{ position: 'fixed', left: 4, top: '38%', zIndex: 25, width: 38, height: 38, borderRadius: 12, display: 'grid', placeItems: 'center', background: '#7a2230e0', color: '#ffe6a3', border: '1px solid #ff7a6b88' }}><Icon n="key" /></button>
    {open.value && <div style={{ position: 'fixed', inset: 0, zIndex: 65 }}><Sheet label="確認用の道具" onClose={() => { open.value = false; }}><h2>確認用の道具</h2><p class="xs t3">この版だけにある画面です。友人に渡している版には入っていません。</p>
      <Btn wide icon="key" cls="mt" onClick={() => { unlockAll(); sfx('level'); open.value = false; play.s = null; go({ n: 'home' }); notify({ t: 'info', text: '全機能を開放しました。ダニエレにも挑めます' }); }}>{done ? '全機能を開放（済み・もう一度）' : '全機能を開放する'}</Btn>
      <h2 style={{ fontSize: 17, margin: '18px 0 4px' }}>バトルの場面</h2><p class="xs t3" style={{ marginBottom: 6 }}>「最終日」は、前の日までの点を先に入れてあります。大引けまで早送りすると、そのまま決着の場面になります。</p>
      {[...BATTLES].reverse().map(b => <Row key={b.key} t={b.name.replace(/先生「鬼」/, '（鬼）')}><B n="最初の対戦" on={() => overture(b.key, back, back)} /><B n="はじめての勝ち" on={() => out(b.key, 'win', true)} /><B n="2回目の勝ち" on={() => out(b.key, 'win', false)} /><B n="負け" on={() => out(b.key, 'lose', false)} />{(b.key === 'oni' || b.key === 'daniele') && <B n="3日目のにらみ合い" on={() => midway(b.key)} />}{b.key === 'daniele' && <B n="5日目のにらみ合い（特別）" on={() => midway(b.key, 5)} />}<B n="最終日・ほぼ勝ち" on={() => lastDay(b.key, true)} /><B n="最終日・ほぼ負け" on={() => lastDay(b.key, false)} /><B n="1日目の結果と相手の売り買い" on={() => skipDay(b.key)} /></Row>)}
      <Row t="特別な場面"><B n="先生からの手紙" on={() => cine('frank')} /><B n="鬼の登場" on={() => cine('oni')} /><B n="ダニエレの登場" on={() => cine('daniele')} /><B n="戴冠" on={() => { if (!save.value.battle.crown) update(z => { z.battle = { ...z.battle, crown: { d: today(), me: 4_321_000, foe: 3_987_000 } }; }); cine('crown'); }} /></Row>
      <h2 style={{ fontSize: 17, margin: '18px 0 4px' }}>バトルの一覧の見え方</h2><Row t="どこまで勝ったか">{(['はじめたばかり', 'クロに勝った', 'フランクに勝った', '鬼に勝った', '全員に勝った'] as const).map((n, i) => <B key={n} n={n} on={() => { if (!save.value.onboarded) unlockAll(); update(z => { z.battle = { ...z.battle, cur: null, seen: true, win: wins([0, 3, 4, 5, 6][i]!), lose: {}, open: [], met: i > 2 }; }, true); go({ n: 'battle' }); }} />)}</Row>
      <h2 style={{ fontSize: 17, margin: '18px 0 4px' }}>ストップ高・ストップ安の日</h2><p class="xs t3" style={{ marginBottom: 6 }}>どの日に起きるか分かっている相場です。早送りで確かめられます。</p>{(['up', 'down'] as const).map(k => <Row key={k} t={k === 'up' ? 'ストップ高' : 'ストップ安'}>{SAMPLES.filter(x => x.k === k).map(x => <B key={x.code} n={`${x.t}（${DIFF_NAME[x.d - 1]}）`} on={() => { if (!save.value.onboarded) unlockAll(); day(x.code, x.d, x.pat); }} />)}</Row>)}
      <h2 style={{ fontSize: 17, margin: '18px 0 4px' }}>場中の決算とグロース</h2>{(['report', 'growth'] as const).map(k => <Row key={k} t={k === 'report' ? '決算の日' : 'グロース'}>{SAMPLES.filter(x => x.k === k).map(x => <B key={x.code} n={`${x.t}（${DIFF_NAME[x.d - 1]}）`} on={() => { if (!save.value.onboarded) unlockAll(); day(x.code, x.d, x.pat); }} />)}</Row>)}
      <h2 style={{ fontSize: 17, margin: '18px 0 4px' }}>寄り付き前と授業</h2><Row t="寄り付き前"><B n="1銘柄" on={() => { if (!save.value.onboarded) unlockAll(); startSession(freeInit(newCode(), 3, 1), null); }} /><B n="3銘柄" on={() => { if (!save.value.onboarded) unlockAll(); startSession(freeInit(newCode(), 3, 3), null); }} /></Row>
      <Row t="新しい授業">{STAGES.slice(30).map(x => <B key={x.id} n={`${x.id} ${x.title}`} on={() => lesson(x.id)} />)}</Row>
      <Row t="席に座った後"><B n="株は初めて" on={() => scene('君の席', SEATED.new)} /><B n="少しやったことがある" on={() => scene('君の席', SEATED.some)} /><B n="ふだんから取引" on={() => scene('君の席', SEATED.pro)} /></Row>
      <Row t="章の開き方"><B n="初めて・0章の前" on={() => academy('new', false)} /><B n="初めて・0章の後" on={() => academy('new', true)} /><B n="少し・0章の後" on={() => academy('some', true)} /><B n="ふだんから・0章の後" on={() => academy('pro', true)} /></Row>
      <Row t="相場の画面"><B n="初めて・0章の前" on={() => market('new', false)} /><B n="少し・0章の前" on={() => market('some', false)} /><B n="少し・0章の後" on={() => market('some', true)} /><B n="ふだんから・0章の後" on={() => market('pro', true)} /></Row>
      <h2 style={{ fontSize: 17, margin: '18px 0 4px' }}>フリートレード</h2><Row t="開いた条件">{([['まだ何も', 0], ['クロに挑める', 2], ['フランクに挑める', 3], ['ダニエレに挑める', 5], ['ダニエレに勝った', 6]] as const).map(([n, k]) => <B key={n} n={n} on={() => perks(k)} />)}</Row>
      <Row t="仲間と取引"><B n="3人と1銘柄" on={() => withMates(['mirai', 'daisuke', 'kuro'], 1, 3_000_000)} /><B n="ダニエレ対フランク・3銘柄" on={() => withMates(['frank', 'daniele'], 3, 10_000_000)} /><B n="ミライ・鬼・ダニエレ・5銘柄1億円" on={() => withMates(['mirai', 'oni', 'daniele'], 5, 100_000_000)} /></Row>
      <Row t="連続トレード"><B n="7日勝負の途中" on={() => runAt(7, ['mirai', 'frank', 'daniele'], 4, 180_000, 200_000, 'card')} /><B n="3日勝負の最終日" on={() => runAt(3, ['daisuke', 'kuro'], 2, 200_000, 100_000, 'play')} /><B n="結果・君が1位" on={() => runAt(5, ['mirai', 'kuro', 'frank'], 4, 3_000_000, -100_000, 'result')} /><B n="結果・4位" on={() => runAt(5, ['mirai', 'kuro', 'daisuke'], 4, -900_000, 700_000, 'result')} /><B n="結果・兄弟対決" on={() => runAt(7, ['frank', 'daniele'], 6, 100_000, 300_000, 'result')} /><B n="結果・ひとり" on={() => runAt(3, [], 2, 150_000, 0, 'result')} /></Row>
      <h2 style={{ fontSize: 17, margin: '18px 0 4px' }}>今日の相場と、全話修了の賞金</h2><Row t="今日の相場"><B n="もう一度、本番から" on={fresh} /></Row><Row t="全話修了"><B n="賞金をもらう場面" on={() => grad([])} /><B n="あと1話（6-5）" on={() => grad(['6-5'])} /><B n="あと3話" on={() => grad(['0-3', '3-2', '6-5'])} /></Row>
      <h2 style={{ fontSize: 17, margin: '18px 0 4px' }}>口座の節目</h2><p class="xs t3" style={{ marginBottom: 6 }}>押すと、口座をその金額まで増やして、届いたときのお祝いを出します。1つ前までの節目は、受け取り済みにします。</p>
      <Row t="届いた場面">{MARKS.map((m, i) => <B key={m.yen} n={`${(m.yen / 10_000).toLocaleString('ja-JP')}万円 ${m.title}`} on={() => mark(i)} />)}</Row>
      <Row t="そのほか"><B n="節目の画面（まだ0個）" on={() => { bare(3_000_000); go({ n: 'marks' }); }} /><B n="節目の画面（5つめまで）" on={() => { mark(4, true); go({ n: 'marks' }); }} /><B n="前の版から来た人の初回" on={owed} /><B n="5銘柄で始める" on={() => { if (!save.value.onboarded) unlockAll(); startSession(freeInit(newCode(), 3, 5), null); }} /></Row>
      <h2 style={{ fontSize: 17, margin: '18px 0 4px' }}>物語</h2><Row t="思い出"><B n="まだ0話" on={() => album(3, 0)} /><B n="4話まで・5話めが読める" on={() => album(76, 4)} /><B n="全部読んだ" on={() => album(260, 10)} /></Row><Row t="はじまり"><B n="オープニング" on={() => scene('相場アカデミーへ', OPENING)} /></Row><Row t="先生との絆">{BOND_STORIES.map(b => <B key={b.bond} n={b.title} on={() => scene(b.title, b.lines, 'room_study')} />)}</Row>
      <h2 style={{ fontSize: 17, margin: '18px 0 4px' }}>そのほか</h2><Row t="お知らせ"><B n="昇級証書" on={() => { go({ n: 'home' }); notify({ t: 'level', from: 9, to: 10 }); }} /><B n="新しい機能" on={() => { go({ n: 'home' }); notify({ t: 'feature', f: 'margin' }); }} /><B n="特別な品" on={() => { go({ n: 'home' }); notify({ t: 'item', i: ITEMS.find(i => i.id === 'body_silver')! }); }} /></Row>
      <Row t="数字"><B n="骨コイン+10,000" on={() => update(z => { z.bones += 10_000; }, true)} /><B n="口座を1,000万円に（節目は動かさない）" on={() => update(z => { z.account = 10_000_000; }, true)} /><B n="口座を80万円に（再起）" on={() => update(z => { z.account = 800_000; }, true)} /></Row>
      <Row t="最初から"><B n="記録を消して、はじめから" on={() => { resetAll(); play.s = null; go({ n: 'title' }); }} /></Row>
      <Btn wide kind="quiet" cls="mt" onClick={() => { open.value = false; }}>閉じる</Btn></Sheet></div>}</>;
}
