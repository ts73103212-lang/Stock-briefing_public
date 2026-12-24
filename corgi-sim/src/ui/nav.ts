import { signal } from '@preact/signals';
import type { Line } from '../content/types';
import type { Outcome } from '../game/store';
import type { Session, SessionInit } from '../engine/session';

export type Tab = 'home' | 'market' | 'learn' | 'dress' | 'records';
export type Route =
  | { n: 'title' } | { n: 'onboard' } | { n: Tab } | { n: 'settings' } | { n: 'academy'; chapter?: number } | { n: 'dojo' } | { n: 'book'; open?: string } | { n: 'terms'; open?: string } | { n: 'proverbs' } | { n: 'achievements' }
  | { n: 'story'; title: string; lines: Line[]; room?: string; then: () => void }
  | { n: 'trade' } | { n: 'result' };
export const route = signal<Route>({ n: 'title' });
const back: Route[] = [];
const push = () => { try { history.pushState(null, '', '#' + route.value.n); } catch { /* 埋め込み環境では履歴を使わない */ } };
export function go(r: Route) { const tab = ['home', 'market', 'learn', 'dress', 'records'].includes(r.n); if (tab || r.n === 'trade') back.length = 0; else if (route.value.n !== 'story') back.push(route.value); route.value = r; push(); }
/** 戻るボタン。取引中は onBack を差し替えて一時停止にする */
export let onBack: (() => boolean) | null = null; export const setOnBack = (f: (() => boolean) | null) => { onBack = f; };
export function goBack() { if (onBack?.()) return; route.value = back.pop() ?? { n: 'home' }; }
addEventListener('popstate', () => { const n = route.value.n; if (n === 'title' || n === 'home' || n === 'story' || n === 'onboard') return; goBack(); if (onBack) push(); });

/** 進行中のプレイ。画面をまたいで1つだけ存在する */
export const play: { s: Session | null; out: Outcome | null; again: (() => SessionInit) | null; reviewed: boolean; outro: boolean } = { s: null, out: null, again: null, reviewed: false, outro: false };
/** 成績と解説を読んでいる間は、お知らせを止めておく */
export const hold = signal(false);
export const term = signal<string | null>(null);
