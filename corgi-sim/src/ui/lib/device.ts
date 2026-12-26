import { signal } from '@preact/signals';

// ───────── 端末の種類 ─────────
const ua = navigator.userAgent, touch = navigator.maxTouchPoints > 1;
export const OS: 'ios' | 'android' | 'pc' = /iPhone|iPod|iPad/.test(ua) || (/Macintosh/.test(ua) && touch) ? 'ios' : /Android/.test(ua) ? 'android' : 'pc';
export const deviceName = /iPhone/.test(ua) ? 'iPhone' : OS === 'ios' ? 'iPad' : OS === 'android' ? 'Android' : 'パソコン';
/** LINE などのアプリの中の画面。閉じると記録が消えることがあり、ホーム画面にも置けない */
export const inApp = /\bLine\//i.test(ua) ? 'LINE' : /Instagram/.test(ua) ? 'Instagram' : /FBA[NV]|FB_IAB/.test(ua) ? 'Facebook' : /Twitter/.test(ua) ? 'X' : OS === 'android' && /; wv\)/.test(ua) ? 'アプリ' : '';
export const browser = inApp ? `${inApp}の中` : /CriOS|Chrome\//.test(ua) && !/SamsungBrowser|EdgA?\//.test(ua) ? 'Chrome' : /SamsungBrowser/.test(ua) ? 'Samsung' : /FxiOS|Firefox/.test(ua) ? 'Firefox' : /EdgA?\/|EdgiOS/.test(ua) ? 'Edge' : /Safari/.test(ua) ? 'Safari' : 'ほか';
/** ホーム画面のアイコンから開いているか */
export const standalone = () => { try { return matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone; } catch { return false; } };

// ───────── 全画面 ─────────
type Doc = Document & { webkitFullscreenElement?: Element; webkitFullscreenEnabled?: boolean; webkitExitFullscreen?: () => void }; type El = HTMLElement & { webkitRequestFullscreen?: () => void };
const D = document as Doc;
/** iPhone は動画のほかを全画面にできないので、ここが false になる */
export const canFull = OS !== 'ios' || deviceName === 'iPad' ? !!(D.fullscreenEnabled ?? D.webkitFullscreenEnabled) : false;
export const full = signal(false);
const seen = () => { full.value = !!(D.fullscreenElement ?? D.webkitFullscreenElement); }; for (const e of ['fullscreenchange', 'webkitfullscreenchange']) D.addEventListener(e, seen);
/** ボタンを押した処理の中からだけ呼べる */
export async function setFull(on: boolean): Promise<boolean> {
  if (!canFull) return false; const el = D.documentElement as El;
  try { if (on && !full.value) await (el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen?.()); else if (!on && full.value) await (D.exitFullscreen ? D.exitFullscreen() : D.webkitExitFullscreen?.()); } catch { /* 許されていない環境では、そのまま続ける */ }
  seen(); return full.value === on;
}

// ───────── ホーム画面に追加 ─────────
interface Prompt extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
/** ブラウザが「追加」の窓を出せるときだけ入る（自分のサイトで開いた Android・PC の Chrome など） */
export const installer = signal<(() => Promise<boolean>) | null>(null);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); const p = e as Prompt; installer.value = async () => { installer.value = null; await p.prompt(); return (await p.userChoice).outcome === 'accepted'; }; });
addEventListener('appinstalled', () => { installer.value = null; });
/** 端末とブラウザに合わせた手順 */
export function homeSteps(): string[] {
  if (inApp) return [`いまは${inApp}の中の画面で開いています。ここからは置けません`, `画面のすみの「…」「︙」か共有ボタンを押す`, `「${OS === 'ios' ? 'Safariで開く' : 'ブラウザで開く'}」を選び、開いた先でもう一度この案内を見る`];
  if (OS === 'ios') return [browser === 'Safari' ? '画面の下か上にある共有ボタン（四角から上向きの矢印）を押す。見当たらなければ「…」の中にあります' : `アドレスの横か「…」の中にある共有ボタン（四角から上向きの矢印）を押す`, '下へ送って「ホーム画面に追加」を選ぶ', '名前を確かめて「追加」を押す'];
  if (OS === 'android') return browser === 'Samsung' ? ['右下の「≡」を押す', '「ページを追加」から「ホーム画面」を選ぶ', '「追加」を押す'] : ['右上の「︙」を押す', '「ホーム画面に追加」を選ぶ（「アプリをインストール」と出ることもあります）', '「追加」か「インストール」を押す'];
  return ['アドレスバーの星の印を押して、ブックマークに入れる', '次からは、そのブックマークで開く'];
}
