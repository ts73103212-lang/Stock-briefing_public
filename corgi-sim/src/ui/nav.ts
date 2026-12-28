import { signal } from '@preact/signals';
import type { Line } from '../content/types';
import type { Outcome } from '../game/store';
import type { Session, SessionInit } from '../engine/session';
import { showCode } from '../game/keep';
import type { Track } from './lib/bgm';

/** 特別な幕開けと、戴冠の場面 */
export type CineKey = 'frank' | 'oni' | 'daniele' | 'crown';

export type Tab = 'home' | 'market' | 'learn' | 'dress' | 'records';
export type Route =
  | { n: 'title' } | { n: 'onboard' } | { n: Tab } | { n: 'settings' } | { n: 'battle' } | { n: 'academy'; chapter?: number } | { n: 'dojo' } | { n: 'book'; open?: string } | { n: 'terms'; open?: string } | { n: 'proverbs' } | { n: 'achievements' } | { n: 'marks' } | { n: 'memories' }
  | { n: 'story'; title: string; lines: Line[]; room?: string; /** 流す曲 */ bgm?: Track | null; then: () => void; back?: () => void }
  | { n: 'versus'; k: 'oni' | 'daniele'; then: () => void }
  | { n: 'cine'; k: CineKey; then: () => void; back: () => void; /** 最後のボタンの文 */ cta?: string }
  | { n: 'trade' } | { n: 'result' };
export const route = signal<Route>({ n: 'title' });

// ───────── 画面の行き来 ─────────
const HOME: Route = { n: 'home' }, one = (...a: string[]) => (n: string) => a.includes(n);
const isRoot = one('title', 'onboard', 'home'), isTop = one('battle', 'market', 'learn', 'dress', 'records', 'trade', 'result'), isEnd = one('title', 'onboard', 'story', 'cine', 'versus', 'trade', 'result');
/** 戻り先。終わった取引や会話劇は積まないので、清算済みの相場に戻ることはない */
let back: Route[] = [];
export function go(r: Route) {
  const c = route.value;
  if (isRoot(r.n)) back = [];
  else if (isTop(r.n)) back = [HOME];
  else if (r.n === c.n) { /* 同じ画面の開き直しでは積まない */ }
  else if (isEnd(c.n) && !(r.n === 'story' && c.n === 'title')) back = r.n === 'academy' ? [HOME, { n: 'learn' }] : r.n === 'memories' ? [HOME, { n: 'records' }] : [HOME];
  else back = [...back, c];
  route.value = r; later();
}
/** 画面ごとの「戻る」。true を返すと、画面は切り替えない（取引中のメニューなど） */
let onBack: (() => boolean) | null = null, extra = 0;
export const setOnBack = (f: (() => boolean) | null, layers = 0) => { onBack = f; extra = f ? layers : 0; later(); };
export function goBack() { if (onBack?.()) { later(); return; } const c = route.value; if ((c.n === 'story' || c.n === 'cine') && c.back) { c.back(); return; } route.value = back[back.length - 1] ?? HOME; back = back.slice(0, -1); later(); }

// ───────── 小窓 ─────────
/** 開いている小窓（下から上）。時間はこの間止まり、戻る操作はいちばん上を閉じる */
type Closer = () => boolean; const sheets: Closer[] = [];
export const sheetOpen = () => sheets.length > 0;
export const isTopSheet = (f: Closer) => sheets[sheets.length - 1] === f;
export function addSheet(f: Closer): () => void { sheets.push(f); later(); return () => { const i = sheets.lastIndexOf(f); if (i >= 0) sheets.splice(i, 1); later(); }; }

// ───────── 端末の「戻る」 ─────────
// 画面の深さと同じ数だけ履歴を積み、ホームでは1回の「戻る」でアプリを離れられるようにする
let have = 0, wait: ReturnType<typeof setTimeout> | 0 = 0, queued = false;
const depth = () => { try { return Number((history.state as { d?: number } | null)?.d) || 0; } catch { return 0; } };
const later = () => { if (!queued) { queued = true; setTimeout(sync); } };
function sync() {
  queued = false; if (wait) return; const want = back.length + sheets.length + extra;
  try { while (have < want) history.pushState({ d: ++have }, ''); if (have > want) { wait = setTimeout(() => { wait = 0; have = depth(); if (have > want) have = want; else later(); }, 500); history.go(want - have); } } catch { have = want; /* 埋め込み環境では履歴を使わない */ }
}
addEventListener('popstate', () => {
  showCode();
  const was = have; have = depth(); if (wait) { clearTimeout(wait); wait = 0; later(); return; }
  if (have >= was) { later(); return; } const s = sheets[sheets.length - 1]; if (!s?.()) goBack(); later();
});
have = depth(); later();

/** 進行中のプレイ。画面をまたいで1つだけ存在する */
export const play: { s: Session | null; out: Outcome | null; again: (() => SessionInit) | null; reviewed: boolean; outro: boolean } = { s: null, out: null, again: null, reviewed: false, outro: false };
/** 成績と解説を読んでいる間は、お知らせを止めておく */
export const hold = signal(false);
export const term = signal<string | null>(null);
