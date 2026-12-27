// 目・眉・口を描く共通の道具（ダニエレと「鬼」のフランク先生が使う）。face_lib.py の erase() で目と口を消した頭の上に重ねる。
// 顔の座標: 両目のまんなかが原点、x は顔の右（鼻の側から見て画面右）、y はあごの方向。頭の傾き -12° に合わせてある
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require(path.join(process.env.NODE_PATH?.split(':')[0] ?? '/usr/lib/node_modules', 'playwright')); }

export const FACE = 'translate(418,294) rotate(-12)', EL = [-55, 1.5, 1.18], ER = [54, 1.5, -1.17], BL = [-55, 1.5, 1.12], BR = [54, 1.5, -1.08];  // 目と眉の [x, y, 大きさ（負は左右反転）]
const n = v => +v.toFixed(2), P = (...a) => a.map(v => (typeof v === 'number' ? n(v) : v)).join(' ');

export const defs = c => `<filter id="b05"><feGaussianBlur stdDeviation=".5"/></filter><filter id="b1" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1"/></filter><filter id="b2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter><filter id="b5" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5"/></filter><filter id="b12" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="12"/></filter>
  <radialGradient id="iris" cx=".5" cy=".62" r=".62"><stop offset="0" stop-color="${c.iris[0]}"/><stop offset=".42" stop-color="${c.iris[1]}"/><stop offset=".8" stop-color="${c.iris[2]}"/><stop offset="1" stop-color="${c.iris[3]}"/></radialGradient>
  <linearGradient id="white2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.white2?.[0] ?? c.white[0]}"/><stop offset="1" stop-color="${c.white2?.[1] ?? c.white[1]}"/></linearGradient>
  <linearGradient id="white" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.white[0]}"/><stop offset="1" stop-color="${c.white[1]}"/></linearGradient>
  <linearGradient id="brow" gradientUnits="userSpaceOnUse" x1="0" y1="-34" x2="-9" y2="-12"><stop offset="0" stop-color="${c.brow[0]}"/><stop offset=".5" stop-color="${c.brow[1]}"/><stop offset="1" stop-color="${c.brow[2]}"/></linearGradient>`;

/** 片目。外の角 → 鼻側の角は右。o: { up 上まぶたの高さ(負で開く), lo 下まぶた, ir/ix 瞳の位置, k 瞳の大きさ, pw/ph 瞳孔, glow 光る, rot 目じりの傾き, c/th/fl 目の形, shut 閉じる } */
export function eye([x, y, sx], id, o, c) {
  const g = b => `<g transform="translate(${x},${y}) scale(${sx},${Math.abs(sx)}) rotate(${o.rot ?? 0})">${b}</g>`;
  if (o.shut) return g(`<path d="M-26,-4 Q-6,6 20,7" fill="none" stroke="${c.socket}" stroke-width="24" stroke-linecap="round" opacity=".55" filter="url(#b2)"/><path d="M-33,-6 C-20,-14 10,-10 27,8 C10,17 -18,15 -33,-6Z" fill="${c.lid}" filter="url(#b1)"/><path d="M-31,-2 C-22,8 -4,14.5 24,13" fill="none" stroke="${c.lidHi}" stroke-width="1.6" stroke-linecap="round" opacity=".8"/><path d="M-31,-5 C-22,5 -4,11 24,9.5 C4,16.5 -20,13 -31,-5Z" fill="${c.line}" stroke="${c.line}" stroke-width="1.6" stroke-linejoin="round"/><path d="M-22,14 Q-6,21 14,18" fill="none" stroke="${c.crease}" stroke-width="1.8" stroke-linecap="round" opacity=".7"/><path d="M-25,-9 Q-6,2 22,2" fill="none" stroke="${c.crease}" stroke-width="1.7" stroke-linecap="round" opacity=".7"/>`);
  const u = o.up, l = o.lo, [ox, oy, nx, ny] = o.c ?? [-28, -7, 25, 10], th = o.th ?? 6.5, fl = o.fl ?? 6;  // 外と内の角、まぶたの線の太さ、目じりのはね
  const low = `C${P(ox + 15, ',', l + 2.5, nx - 10, ',', l + 2, nx, ',', ny)}`, sh = `M${P(ox, ',', oy)} C${P(ox + 9, ',', u - 3, nx - 23, ',', u - 1.5, nx, ',', ny)} C${P(nx - 10, ',', l + 2, ox + 15, ',', l + 2.5, ox, ',', oy)}Z`;
  return g(`<path d="M-37,-12 C-20,${u - 16} 14,${u - 12} 33,10 C20,${l + 13} -20,${l + 13} -37,-12Z" fill="${c.socket}" opacity="${c.socketA}" filter="url(#b2)"/>
  <clipPath id="${id}"><path d="${sh}"/></clipPath><path d="${sh}" fill="url(#white${o.glow ? 2 : ''})"/>
  <g clip-path="url(#${id})"><circle cx="${o.ix ?? 0}" cy="${o.ir}" r="${13.4 * (o.k ?? 1)}" fill="url(#iris)"/><circle cx="${o.ix ?? 0}" cy="${o.ir}" r="${13.2 * (o.k ?? 1)}" fill="none" stroke="${c.ring}" stroke-width="2.2"/>
    ${[...Array(18)].map((_, i) => `<path d="M0,-5.5V-10.5" stroke="${c.ray}" stroke-width=".8" opacity=".55" transform="translate(${o.ix ?? 0},${o.ir}) rotate(${i * 20 + 7}) scale(${o.k ?? 1})"/>`).join('')}
    <ellipse cx="${o.ix ?? 0}" cy="${o.ir}" rx="${o.pw}" ry="${o.ph}" fill="${c.pupil}"/>
    <path d="M-34,-30H34V12 C2,${u + 5} -19,${u + 4} -30,-2Z" fill="${c.lidShade}" opacity=".5"/>
    <circle cx="${(o.ix ?? 0) - 6 * Math.sign(sx)}" cy="${n(Math.max(o.ir - 5, u + 4))}" r="2.3" fill="#fff"/><path d="M${P((o.ix ?? 0) - 8, ',', o.ir + 7.5)} Q${P(o.ix ?? 0, ',', o.ir + 12, (o.ix ?? 0) + 8, ',', o.ir + 7.5)}" fill="none" stroke="${c.glint}" stroke-width="1.6" stroke-linecap="round" opacity=".85"/></g>
  <path d="M${P(ox, ',', oy)} ${low}" fill="none" stroke="${c.line}" stroke-width="2" stroke-linecap="round"/>
  <path d="M${P(ox - fl, ',', oy - fl)} C${P(ox + 6, ',', u - 1 - th, nx - 21, ',', u - .5 - th, nx + 4, ',', ny + 3)} C${P(nx - 21, ',', u - .5, ox + 10, ',', u - .5, ox, ',', oy + 1)}Z" fill="${c.line}" stroke="${c.line}" stroke-width="1.2" stroke-linejoin="round"/>
  <path d="M-20,${l + 8} Q-2,${l + 13} 19,${l + 6}" fill="none" stroke="${c.crease}" stroke-width="1.8" stroke-linecap="round" opacity=".75"/>${c.halo ? `<circle cx="${o.ix ?? 0}" cy="${o.ir}" r="17" fill="${c.iris[1]}" opacity="${o.glow ? .3 : c.halo}" filter="url(#b5)" style="mix-blend-mode:screen"/>` : ''}`);
}

