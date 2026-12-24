// アイテム SVG を組み立てる小さな道具箱。座標はリグと同じ 800x1000。
export const OL = '#24130b';
export const r1 = v => Math.round(v * 10) / 10;

export class Item {
  constructor(id, opt = {}) { this.id = id; this.opt = opt; this.n = 0; this.L = {}; this.on('main'); }
  on(layer) { this.cur = this.L[layer] ??= { defs: [], out: [] }; return this; }
  uid() { return `${this.id}-${(this.n++).toString(36)}`; }
  // 線形グラデーション（userSpaceOnUse）。stops: [位置,色,(不透明度)]
  lin(x1, y1, x2, y2, ...stops) {
    const id = this.uid();
    this.cur.defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(st).join('')}</linearGradient>`);
    return `url(#${id})`;
  }
  rad(cx, cy, r, ...stops) {
    const id = this.uid();
    this.cur.defs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">${stops.map(st).join('')}</radialGradient>`);
    return `url(#${id})`;
  }
  gold(x1, y1, x2, y2) {
    return this.lin(x1, y1, x2, y2, [0, '#9a6216'], [.1, '#c98a28'], [.24, '#ffdf82'], [.33, '#fff4c6'], [.42, '#f3bd49'], [.62, '#c98724'], [.78, '#9c6114'], [.9, '#e9b44a'], [1, '#b87a20']);
  }
  clipDef(d) { const id = this.uid(); this.cur.defs.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`); return id; }
  // 塗り + 主線
  p(d, fill = 'none', stroke, w, extra = '') {
    this.cur.out.push(`<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${w}"` : ''}${extra ? ' ' + extra : ''}/>`); return this;
  }
  ink(d, fill, w = 3) { return this.p(d, fill, OL, w); }           // 主線つきの面
  line(d, col = OL, w = 1.8, extra = '') { return this.p(d, 'none', col, w, extra); }
  shade(d, col = '#1b0d2a', o = .22) { return this.p(d, col, 0, 0, `opacity="${o}"`); }
  c(cx, cy, r, fill, stroke, w, extra = '') { this.cur.out.push(`<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${w}"` : ''}${extra ? ' ' + extra : ''}/>`); return this; }
  e(cx, cy, rx, ry, fill, stroke, w, extra = '') { this.cur.out.push(`<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${rx}" ry="${ry}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${w}"` : ''}${extra ? ' ' + extra : ''}/>`); return this; }
  g(attr) { this.cur.out.push(`<g ${attr}>`); return this; }
  clip(d) { return this.g(`clip-path="url(#${this.clipDef(d)})"`); }
  end() { this.cur.out.push('</g>'); return this; }
  svg(layer) {
    const l = this.L[layer]; if (!l || !l.out.length) return null;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" stroke-linejoin="round" stroke-linecap="round">${l.defs.length ? `<defs>${l.defs.join('')}</defs>` : ''}${l.out.join('')}</svg>\n`;
  }
}
const st = ([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a !== undefined ? ` stop-opacity="${a}"` : ''}/>`;

// ---- 形の部品 ----
export const pol = (pts, close = true) => 'M' + pts.map(p => `${r1(p[0])},${r1(p[1])}`).join('L') + (close ? 'Z' : '');
export const bez = (a, b, c, d, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map(k => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k]); });
export const quad = (a, b, c, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map(k => u * u * a[k] + 2 * u * t * b[k] + t * t * c[k]); });
export const join = (...ps) => ps.flat();
let seed = 1; export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; export const reseed = s => { seed = s; };

/** 折れ線に沿って等間隔に取り直す */
export function resample(pts, step, closed = false) {
  const P = closed ? [...pts, pts[0]] : pts; let L = 0; const acc = [0];
  for (let i = 1; i < P.length; i++) acc.push(L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const n = Math.max(2, Math.round(L / step)), out = [];
  for (let i = 0; i < n + (closed ? 0 : 1); i++) {
    const s = L * i / n; let j = 1; while (j < acc.length - 1 && acc[j] < s) j++;
    const t = (s - acc[j - 1]) / (acc[j] - acc[j - 1] || 1);
    out.push([P[j - 1][0] + (P[j][0] - P[j - 1][0]) * t, P[j - 1][1] + (P[j][1] - P[j - 1][1]) * t]);
  }
  return out;
}
/** もこもこの縁（ファー）。outline は時計回り */
export function fluff(outline, step = 15, amp = 6, closed = true, jit = .35) {
  const P = resample(outline, step, closed); let d = `M${r1(P[0][0])},${r1(P[0][1])}`; const n = P.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, k = amp * 1.7 * (1 + (rnd() - .5) * jit * 2);
    const nx = dy / l, ny = -dx / l;
    d += `Q${r1(a[0] + dx * .5 + nx * k)},${r1(a[1] + dy * .5 + ny * k)} ${r1(b[0])},${r1(b[1])}`;
  }
  return d + (closed ? 'Z' : '');
}
/** とがった毛束の縁 */
export function tufty(pts, step = 14, amp = 9, lean = .35) {
  const P = resample(pts, step); let d = `M${r1(P[0][0])},${r1(P[0][1])}`;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, k = amp * (1 + (rnd() - .5) * .7);
    const t = .5 + lean, tx = a[0] + dx * t + nx * k, ty = a[1] + dy * t + ny * k;
    d += `Q${r1(a[0] + dx * .15 + nx * k * .75)},${r1(a[1] + dy * .15 + ny * k * .75)} ${r1(tx)},${r1(ty)}L${r1(b[0])},${r1(b[1])}`;
  }
  return d;
}
export function star(cx, cy, r, k = .45, n = 5, rot = -90) {
  return pol(Array.from({ length: n * 2 }, (_, i) => { const a = (rot + i * 180 / n) * Math.PI / 180, q = i % 2 ? r * k : r; return [cx + Math.cos(a) * q, cy + Math.sin(a) * q]; }));
}
export function spiral(cx, cy, r, turns = 1.6, start = 0, dir = 1) {
  const n = Math.round(turns * 9), pts = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = start + dir * t * turns * 2 * Math.PI, q = r * (1 - t * .88); return [cx + Math.cos(a) * q, cy + Math.sin(a) * q]; });
  let d = `M${r1(pts[0][0])},${r1(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) d += `Q${r1(pts[i][0])},${r1(pts[i][1])} ${r1((pts[i][0] + pts[i + 1][0]) / 2)},${r1((pts[i][1] + pts[i + 1][1]) / 2)}`;
  return d;
}
/** 骨の形（中心・長さ・太さ・頭の半径・角度） */
export function bone(cx, cy, len, th, r, rot = 0) {
  const h = len / 2, q = th / 2, a = rot * Math.PI / 180, T = (x, y) => `${r1(cx + x * Math.cos(a) - y * Math.sin(a))},${r1(cy + x * Math.sin(a) + y * Math.cos(a))}`;
  return `M${T(-h + r * .55, -q)}Q${T(0, -q * .7)} ${T(h - r * .55, -q)}A${r},${r} 0 1 1 ${T(h + r * .35, 0)}A${r},${r} 0 1 1 ${T(h - r * .55, q)}Q${T(0, q * .7)} ${T(-h + r * .55, q)}A${r},${r} 0 1 1 ${T(-h - r * .35, 0)}A${r},${r} 0 1 1 ${T(-h + r * .55, -q)}Z`;
}
