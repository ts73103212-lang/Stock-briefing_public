// 株価の数字の薄さ（速さごと）
const { run, rich } = require('./kit.cjs');
run(async ({ p, w, go }) => { await p.click('.titlepg'); await w(400);
  await p.evaluate(() => { const i = st.freeInit('ZX-8', 3, 1); gm.startSession(i, () => i); }); await w(500); await p.click('text=取引を始める'); await w(500);
  for (const s of ['×1', '×4', '×8']) { await p.click(`.speeds >> text=${s}`); const r = await p.evaluate(async () => { let sum = 0, n = 0, low = 0; const t0 = performance.now(); while (performance.now() - t0 < 4000) { await new Promise(r => requestAnimationFrame(r)); const o = +getComputedStyle(document.querySelector('.quote .last')).opacity; sum += o; n++; if (o < 0.8) low++; } return { mean: (sum / n).toFixed(2), low: Math.round(low / n * 100) + '%', fps: Math.round(n / 4) }; }); console.log(s, JSON.stringify(r)); }
}, 'op', ['a'], { save: rich() });
