// 部屋「鬼の間」を描く:  node tools/art/build_room_oni.mjs [出力先.webp]
// 1600×1200、一点透視。奥の壁が s=1、手前ほど s が大きい。まんなかの下は先生が立つので空けておく
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { createRequire } from 'node:module';
import { Item, OL, pol, bez, resample, r1, rnd, reseed, bone } from './svgkit.mjs';
import { hats, oniMask } from './items_hats.mjs'; import { flame, oniMon } from './items_body.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), out = process.argv[2] ?? path.join(here, '../../public/art/rooms/room_oni.webp');
const g = new Item('room'); reseed(11);
const VX = 800, VY = 520, HW = 470, TOP = -370, FL = 325, S = z => 1 / z;
const F = (x, z) => [VX + x * S(z), VY + FL * S(z)], C = (x, z) => [VX + x * S(z), VY + TOP * S(z)], W = (side, y, z) => [VX + side * HW * S(z), VY + y * S(z)];
const quadp = (...p) => pol(p), glow = (x, y, r, c, a) => g.c(x, y, r, g.rad(x, y, r, [0, c, a], [.35, c, a * .45], [1, c, 0]), 0, 0, 'style="mix-blend-mode:screen"');
const gold = (x1, y1, x2, y2) => g.lin(x1, y1, x2, y2, [0, '#6b420c'], [.25, '#b87a20'], [.5, '#ffdf82'], [.75, '#b87a20'], [1, '#6b420c']);
const N = [1, .9, .8, .7, .6, .5, .42];

// ---- 天井（格天井）
g.p('M0,0H1600V200H0Z', '#120b0c');
g.p(quadp(C(-HW, 1), C(HW, 1), C(HW, .3), C(-HW, .3)), g.lin(800, 0, 800, 150, [0, '#0a0607'], [1, '#2a1a18']));
for (let i = 0; i < 9; i++) for (let k = 0; k < 5; k++) { const x0 = -HW + i * HW * 2 / 9, x1 = x0 + HW * 2 / 9, a = C(x0 + 9, N[k] - .012), b = C(x1 - 9, N[k] - .012), c = C(x1 - 9, N[k + 1] + .012), d = C(x0 + 9, N[k + 1] + .012); g.p(quadp(a, b, c, d), (i + k) % 2 ? '#3a1216' : '#2b0d11', '#8c5a14', 1.4); const m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; if (m[1] > -40) g.e((a[0] + b[0] + c[0] + d[0]) / 4, m[1], 17 * S(N[k]), 8 * S(N[k]), 'none', '#c98724', 1.6, 'opacity=".7"').e((a[0] + b[0] + c[0] + d[0]) / 4, m[1], 7 * S(N[k]), 3.4 * S(N[k]), '#c98724', 0, 0, 'opacity=".7"'); }

