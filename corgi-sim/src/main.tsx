import { render } from 'preact';
import { fetchEnv, flush, visit } from './game/store';
import './styles/base.css';
import './styles/scenes.css';
import './styles/trade.css';
import './styles/result.css';
import { App, updateReady } from './ui/App';
import { homeGap } from './ui/screens/Home';

const v = visit(); if (v) homeGap.v = v.days;
render(<App />, document.getElementById('app')!);
addEventListener('pagehide', flush);
// 開いたまま日付が変わったときも、翌日のミッションと来訪ボーナスを届ける
document.addEventListener('visibilitychange', () => { if (!document.hidden) { const r = visit(); if (r) homeGap.v = r.days; } });
void fetchEnv();
document.fonts?.load("600 12px 'Corgi Num'").catch(() => {});
// オフライン対応。埋め込み表示など、使えない環境では何もしない
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.top === window && !document.querySelector('meta[name="corgi-embed"]')) {
  let asked = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
  navigator.serviceWorker.register('./sw.js').then(r => {
    const ready = () => { if (r.waiting && navigator.serviceWorker.controller) updateReady.value = () => { asked = true; r.waiting?.postMessage('update'); }; };
    ready(); r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', ready)); document.addEventListener('visibilitychange', () => { if (!document.hidden) void r.update().catch(() => {}); });
  }).catch(() => {});
}
