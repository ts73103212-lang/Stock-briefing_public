const kit = require('./c6.cjs'); const { run, rich } = kit; Object.assign(kit.SIZES, { p: [852, 340], q: [932, 370], r: [896, 414], s: [667, 375], t: [844, 390], u:[915,412], v:[780,360] });
run(async ({ p, w, go }) => { await p.click('.titlepg'); await w(400);
  const m = sel => p.evaluate(sel => { const e = document.querySelector(sel); if (!e) return null; const a = e.getBoundingClientRect(); let ok = 0, n = 0; for (let x = a.left + 6; x < a.right - 4; x += 12) for (let y = a.top + 4; y < a.bottom - 2; y += 6) { n++; const h = document.elementFromPoint(x, y); if (h && e.contains(h)) ok++; } return `押せる面積 ${Math.round(ok / n * 100)}% 上${Math.round(a.top)}-${Math.round(a.bottom)}`; }, sel);
  await w(3500); const o = { say: await p.evaluate(() => { const r = document.querySelector('.bub').getBoundingClientRect(); return [r.top, r.bottom].map(Math.round); }), cta: await m('.cta') };
  await p.evaluate(() => st.update(z => { z.battle = { ...z.battle, seen: false }; })); await w(400); o.extra = await m('.mini.extra'); o.cta2 = await m('.cta'); console.log(JSON.stringify(o));
}, 'px', process.argv[2].split(''), { save: rich() });
