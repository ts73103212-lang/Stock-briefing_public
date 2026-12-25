/** 宣伝動画の土台。どの時刻 t からでも同じ絵が出る（前のコマに頼らない） */
export const W = 1080, H = 1920;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k;
export const inv = (a, b, t) => clamp((t - a) / (b - a));
export const E = {
  lin: k => k, in2: k => k * k, in3: k => k ** 3, in5: k => k ** 5, out2: k => 1 - (1 - k) ** 2, out3: k => 1 - (1 - k) ** 3, out5: k => 1 - (1 - k) ** 5, expo: k => k >= 1 ? 1 : 1 - 2 ** (-10 * k), inExpo: k => k <= 0 ? 0 : 2 ** (10 * k - 10),
  io2: k => k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2, io3: k => k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2,
  back: k => 1 + 2.9 * (k - 1) ** 3 + 1.9 * (k - 1) ** 2, el: k => k <= 0 ? 0 : k >= 1 ? 1 : 2 ** (-9 * k) * Math.sin((k * 9 - 0.75) * 2.0944) + 1,
};
/** t0 から d 秒かけて a→b */
export const mv = (t, t0, d, a, b, e = E.out3) => lerp(a, b, e(inv(t0, t0 + d, t)));
/** 出て、とどまって、消える（0→1→0） */
export const win = (t, a, b, i = 0.12, o = 0.12) => Math.min(inv(a, a + i, t), 1 - inv(b - o, b, t));
export const rng = seed => { let x = (seed * 7919 + 12345) % 2147483647; return () => (x = (x * 16807) % 2147483647) / 2147483647; };
export const el = (p, css = '', html = '', tag = 'div') => { const e = document.createElement(tag); e.style.cssText = css; if (html) e.innerHTML = html; p?.appendChild(e); return e; };
export const T = (e, o) => {
  const s = e.style; if (o.o !== undefined) { s.opacity = o.o; s.visibility = o.o <= 0.002 ? 'hidden' : 'visible'; }
  let m = `translate3d(${(o.x ?? 0).toFixed(2)}px,${(o.y ?? 0).toFixed(2)}px,${(o.z ?? 0).toFixed(2)}px)`; if (o.r) m += ` rotate(${o.r.toFixed(3)}deg)`; if (o.rx) m += ` rotateX(${o.rx.toFixed(3)}deg)`; if (o.ry) m += ` rotateY(${o.ry.toFixed(3)}deg)`; if (o.sk) m += ` skewX(${o.sk.toFixed(2)}deg)`;
  const sx = (o.s ?? 1) * (o.sx ?? 1), sy = (o.s ?? 1) * (o.sy ?? 1); if (sx !== 1 || sy !== 1) m += ` scale(${sx.toFixed(4)},${sy.toFixed(4)})`; s.transform = m; if (o.f !== undefined) s.filter = o.f; return e;
};
const cache = new Map();
export const img = src => { if (!cache.has(src)) { const i = new Image(); i.src = src; cache.set(src, i.decode().then(() => i).catch(() => { console.log('画像なし ' + src); return null; })); } return cache.get(src); };
export const pic = (p, src, css = '') => { const i = el(p, css, '', 'img'); i.src = src; wait.push(i.decode().catch(() => console.log('画像なし ' + src))); return i; };
/** 書き出し前に待つもの */
export const wait = [];
export const cvs = (p, w = W, h = H, css = 'position:absolute;inset:0') => { const c = el(p, css, '', 'canvas'); c.width = w; c.height = h; c.g = c.getContext('2d'); return c; };

// ───────── 音に合わせるための値 ─────────
export let env = null; export const setEnv = e => { env = e; };
const ev = (k, t) => { const a = env?.[k]; if (!a) return k === 'kick' ? Math.exp(-((t % 0.5) * 9)) : 0.5; const i = clamp(t * 60, 0, a.length - 1.001), j = Math.floor(i); return lerp(a[j], a[j + 1] ?? a[j], i - j); };
export const kick = t => ev('kick', t), rms = t => ev('rms', t);
/** 拍の頭で跳ねて戻る（音の解析に頼らない版） */
export const beat = (t, k = 7) => Math.exp(-(((t % 0.5) + 0.5) % 0.5) * k);

