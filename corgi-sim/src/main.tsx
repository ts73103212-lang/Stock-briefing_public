import { render } from 'preact';
import { fetchEnv, flush, notify, visit, wake } from './game/store';
import './styles/base.css';
import './styles/scenes.css';
import './styles/trade.css';
import './styles/result.css';
import './styles/battle.css';
import './styles/cine.css';
import './styles/preopen.css';
import './styles/keep.css';
import './styles/marks.css';
import './styles/album.css';
import './styles/mates.css';
import { App, updateReady } from './ui/App';
import { homeGap } from './ui/screens/Home';

async function boot() {
  await wake().catch(() => {}); // いつもの場所に記録があれば、待ち時間はない
  const v = visit(); if (v) { homeGap.v = v.days; notify({ t: 'info', text: `来訪ボーナス 骨コイン+${v.bonus}` }); }
  render(<App />, document.getElementById('app')!);
}
void boot();
addEventListener('pagehide', flush);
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
