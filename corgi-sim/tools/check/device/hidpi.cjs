// 画素密度の高い画面（スマホ）での確認: 画面全体に重ねる演出の位置と大きさ、着せ替えで先生が横にすべらないか
const { open, rich } = require('./kit.cjs');
(async () => {
  let bad = 0; const ng = m => { bad++; console.log('✗', m); };
  await Promise.all([[1, 'b'], [2, 'b'], [3, 'b'], [2, 'e'], [1.5, 'f'], [2, 'g']].map(async ([dpr, k]) => {
    const x = await open(k, `hd${k}${dpr}`, { dpr, save: rich(), ...(process.argv[2] ? { url: process.argv[2] } : {}) }), { p } = x;
    await p.evaluate(async () => { const n = s => performance.getEntriesByType('resource').find(e => e.name.includes(s)).name; const fx = await import(n('/src/ui/lib/fx.ts')); fx.pop(innerWidth / 2, innerHeight / 2, '+1,000円', '#fff', 30); });
    await p.waitForTimeout(120); const r = await p.evaluate(() => { const c = document.querySelector('canvas.fx'), q = c.getBoundingClientRect(); return [q.width, q.height, innerWidth, innerHeight, c.width, c.height]; });
    const ok = Math.abs(r[0] - r[2]) < 1 && Math.abs(r[1] - r[3]) < 1; (ok ? m => console.log('○', m) : ng)(`演出 ${dpr}倍 ${r[2]}×${r[3]} → 表示の大きさ ${r[0]}×${r[1]}（中の画素 ${r[4]}×${r[5]}）`); if (dpr === 3) await x.shot('fx');
    await x.go({ n: 'dress' }); await p.waitForTimeout(300);
    const mv = await p.evaluate(async () => { const R = () => { const q = document.querySelector('.fit .rig').getBoundingClientRect(); return q.left + q.width / 2; }; const b = R(); const it = document.querySelector('.itm'); it.click(); let m = 0, h = 0; /* 先頭は持っている品。押すと先生がはねる */ const t0 = performance.now(); while (performance.now() - t0 < 700) { await new Promise(requestAnimationFrame); m = Math.max(m, Math.abs(R() - b)); h += +!!document.querySelector('.fit .rig.hop'); } return [Math.round(b), +m.toFixed(1), h]; });
    (mv[1] < 3 && mv[2] ? m => console.log('○', m) : ng)(`着せ替え ${dpr}倍 ${k}: 先生の横ずれ 最大 ${mv[1]}px（はねたコマ ${mv[2]}）`); if (x.errs.length) ng(x.errs.join(' ')); await x.b.close();
  }));
  console.log(bad ? `不合格 ${bad}` : '合格'); process.exit(bad ? 1 : 0);
})();