// ───────── 動く文字 ─────────
const FONT = { min: "'Shippori Mincho'", imp: "'Dela Gothic One'", go: "'Zen Kaku Gothic New'", num: "'Barlow Semi Condensed','Zen Kaku Gothic New'", fude: "'Yuji Syuku'" };
const FILL = {
  gold: 'linear-gradient(180deg,#fffdf0 6%,#fbe9b2 34%,#e3bb5c 55%,#b27f2c 66%,#f3dc98 86%,#fff3cc)', white: 'linear-gradient(180deg,#fff,#eef2ff)', red: 'linear-gradient(180deg,#ffd9d2 5%,#ff7a80 38%,#ef3f55 62%,#b51f3a)', blue: 'linear-gradient(180deg,#e4f6ff 5%,#7cc4ff 40%,#2f86e6 65%,#1450a8)',
  shu: 'linear-gradient(180deg,#d8452f,#b5301f)', ink: 'linear-gradient(180deg,#1d2a4a,#0a1428)', green: 'linear-gradient(180deg,#eaffd9,#8fe06a 45%,#3c9f35)', vio: 'linear-gradient(180deg,#f3e9ff,#b79cff 45%,#6a45d8)',
};
/** 1文字ずつ動かせる文字列。x,y は文字列の中心 */
export class Kin {
  constructor(p, text, o = {}) {
    this.o = o; const { font = 'min', size = 100, fill = 'gold', x = W / 2, y = 0, ls = 0, stroke = 0, sc = '#050b18', vertical = false, shadow = '0 10px 26px #000a', align = 'center', lh = 1.2, w = '' } = o;
    this.e = el(p, `position:absolute;left:${x}px;top:${y}px;width:0;height:0;`); this.in = el(this.e, `position:absolute;white-space:nowrap;display:flex;flex-direction:${vertical ? 'column' : 'row'};transform:translate(${align === 'left' ? '0' : align === 'right' ? '-100%' : '-50%'},-50%);font:${w} ${size}px/${lh} ${FONT[font]};letter-spacing:0;filter:drop-shadow(${shadow});`);
    this.c = [...text].map(ch => { const s = el(this.in, `position:relative;display:block;${vertical ? 'margin-bottom' : 'margin-right'}:${ls}px;${ch === ' ' ? `width:${size * 0.3}px` : ''}${vertical && /[ー、。]/.test(ch) ? (ch === 'ー' ? ';transform:rotate(90deg)' : '') : ''}`); const g = el(s, 'position:relative;display:block;will-change:transform'); const pun = vertical && /[、。]/.test(ch) ? 'transform:translate(.58em,-.52em);' : '';
      if (stroke) el(g, `position:absolute;left:0;top:0;color:${sc};-webkit-text-stroke:${stroke}px ${sc};paint-order:stroke;stroke-linejoin:round;${pun}`, ch); el(g, `position:relative;color:transparent;background:${FILL[fill] ?? fill};-webkit-background-clip:text;background-clip:text;padding:.08em .06em;margin:-.08em -.06em;${pun}`, ch); return g; });
  }
  /** kind: rise/slam/blur/pop/drop/type/swing */
  at(t, t0, { kind = 'rise', stag = 0.045, dur = 0.5, out = 99, od = 0.25, ok = 'fade' } = {}) {
    const n = this.c.length; let any = false;
    this.c.forEach((c, i) => {
      const k = inv(t0 + i * stag, t0 + i * stag + dur, t), q = E.in2(inv(out + i * 0.012, out + i * 0.012 + od, t)); let o = { o: 0 };
      if (k > 0) { any = true;
        if (kind === 'rise') o = { o: E.out2(clamp(k * 1.6)), y: lerp(90, 0, E.expo(k)), r: lerp(9, 0, E.expo(k)) };
        else if (kind === 'slam') o = { o: clamp(k * 5), s: lerp(2.7, 1, E.out5(clamp(k * 1.5))) };
        else if (kind === 'blur') o = { o: E.out2(k), s: lerp(1.35, 1, E.out3(k)), f: k < 0.97 ? `blur(${lerp(18, 0, E.out2(k)).toFixed(1)}px)` : 'none' };
        else if (kind === 'pop') o = { o: clamp(k * 6), s: E.back(clamp(k * 1.25)), r: lerp(i % 2 ? 24 : -24, 0, E.back(k)) };
        else if (kind === 'drop') o = { o: clamp(k * 5), y: lerp(-420, 0, k < 0.45 ? E.in2(k / 0.45) : 1) + (k > 0.45 ? -46 * Math.abs(Math.sin((k - 0.45) * 9)) * (1 - k) : 0), r: (i % 2 ? 1 : -1) * lerp(0, 5, E.out2(k)) };
        else if (kind === 'type') o = { o: 1 };
        else if (kind === 'swing') o = { o: clamp(k * 5), y: lerp(60, 0, E.back(k)), sy: lerp(0.2, 1, E.back(k)) };
      }
      if (q > 0) { if (ok === 'up') { o.y = (o.y ?? 0) - 120 * q; } else if (ok === 'zoom') o.s = (o.s ?? 1) * (1 + q * 1.4); else if (ok === 'fall') { o.y = (o.y ?? 0) + 900 * q; o.r = (o.r ?? 0) + (i % 2 ? 40 : -40) * q; } o.o = (o.o ?? 1) * (1 - q); }
      if (o.f === undefined) o.f = 'none'; T(c, o);
    }); this.e.style.display = any && t < out + od + n * 0.012 ? '' : 'none'; return this;
  }
  pose(o) { T(this.e, o); return this; }
}

