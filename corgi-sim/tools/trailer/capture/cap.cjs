// 仮想時計つきの撮影台。1コマ = 1000/60 ms。画面の時間は、撮影の速さとは無関係に進む
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const G = exports.G = path.resolve(process.env.TR_WORK || '.', 'game'), DT = exports.DT = 1000 / 60, REPO = path.resolve(__dirname, '../../..');
const W = 390, H = 844, SHOT = { format: 'jpeg', quality: 92, clip: { x: 0, y: 0, width: W, height: H, scale: 2 } };
/** 土台の保存データ。kit.cjs の rich() を、仮想の日付で作る */
exports.save = (day, x = {}) => { const real = Date.now; const at = Date.parse(day + 'T08:50:00+09:00'); Date.now = () => at; const RD = Date; let s; try { const { rich } = require(REPO + '/tools/check/device/kit.cjs'); s = rich(x); } finally { Date.now = real; } s.login = { ...s.login, last: day }; s.created = at - 40 * 86400e3; s.updated = at; return s; };

function CLOCK({ at, seed }) {
  Object.defineProperty(window, 'devicePixelRatio', { get: () => 2 }); // 撮影は 2 倍で切り出す（SHOT の scale）。画面側にも 2 倍と伝え、チャートの描画を細かくする
  const R = { raf: requestAnimationFrame.bind(window), now: performance.now.bind(performance), Date, si: setInterval.bind(window) };
  const V = window.__V = { R, t: 0, manual: false, tm: new Map(), rf: new Map(), id: 1, an: new Map() };
  let r = seed; Math.random = () => { r |= 0; r = (r + 0x6d2b79f5) | 0; let t = Math.imul(r ^ (r >>> 15), 1 | r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; V.seed = v => { r = v; };
  window.Date = class extends R.Date { constructor(...a) { if (a.length) super(...a); else super(at + V.t); } static now() { return Math.floor(at + V.t); } };
  performance.now = () => V.t;
  window.setTimeout = (f, ms = 0, ...a) => { const id = V.id++; V.tm.set(id, { at: V.t + Math.max(0, +ms || 0), f, a, id }); return id; };
  window.setInterval = (f, ms = 0, ...a) => { const id = V.id++; V.tm.set(id, { at: V.t + Math.max(4, +ms || 0), f, a, id, ev: Math.max(4, +ms || 0) }); return id; };
  window.clearTimeout = window.clearInterval = id => { V.tm.delete(id); };
  window.requestAnimationFrame = f => { const id = V.id++; V.rf.set(id, f); return id; }; window.cancelAnimationFrame = id => { V.rf.delete(id); };
  const run = (f, a) => { try { typeof f === 'function' ? f(...a) : 0; } catch (e) { console.error('VT', e); } };
  V.adv = dt => { const end = V.t + dt; for (let n = 0; n < 5000; n++) { let b = null; for (const x of V.tm.values()) if (x.at <= end && (!b || x.at < b.at || (x.at === b.at && x.id < b.id))) b = x; if (!b) break; V.t = Math.max(V.t, b.at); if (b.ev) b.at += b.ev; else V.tm.delete(b.id); run(b.f, b.a); } V.t = end; const q = [...V.rf.entries()]; for (const [id, f] of q) { if (!V.rf.has(id)) continue; V.rf.delete(id); run(f, [V.t]); } };
  let lt = R.now(); R.si(() => { const n = R.now(), d = n - lt; lt = n; if (!V.manual) V.adv(Math.min(50, d)); }, 8);
  /** CSS の動きを止めて、仮想時計で進める。born = 撮影中に生まれたものは 0 から */
  V.css = (dt, born) => { const live = new Set(); for (const a of document.getAnimations()) { live.add(a); let x = V.an.get(a); if (!x) { if (a.playState === 'finished') continue; const c = born ? 0 : Number(a.currentTime) || 0; a.pause(); x = { t: c }; V.an.set(a, x); a.currentTime = c; if (born) continue; } if (x.done) continue; x.t += dt * (a.playbackRate || 1); const e = Number(a.effect.getComputedTiming().endTime); if (x.t >= e) { x.done = true; a.finish(); } else a.currentTime = x.t; } for (const a of V.an.keys()) if (!live.has(a)) V.an.delete(a); };
  V.freeze = () => { V.manual = true; V.css(0, false); };
  V.step = async dt => { V.adv(dt); await null; await new Promise(f => { const c = new MessageChannel(); c.port1.onmessage = f; c.port2.postMessage(0); }); V.css(dt, true); await new Promise(f => R.raf(() => f())); };
}
exports.open = async (o = {}) => {
  const day = o.day || '2026-11-05', at = Date.parse(`${day}T${o.time || '20:30:00'}+09:00`);
  const b = await chromium.launch({ args: ['--force-color-profile=srgb', '--disable-lcd-text'] }), c = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', serviceWorkers: 'block' });
  await c.addInitScript(CLOCK, { at, seed: o.seed ?? 1234 });
  await c.addInitScript(s => { try { if (!localStorage.getItem('corgi-sim/save')) localStorage.setItem('corgi-sim/save', s); } catch {} }, JSON.stringify(o.save || exports.save(day)));
  const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push('PE ' + e.message)); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text()); }); p.setDefaultTimeout(15000);
  await p.goto('http://localhost:5200/'); await p.waitForSelector('.titlepg'); await p.waitForTimeout(500);
  await p.evaluate(async () => { const n = s => performance.getEntriesByType('resource').find(e => e.name.includes(s)).name; window.nav = await import(n('/src/ui/nav.ts')); window.st = await import(n('/src/game/store.ts')); window.gm = await import(n('/src/ui/game.ts')); await document.fonts.ready; });
  const cdp = await c.newCDPSession(p);
  const x = { b, c, p, cdp, errs, w: t => p.waitForTimeout(t),
    go: async (r, t = 700) => { await p.evaluate(r => nav.go(r), r); await p.waitForTimeout(t); },
    freeze: () => p.evaluate(() => __V.freeze()), thaw: () => p.evaluate(() => { __V.manual = false; }),
    png: f => p.evaluate(() => new Promise(r => __V.R.raf(() => r()))).then(() => cdp.send('Page.captureScreenshot', SHOT)).then(r => fs.writeFileSync(f, Buffer.from(r.data, 'base64'))),
    /** 場面を撮る。on: {コマ番号: 処理}、each: 毎コマ、val: 10コマおきの値 */
    rec: async (name, n, { on = {}, each, val, dt = DT, every = 10, every1 } = {}) => {
      const dry = !!process.env.DRY, D = path.join(G, name + '.tmp'), F = path.join(G, name); if (!dry) { fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D, { recursive: true }); }
      // DRY=1 は画像を撮らず、数字だけ取り直す。画像は、撮り終えてから入れ替える
      const values = [], t0 = Date.now(); await x.freeze();
      for (let f = 0; f < n; f++) {
        if (on[f]) await on[f](f); if (each) await each(f); await p.evaluate(d => __V.step(d), f ? (typeof dt === 'function' ? dt(f) : dt) : 0);
        if (val && f % every === 0) values.push({ f, ...(await p.evaluate(val)) });
        if (every1) every1.push(await p.evaluate(x.one)); if (dry) continue;
        const r = await cdp.send('Page.captureScreenshot', SHOT); fs.writeFileSync(path.join(D, String(f).padStart(5, '0') + '.jpg'), Buffer.from(r.data, 'base64'));
      }
      if (val && (n - 1) % every) values.push({ f: n - 1, ...(await p.evaluate(val)) });
      if (!dry) { fs.rmSync(F, { recursive: true, force: true }); fs.renameSync(D, F); }
      console.log(name, n, 'コマ', Math.round((Date.now() - t0) / 1000) + '秒'); return values;
    },
    /** 指で押す: down から 3 コマ後に離す（離した瞬間に効く） */
    tap: async (sel, { nth = 0, dx = 0.5, dy = 0.5 } = {}) => { const r = await p.evaluate(([s, i]) => { const e = [...document.querySelectorAll(s)][i]; const q = e.getBoundingClientRect(); return [q.left, q.top, q.width, q.height]; }, [sel, nth]); const X = Math.round(r[0] + r[2] * dx), Y = Math.round(r[1] + r[3] * dy); return { x: X, y: Y, down: async () => { await p.mouse.move(X, Y); await p.mouse.down(); }, up: async () => { await p.mouse.up(); }, off: () => p.mouse.move(200, 20) }; },
    box: sel => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(v => Math.round(v * 10) / 10); }, sel),
    end: async () => { await b.close(); if (errs.length) console.log('エラー', [...new Set(errs)].slice(0, 8).join('\n')); } };
  return x;
};
/** index.json へ書き足す（途中から使う人のため、できた場面から） */
exports.index = (name, o) => { const f = path.join(G, 'index.json'); const j = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; if (o === null) delete j[name]; else j[name] = { ...(j[name] || {}), ...o }; const t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(j, null, 1)); fs.renameSync(t, f); };