// ---- 左右の壁：黒漆のふすまに金の雲と炎
const zs = [1, .885, .77, .655, .54, .42];
for (const s of [-1, 1]) {
  g.p(quadp(W(s, TOP, 1), W(s, FL, 1), W(s, FL, .35), W(s, TOP, .35)), '#140c0d');
  for (let k = 0; k < 5; k++) {
    const a = zs[k] - .006, b = zs[k + 1] + .006, y0 = -238, y1 = FL - 8, P = (t, y) => W(s, y, 1 / (S(a) + (S(b) - S(a)) * t)), box = quadp(P(0, y0), P(1, y0), P(1, y1), P(0, y1));
    g.p(box, g.lin(P(0, 0)[0], 0, P(1, 0)[0], 0, ...(k % 2 ? [[0, '#241516'], [.5, '#38211f'], [1, '#1c1011']] : [[0, '#1c1011'], [.5, '#301c1b'], [1, '#160c0d']]))).clip(box);
    // 金の雲（すやり霞）
    const band = (t0, t1, y, h) => { const T = [], e = .16, n = 9; for (const d of [-1, 1]) for (let i = 0; i <= n * 2 + 1; i++) { const j = d < 0 ? i : n * 2 + 1 - i, a = j <= n ? Math.PI * (1 - j / n / 2) : Math.PI * (1 - (j - 1) / n / 2), t = (j <= n ? t0 + e : t1 - e) + Math.cos(a) * e; T.push(P(t, y + d * Math.sin(a) * h)); } return pol(T); };
    const kin = gold(P(-.3, 0)[0], 0, P(1.3, 0)[0], 0);
    for (const [y, t0] of [[-176 + (k % 3) * 30, -.5], [-40 + (k % 2) * 40, .35], [70 + (k % 3) * 18, -.3]]) for (const [dt, dy, w] of [[0, 0, 1], [.26, 17, .8], [-.14, 34, .74]]) g.p(band(t0 + dt, t0 + dt + w, y + dy, 9), kin, '#4a2c0a', 1.2, 'opacity=".78"');
    // 腰の炎
    const F2 = (t, w, h, d) => { const Q = (u, v) => [d > 0 ? t + u * w : t + w - u * w, y1 + 14 - v * h], c = [[[0, -.2], [-.2, .2], [.1, .44], [.3, .6]], [[.3, .6], [.46, .74], [.5, .86], [.76, 1]], [[.76, 1], [.64, .82], [.74, .7], [.88, .52]], [[.88, .52], [1.06, .3], [1.12, .06], [1, -.2]]]; return pol(c.flatMap(q => bez(...q, 7)).map(([u, v]) => P(...Q(u, v)))); };
    const yb = P(.5, y1)[1], yt = P(.5, y1 - 150)[1], red = g.lin(0, yt, 0, yb, [0, '#d5402c'], [1, '#5e0817']), au = g.lin(0, yt, 0, yb, [0, '#ffdf82'], [.5, '#d2902f'], [1, '#7d4d0e']);
    for (let i = 0; i < 4; i++) g.p(F2(-.06 + i * .26, .34, 104 + [46, 0, 66, 20][(i + k) % 4], -s), red, '#2a0508', 1.2, 'opacity=".9"');
    for (let i = 0; i < 4; i++) g.p(F2(-.02 + i * .26, .27, 70 + [34, 0, 46, 14][(i + k) % 4], -s), au, '#3a1a08', 1.2, 'opacity=".9"');
    g.end().p(box, 'none', '#0a0606', 7).p(box, 'none', '#b87a20', 2);
    const q = P(k % 2 ? .12 : .88, 90); g.e(q[0], q[1], 6 * S(b) * .7, 10 * S(b) * .8, gold(q[0] - 7, q[1], q[0] + 7, q[1]), '#1a0c08', 1.6);
  }
  // 小壁と長押
  g.p(quadp(W(s, TOP, 1), W(s, -262, 1), W(s, -262, .35), W(s, TOP, .35)), g.lin(s < 0 ? 0 : 1600, 0, s < 0 ? 330 : 1270, 0, [0, '#1a0f10'], [1, '#3a2220']));
  g.p(quadp(W(s, -262, 1), W(s, -240, 1), W(s, -240, .35), W(s, -262, .35)), '#0d0708', '#8c5a14', 1.6);
  for (const z of zs) { const p = W(s, -251, z); g.c(p[0], p[1], 6.5 * S(z), gold(p[0] - 8, p[1] - 8, p[0] + 8, p[1] + 8), '#1a0c08', 1.6); }
  g.p(quadp(W(s, FL - 8, 1), W(s, FL, 1), W(s, FL, .35), W(s, FL - 8, .35)), '#0a0606', '#8c5a14', 1.2);
}

// ---- 奥の壁
g.p('M330,150H1270V845H330Z', g.lin(800, 150, 800, 845, [0, '#2a1012'], [.4, '#3d1518'], [1, '#1c0a0c']));
for (let i = 0; i < 24; i++) g.line(`M${338 + i * 40},262V845`, '#5e1c20', 1.4, 'opacity=".45"');
// 欄間：金の波と炎の透かし彫り
g.p('M330,150H1270V240H330Z', '#0c0607').clip('M344,160H1256V232H344Z').p('M344,160H1256V232H344Z', g.lin(800, 160, 800, 232, [0, '#5e0f14'], [1, '#c23a1c']));
for (let i = 0; i < 19; i++) g.p(flame(330 + i * 50, 238, 62, 50 + [22, 6, 28, 12][i % 4], i < 9 ? 1 : -1), g.lin(0, 165, 0, 236, [0, '#ffdf82'], [.6, '#c98724'], [1, '#6b420c']), '#2a0d08', 1.8);
g.end().p('M344,160H1256V232H344Z', 'none', '#c98724', 2.4);
for (const x of [648, 952]) g.p(`M${x - 7},156H${x + 7}V236H${x - 7}Z`, '#0c0607', '#8c5a14', 1.4);
g.p('M322,238H1278V264H322Z', g.lin(0, 238, 0, 264, [0, '#3a2320'], [.3, '#1c1011'], [1, '#080405']), '#8c5a14', 1.6);
for (const x of [392, 560, 1040, 1208]) g.p(`M${x - 11},251L${x},240L${x + 11},251L${x},262Z`, gold(x - 10, 242, x + 10, 260), '#1a0c08', 1.6);
// 隅の柱
for (const x of [318, 1254]) { g.p(`M${x},146H${x + 28}V850H${x}Z`, g.lin(x, 0, x + 28, 0, [0, '#0a0506'], [.35, '#4a2c28'], [.6, '#241415'], [1, '#080405'])); for (const y of [264, 824]) g.p(`M${x - 2},${y}h32v22h-32Z`, gold(x, y, x + 30, y + 20), '#1a0c08', 1.6); }

