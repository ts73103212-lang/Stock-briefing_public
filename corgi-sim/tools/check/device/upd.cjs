// 更新のお知らせの居座り、株価数字の薄さ、縦から横の回転
const { run, rich } = require('./kit.cjs');
run(async ({ p, w, go, chk, shot }) => { await p.click('.titlepg'); await w(400);
  const has = await p.evaluate(() => Object.keys(nav).join(',')); console.log(has);
  await p.evaluate(async () => { const u = performance.getEntriesByType('resource').map(r => r.name).find(n => /ui\/App\.tsx/.test(n)); const m = await import(u); m.updateReady.value = () => { window.__upd = 1; }; }); await w(6000); await chk('u_home');
  await go({ n: 'market' }); await chk('u_market'); await go({ n: 'learn' }); await chk('u_learn');
  console.log(await p.evaluate(() => ['.lv', '.ibtn', '.bar .chip'].map(s => { const e = document.querySelector(s); if (!e) return s + ' 無'; const r = e.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return s + (e.contains(h) ? ' 押せる' : ' 隠れ'); }).join(' / ')));
}, 'upd', ['a'], { save: rich() });
