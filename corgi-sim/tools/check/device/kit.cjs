const { chromium } = require('playwright'); const { base, freeze } = require('./lib.cjs'); const fs = require('fs');
exports.base = base; exports.freeze = freeze;
const SIZES = exports.SIZES = { a: [375, 593], b: [390, 664], c: [320, 568], d: [430, 780], e: [844, 390], f: [768, 1024], g: [1280, 800], h: [1920, 1080] };
let r = 7; const R = () => (r = (r * 16807) % 2147483647) / 2147483647; const P = ['trend_up','range','breakout','yoriten','gap_fill','double_top','panic_rebound','vwap_battle','inago_tower','earnings_surge','quiet_day','v_shape'];
exports.rich = (x = {}) => { r = 7; const now = Date.now(), records = [], assets = []; let acc = 3e6; const patterns = {};
for (let i = 26; i >= 0; i--) { const j = Math.round(45 + R() * 30 + (26 - i) * .8), pnl = Math.round((R() - .45) * 900) * 100, pat = P[Math.floor(R() * P.length)], w = R() < .08; acc += pnl; const at = now - i * 86400e3 * .8; records.unshift({ at, code: 'AB3D-9K' + i, d: 2, pat, name: ['玄武メディカル', '灯台港運', '銀河クラウド'][i % 3], mode: i % 4 ? 'free' : 'stage', stage: i % 4 ? undefined : '1-' + (1 + i % 5), pnl: w ? 0 : pnl, pct: pnl / 3e4, cap: 3e6, j, ax: [j - 6, Math.min(99, j + 12), j - 2, j + 4], rank: j > 85 ? 'S' : j > 72 ? 'A' : j > 60 ? 'B' : 'C', q: pnl > 0 ? (j > 60 ? 'skillWin' : 'luckyWin') : j > 60 ? 'goodLoss' : 'badLoss', n: 2, watch: w }); assets.push({ d: new Date(at).toISOString().slice(0, 10), v: acc }); const q = patterns[pat] ??= { n: 0, tb: 0, bt: 0, sumJ: 0, pnl: 0, drills: 3, hits: 1 }; q.n++; q.sumJ += j; q.pnl += pnl; q[R() < .6 ? 'tb' : 'bt']++; }
return base({ exp: 'pro', records, assets, patterns, account: acc, asked: true, battle: { cur: null, win: { mirai: 1 }, lose: { daisuke: 1 }, seen: true }, stats: { sessions: 27, trades: 51, wins: 27, stopsHonored: 14, goodLosses: 9, bestScore: 91, drills: 22, drillHits: 13, loginDays: 12 }, stages: Object.fromEntries(['1-1', '1-2', '1-3', '1-4', '1-5', '2-1', '2-2'].map((k, i) => [k, { stars: [true, i % 2 === 0, i < 4], best: 70 + i, plays: 1 }])), achievements: { sessions_1: 1, login_4: 2 }, proverbs: ['atama_to_shippo', 'yasumu_mo_souba', 'mou_wa_mada'], terms: ['vwap'], login: { last: new Date().toISOString().slice(0, 10), streak: 5 }, ...x }); };

exports.open = async (key, tag, opt = {}) => {
  const [W, H] = Array.isArray(key) ? key : SIZES[key]; const touch = W < 1200;
  const b = await chromium.launch({ args: opt.args || [] }), c = await b.newContext({ viewport: { width: W, height: H }, hasTouch: touch, isMobile: touch, deviceScaleFactor: opt.dpr || 1, ...(opt.ctx || {}) });
  if (opt.save) await c.addInitScript(s => { try { if (!localStorage.getItem('corgi-sim/save')) localStorage.setItem('corgi-sim/save', s); } catch {} }, JSON.stringify(opt.save));
  if (opt.init) await c.addInitScript(opt.init, opt.initArg);
  const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push('PE ' + e.message + (e.stack || '').split('\n').slice(1, 3).join(''))); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text()); }); p.on('response', r => { if (r.status() >= 400 && !r.url().includes('market-env')) errs.push(r.status() + ' ' + r.url()); });
  p.setDefaultTimeout(6000); const D = __dirname + '/shots/'; fs.mkdirSync(D, { recursive: true });
  await p.goto(opt.url || 'http://localhost:5200/'); await p.waitForSelector('.titlepg'); await p.waitForTimeout(400);
  if (!(opt.url)) await p.evaluate(async () => { const n = s => performance.getEntriesByType('resource').find(e => e.name.includes(s)).name; window.nav = await import(n('/src/ui/nav.ts')); window.st = await import(n('/src/game/store.ts')); window.gm = await import(n('/src/ui/game.ts')); window.adv = k => { const s = nav.play.s; for (let i = 0; i < 6 * k; i++) s.tick(); s.events.length = 0; }; });
  await p.evaluate(AUDIT);
  const x = { b, c, p, W, H, tag, errs, found: [], w: t => p.waitForTimeout(t), go: async r => { await p.evaluate(r => nav.go(r), r); await p.waitForTimeout(420); },
    shot: n => p.screenshot({ path: `${D}${tag}_${n}.png` }),
    chk: async (n, shot = true) => { if (shot) await x.shot(n); const a = await p.evaluate(() => window.__audit()); for (const z of a) x.found.push(`${n} | ${z}`); return a; },
    end: async () => { await b.close(); fs.mkdirSync(__dirname + '/out', { recursive: true }); fs.writeFileSync(`${__dirname}/out/${tag}.txt`, x.found.join('\n') + '\n' + errs.map(e => 'ERR ' + e).join('\n')); console.log(`== ${tag} ${W}x${H} 指摘${x.found.length}`); if (errs.length) console.log([...new Set(errs)].join('\n')); } };
  return x;
};