// ---- 床：畳と、緋の敷物
g.p(quadp(F(-HW, 1), F(HW, 1), F(HW, .3), F(-HW, .3)), g.lin(0, 845, 0, 1200, [0, '#3f3a22'], [1, '#6b6236']));
const fz = [1, .84, .68, .55, .42];
for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) {
  const x0 = -HW + i * HW / 2, q = quadp(F(x0, fz[k]), F(x0 + HW / 2, fz[k]), F(x0 + HW / 2, fz[k + 1]), F(x0, fz[k + 1])); g.p(q, (i + k) % 2 ? '#1c1a0c' : '#000', 0, 0, `opacity="${(i + k) % 2 ? .3 : .06}"`).clip(q);
  for (let j = 0; j < 22; j++) { const t = j / 22, z = 1 / (S(fz[k]) + (S(fz[k + 1]) - S(fz[k])) * t), a = F(x0, z), b = F(x0 + HW / 2, z); g.line(pol([a, b], false), '#1c1a0c', 1, 'opacity=".28"'); } g.end();
}
for (let i = 0; i < 5; i++) { const x = -HW + i * HW / 2; g.p(quadp(F(x - 9, 1), F(x + 9, 1), F(x + 9, .42), F(x - 9, .42)), '#0d0708').line(pol([F(x - 6, 1), F(x - 6, .42)], false), '#b87a20', 1.4, 'opacity=".8"').line(pol([F(x + 6, 1), F(x + 6, .42)], false), '#b87a20', 1.4, 'opacity=".8"'); }
for (const z of fz.slice(1, 4)) g.p(quadp(F(-HW, z + .008), F(HW, z + .008), F(HW, z - .008), F(-HW, z - .008)), '#0d0708', '#8c5a14', .8);
// 敷物
const CW = 196, rug = quadp(F(-CW, .985), F(CW, .985), F(CW, .42), F(-CW, .42));
g.g('transform="translate(0 6)"').p(quadp(F(-CW - 8, .985), F(CW + 8, .985), F(CW + 8, .42), F(-CW - 8, .42)), '#050203', 0, 0, 'opacity=".5"').end();
g.p(rug, g.lin(0, 850, 0, 1200, [0, '#6d1016'], [.4, '#a51f24'], [1, '#c02c2a']), '#2a0508', 2).clip(rug);
for (const s of [-1, 1]) {
  g.p(quadp(F(s * CW, 1), F(s * (CW - 34), 1), F(s * (CW - 34), .42), F(s * CW, .42)), '#1a0c0c').line(pol([F(s * (CW - 34), 1), F(s * (CW - 34), .42)], false), '#e2a53a', 3).line(pol([F(s * (CW - 3), 1), F(s * (CW - 3), .42)], false), '#e2a53a', 3);
  if (s < 0) { let u = ''; for (let k = 0; k < 15; k++) for (let i = -4; i < 5; i++) { const q = t => 1 / (1.02 + t * .092), x = i * 36 + (k % 2) * 18 - 9; u += quadp(F(x, q(k)), F(x + 18, q(k + .95)), F(x - 18, q(k + .95))); } g.p(u, '#3a0508', 0, 0, 'opacity=".2"'); }
  let tri = ''; for (let k = 0; k < 26; k++) { const q = t => 1 / (1.02 + t * .052), a = F(s * (CW - 30), q(k)), b = F(s * (CW - 30), q(k + .9)), c = F(s * (CW - 7), q(k + .45)); tri += quadp(a, b, c); } g.p(tri, '#e2a53a', 0, 0, 'opacity=".9"');
}
g.end();