/** 太い眉（目の上の濃い毛）。鼻側が低く、外へつり上がる。d 下げる量、r 傾き、t 太さ */
export function brow([x, y, sx], o, c) {
  const { d = 0, r = 0, t = 1 } = o, h = 1 + (t - 1) * .5;
  // 毛の束: 鼻側から外へ、毛先は上うしろへ流れる
  const all = 'M36,4 C36,-4 34,-9 30,-14 C29,-17 27,-19 23,-22 C23,-20 22,-18 21,-18 C17,-23 11,-28 3,-31 C5,-28 5,-26 4,-25 C-3,-30 -12,-34 -22,-36 C-20,-33 -19,-31 -20,-30 C-28,-35 -38,-39 -50,-40 C-45,-37 -42,-34 -39,-30 C-24,-22 6,-14 36,4Z';
  return `<g transform="translate(${x},${y + d}) scale(${sx},${Math.abs(sx)}) rotate(${r}) translate(0,-2) scale(1,${n(h)}) translate(0,2)"><path d="M37,6 C20,-7 -6,-18 -40,-31 C-24,-14 6,-4 34,13Z" fill="${c.socket}" opacity=".75" filter="url(#b1)"/>
  <path d="${all}" fill="url(#brow)" stroke="${c.browLine}" stroke-width="1.8" stroke-linejoin="round" paint-order="stroke"/>
  ${[[31, -4, 24, -16], [24, -8, 13, -21], [14, -13, 0, -26], [3, -18, -12, -30], [-8, -23, -25, -33], [-20, -27, -38, -36]].map(([a, b, e, f], i) => taper([[a, b], [a - 3, b - 5], [(a + e * 2) / 3, (b + f * 2) / 3 - 2], [e, f]], i % 2 ? 1 : 1.5, c.browHi, 'opacity=".55"')).join('')}
  <path d="M36,4 C6,-14 -24,-22 -39,-30 C-26,-21 6,-7 36,4Z" fill="${c.browLo}" stroke="${c.browLo}" stroke-width="1.5" stroke-linejoin="round"/></g>`;
}

/** 先の細い線（主線）。pts は制御点4つの3次曲線 */
export const taper = (p, w, col, extra = '') => { const [a, b, c, d] = p, dx = d[0] - a[0], dy = d[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * w, ny = dx / L * w; return `<path d="M${P(a[0], a[1])}C${P(b[0] + nx, b[1] + ny, c[0] + nx, c[1] + ny, d[0], d[1])}C${P(c[0] - nx, c[1] - ny, b[0] - nx, b[1] - ny, a[0], a[1])}Z" fill="${col}" stroke="${col}" stroke-width=".8" stroke-linejoin="round" ${extra}/>`; };

/** 下から当たる色つきの照り返し（輪郭の下側だけが光る）。頭の画像 href に重ねる */
export const under = (href, col, w = 9, o = .8, id = 'un') => `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feOffset in="SourceAlpha" dx="0" dy="${-w}" result="u"/><feGaussianBlur in="u" stdDeviation="${w * .45}" result="v"/><feComposite in="SourceAlpha" in2="v" operator="out" result="e"/><feFlood flood-color="${col}"/><feComposite in2="e" operator="in"/><feComposite in2="SourceAlpha" operator="in"/></filter><image href="${href}" width="800" height="1000" filter="url(#${id})" opacity="${o}" style="mix-blend-mode:screen"/>`;

export async function shots(T, jobs, html) {
  const b = await pw.chromium.launch(), p = await b.newPage({ viewport: { width: 1000, height: 1200 }, deviceScaleFactor: 2 });
  for (const j of jobs) { const f = path.join(T, `_${j.name}.html`); fs.writeFileSync(f, html(j)); await p.goto('file://' + f); await p.waitForLoadState('networkidle'); await p.screenshot({ path: path.join(T, j.name + '.png'), omitBackground: true, clip: { x: 0, y: 0, width: j.w, height: j.h } }); }
  await b.close();
}