function AUDIT() {
  window.__audit = () => {
    const out = [], W = innerWidth, H = innerHeight, de = document.documentElement;
    const name = e => { const t = (e.getAttribute('aria-label') || e.textContent || e.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 26); return `${e.tagName.toLowerCase()}.${(e.getAttribute('class') || '').trim().replace(/\s+/g, '.').slice(0, 30)}「${t}」`; };
    if (de.scrollWidth > W + 0.5 || document.body.scrollWidth > W + 0.5) out.push(`横スクロール: 文書 ${de.scrollWidth}/${W}`);
    const vis = e => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const c = getComputedStyle(e); if (c.visibility === 'hidden' || c.display === 'none') return false; for (let a = e; a; a = a.parentElement) { const s = getComputedStyle(a); if (+s.opacity < 0.05) return false; } return true; };
    // いちばん上の層だけを調べる
    const tops = [...document.querySelectorAll('.veil, .tut')].filter(vis); const root = tops.length ? tops[tops.length - 1] : document.querySelector('#app');
    for (const e of root.querySelectorAll('*')) { const c = getComputedStyle(e); if (/(auto|scroll)/.test(c.overflowX) && e.scrollWidth > e.clientWidth + 1 && vis(e)) out.push(`横に動く領域: ${name(e)} ${e.scrollWidth}/${e.clientWidth}`); }
    const sc = [...root.querySelectorAll('*'), root].filter(e => e.scrollTop || e.scrollLeft).map(e => [e, e.scrollTop, e.scrollLeft]);
    const btns = [...root.querySelectorAll('button, input:not([hidden]), textarea, a[href], [role=button], summary, .buddy')].filter(vis);
    for (const e of btns) {
      let r = e.getBoundingClientRect(); const inView = () => r.left >= -0.5 && r.right <= W + 0.5 && r.top >= -0.5 && r.bottom <= H + 0.5;
      const scr = (() => { for (let a = e.parentElement; a; a = a.parentElement) { const s = getComputedStyle(a); if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && (a.scrollHeight > a.clientHeight + 1 || a.scrollWidth > a.clientWidth + 1)) return a; } })();
      const cx0 = r.left + r.width / 2, cy0 = r.top + r.height / 2;
      const need = scr && (() => { const s = scr.getBoundingClientRect(); return cx0 < s.left || cx0 > s.right || cy0 < s.top || cy0 > s.bottom || r.bottom > s.bottom || r.top < s.top; })();
      if (need) { e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); r = e.getBoundingClientRect(); }
      if (Math.min(r.width, r.height) < 28) out.push(`小さい: ${name(e)} ${Math.round(r.width)}×${Math.round(r.height)}`);
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (cx < 0 || cx > W || cy < 0 || cy > H) { out.push(`画面外で押せない: ${name(e)} 中心(${Math.round(cx)},${Math.round(cy)})`); continue; }
      if (!inView() && !(e.matches('.hero, .buddy'))) out.push(`一部が画面外: ${name(e)} [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
      const pts = [[cx, cy], [r.left + r.width * .15, r.top + r.height * .2], [r.right - r.width * .15, r.top + r.height * .2], [r.left + r.width * .15, r.bottom - r.height * .2], [r.right - r.width * .15, r.bottom - r.height * .2]];
      const hit = pts.map(([x, y]) => { const h = document.elementFromPoint(x, y); return !h ? '無' : (h === e || e.contains(h)) ? '' : name(h); });
      if (hit[0] && scr) { e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); const q = e.getBoundingClientRect(), h = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); if (h && (h === e || e.contains(h))) { out.push(`スクロールしないと隠れている: ${name(e)} ← ${hit[0]}`); continue; } }
      if (hit[0]) out.push(`中心が隠れて押せない: ${name(e)} ← ${hit[0]} (${Math.round(cx)},${Math.round(cy)})`); else if (hit.filter(Boolean).length) out.push(`一部が隠れる(${hit.filter(Boolean).length}/4): ${name(e)} ← ${hit.find(Boolean)}`);
      { const par = e.closest('.seg, .card, .sheet, .row, .of'); if (par && par !== e) { const a = e.getBoundingClientRect(), b = par.getBoundingClientRect(); if (a.right > b.right + 2 || a.left < b.left - 2) out.push(`親の枠からはみ出す: ${name(e)} 右${Math.round(a.right - b.right)}px (${par.className})`); } }
      const t = (e.getAttribute('aria-label') || e.textContent || e.getAttribute('placeholder') || e.getAttribute('title') || '').trim(); if (!t) out.push(`名前なし: ${name(e)}`);
    }
    for (const [e, t, l] of sc) { e.scrollTop = t; e.scrollLeft = l; } root.querySelectorAll('*').forEach(e => { if ((e.scrollTop || e.scrollLeft) && !sc.some(z => z[0] === e)) { e.scrollTop = 0; e.scrollLeft = 0; } });
    // 文字
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), T = []; let n; while ((n = tw.nextNode())) { if (!n.data.trim()) continue; const e = n.parentElement; if (!vis(e) || e.closest('noscript, option, title, [aria-hidden=true] svg')) continue; const g = document.createRange(); g.selectNodeContents(n); const rs = [...g.getClientRects()].filter(r => r.width > 1 && r.height > 1); if (!rs.length) continue;
      // 切り取られる範囲
      let L = -1e9, Rr = 1e9, Tt = -1e9, B = 1e9, clipEl = null, scrollable = false; for (let a = e; a && a !== document.body; a = a.parentElement) { const c = getComputedStyle(a); if (c.overflowX !== 'visible' || c.overflowY !== 'visible') { const q = a.getBoundingClientRect(); if (/(auto|scroll)/.test(c.overflowX + c.overflowY)) scrollable = true; if (q.left > L) L = q.left; if (q.right < Rr) { Rr = q.right; clipEl = a; } if (!scrollable) { Tt = Math.max(Tt, q.top); B = Math.min(B, q.bottom); } } if (c.position === 'fixed') break; }
      const mnL = Math.min(...rs.map(r => r.left)), mxR = Math.max(...rs.map(r => r.right)), mnT = Math.min(...rs.map(r => r.top)), mxB = Math.max(...rs.map(r => r.bottom)); const s = n.data.trim().slice(0, 30);
      const lim = Math.min(Rr, W); if (!e.closest('.tags, .pend, .slots') && (mxR > lim + 1.5 || mnL < Math.max(L, 0) - 1.5)) out.push(`文字が切れる: 「${s}」 右${Math.round(mxR - lim)}px (${clipEl ? name(clipEl).split('「')[0] : '画面'})`);
      if (!scrollable && (mxB > Math.min(B, H) + 3 || mnT < Math.max(Tt, 0) - 3)) out.push(`文字が縦に切れる: 「${s}」 下${Math.round(mxB - Math.min(B, H))}px 上${Math.round(Math.max(Tt, 0) - mnT)}px`);
      // 箱からのはみ出し（ボタン・札）
      const bx = e.closest('button, .chip, td, th, .kv > div, .card, .say'); if (bx) { const q = bx.getBoundingClientRect(); if (mxR > q.right + 1.5 || mnL < q.left - 1.5) out.push(`箱からはみ出す: 「${s}」 右${Math.round(mxR - q.right)}px 左${Math.round(q.left - mnL)}px (${name(bx).split('「')[0]})`); }
      for (const r of rs) { const cx = r.left + r.width / 2, cy = r.top + r.height / 2; if (cx < 0 || cx > W || cy < 0 || cy > H) continue; if (cx > Rr || cx < L) continue; T.push({ r, s, e }); } }
    const seen = new Set(); for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const a = T[i], b = T[j]; if (a.e === b.e) continue; const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.height, b.r.height), oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top); if (ox > 3 && oy > h * 0.45) { // スクロールで隠れている側は除く
        const top = q => { const x = Math.max(a.r.left, b.r.left) + ox / 2, y = Math.max(a.r.top, b.r.top) + oy / 2; const st = document.elementsFromPoint(x, y); return st.includes(q.e) || q.e.closest('[aria-hidden]') || getComputedStyle(q.e).pointerEvents === 'none'; }; if (!top(a) || !top(b)) continue; const k = a.s + '|' + b.s; if (seen.has(k)) continue; seen.add(k); out.push(`文字の重なり: 「${a.s}」と「${b.s}」 ${Math.round(ox)}×${Math.round(oy)}px`); } }
    return [...new Set(out)];
  };
}
exports.AUDIT = AUDIT;
exports.run = async (fn, name, keys, opt) => { for (const k of keys) { const t0 = Date.now(); const x = await exports.open(k, `${name}${k}`, typeof opt === 'function' ? opt(k) : opt); try { await fn(x); } catch (e) { x.errs.push('途中で失敗 ' + e.message.slice(0, 400)); await x.shot('FAIL').catch(() => {}); } await x.end(); console.log('  ', Date.now() - t0, 'ms'); } };
