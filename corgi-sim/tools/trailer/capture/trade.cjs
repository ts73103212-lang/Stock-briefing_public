// 場面1〜5。同じ銘柄・同じ一日の続きとして撮る（場面ごとに開き直し、同じ売買をなぞってから撮る）。 node trade.cjs 場面 ...
const { open, save, index } = require('./cap.cjs'); const fs = require('fs');
const C = JSON.parse(fs.readFileSync(__dirname + '/pick.json', 'utf8')), DAY = C.day; // B=買うティック / K=逆指値に当たるティック / X=自分で売るティック
const T0 = { buy: C.B + 1 - 23, surge: C.B + 1 + 96, crash: C.X + 1 - 143, cut: C.X + 1 - 23, cut_stop: C.K + 1 - 24 };
async function shoot(name) {
  const sv = save(DAY, { account: 3000000 }); sv.assets[sv.assets.length - 1].v = 3000000; sv.settings = { ...sv.settings, speed: 8, oneTap: true, coach: true, rivals: true }; sv.features = sv.features.filter(f => f !== 'margin');
  const x = await open({ day: DAY, save: sv }), { p } = x;
  // いちばん新しいローソク足の先（今の値段）の画面座標。毎コマ
  await p.evaluate(async () => { const m = await import(performance.getEntriesByType('resource').find(e => e.name.includes('/src/ui/chart/TradeChart.ts')).name), D0 = m.TradeChart.prototype.draw; m.TradeChart.prototype.draw = function () { D0.call(this); window.tc = this; }; });
  await p.evaluate(C => {
    const P = gm.Game.prototype, S0 = P.start; P.start = function () { window.g = this; return S0.call(this); };
    // ワンタップ注文。利確は「なし」（大きく伸びる所を見せるため）。株数と損切りの位置は、ゲームが自動で決めたまま
    const U0 = P.submit; P.submit = function (d, now) { return U0.call(this, d && now ? { ...d, rr: 0 } : d, now); };
    window.lg = []; const Y0 = P.say; P.say = function (l, m) { const t = this.s.ticks, z = C.say[t]; if (z && !('m' in l && l.m === undefined)) { const again = lg.some(q => q[0] === t); const w = again ? C.say[t + 'p'] : z; if (w) l = { ...l, who: w[0], mood: w[1], text: w[2] }; } lg.push([t, l.who, l.mood, l.text]); return Y0.call(this, l, m); };
    // セリフの抽選は、ティック番号だけで決める（何度撮り直しても、別々に撮っても同じ）
    const H0 = P.handle; P.handle = function (ev) { __V.seed(this.s.ticks * 7919); return H0.call(this, ev); };
    window.ff = n => { while (g.s.ticks < n) { g.s.tick(); g.quietUntil -= 1000 / 48; g.handle(g.s.drain()); } g.acc = 0; g.flash.value = null; g.frame.value++; };
    const css = document.createElement('style'); css.textContent = '.quote .last{animation:none!important}.fx{width:100%;height:100%}'; document.head.append(css);
    const i = { cfg: { code: C.code, difficulty: 3, patterns: [C.pat], env: st.env.value, capital: 3000000 }, mode: 'free', leverage: 1, coach: true, assisted: false }; gm.startSession(i, () => i);
  }, C); await x.w(900);
  const val = () => { const b = g.s.broker, q = b.pos.get(0), s = g.stock; return { pl: Math.round(q ? b.unrealized(0) : b.equity - g.s.init.cfg.capital), price: s.last, time: gm.nowClock(g.s), tick: g.s.ticks, hold: !!q }; };
  await x.freeze(); await p.evaluate(() => { [...document.querySelectorAll('.sheet .btn')].find(b => b.textContent.includes('取引を始める')).click(); }); for (let i = 0; i < 3; i++) await p.evaluate(() => __V.step(0)); await p.evaluate(() => { g.acc = 0.02; });
  x.one = () => { const c = tc, r = c.el.getBoundingClientRect(), pw = c.W - 62, vh = Math.max(30, c.H * 0.15), pH = c.H - 18 - vh - 6, pad = Math.max(3, Math.min(9, Math.round(pw / c.bw / 9))), b = g.s.broker, q = b.pos.get(0); return [Math.round(r.left + pw - (pad + 0.5) * c.bw), Math.round(r.top + 6 + ((c.hi - g.stock.last) / (c.hi - c.lo)) * (pH - 6)), Math.round(q ? b.unrealized(0) : b.equity - g.s.init.cfg.capital), g.stock.last]; };
  const ev = [], EV = { every1: ev };
  const pre = async (n, k = 40) => { await p.evaluate(([t, B]) => { if (t > B) { ff(B); const o = g.until; g.until = 0; [...document.querySelectorAll('.trio .buy')][0].click(); g.until = 0; } ff(t); }, [n - Math.round(k * 0.8), C.B + 1]); for (let i = 0; i < 80; i++) { if ((await p.evaluate(() => g.s.ticks)) >= n) break; await p.evaluate(d => __V.step(d), 1000 / 60); } await p.evaluate(() => { g.acc = 0.02; /* 端数の丸めで1ティックずれないように */ }); };
  const put = async (o, v) => index(name, { ...o, chart: await x.box('.cbox'), values: v, tip: { note: '毎コマの値。x,y=いちばん新しいローソク足の今の値段の位置（390×844 の座標）、pl=損益、price=株価', x: ev[0][0], y: ev.map(z => z[1]), pl: ev.map(z => z[2]), price: ev.map(z => z[3]) } });
  if (name.startsWith('open')) { const clean = name === 'open', v = await x.rec(name, 180, { ...EV, val, each: f => clean && p.evaluate(() => { if (g.flash.value?.kind === 'bell') g.flash.value = null; }) });
    await put({ n: 180, note: clean ? `寄り付き。8:59 から始まり、9:00〜9:23 のローソク足ができていく（×8）。${C.name}` : '寄り付き（別版）。ゲームに元からある鐘と金文字「寄り付き」の演出が、最初の 2 秒に重なる', taps: [], best: clean ? [12, 60, 150, 179] : [20, 60, 179] }, v); }
  else {
    await pre(T0[name]);
    if (name === 'buy') { const t = await x.tap('.trio .buy'), v = await x.rec(name, 150, { ...EV, val, on: { 27: t.down, 30: t.up, 32: t.off } }); await put({ n: 150, note: 'コマ 30 で「買い」が約定（指を置くのは 27、離すのが 30）。下の欄が「1,400株・含み損益」に変わり、チャートに買いの印と「建」「損」の線が出る', taps: [{ f: 30, down: 27, x: t.x, y: t.y }], best: [30, 36, 149] }, v); }
    if (name === 'surge') { const v = await x.rec(name, 180, { ...EV, val }); await put({ n: 180, note: '急騰。buy の最後のコマから切れ目なく続く。最後のコマが天井', taps: [], best: [60, 120, 179] }, v); }
    if (name === 'crash') { const v = await x.rec(name, 180, { ...EV, val }); await put({ n: 180, note: '天井（コマ 17 あたり）から急落。含み益が消えて最後は含み損。最後のコマは cut のコマ 29（決済の直前）と同じ瞬間', taps: [], best: [60, 150, 179] }, v); }
    if (name === 'cut') { const t = await x.tap('.trio .sell'), v = await x.rec(name, 150, { ...EV, val, on: { 27: t.down, 30: t.up, 32: t.off } }); await put({ n: 150, note: 'コマ 30 で「全部売る」＝損切りが決まる（指を置くのは 27）。確定損が飛び出し、売りの印が付き、株価はそのまま下へ', taps: [{ f: 30, down: 27, x: t.x, y: t.y }], best: [30, 40, 90] }, v); }
    if (name === 'cut_stop') { const v = await x.rec(name, 150, { ...EV, val }); await put({ n: 150, note: '損切りの別版。指を使わず、コマ 30 前後で逆指値（オレンジの「損」の線）に刺さって自動で決済される', taps: [], best: [30, 40, 90] }, v); }
  }
  console.log(JSON.stringify(await p.evaluate(() => [g.s.ticks, g.s.broker.trades.map(t => [t.entries[0].price, t.maxQty, t.stop0, t.exits.map(e => [e.price, e.pnl, e.why])]), lg.slice(-5)]))); await x.end();
}
(async () => { for (const n of process.argv.slice(2)) await shoot(n); })().catch(e => { console.error(e); process.exit(1); });