// ---- 金屏風：古い相場の足
const PX = [398, 532, 666, 800, 934, 1068, 1202], pt = i => (i % 2 ? 398 : 384), pb = i => (i % 2 ? 826 : 842);
g.p('M380,836L1220,836L1240,862L360,862Z', '#050203', 0, 0, 'opacity=".55"');
const lerp = (a, b, t) => a + (b - a) * t, B = (x, v) => { const i = Math.min(5, Math.max(0, PX.findIndex((p, k) => k < 6 && x >= p && x <= PX[k + 1]))), t = (x - PX[i]) / (PX[i + 1] - PX[i]); return [x, lerp(lerp(pt(i), pt(i + 1), t), lerp(pb(i), pb(i + 1), t), v)]; };
for (let i = 0; i < 6; i++) {
  const q = quadp([PX[i], pt(i)], [PX[i + 1], pt(i + 1)], [PX[i + 1], pb(i + 1)], [PX[i], pb(i)]);
  g.p(q, g.lin(PX[i], 0, PX[i + 1], 0, ...(i % 2 ? [[0, '#e0ab4a'], [.6, '#c58a2e'], [1, '#9a6419']] : [[0, '#9a6419'], [.4, '#cf9636'], [1, '#e8b857']]))).clip(q);
  for (let y = 380; y < 850; y += 44) for (let k = 0; k < 3; k++) if (rnd() < .55) g.p(`M${r1(PX[i] + k * 45)},${y}h44v43h-44Z`, rnd() < .5 ? '#fff1bd' : '#7d4d0e', 0, 0, `opacity="${r1(.06 + rnd() * .1)}"`);
  g.end();
}
const scr = quadp(...PX.map((x, i) => [x, pt(i)]), ...PX.map((x, i) => [x, pb(i)]).reverse()); g.clip(scr);
// 墨の山と、紅の雲
const hill = (y0, a, f, o, col, op) => { const P = []; for (let x = 396; x <= 1204; x += 8) P.push(B(x, y0 - a * Math.abs(Math.sin(x / f + o)) ** 1.5 - a * .3 * Math.sin(x / (f * .37) + o * 2))); g.p(pol([...P, [1204, 860], [396, 860]]), col, 0, 0, `opacity="${op}"`); };
hill(.9, .2, 118, .4, '#7a3f12', .35); hill(.98, .16, 84, 1.7, '#2a1410', .6);
for (const [x, v, w] of [[430, .13, 150], [980, .74, 170], [560, .8, 130]]) for (const [dx, dv, k] of [[0, 0, 1], [w * .3, .045, .8], [-w * .1, .085, .6]]) { const a = B(Math.min(1190, x + dx), v + dv); g.p(`M${a[0]},${a[1] - 9}h${w * k}a9,9 0 0 1 0,18h${-w * k}a9,9 0 0 1 0,-18Z`, '#fff0c4', '#a8661a', 1, 'opacity=".5"'); }
// 足：下げて、もみ合い、そこから一気に上げる
const way = [.42, .37, .44, .5, .47, .56, .63, .6, .69, .74, .71, .77, .73, .78, .72, .75, .69, .72, .64, .67, .58, .5, .54, .45, .38, .43, .34, .27, .31, .22, .17, .21, .14], step = (1174 - 424) / (way.length - 1), ma = [];
way.slice(1).forEach((v, i) => {
  const o = way[i], x = 424 + (i + .5) * step, up = v < o, hi = Math.min(o, v) - .018 - rnd() * .04, lo = Math.max(o, v) + .018 + rnd() * .04, w = step * .36, a = B(x, Math.min(o, v)), b = B(x, Math.max(o, v)), col = up ? '#b81a26' : '#120a0c';
  g.line(pol([B(x, hi), B(x, lo)], false), col, 3).p(`M${r1(x - w)},${r1(a[1])}H${r1(x + w)}V${r1(Math.max(b[1], a[1] + 5))}H${r1(x - w)}Z`, up ? g.lin(x - w, 0, x + w, 0, [0, '#a3141f'], [.4, '#ee4034'], [1, '#a3141f']) : g.lin(x - w, 0, x + w, 0, [0, '#0d0708'], [.4, '#352629'], [1, '#0d0708']), up ? '#5e0817' : '#0a0506', 1.6);
  const n = way.slice(Math.max(0, i - 4), i + 2); ma.push(B(x, n.reduce((p, q) => p + q) / n.length + .035));
});
g.line('M' + ma.map(p => p.map(r1).join(',')).join('L'), '#5e2a0c', 4.6, 'opacity=".55"').line('M' + ma.map(p => p.map(r1).join(',')).join('L'), '#fff6d2', 1.8, 'opacity=".8"');
for (let i = 0; i < 6; i++) g.p(quadp([PX[i], pt(i)], [PX[i + 1], pt(i + 1)], [PX[i + 1], pb(i + 1)], [PX[i], pb(i)]), g.lin(PX[i], 0, PX[i + 1], 0, ...(i % 2 ? [[0, '#1a0806', 0], [1, '#1a0806', .32]] : [[0, '#1a0806', .28], [1, '#1a0806', 0]])));
g.p('M390,380H1210V860H390Z', g.lin(0, 384, 0, 842, [0, '#1a0806', .12], [.35, '#1a0806', 0], [.7, '#1a0806', .08], [1, '#1a0806', .45])).end();
for (let i = 0; i < 6; i++) { const q = quadp([PX[i], pt(i)], [PX[i + 1], pt(i + 1)], [PX[i + 1], pb(i + 1)], [PX[i], pb(i)]); g.p(q, 'none', '#120a0b', 9).p(q, 'none', '#7d4d0e', 1.4); }
PX.forEach((x, i) => { for (const y of [pt(i), pb(i)]) g.p(`M${x - 9},${y - 7}h18v14h-18Z`, gold(x - 9, y - 7, x + 9, y + 7), '#1a0c08', 1.4); });