// ───────── 粒子（時刻から位置が決まる） ─────────
const coin = (g, s, a) => { g.scale(Math.max(0.08, Math.abs(Math.cos(a))), 1); g.fillStyle = '#7d5a1c'; g.beginPath(); g.arc(s * 0.1, s * 0.14, s, 0, 7); g.fill(); const q = g.createLinearGradient(-s, -s, s, s); q.addColorStop(0, '#fff6d0'); q.addColorStop(0.45, '#eac766'); q.addColorStop(1, '#a87726'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, s, 0, 7); g.fill(); g.strokeStyle = '#8f6a24'; g.lineWidth = s * 0.08; g.beginPath(); g.arc(0, 0, s * 0.74, 0, 7); g.stroke(); g.fillStyle = '#8f6a24'; paw(g, s * 0.46); };
export const paw = (g, s) => { for (const [x, y, r] of [[0, 0.35, 0.55], [-0.72, -0.3, 0.27], [-0.27, -0.68, 0.29], [0.27, -0.68, 0.29], [0.72, -0.3, 0.27]]) { g.beginPath(); g.arc(x * s, y * s, r * s, 0, 7); g.fill(); } };
const COL = ['#d9b45b', '#f6e2a8', '#3c97ee', '#ef5a6b', '#f7efdc'];
export function burst(g, t, t0, o) {
  const { n = 40, seed = 1, x = W / 2, y = H / 2, sx = 0, sy = 0, v = [600, 1500], a = [0, 360], gr = 1500, life = 1.8, size = [12, 26], kind = 'coin', drag = 0, over = 0, c } = o; if (t < t0 || t > t0 + life + over) return; const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const px = x + (R() - 0.5) * sx, py = y + (R() - 0.5) * sy, an = lerp(a[0], a[1], R()) * Math.PI / 180, sp = lerp(v[0], v[1], R()), s = lerp(size[0], size[1], R()), r0 = R() * 6.28, vr = lerp(3, 13, R()) * (R() < 0.5 ? -1 : 1), d = R() * over, L = life * lerp(0.65, 1, R()), ci = Math.floor(R() * 5), q = t - t0 - d; if (q < 0 || q > L) continue;
    const m = drag ? (1 - Math.exp(-drag * q)) / drag : q, X = px + Math.cos(an) * sp * m, Y = py + Math.sin(an) * sp * m + gr * q * q / 2 * (drag ? 0.5 : 1), al = clamp((L - q) / (L * 0.25)); if (Y > H + 80 || X < -80 || X > W + 80) continue;
    g.save(); g.globalAlpha = al; g.translate(X, Y); const rot = r0 + vr * q;
    if (kind === 'coin') { g.rotate(0.35 + r0 * 0.1); coin(g, s, rot); } else if (kind === 'paper') { g.rotate(rot); g.scale(1, Math.cos(rot * 1.7)); g.fillStyle = c ?? COL[ci]; g.fillRect(-s, -s * 0.5, s * 2, s); }
    else if (kind === 'spark') { g.globalCompositeOperation = 'lighter'; g.fillStyle = c ?? '#ffe9a8'; const z = s * al; star(g, z); } else if (kind === 'streak') { g.globalCompositeOperation = 'lighter'; g.rotate(Math.atan2(Math.sin(an) * sp + gr * q, Math.cos(an) * sp)); const q2 = g.createLinearGradient(-s * 5, 0, 0, 0); q2.addColorStop(0, '#0000'); q2.addColorStop(1, c ?? '#ffdf8a'); g.fillStyle = q2; g.fillRect(-s * 5, -s * 0.12, s * 5, s * 0.24); }
    else if (kind === 'paw') { g.rotate(Math.sin(rot) * 0.4); g.fillStyle = c ?? '#d9b45b'; paw(g, s); } else if (kind === 'petal') { g.rotate(rot); g.scale(1, 0.55 + 0.4 * Math.cos(rot)); g.fillStyle = c ?? '#ffc6d9'; g.beginPath(); g.ellipse(0, 0, s, s * 0.6, 0, 0, 7); g.fill(); } else if (kind === 'yen') { g.rotate(rot * 0.2); g.fillStyle = c ?? '#f6e2a8'; g.font = `600 ${s * 2}px 'Barlow Semi Condensed'`; g.textAlign = 'center'; g.fillText('¥', 0, s * 0.7); }
    g.restore();
  }
}
export const star = (g, s) => { g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(0, 0, s, 0); g.quadraticCurveTo(0, 0, 0, s); g.quadraticCurveTo(0, 0, -s, 0); g.quadraticCurveTo(0, 0, 0, -s); g.fill(); };
/** 漂う光の粒 */
export function motes(g, t, { n = 50, seed = 3, c = '255,226,160', v = 26, size = [1.5, 5], a = 0.5 } = {}) { const R = rng(seed); g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < n; i++) { const x0 = R() * W, y0 = R() * H, s = lerp(size[0], size[1], R() ** 2), sp = v * lerp(0.4, 1.6, R()), ph = R() * 6.28, y = (((y0 - sp * t) % H) + H) % H, x = x0 + Math.sin(t * 0.7 + ph) * 26, al = a * (0.45 + 0.55 * Math.sin(t * 1.7 + ph)); if (al <= 0) continue; const q = g.createRadialGradient(x, y, 0, x, y, s * 4); q.addColorStop(0, `rgba(${c},${al})`); q.addColorStop(0.25, `rgba(${c},${al * 0.45})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - s * 4, y - s * 4, s * 8, s * 8); } g.restore(); }
/** 集中線 */
export function rays(g, x, y, t, { n = 44, r0 = 420, c = '#fff', a = 1, w = 0.03, seed = 5, fps = 15 } = {}) { const R = rng(seed + Math.floor(t * fps)); g.save(); g.translate(x, y); g.globalAlpha = a; g.fillStyle = c; for (let i = 0; i < n; i++) { const an = (i + R()) / n * 6.283, r = r0 * lerp(0.8, 1.5, R()), ww = w * lerp(0.3, 1.2, R()); g.beginPath(); g.moveTo(Math.cos(an) * r, Math.sin(an) * r); g.lineTo(Math.cos(an - ww) * 2400, Math.sin(an - ww) * 2400); g.lineTo(Math.cos(an + ww) * 2400, Math.sin(an + ww) * 2400); g.fill(); } g.restore(); }
/** 光る線 */
export const glow = (g, path, c, w, k = 1) => { g.save(); g.lineJoin = g.lineCap = 'round'; g.globalCompositeOperation = 'lighter'; for (const [m, a] of [[7, 0.07], [3.6, 0.14], [1.9, 0.3]]) { g.globalAlpha = a * k; g.strokeStyle = c; g.lineWidth = w * m; g.stroke(path); } g.globalAlpha = k; g.globalCompositeOperation = 'source-over'; g.strokeStyle = c; g.lineWidth = w; g.stroke(path); g.strokeStyle = '#ffffffb0'; g.lineWidth = w * 0.35; g.stroke(path); g.restore(); };
/** 相場らしい足をつくる。shape は 0〜1 → 値 */
export function ohlc(n, shape, seed = 1, vol = 0.03) { const R = rng(seed), out = []; let p = shape(0); for (let i = 0; i < n; i++) { const c = shape((i + 1) / n) + (R() - 0.5) * vol, o = p, h = Math.max(o, c) + R() * vol * 0.8, l = Math.min(o, c) - R() * vol * 0.8; out.push({ o, h, l, c }); p = c; } return out; }
export function candle(g, x, w, yo, yh, yl, yc, up, { gl = 0, a = 1 } = {}) { const top = Math.min(yo, yc), h = Math.max(3, Math.abs(yo - yc)), c = up ? '#ef5a6b' : '#3c97ee'; g.save(); g.globalAlpha = a; if (gl) { g.shadowColor = up ? '#ff5a70' : '#3c97ee'; g.shadowBlur = gl; } g.fillStyle = up ? '#ffb0b6' : '#a9d6ff'; g.fillRect(x - w * 0.045, yh, w * 0.09, yl - yh); const q = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0); up ? (q.addColorStop(0, '#c9304b'), q.addColorStop(0.35, '#ff7c86'), q.addColorStop(1, '#a81f3b')) : (q.addColorStop(0, '#1f63b4'), q.addColorStop(0.35, '#6bbcff'), q.addColorStop(1, '#174b8e')); g.fillStyle = q; g.beginPath(); g.roundRect(x - w / 2, top, w, h, Math.min(w * 0.12, h / 2)); g.fill(); g.restore(); return c; }

// ───────── フランク先生（着せ替え込み） ─────────
const A = '/art/'; let RIG, INFO; export const hi = {};
export async function loadRig() { RIG = await (await fetch(A + 'frank/rig.json')).json(); INFO = await (await fetch(A + 'items/index.json')).json(); }
const Z = 1.6;
async function layer(list) { const c = document.createElement('canvas'); c.width = 800 * Z; c.height = 1000 * Z; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; for (const [src, pl, or] of list) { const i = await img(src); if (!i) continue; g.save(); g.scale(Z, Z); if (pl) { g.translate(pl.x, pl.y); g.translate(or[0], or[1]); g.rotate(pl.rot * Math.PI / 180); g.scale(pl.scale * (pl.sx ?? 1), pl.scale); g.translate(-or[0], -or[1]); } g.drawImage(i, 0, 0, 800, 1000); g.restore(); } return c; }
/** 体と頭を2枚の絵に焼いておき、頭だけ首を軸に傾けられるようにする */
export class Frank {
  constructor(p, w, css = '') { this.w = w; this.e = el(p, `position:absolute;width:${w}px;height:${w * 1.25}px;${css}`); this.i = el(this.e, 'position:absolute;inset:0;transform-origin:50% 98%'); this.looks = {}; }
  look(name, mood, eq = {}) {
    const job = (async () => { const wink = mood === 'wink', H = RIG.heads[wink ? 'laugh' : mood], it = (id, l) => (id && (!l || INFO[id]?.[l]) ? [[`${A}items/${id}${l ? '_' + l : ''}.svg`]] : []), hat = eq.hat, tuck = !!(hat && INFO[hat]?.tuck && H.tuck), f = n => [`/hi/frank_${n}.png`];
      const body = await layer([...it(eq.body, 'back'), ...it(eq.neck, 'back'), ...it(eq.hand, 'back'), ...it(eq.hand), f('body'), ...it(eq.body), ...it(eq.neck), f('arm'), ...it(eq.body, 'front'), ...it(eq.hand, 'front')]);
      const head = await layer([...(hat && INFO[hat]?.back ? [[`${A}items/${hat}_back.svg`, H.hat, RIG.hatOrigin]] : []), f((tuck ? H.tuck.replace('.webp', '') : `head_${wink ? 'laugh' : mood}`).replace(wink ? 'laugh' : '', wink ? 'wink' : '')), ...(eq.face ? [[`${A}items/${eq.face}.svg`, H.face, RIG.faceOrigin]] : []), ...(hat ? [[`${A}items/${hat}.svg`, H.hat, RIG.hatOrigin]] : [])]);
      const g = el(this.i, 'position:absolute;inset:0;display:none'); for (const c of [body, head]) { c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; g.appendChild(c); } head.style.transformOrigin = `${RIG.neckPivot[0] / 8}% ${RIG.neckPivot[1] / 10}%`; this.looks[name] = { g, head, body }; })(); wait.push(job); return this;
  }
  set(name, { tilt = 0, sq = 0, hy = 0, ...o } = {}) { for (const k in this.looks) this.looks[k].g.style.display = k === name ? '' : 'none'; const L = this.looks[name]; if (L) L.head.style.transform = `translateY(${hy}px) rotate(${tilt}deg)`; this.i.style.transform = `scale(${1 + sq * 0.5},${1 - sq})`; T(this.e, o); return this; }
}
export const BASE = { hat: 'hat_top', neck: 'neck_tie' };

// ───────── スマホ（実際のゲーム画面） ─────────
let GI = {}; export const setGame = g => { GI = g; }; export const game = () => GI;
const pend = []; export const flush = async () => { while (pend.length) await Promise.all(pend.splice(0)); };
const fc = new Map(); const frame = src => { if (!fc.has(src)) { if (fc.size > 60) { const k = fc.keys().next().value; fc.delete(k); } const i = new Image(); i.src = src; fc.set(src, i.decode().then(() => i).catch(() => null)); } return fc.get(src); };
export class Phone {
  constructor(p, w = 600) {
    this.w = w; const h = this.h = w * 844 / 390, r = w * 0.115, b = w * 0.026; this.e = el(p, `position:absolute;left:0;top:0;width:${w}px;height:${h}px;margin:${-h / 2}px 0 0 ${-w / 2}px;transform-style:preserve-3d;`);
    this.sh = el(this.e, `position:absolute;inset:${w * 0.05}px;border-radius:${r}px;background:#000;filter:blur(${w * 0.09}px);opacity:.6;transform:translateZ(${-w * 0.16}px) translateY(${w * 0.09}px)`);
    for (let i = 0; i < 9; i++) el(this.e, `position:absolute;inset:${-b}px;border-radius:${r + b}px;background:linear-gradient(100deg,${i === 8 ? '#f5dc9a,#8f6a24 18%,#e8c871 34%,#6d4f18 52%,#f6e2a8 72%,#8f6a24' : '#5a4115,#c39a45 30%,#4a3510 60%,#b08a3a'});transform:translateZ(${(-i * w * 0.0075).toFixed(2)}px)`);
    this.s = el(this.e, `position:absolute;inset:0;border-radius:${r}px;overflow:hidden;background:#050b18;transform:translateZ(.6px);box-shadow:0 0 0 ${w * 0.011}px #05070d`); this.c = cvs(this.s, 780, 1688, 'position:absolute;inset:0;width:100%;height:100%');
    this.gl = el(this.s, 'position:absolute;inset:-20%;background:linear-gradient(115deg,#fff0 38%,#ffffff2e 46%,#ffffff12 52%,#fff0 60%);'); this.key = '';
  }
  /** 名前と経過秒でコマを出す。rate で早送り、loop で繰り返し */
  play(name, sec, { rate = 1, from = 0 } = {}) { const n = GI[name]?.n ?? 0; if (!n) { this.none(name); return this; } const i = Math.round(clamp(from + sec * 60 * rate, 0, n - 1)), src = `/game/${name}/${String(i).padStart(5, '0')}.jpg`; if (src !== this.key) { this.key = src; pend.push(frame(src).then(m => { if (m && this.key === src) this.c.g.drawImage(m, 0, 0, 780, 1688); })); } return this; }
  none(name) { if (this.key === name) return; this.key = name; const g = this.c.g; g.fillStyle = '#0a1428'; g.fillRect(0, 0, 780, 1688); g.fillStyle = '#d9b45b'; g.font = "80px 'Zen Kaku Gothic New'"; g.textAlign = 'center'; g.fillText(name, 390, 844); }
  /** 指で押した光。座標は 390x844 */
  tap(t, t0, x, y) { const q = t - t0; if (!this.tp) { this.tp = cvs(this.s, 780, 1688, 'position:absolute;inset:0;width:100%;height:100%'); } const g = this.tp.g; g.clearRect(0, 0, 780, 1688); if (q < -0.35 || q > 0.7) return this; g.save(); g.translate(x * 2, y * 2); if (q < 0.12) { const k = E.out3(inv(-0.35, 0, q)); g.globalAlpha = k * 0.95; g.fillStyle = '#fff3cc'; g.save(); g.translate(0, lerp(300, 74, k)); /* 指はボタンの字にかからない所に置く */ g.shadowColor = '#000'; g.shadowBlur = 30; g.scale(q > 0 ? 0.88 : 1, q > 0 ? 0.88 : 1); paw(g, 74); g.restore(); } if (q >= 0) for (const d of [0, 0.09]) { const k = inv(d, d + 0.5, q); if (k <= 0 || k >= 1) continue; g.globalAlpha = 1 - k; g.strokeStyle = '#ffe9a8'; g.lineWidth = lerp(26, 3, k); g.beginPath(); g.arc(0, 0, lerp(30, 290, E.out3(k)), 0, 7); g.stroke(); } g.restore(); return this; }
  pose(o, glare = 0) { T(this.e, o); this.gl.style.transform = `translateX(${glare}%)`; return this; }
}
/** 吹き出し風の札（ゲームの会話の見た目に合わせた紙） */
export const balloon = (p, text, { x, y, size = 58, c = '#1d2a4a', bg = '#f7efdc', r = -3 } = {}) => { const e = el(p, `position:absolute;left:${x}px;top:${y}px;`); el(e, `position:absolute;transform:translate(-50%,-50%) rotate(${r}deg);white-space:nowrap;background:${bg};color:${c};font:900 ${size}px/1.3 'Zen Kaku Gothic New';padding:${size * 0.42}px ${size * 0.72}px;border-radius:${size * 0.5}px;box-shadow:0 14px 34px #0009,inset 0 0 0 5px #fff,inset 0 0 0 9px #d9b45b`, text); return e; };
