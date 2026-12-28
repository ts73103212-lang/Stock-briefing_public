const { chromium } = require('playwright');
exports.open = async (W = 390, H = 844, tag = 'm', opt = {}) => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: W, height: H }, hasTouch: W < 900 }); if (opt.save) await c.addInitScript(s => { if (!localStorage.getItem('corgi-sim/save')) localStorage.setItem('corgi-sim/save', s); }, JSON.stringify(opt.save));
  const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push('PE ' + e.message + (e.stack || '').split('\n').slice(1, 3).join(''))); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text()); }); p.on('response', r => { if (r.status() >= 400 && !r.url().includes('market-env')) errs.push(r.status() + ' ' + r.url()); });
  const D = __dirname + '/shots/'; require('fs').mkdirSync(D, { recursive: true });
  await p.goto(opt.url || 'http://localhost:5200/'); await p.waitForTimeout(900);
  return { b, p, errs, w: t => p.waitForTimeout(t), shot: n => p.screenshot({ path: `${D}${tag}_${n}.png` }), end: async () => { await b.close(); console.log(tag, errs.length ? [...new Set(errs)].join('\n') : 'no errors'); } };
};
/** 場中は止められないので、点検のときだけ、売買画面の時計に同じ時刻を渡して止める。画面のほかの動きは、そのまま */
exports.freeze = (p, on = true) => p.evaluate(on => { if (!window.__raf) { const r = window.__raf = requestAnimationFrame.bind(window); window.requestAnimationFrame = f => { const mine = String(f).includes('beforeReport'); return r(t => f(!mine || !window.__still ? t : window.__still === true ? (window.__still = t) : window.__still)); }; } window.__still = on; }, on);
/** 口座の節目は受け取り済みにしておく（お祝いの小窓が、ほかの点検の邪魔をしないように） */
const done = yen => ({ owe: false, title: '', guard: { hi: yen, dd: 0, worst: 0 }, marks: Object.fromEntries([350, 400, 500, 700, 1000, 2000, 3000, 5000, 10000].filter(m => m * 1e4 <= yen).map(m => [m * 1e4, { d: '2026-12-01', g: 0 }])) });
exports.base = (x = {}) => ({ ...done(x.account ?? 3120000), v: 1, created: 1, updated: 1, onboarded: true, exp: 'pro', tutorial: true, settings: { sound: false, bgm: 0, haptics: false, colors: 'jp', pauseOnOrder: true, oneTap: false, coach: true, speed: 4, motion: true, rivals: true }, xp: 900, bones: 3000, bond: 3, account: 3120000, features: ['free', 'daily', 'limit', 'indicators', 'dojo', 'board', 'short', 'margin', 'multi', 'oni'], ...x });