// ---- しめ縄と、壁の黒鬼
const sag = t => 262 + 46 * 4 * t * (1 - t), rope = [], rx = t => 346 + 908 * t;
for (let i = 0; i <= 60; i++) rope.push([rx(i / 60), sag(i / 60)]);
g.g('transform="translate(0 12)"').line(pol(rope, false), '#050203', 26, 'opacity=".4"').end();
for (const t of [.1, .235, .765, .9]) { const x = rx(t), y = sag(t) + 12, c = ['#fff6e2', '#e4d3b4']; let px = x - 11, py = y; for (let k = 0; k < 4; k++) { g.p(`M${r1(px)},${r1(py)}l22,3l${k % 2 ? 7 : -7},22l-22,-3Z`, c[k % 2], '#6b4a24', 1.4); px += k % 2 ? 11 : -11; py += 19; } }
g.line(pol(rope, false), '#2a1408', 27).line(pol(rope, false), '#c99a4e', 23);
for (let i = 0; i < 74; i++) { const t = (i + .5) / 74, x = rx(t), y = sag(t); g.line(`M${r1(x - 9)},${r1(y + 11)}C${r1(x - 3)},${r1(y + 5)} ${r1(x + 2)},${r1(y - 5)} ${r1(x + 8)},${r1(y - 11)}`, i % 2 ? '#7a4f1c' : '#f0cd84', i % 2 ? 2.4 : 1.6, 'opacity=".85"'); }
for (const x of [346, 1254]) g.c(x, 262, 20, gold(x - 20, 242, x + 20, 282), OL, 2.4).p(bone(x, 262, 18, 6, 4.6, -30), '#5e0817');
// 紅い日輪
glow(800, 262, 260, '#ff5a24', .5);
g.c(800, 258, 118, g.rad(790, 240, 130, [0, '#e8433a'], [.6, '#a3182a'], [1, '#5e0817']), '#1a0c08', 4).c(800, 258, 118, 'none', '#e2a53a', 3).c(800, 258, 106, 'none', '#ffcf6a', 1.4, 'opacity=".7"');
for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; g.line(`M${r1(800 + Math.cos(a) * 72)},${r1(258 + Math.sin(a) * 72)}L${r1(800 + Math.cos(a) * 104)},${r1(258 + Math.sin(a) * 104)}`, '#ff8a5a', 2.4, 'opacity=".35"'); }
const m = new Item('wmask'); oniMask(m);
const black = { '#ff7d58': '#75605f', '#e63d33': '#40302f', '#b81a26': '#241a1b', '#5e0817': '#0c0809', '#ffc3a0': '#c9b2a8', '#6d0a18': '#0a0607', '#ff8a66': '#6b5654', '#d92e30': '#33272a', '#8d1020': '#140d0f', '#ffd2b8': '#c9b2a8', '#4a3436': '#e8d8b8', '#241619': '#b99c6c', '#0f080a': '#6b4a24', '#8d6a5c': '#fff6e2', '#7a1420': '#7a1420' };
const put = (it, tr, map = {}) => { const L = it.L.main, f = s => s.replace(/#[0-9a-f]{6}/g, c => map[c] ?? c); g.cur.defs.push(...L.defs.map(f)); g.g(`transform="${tr}"`); g.cur.out.push(...L.out.map(f)); g.end(); };
put(m, 'translate(793 282) scale(1.42)', black);

// ---- 赤い提灯
function lantern(x, y, w, h, str) {
  g.line(`M${x},${y - h / 2 - str}V${y - h / 2}`, '#1a0c08', 3); glow(x, y, w * 2.3, '#ff4a1c', .55);
  const b = `M${x - w * .3},${y - h * .42}C${x - w * .62},${y - h * .3} ${x - w * .62},${y + h * .3} ${x - w * .3},${y + h * .42}H${x + w * .3}C${x + w * .62},${y + h * .3} ${x + w * .62},${y - h * .3} ${x + w * .3},${y - h * .42}Z`;
  g.p(b, g.rad(x, y + h * .06, h * .62, [0, '#fff0b0'], [.22, '#ffb04a'], [.55, '#e8412a'], [1, '#8d1020']), '#3a0a08', 2.4).clip(b);
  for (let i = 1; i < 11; i++) { const v = y - h * .42 + h * .84 * i / 11; g.line(`M${x - w * .6},${r1(v)}Q${x},${r1(v + (v - y) * .12 + 2)} ${x + w * .6},${r1(v)}`, '#6d0a10', 1.5, 'opacity=".5"'); } g.end();
  for (const [v, d] of [[y - h * .47, 1], [y + h * .42, -1]]) g.p(`M${x - w * .32},${v}h${w * .64}v${h * .055}h${-w * .64}Z`, '#120a0b', '#c98724', 1.6);
  oniMon(g, x, y + h * .04, w * .2); g.line(`M${x},${y + h * .475}v${h * .1}`, '#c3242c', 3).p(`M${x - 5},${y + h * .57}h10l3,${h * .17}h-16Z`, '#c3242c', '#3a0a08', 1.4);
}
for (const s of [-1, 1]) { lantern(800 + s * 560, 118, 104, 142, 80); lantern(800 + s * 226, 330, 92, 128, 60); }

// ---- 左：鬼の兜と大鎧
{ const x = 208, y = 1004; g.e(x, y, 150, 22, '#050203', 0, 0, 'opacity=".55"');
  g.p(`M${x - 104},${y - 116}h208l8,112h-224Z`, g.lin(x - 110, 0, x + 110, 0, [0, '#0c0708'], [.4, '#3a2624'], [1, '#0c0708']), OL, 3).p(`M${x - 96},${y - 107}h192l6,94h-204Z`, 'none', '#c98724', 2);
  oniMon(g, x, y - 54, 24); for (const q of [-1, 1]) g.p(`M${x + q * 106},${y - 112}l${-q * 30},0l${q * 30},30Z`, gold(x + q * 106, y - 110, x + q * 78, y - 86), OL, 1.6);
  const lace = (P, rows, cols, c1, c2) => { for (let r = 0; r < rows; r++) { const a = r / rows, b = (r + 1) / rows; g.p(quadp(P(0, a), P(1, a), P(1, b + .015), P(0, b + .015)), r % 2 ? c1 : c2, OL, 1.6); let d = ''; for (let c = 0; c < cols; c++) { const u = (c + .5) / cols, p = P(u, a + .18 / rows), q = P(u, b - .1 / rows); d += `M${r1(p[0])},${r1(p[1])}L${r1(q[0])},${r1(q[1])}`; } g.line(d, r % 2 ? '#ff8a5a' : '#ffdf82', 2, 'opacity=".75"').line(pol([P(.01, b - .06 / rows), P(.99, b - .06 / rows)], false), '#c98724', 1.8); } };
  const T = y - 116; g.p(`M${x - 92},${T - 30}h184v40h-184Z`, '#0a0506');
  for (const k of [-1, 0, 1]) lace((u, v) => [x + k * 66 + (u - .5) * (62 + v * 14), T - 92 + v * 84], 4, 6, '#8d1020', '#1c1214');            // 草摺
  g.ink(`M${x - 74},${T - 226}C${x - 92},${T - 180} ${x - 92},${T - 130} ${x - 84},${T - 86}H${x + 84}C${x + 92},${T - 130} ${x + 92},${T - 180} ${x + 74},${T - 226}Z`, g.lin(x - 90, 0, x + 90, 0, [0, '#0c0708'], [.35, '#4a3432'], [.6, '#241617'], [1, '#0a0506']), 3);
  lace((u, v) => [x + (u - .5) * (158 + v * 12), T - 172 + v * 82], 3, 12, '#a3182a', '#7a1420');
  for (const q of [-1, 1]) lace((u, v) => [x + q * (82 + u * 52 + v * 8), T - 236 + v * 112 + u * 10], 5, 5, '#a3182a', '#1c1214');              // 大袖
  g.ink(`M${x - 62},${T - 230}Q${x},${T - 206} ${x + 62},${T - 230}L${x + 50},${T - 200}Q${x},${T - 176} ${x - 50},${T - 200}Z`, g.lin(0, T - 230, 0, T - 180, [0, '#a3182a'], [1, '#5e0817']), 2.4).line(`M${x - 56},${T - 214}Q${x},${T - 190} ${x + 56},${T - 214}`, '#ffdf82', 2, 'stroke-dasharray="3 5"');   // 喉輪
  // 面頬：影の奥に金の目、鉄の面に口ひげ
  g.p(`M${x - 58},${T - 330}H${x + 58}L${x + 44},${T - 250}H${x - 44}Z`, '#080405', OL, 2.4);
  for (const q of [-1, 1]) g.p(`M${x + q * 9},${T - 272}Q${x + q * 20},${T - 282} ${x + q * 34},${T - 281}Q${x + q * 24},${T - 270} ${x + q * 9},${T - 272}Z`, '#ffcf4a', '#5e2a0c', 1.2);
  g.ink(`M${x - 46},${T - 270}C${x - 34},${T - 262} ${x - 14},${T - 260} ${x - 7},${T - 276}H${x + 7}C${x + 14},${T - 260} ${x + 34},${T - 262} ${x + 46},${T - 270}C${x + 48},${T - 236} ${x + 26},${T - 214} ${x},${T - 211}C${x - 26},${T - 214} ${x - 48},${T - 236} ${x - 46},${T - 270}Z`, g.lin(x - 46, 0, x + 46, 0, [0, '#120a0b'], [.35, '#6b4a44'], [.6, '#33201f'], [1, '#0c0708']), 2.6);
  g.line(`M${x - 43},${T - 262}C${x - 32},${T - 255} ${x - 14},${T - 253} ${x - 9},${T - 260}M${x + 43},${T - 262}C${x + 32},${T - 255} ${x + 14},${T - 253} ${x + 9},${T - 260}`, '#c98724', 1.8);
  g.p(`M${x - 24},${T - 236}Q${x},${T - 250} ${x + 24},${T - 236}Q${x + 14},${T - 224} ${x},${T - 224}Q${x - 14},${T - 224} ${x - 24},${T - 236}Z`, '#5e0817', '#e2a53a', 1.8).line(`M${x - 15},${T - 236}H${x + 15}`, '#ffe9b0', 3.4, 'stroke-dasharray="4 2.6" stroke-linecap="butt"');
  for (const q of [-1, 1]) for (const [u, v] of [[36, 234], [30, 226], [38, 243]]) g.line(`M${x + q * 5},${T - 249}Q${x + q * 20},${T - 254} ${x + q * u},${T - v}`, '#e8dcc4', 2, 'opacity=".9"');
  const kb = hats.hat_kabuto.make(); kb.L.main.out.splice(1, 1); put(kb, `translate(${x - 5} ${T - 350}) scale(1.16) rotate(7) translate(-410 -186)`, { '#454d64': '#4a3432', '#232838': '#241617', '#121520': '#0c0708', '#7c86a0': '#8a6a62', '#2f3750': '#33201f', '#566080': '#6b4a44', '#232a3d': '#241617', '#10131e': '#0c0708', '#a9b3cc': '#c99a8a', '#1c2f57': '#7a1420' });
}

// ---- 右：火焔太鼓と金棒
{ const x = 1392, y = 1004, cy = 778, R = 104; g.e(x, y, 156, 22, '#050203', 0, 0, 'opacity=".55"');
  g.g('transform="rotate(-12 1206 860)"').line('M1206,866L1206,560', OL, 27).line('M1206,866L1206,730', '#5e0817', 20).line('M1206,730L1206,560', '#2a1c1c', 21).line('M1201,862L1201,566', '#8d6a5c', 3, 'opacity=".6"');
  for (const [a, b] of [[868, 13], [732, 13]]) g.p(`M${1206 - b},${a - 6}h${b * 2}v12h${-b * 2}Z`, gold(1194, a, 1218, a), OL, 1.6); let sp = ''; for (let k = 0; k < 7; k++) for (const q of k % 2 ? [-6, 6] : [-11, 0, 11]) sp += `M${1206 + q - 4},${712 - k * 22}l4,-6l4,6l-4,6Z`; g.p(sp, '#ffdf82', '#5d3b0a', 1.2).c(1206, 556, 13, gold(1194, 544, 1218, 568), OL, 2).end();
  for (const q of [-1, 1]) g.ink(`M${x + q * 52},${cy + 60}L${x + q * 100},${y - 4}h${q * 26}L${x + q * 84},${cy + 48}Z`, g.lin(x + q * 60, 0, x + q * 120, 0, [0, '#3a2624'], [1, '#0c0708']), 3);
  g.ink(`M${x - 132},${y - 30}h264v24h-264Z`, g.lin(0, y - 30, 0, y - 6, [0, '#4a302c'], [1, '#0c0708']), 3).line(`M${x - 126},${y - 24}h252`, '#c98724', 2);
  glow(x, cy, 220, '#ff5a24', .32);
  for (const [r, hs, w, c1, c2, off] of [[R - 6, [104, 70], 50, '#e8433a', '#7a0c1a', 0], [R - 4, [66, 46], 36, '#ffe28a', '#b8741c', .5]]) for (let i = 0; i < 16; i++) { const a = (i + off) * 22.5, k = Math.cos(a * Math.PI / 180), side = a <= 180 ? 1 : -1, lift = -side * 20 * Math.abs(Math.sin(a * Math.PI / 180)); if (k < -.8) continue; g.g(`transform="translate(${x} ${cy}) rotate(${r1(a)}) translate(0 ${-r}) rotate(${r1(lift)})"`).p(flame(-w / 2, 0, w, hs[i % 2] * (1 + .32 * k), -side), g.lin(0, -hs[i % 2], 0, 0, [0, c1], [1, c2]), OL, 1.8).end(); }
  g.c(x, cy, R, g.rad(x, cy, R, [.8, '#7a0c1a'], [.94, '#c3242c'], [1, '#5e0817']), OL, 3.4); let st = ''; for (let i = 0; i < 28; i++) { const a = i * Math.PI / 14; g.c(x + Math.cos(a) * 94, cy + Math.sin(a) * 94, 4.6, '#ffdf82', '#5d3b0a', 1.3); }
  g.c(x, cy, 85, g.rad(x - 20, cy - 26, 120, [0, '#fff3d6'], [.6, '#ecd3a4'], [1, '#b98f58']), OL, 2.4).c(x, cy, 58, 'none', '#1c1214', 5).c(x, cy, 50, 'none', '#a3182a', 2.4);
  oniMon(g, x, cy + 6, 30);
}

// ---- 手前の燭台
for (const s of [-1, 1]) { const [x, y] = F(s * 262, .86), h = 236, k = y - h; g.e(x, y, 46, 9, '#050203', 0, 0, 'opacity=".55"').e(x, y - 5, 36, 9, gold(x - 36, y, x + 36, y), OL, 2.2).p(`M${x - 5},${y - 8}L${x - 3.4},${k + 10}H${x + 3.4}L${x + 5},${y - 8}Z`, gold(x - 5, 0, x + 5, 0), OL, 1.8);
  for (const v of [.3, .62]) g.e(x, y - h * v, 9, 6, gold(x - 9, 0, x + 9, 0), OL, 1.8);
  g.p(`M${x - 25},${k + 2}Q${x},${k + 20} ${x + 25},${k + 2}Z`, gold(x - 25, 0, x + 25, 0), OL, 2).p(`M${x - 8},${k + 3}L${x - 11},${k - 40}H${x + 11}L${x + 8},${k + 3}Z`, g.lin(x - 11, 0, x + 11, 0, [0, '#8d1020'], [.4, '#ef5540'], [1, '#7a0c1a']), OL, 2);
  glow(x, k - 62, 190, '#ff9a3c', .62); g.p(flame(x - 12, k - 40, 24, 46, s), g.lin(0, k - 88, 0, k - 36, [0, '#ff8a2a'], [.5, '#ffd264'], [1, '#fff6d2']), '#e8571a', 1.2).e(x, k - 48, 5, 10, '#fffbe6'); }

// ---- 光、火の粉、まわりの暗がり
glow(800, 900, 520, '#ff7a34', .2); glow(230, 640, 330, '#ff6a2c', .16); glow(1390, 700, 330, '#ff6a2c', .16);
g.p('M0,0H1600V1200H0Z', g.rad(800, 560, 1040, [0, '#12040a', 0], [.55, '#12040a', .1], [.8, '#0c0306', .5], [1, '#080204', .82]));
g.p('M0,960H1600V1200H0Z', g.lin(0, 960, 0, 1200, [0, '#0a0305', 0], [1, '#0a0305', .5]));
for (let i = 0; i < 74; i++) { const x = rnd() * 1600, y = 120 + rnd() * 1040, r = 1 + rnd() * 2.6; if (i % 7 === 0) glow(x, y, 10 + r * 4, '#ff7a34', .4); g.c(x, y, r1(r), i % 3 ? '#ffb45a' : '#ffe28a', 0, 0, `opacity="${r1(.35 + rnd() * .5)}"`); }

const L = g.L.main, svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200" width="1600" height="1200" stroke-linejoin="round" stroke-linecap="round"><defs>${L.defs.join('')}<filter id="gr"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  .5 .5 0 0 -.1"/></filter></defs>${L.out.join('')}</svg>`;
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'oni-')), page = path.join(T, 'r.html');
fs.writeFileSync(page, `<style>body{margin:0;background:#000}i{position:absolute;inset:0;width:1600px;height:1200px;filter:url(#gr);opacity:.09;mix-blend-mode:overlay}</style>${svg}<i></i>`);
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require(path.join(process.env.NODE_PATH?.split(':')[0] ?? '/usr/lib/node_modules', 'playwright')); }
const b = await pw.chromium.launch(), pg = await b.newPage({ viewport: { width: 1600, height: 1200 } });
await pg.goto(pathToFileURL(page).href); const png = await pg.screenshot({ clip: { x: 0, y: 0, width: 1600, height: 1200 } });
for (let q = .86; ; q -= .03) {
  const u = await pg.evaluate(async ([s, q]) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = Object.assign(document.createElement('canvas'), { width: 1600, height: 1200 }); c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', q); }, [png.toString('base64'), q]);
  const buf = Buffer.from(u.split(',')[1], 'base64'); if (buf.length > 178000 && q > .6) continue; fs.writeFileSync(out, buf); console.log(path.basename(out), buf.length, 'q' + q.toFixed(2)); break;
}
await b.close(); fs.rmSync(T, { recursive: true });
