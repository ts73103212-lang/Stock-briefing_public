// 口座の節目の部屋を描く:  node tools/art/build_rooms_marks.mjs [kin|tenshu] [出力先フォルダ]
//   room_kin.webp    黄金の茶室（金の壁、緋の畳、まるい窓の向こうに竹林）
//   room_tenshu.webp 月夜の天守（回縁から見下ろす城下の灯と、大きな月）
// 1600×1200。縦長の画面では、まんなかの約550pxだけが見える。まんなかの下は先生が立つので空けておく
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { createRequire } from 'node:module';
import { Item, OL, pol, bez, quad, star, r1, rnd, reseed, bone } from './svgkit.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), only = process.argv[2], dir = process.argv[3] ?? path.join(here, '../../public/art/rooms');
let g; const P4 = (...p) => pol(p), glow = (x, y, r, c, a) => g.c(x, y, r, g.rad(x, y, r, [0, c, a], [.35, c, a * .45], [1, c, 0]), 0, 0, 'style="mix-blend-mode:screen"');
const gold = (x1, y1, x2, y2) => g.lin(x1, y1, x2, y2, [0, '#7d4d0e'], [.25, '#c98724'], [.5, '#ffe9a6'], [.75, '#d2902f'], [1, '#7d4d0e']);

function kin() {
  g = new Item('kin'); reseed(17);
  const VX = 800, VY = 500, HW = 480, TOP = -360, FL = 330, S = z => 1 / z, F = (x, z) => [VX + x * S(z), VY + FL * S(z)], C = (x, z) => [VX + x * S(z), VY + TOP * S(z)], W = (s, y, z) => [VX + s * HW * S(z), VY + y * S(z)];
  // 天井：金の棹縁
  g.p('M0,0H1600V200H0Z', '#8c5a14');
  for (let i = 0; i < 12; i++) { const a = -HW + i * HW / 6, b = a + HW / 6; g.p(P4(C(a, 1), C(b, 1), C(b, .3), C(a, .3)), g.lin(0, 0, 0, 140, [0, i % 2 ? '#a86a18' : '#b87a20'], [1, i % 2 ? '#e2a53a' : '#efb950']), '#7a4a0c', 1.2); }
  for (const z of [1, .9, .8, .7, .6, .5]) g.p(P4(C(-HW, z), C(HW, z), C(HW, z - .014), C(-HW, z - .014)), '#6b3a10', '#3a1a08', 1);
  // 左右の壁：金の框に、緋の紗を張った障子
  const zs = [1, .84, .69, .55, .42];
  for (const s of [-1, 1]) {
    g.p(P4(W(s, TOP, 1), W(s, FL, 1), W(s, FL, .3), W(s, TOP, .3)), g.lin(s < 0 ? 0 : 1600, 0, 800 + s * HW, 0, [0, '#a86a18'], [1, '#e9b44a']));
    for (let k = 0; k < 4; k++) {
      const a = zs[k] - .008, b = zs[k + 1] + .008, y0 = -226, y1 = FL - 10, P = (t, y) => W(s, y, 1 / (S(a) + (S(b) - S(a)) * t)), box = P4(P(0, y0), P(1, y0), P(1, y1), P(0, y1));
      g.p(box, gold(P(0, 0)[0], 0, P(1, 0)[0], 0), '#5e2f08', 2.4);
      const q = (t, v) => P(t, y0 + (y1 - y0) * v), sh = P4(q(.08, .03), q(.92, .03), q(.92, .7), q(.08, .7)); g.p(sh, g.lin(0, q(.5, 0)[1], 0, q(.5, .7)[1], [0, '#ff7a5e'], [.5, '#e8433a'], [1, '#b51f2b']), '#5e0817', 1.6).clip(sh);
      const l = []; for (let i = 1; i < 5; i++) l.push(pol([q(.08 + .84 * i / 5, .03), q(.08 + .84 * i / 5, .7)], false)); for (let i = 1; i < 9; i++) l.push(pol([q(.08, .03 + .67 * i / 9), q(.92, .03 + .67 * i / 9)], false)); g.line(l.join(''), '#7a3a08', 5.4 * S(b) * .55).line(l.join(''), '#ffdf82', 2.8 * S(b) * .55).end();
      const lo = P4(q(.08, .74), q(.92, .74), q(.92, .97), q(.08, .97)); g.p(lo, g.lin(P(0, 0)[0], 0, P(1, 0)[0], 0, [0, '#c98724'], [.5, '#ffe28a'], [1, '#c98724']), '#7a4a0c', 1.6); const m = q(.5, .855); g.e(m[0], m[1], 19 * S(b) * .55, 25 * S(b) * .55, 'none', '#a5681a', 2.4).e(m[0], m[1], 8 * S(b) * .55, 11 * S(b) * .55, '#a5681a');
    }
    g.p(P4(W(s, -262, 1), W(s, -232, 1), W(s, -232, .3), W(s, -262, .3)), g.lin(0, 0, 0, 260, [0, '#c98724'], [1, '#8c5a14']), '#5e2f08', 1.8);
  }
  // 奥の壁：金箔を四角く貼る
  g.p('M320,140H1280V830H320Z', g.lin(320, 140, 1280, 830, [0, '#d2902f'], [.35, '#f8d57a'], [.6, '#eeb84a'], [1, '#b87a20'])).clip('M320,140H1280V830H320Z');
  for (let y = 140; y < 830; y += 58) for (let x = 320; x < 1280; x += 60) { g.p(`M${x},${y}h60v58h-60Z`, rnd() < .5 ? '#fff6d2' : '#8c5a14', '#a5681a', .8, `opacity="${r1(.05 + rnd() * .16)}"`); }
  g.end();
  // まる窓と竹林
  const cx = 800, cy = 356, R = 178, ring = `M${cx - R},${cy}A${R},${R} 0 1 0 ${cx + R},${cy}A${R},${R} 0 1 0 ${cx - R},${cy}Z`;
  g.c(cx + 5, cy + 9, R + 27, '#5e2f08', 0, 0, 'opacity=".4"').c(cx, cy, R + 22, gold(cx - R, cy - R, cx + R, cy + R), OL, 3).c(cx, cy, R + 8, '#6b3a10', '#3a1a08', 2);
  g.p(ring, g.rad(cx + 30, cy - 40, 300, [0, '#fffde0'], [.35, '#d9f2a6'], [.7, '#79b85c'], [1, '#2c6b45'])).clip(ring);
  for (let i = 0; i < 15; i++) { const d = i < 7, x = cx - 172 + (d ? i * 54 + 20 : (i - 7) * 48 + rnd() * 16), w = d ? 9 : 15 + (i % 3) * 4, lean = (rnd() - .5) * 26, c = d ? ['#a9d58a', '#8cc070'] : ['#6fb04f', '#2f7a3e']; g.g(d ? 'opacity=".6"' : '').p(`M${r1(x)},${cy + 190}L${r1(x + lean)},${cy - 190}h${w}L${r1(x + w)},${cy + 190}Z`, g.lin(x, 0, x + w + lean, 0, [0, c[1]], [.35, d ? '#c9e8a8' : '#b9e08a'], [1, c[1]]), d ? 'none' : '#1c4d2a', d ? 0 : 1.6);
    for (let k = 0; k < 6; k++) { const v = cy + 170 - k * 66 - (i * 23) % 50, u = x + lean * (cy + 190 - v) / 380; g.line(`M${r1(u - 1)},${v}h${w + 2}`, d ? '#8cc070' : '#1c4d2a', d ? 1.6 : 3); } g.end(); }
  const leaf = (x, y, a, k, c) => g.g(`transform="translate(${r1(x)} ${r1(y)}) rotate(${a}) scale(${k})"`).p('M0,0C12,-9 34,-9 52,2C32,9 12,8 0,0Z', c, '#1c4d2a', 1).end();
  for (let i = 0; i < 40; i++) { const a = rnd() * Math.PI * 2, r = 120 + rnd() * 70, x = cx + Math.cos(a) * r, y = cy - Math.abs(Math.sin(a)) * r * (i % 5 ? 1 : -.8); leaf(x, y, 20 + rnd() * 130, .6 + rnd() * .5, ['#3f9a4f', '#7cc45a', '#2c7a40', '#a6dc6e'][i % 4]); }
  g.p(`M${cx - 190},${cy + 116}C${cx - 90},${cy + 92} ${cx + 60},${cy + 128} ${cx + 190},${cy + 100}V${cy + 200}H${cx - 190}Z`, g.lin(0, cy + 100, 0, cy + 180, [0, '#5fae52'], [1, '#1f5c38']));
  glow(cx + 40, cy - 50, 190, '#fffbd0', .55); g.end().p(ring, 'none', '#3a1a08', 4);
  // 窓の格子（下のほうだけ、細い竹）
  g.clip(ring); for (const x of [-120, -60, 0, 60, 120]) g.line(`M${cx + x},${cy - 200}V${cy + 200}`, '#5e2f08', 8).line(`M${cx + x},${cy - 200}V${cy + 200}`, '#e9b44a', 4.4); for (const y of [-64, 64]) g.line(`M${cx - 200},${cy + y}H${cx + 200}`, '#5e2f08', 8).line(`M${cx - 200},${cy + y}H${cx + 200}`, '#ffdf82', 4.4); g.end();
  // 長押と隅の柱
  g.p('M312,126H1288V150H312Z', gold(312, 0, 1288, 0), OL, 2.4);
  for (const x of [308, 1262]) g.p(`M${x},130H${x + 30}V836H${x}Z`, gold(x, 0, x + 30, 0), OL, 2.4);
  g.p('M320,812H1280V832H320Z', '#8c5a14', OL, 2);
  // 左：床の間の掛け軸（墨の円と、肉球）
  g.p('M392,214h138v470h-138Z', '#5e2f08', 0, 0, 'opacity=".32" transform="translate(7 9)"').ink('M392,214h138v470h-138Z', g.lin(392, 0, 530, 0, [0, '#1f5c4a'], [.5, '#38907a'], [1, '#1f5c4a']), 2.4).ink('M408,286h106v300h-106Z', g.lin(408, 286, 514, 586, [0, '#fffaf0'], [1, '#f0e4c9']), 2);
  g.ink('M384,206h154v13h-154Z', gold(384, 206, 384, 219), 2).ink('M380,680h162v15h-162Z', gold(380, 680, 380, 695), 2); for (const y of [262, 598]) g.p(`M392,${y}h138v13h-138Z`, '#e9b44a', '#7a4a0c', 1.2); g.line('M461,150L424,206M461,150L498,206', '#5e2f08', 2.4);
  const en = Array.from({ length: 40 }, (_, i) => { const a = -1.9 + i / 39 * 5.7; return [461 + Math.cos(a) * 38, 412 + Math.sin(a) * 38]; }); g.line(pol(en, false), '#1c1512', 9, 'opacity=".9"').line(pol(en.slice(8, 30), false), '#1c1512', 13, 'opacity=".85"');
  g.e(461, 420, 15, 12, '#c7262f'); for (const [x, y] of [[443, 404], [454, 395], [468, 395], [479, 404]]) g.e(x, y, 5.4, 7, '#c7262f'); g.p('M490,548h14v18h-14Z', '#c7262f').line('M424,500V552M438,510V546', '#1c1512', 4);
  // 右：金の台子に、釜と茶碗
  { const x0 = 1074, x1 = 1262, yT = 560, yB = 806; g.p(`M${x0 - 8},${yB + 4}h${x1 - x0 + 30}l10,18h${-(x1 - x0 + 50)}Z`, '#5e2f08', 0, 0, 'opacity=".4"');
    g.p(`M${x0 + 8},${yT + 14}H${x1 - 8}V${yB}H${x0 + 8}Z`, '#a5681a', 0, 0, 'opacity=".5"');
    for (const x of [x0 + 4, x1 - 16]) g.ink(`M${x},${yT + 8}h12V${yB - 4}h-12Z`, gold(x, 0, x + 12, 0), 2);
    g.ink(`M${x0 - 10},${yT}H${x1 + 10}V${yT + 16}H${x0 - 10}Z`, gold(0, yT, 0, yT + 16), 2.4).ink(`M${x0 - 6},${yB - 12}H${x1 + 6}V${yB + 6}H${x0 - 6}Z`, gold(0, yB - 12, 0, yB + 6), 2.4);
    // 風炉と釜
    const k = 1168; g.ink(`M${k - 50},${yB - 62}C${k - 54},${yB - 24} ${k - 34},${yB - 12} ${k - 24},${yB - 12}H${k + 24}C${k + 34},${yB - 12} ${k + 54},${yB - 24} ${k + 50},${yB - 62}Z`, gold(k - 50, 0, k + 50, 0), 2.6); glow(k, yB - 60, 60, '#ff8a2a', .8);
    g.ink(`M${k - 40},${yB - 74}C${k - 60},${yB - 116} ${k - 40},${yB - 146} ${k - 20},${yB - 150}H${k + 20}C${k + 40},${yB - 146} ${k + 60},${yB - 116} ${k + 40},${yB - 74}Z`, g.lin(k - 54, 0, k + 54, 0, [0, '#a86a18'], [.3, '#fff0b8'], [.55, '#e9b44a'], [1, '#8c5a14']), 2.8); g.line(`M${k - 46},${yB - 104}C${k - 20},${yB - 94} ${k + 20},${yB - 94} ${k + 46},${yB - 104}`, '#8c5a14', 2).ink(`M${k - 26},${yB - 150}C${k - 24},${yB - 162} ${k + 24},${yB - 162} ${k + 26},${yB - 150}Z`, gold(k - 26, 0, k + 26, 0), 2.2).c(k, yB - 164, 6, '#ffe28a', OL, 2);
    for (const q of [-1, 1]) g.c(k + q * 49, yB - 118, 9, 'none', OL, 6).c(k + q * 49, yB - 118, 9, 'none', '#e9b44a', 3);
    for (const [dx, h, o] of [[-12, 120, .5], [6, 150, .55], [20, 110, .4]]) g.line(`M${k + dx},${yB - 172}c-16,-24 16,-40 2,-${h * .5}s14,-30 2,-${h * .4}`, '#ffffff', 7, `opacity="${o * .5}"`);
    // 上段の茶碗と茶せん
    g.ink('M1092,520C1094,546 1106,559 1116,560H1132C1142,559 1154,546 1156,520Z', g.lin(1092, 0, 1156, 0, [0, '#1c1512'], [.35, '#5a4038'], [1, '#120c0a']), 2.4).e(1124, 520, 32, 7, '#3f8a45', OL, 2.2).ink('M1196,560L1190,520C1196,510 1222,510 1228,520L1222,560Z', g.lin(1190, 0, 1228, 0, [0, '#c98a4e'], [.4, '#ffe9c0'], [1, '#b07030']), 2.2).line('M1198,520L1200,546M1209,514V546M1220,520L1218,546', '#8a5a2c', 1.6).ink('M1198,540H1220V548H1198Z', '#1c1512', 1.2); }
  // 左下：大きな金の壺に紅白の椿
  { const x = 420, y = 836; g.e(x, y + 4, 88, 13, '#5e0817', 0, 0, 'opacity=".5"').line(`M${x},${y - 150}C${x - 10},${y - 220} ${x - 40},${y - 250} ${x - 58},${y - 268}M${x},${y - 150}C${x + 6},${y - 210} ${x + 30},${y - 230} ${x + 56},${y - 236}M${x},${y - 150}C${x + 2},${y - 210} ${x - 2},${y - 240} ${x + 4},${y - 286}`, '#4a2a12', 6);
    for (const [a, b, r, k] of [[-74, -262, 200, 1.3], [-40, -240, 30, 1.2], [70, -232, 10, 1.3], [40, -222, 120, 1.2], [14, -280, -40, 1.3], [-14, -262, 210, 1.2], [-24, -196, 200, 1.1], [26, -192, -10, 1.1]]) g.g(`transform="translate(${x + a} ${y + b}) rotate(${r}) scale(${k})"`).p('M0,0C12,-13 32,-13 48,0C32,13 12,13 0,0Z', '#2c7a40', '#12381e', 1.4).line('M4,0H40', '#7cc45a', 1.2).end();
    for (const [a, b, r, c] of [[-58, -270, 25, ['#ff8a7a', '#d92e30', '#7a0c1a']], [58, -240, 22, ['#ffffff', '#fff3f0', '#d8b9b9']], [4, -292, 27, ['#ff8a7a', '#d92e30', '#7a0c1a']]]) { for (let i = 0; i < 5; i++) { const q = i * 72 * Math.PI / 180; g.c(x + a + Math.cos(q) * r * .5, y + b + Math.sin(q) * r * .5, r * .56, g.rad(x + a, y + b, r * 1.2, [0, c[2]], [.45, c[1]], [1, c[0]]), OL, 1.6); } g.c(x + a, y + b, r * .32, '#ffd23f', '#a5681a', 1.6); }
    g.ink(`M${x - 28},${y - 156}C${x - 24},${y - 130} ${x - 80},${y - 120} ${x - 76},${y - 66}C${x - 72},${y - 22} ${x - 46},${y - 6} ${x - 40},${y}H${x + 40}C${x + 46},${y - 6} ${x + 72},${y - 22} ${x + 76},${y - 66}C${x + 80},${y - 120} ${x + 24},${y - 130} ${x + 28},${y - 156}Z`, g.lin(x - 78, 0, x + 78, 0, [0, '#a86a18'], [.28, '#fff0b8'], [.5, '#f3c55c'], [1, '#8c5a14']), 3).ink(`M${x - 36},${y - 164}H${x + 36}V${y - 152}H${x - 36}Z`, gold(x - 36, 0, x + 36, 0), 2.4).c(x, y - 70, 30, '#8d1020', '#5e0817', 2).p(bone(x, y - 70, 32, 9, 7, -30), '#ffe28a'); }
  // 床：緋の畳に、もえぎ金の縁
  g.p(P4(F(-HW, 1), F(HW, 1), F(HW, .28), F(-HW, .28)), g.lin(0, 830, 0, 1200, [0, '#a51f24'], [.5, '#c9302e'], [1, '#e04a3c']));
  const fz = [1, .82, .64, .47, .36]; for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) { const x0 = -HW + i * HW / 2, q = P4(F(x0, fz[k]), F(x0 + HW / 2, fz[k]), F(x0 + HW / 2, fz[k + 1]), F(x0, fz[k + 1])); g.p(q, (i + k) % 2 ? '#5e0817' : '#ffb09a', 0, 0, `opacity="${(i + k) % 2 ? .2 : .1}"`).clip(q); for (let j = 0; j < 20; j++) { const z = 1 / (S(fz[k]) + (S(fz[k + 1]) - S(fz[k])) * j / 20); g.line(pol([F(x0, z), F(x0 + HW / 2, z)], false), '#5e0817', 1, 'opacity=".22"'); } g.end(); }
  for (let i = 0; i < 5; i++) { const x = -HW + i * HW / 2; g.p(P4(F(x - 9, 1), F(x + 9, 1), F(x + 9, .36), F(x - 9, .36)), '#2f6b45', '#123a22', 1).line(pol([F(x - 5, 1), F(x - 5, .36)], false), '#ffdf82', 1.6).line(pol([F(x + 5, 1), F(x + 5, .36)], false), '#ffdf82', 1.6); }
  for (const z of fz.slice(1, 4)) g.p(P4(F(-HW, z + .009), F(HW, z + .009), F(HW, z - .009), F(-HW, z - .009)), '#2f6b45', '#ffdf82', 1.2);
  // 床に落ちる窓の光
  g.p(P4(F(-150, .96), F(170, .96), F(250, .56), F(-190, .56)), g.lin(0, 860, 0, 1080, [0, '#fffbd0', .2], [1, '#fffbd0', 0]), 0, 0, 'style="mix-blend-mode:screen"');
  // 手前の行灯
  for (const s of [-1, 1]) { const [x, y] = F(s * 392, .6), w = 56, h = 236; g.e(x, y + 4, 66, 12, '#5e0817', 0, 0, 'opacity=".5"'); glow(x, y - h * .55, 230, '#ffcf6a', .6); g.ink(`M${x - w},${y - h}H${x + w}L${x + w - 5},${y - 18}H${x - w + 5}Z`, g.rad(x, y - h * .5, h * .7, [0, '#fffbe6'], [.5, '#ffe6a0'], [1, '#f0b04a']), 2.4); for (const q of [-1, 0, 1]) g.line(`M${x + q * (w - 3)},${y - h}L${x + q * (w - 7)},${y - 18}`, '#6b3a10', q ? 7 : 3).line(`M${x + q * (w - 3)},${y - h}L${x + q * (w - 7)},${y - 18}`, '#e9b44a', q ? 3.6 : 1.4); for (const v of [.66, .36]) g.line(`M${x - w + 2},${y - h * v}H${x + w - 2}`, '#a5681a', 2.4); g.ink(`M${x - w - 7},${y - h - 9}H${x + w + 7}V${y - h + 4}H${x - w - 7}Z`, gold(x - w, 0, x + w, 0), 2.2).ink(`M${x - w - 9},${y - 20}H${x + w + 9}V${y}H${x - w - 9}Z`, gold(x - w, 0, x + w, 0), 2.2); g.p(bone(x, y - h * .5, 44, 12, 9, -30), '#a5681a', 0, 0, 'opacity=".5"'); }
  glow(800, 360, 560, '#fff1bd', .24);
  g.p('M0,0H1600V1200H0Z', g.rad(800, 520, 1040, [0, '#3a1206', 0], [.6, '#3a1206', .06], [.85, '#2a0c06', .38], [1, '#1c0604', .62]));
  for (let i = 0; i < 60; i++) { const x = rnd() * 1600, y = 120 + rnd() * 980, r = 1 + rnd() * 2.2; if (i % 6 === 0) g.p(star(x, y, 5 + r * 3, .16, 4, 0), '#fffbe6', 0, 0, 'opacity=".8"'); else g.c(x, y, r1(r), '#fff0b8', 0, 0, `opacity="${r1(.3 + rnd() * .5)}"`); }
}

function tenshu() {
  g = new Item('ten'); reseed(23);
  // 夜空
  g.p('M0,0H1600V760H0Z', g.lin(0, 0, 0, 720, [0, '#070b26'], [.4, '#16245c'], [.72, '#38428c'], [1, '#7a5f9c']));
  for (let i = 0; i < 230; i++) { const x = rnd() * 1600, y = rnd() * 480, r = .7 + rnd() * 1.5; if (i % 23 === 0) g.p(star(x, y, 7 + rnd() * 5, .16, 4, 0), '#ffffff', 0, 0, 'opacity=".9"'); else g.c(x, y, r1(r), i % 5 ? '#ffffff' : '#ffe9b0', 0, 0, `opacity="${r1(.35 + rnd() * .6)}"`); }
  // 月
  const mx = 800, my = 268, R = 158; glow(mx, my, 520, '#fff0c0', .55); g.c(mx, my, R, g.rad(mx - 40, my - 50, 230, [0, '#fffef2'], [.5, '#fff1c4'], [1, '#f0cf86']));
  g.clip(`M${mx - R},${my}A${R},${R} 0 1 0 ${mx + R},${my}A${R},${R} 0 1 0 ${mx - R},${my}Z`); for (const [x, y, a, b, o] of [[-52, -30, 40, 30, .16], [20, 40, 56, 36, .14], [64, -46, 30, 24, .13], [-30, 78, 34, 18, .12], [4, -84, 26, 14, .1]]) g.e(mx + x, my + y, a, b, '#c99a4e', 0, 0, `opacity="${o}"`); g.end();
  // 雲（すやり霞）
  const kumo = (x, y, w, k, o) => { for (const [dx, dy, q] of [[0, 0, 1], [w * .24, 19 * k, .7], [-w * .14, 36 * k, .56]]) g.p(`M${r1(x + dx)},${r1(y + dy - 10 * k)}h${r1(w * q)}a${10 * k},${10 * k} 0 0 1 0,${20 * k}h${r1(-w * q)}a${10 * k},${10 * k} 0 0 1 0,${-20 * k}Z`, g.lin(x, 0, x + w, 0, [0, '#ffe2b0', o * .5], [.5, '#fff3d8', o], [1, '#ffd0a0', o * .4]), '#e9b44a', 1.4, `opacity="${o}"`); };
  kumo(560, 372, 250, 1, .75); kumo(860, 190, 230, .9, .6); kumo(170, 250, 300, 1.1, .55); kumo(1180, 330, 300, 1.1, .6); kumo(420, 120, 180, .8, .4); kumo(1080, 96, 220, .8, .4);
  // 花火
  const hana = (x, y, r, c, n = 18) => { glow(x, y, r * 1.8, c[0], .5); for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) { const a = (i + k * .33) / n * Math.PI * 2, q = r * (1 - k * .3), p = [x + Math.cos(a) * q, y + Math.sin(a) * q + q * .05], o = [x + Math.cos(a) * q * .34, y + Math.sin(a) * q * .34]; g.line(pol([o, p], false), c[k % c.length], 2.6 - k * .4, 'opacity=".85"').c(p[0], p[1], 3.2 - k * .5, '#fffbe6'); } };
  hana(446, 236, 112, ['#ff8a7a', '#ffd670', '#ffffff']); hana(1168, 212, 118, ['#8fd8ff', '#ffe28a', '#ffffff'], 20); hana(1290, 392, 62, ['#ffb0e0', '#ffe28a'], 14); hana(296, 402, 56, ['#b9f08a', '#fff0b0'], 14);
  // 山なみ
  const hill = (y, a, f, o, c) => { const P = []; for (let x = 0; x <= 1600; x += 16) P.push([x, y - a * (Math.sin(x / f + o) * .5 + .5) - a * .4 * Math.sin(x / (f * .41) + o * 2.3)]); g.p(pol([...P, [1600, 800], [0, 800]]), c); };
  hill(560, 92, 230, .6, g.lin(0, 440, 0, 600, [0, '#3a3f86'], [1, '#6a5a98'])); hill(596, 62, 170, 2.1, g.lin(0, 520, 0, 640, [0, '#262c68'], [1, '#4a4582']));
  // 城下町：奥から手前へ、屋根と灯
  g.p('M0,592H1600V900H0Z', g.lin(0, 590, 0, 860, [0, '#2a2a5e'], [1, '#0c1030']));
  // 月の映る川
  g.p('M792,598C770,640 850,664 800,706C742,752 812,800 700,880H1010C1000,800 900,764 916,712C930,668 846,640 820,598Z', g.lin(0, 598, 0, 880, [0, '#ffe9b0'], [.35, '#9a94d0'], [1, '#3a4690']), '#141a44', 1.6);
  for (let i = 0; i < 26; i++) { const y = 610 + i * 10, w = 8 + rnd() * (14 + i * 2.6), x = 806 + Math.sin(i / 3.4) * (10 + i * 1.4) + (rnd() - .5) * 20; g.line(`M${r1(x - w)},${y}H${r1(x + w)}`, '#fff6d2', 2.4, `opacity="${r1(.4 + rnd() * .5)}"`); }
  const river = y => { const t = (y - 598) / 282; return [798 - t * 70 + Math.sin(t * 7) * 26, 824 + t * 170 - Math.sin(t * 7) * -20]; };
  for (let r = 0; r < 11; r++) {
    const k = .34 + r * .115, y = 606 + r * r * 1.35 + r * 12, gap = 13.4 + r * 2.7; for (let x = -40 + (r % 2) * 40 * k; x < 1640; ) {
      const w = (64 + rnd() * 50) * k, h = gap * (.42 + rnd() * .2), [a, b] = river(y); if (x + w > a - 12 && x < b + 12) { x = b + 14; continue; }
      const c = r > 7 ? '#141838' : r > 4 ? '#1e2350' : '#2c3068'; g.p(`M${r1(x)},${r1(y)}L${r1(x + w * .14)},${r1(y - h)}H${r1(x + w * .86)}L${r1(x + w)},${r1(y)}Z`, g.lin(0, y - h, 0, y, [0, '#5a62a8'], [1, c]), '#0c1030', 1.1).p(`M${r1(x + w * .08)},${r1(y)}h${r1(w * .84)}v${r1(gap)}h${r1(-w * .84)}Z`, c, '#0c1030', .8);
      const n = 3; for (let i = 0; i < n; i++) if (rnd() < .68) { const q = x + w * (.15 + i * .27), u = w * .17; g.p(`M${r1(q)},${r1(y + gap * .1)}h${r1(u)}v${r1(gap * .42)}h${r1(-u)}Z`, rnd() < .2 ? '#ff9a5a' : '#ffd670'); if (rnd() < .2) glow(q + u / 2, y + gap * .3, 40 * k, '#ffb04a', .55); }
      x += w + 5 * k + (rnd() < .12 ? 26 * k : 0);
    } }
  // 五重塔と、橋
  { const x = 1180, y = 668; for (let i = 0; i < 5; i++) { const w = 62 - i * 9, v = y - i * 30; g.p(`M${x - w * .5},${v}h${w}v-17h${-w}Z`, '#5e1c20', '#0c1030', 1.2).p(`M${x - w * .24},${v - 3}h${w * .16}v-10h${-w * .16}ZM${x + w * .08},${v - 3}h${w * .16}v-10h${-w * .16}Z`, '#ffd670').p(`M${x - w * .86},${v - 14}Q${x},${v - 24} ${x + w * .86},${v - 14}L${x + w * .5},${v - 30}H${x - w * .5}Z`, '#20264e', '#0c1030', 1.4); } g.line(`M${x},${y - 148}V${y - 196}`, '#e9b44a', 3).c(x, y - 198, 4, '#ffe28a'); }
  { const y = 742; g.p(`M720,${y + 12}Q852,${y - 44} 984,${y + 12}L980,${y + 24}Q852,${y - 28} 724,${y + 24}Z`, '#b51f2b', '#2a0508', 2); for (let i = 0; i <= 8; i++) { const t = i / 8, x = 724 + t * 256, v = y + 14 - 4 * t * (1 - t) * 28; g.line(`M${r1(x)},${r1(v)}v-17`, '#d92e30', 3.4); } g.line(`M720,${y - 4}Q852,${y - 60} 984,${y - 4}`, '#ef5a4e', 4); }
  glow(800, 700, 620, '#ffb45a', .2);
  // 天守の軒：たるきと、のきさきの瓦
  g.p('M0,0H1600V66Q800,20 0,66Z', '#0a0a16'); for (let i = 0; i < 41; i++) { const x = i * 40, y = 66 - 46 * 4 * (x / 1600) * (1 - x / 1600) * .5; g.p(`M${x + 6},0H${x + 30}V${r1(y + 20)}H${x + 6}Z`, g.lin(x, 0, x + 34, 0, [0, '#3a1c14'], [.4, '#7a3f2a'], [1, '#24100c']), '#0a0508', 1.4).p(`M${x + 6},${r1(y + 12)}h24v10h-24Z`, '#e9b44a', '#5e2f08', 1.2); }
  // 柱
  for (const s of [-1, 1]) { const x = s < 0 ? 64 : 1476; g.p(`M${x},0H${x + 60}V1010H${x}Z`, g.lin(x, 0, x + 60, 0, [0, '#1c0c0a'], [.3, '#8a4630'], [.5, '#5e2a1c'], [1, '#160a08']), OL, 3); for (const y of [92, 846]) g.ink(`M${x - 5},${y}h70v30h-70Z`, gold(x - 5, 0, x + 65, 0), 2.2).p(bone(x + 30, y + 15, 30, 8, 6, 0), '#7a4a0c'); }
  // 屋根の上の、金のしゃちほこの影（左右の隅）
  // 提灯
  for (const [x, y, k] of [[250, 176, 1], [1350, 176, 1], [566, 120, .7], [1034, 120, .7]]) { const w = 84 * k, h = 116 * k; g.line(`M${x},0V${y - h / 2}`, '#0a0508', 3); glow(x, y, w * 2.5, '#ffb04a', .6); const b = `M${x - w * .3},${y - h * .42}C${x - w * .62},${y - h * .3} ${x - w * .62},${y + h * .3} ${x - w * .3},${y + h * .42}H${x + w * .3}C${x + w * .62},${y + h * .3} ${x + w * .62},${y - h * .3} ${x + w * .3},${y - h * .42}Z`; g.p(b, g.rad(x, y, h * .62, [0, '#fffbe6'], [.4, '#ffe6a0'], [.8, '#f3b04a'], [1, '#b8661a']), '#3a1a08', 2.4).clip(b); for (let i = 1; i < 10; i++) g.line(`M${x - w * .6},${r1(y - h * .42 + h * .084 * i)}H${x + w * .6}`, '#b8661a', 1.3, 'opacity=".6"'); g.end().p(bone(x, y + 2, w * .5, w * .14, w * .11, -30), '#a3182a'); for (const v of [y - h * .47, y + h * .4]) g.p(`M${x - w * .32},${r1(v)}h${r1(w * .64)}v${r1(h * .07)}h${r1(-w * .64)}Z`, '#1c0c0a', '#e9b44a', 1.6); }
  // 床板
  const VX = 800, VY = 470, F = (x, y) => [VX + (x - VX) * (y - VY) / (900 - VY), y];
  g.p('M0,884H1600V1200H0Z', g.lin(0, 884, 0, 1200, [0, '#4a2418'], [.5, '#7a4028'], [1, '#5e2a1a'])); for (let i = -14; i < 32; i++) { const a = F(i * 90, 884), b = F(i * 90, 1200), c = F(i * 90 + 90, 1200), d = F(i * 90 + 90, 884); if (i % 2) g.p(pol([a, d, c, b]), '#1c0a08', 0, 0, 'opacity=".22"'); g.line(pol([a, b], false), '#1c0a08', 2.6, 'opacity=".8"'); }
  g.p(pol([F(650, 890), F(950, 890), F(1040, 1200), F(560, 1200)]), g.lin(0, 890, 0, 1200, [0, '#fff0c0', .3], [1, '#fff0c0', .03]), 0, 0, 'style="mix-blend-mode:screen"');
  // 緋毛氈
  const rug = pol([F(560, 940), F(1040, 940), F(1040, 1200), F(560, 1200)]); g.p(rug, g.lin(0, 940, 0, 1200, [0, '#8d1020'], [.5, '#c3242c'], [1, '#e04038']), '#2a0508', 2.4).clip(rug); for (const q of [[572, 584], [1016, 1028]]) g.p(pol([F(q[0], 930), F(q[1], 930), F(q[1], 1210), F(q[0], 1210)]), '#ffdf82'); g.p(pol([F(560, 950), F(1040, 950), F(1040, 958), F(560, 958)]), '#ffdf82').p(pol([F(700, 930), F(900, 930), F(960, 1200), F(640, 1200)]), g.lin(0, 930, 0, 1200, [0, '#fff0c0', .16], [1, '#fff0c0', 0]), 0, 0, 'style="mix-blend-mode:screen"').end();
  // 高欄（朱塗りに金の擬宝珠）
  const shu = (y0, y1) => g.lin(0, y0, 0, y1, [0, '#ff7a5e'], [.3, '#d92e30'], [1, '#7a0c1a']);
  g.p('M0,890H1600V912H0Z', '#120608', 0, 0, 'opacity=".5"');
  for (let i = 0; i < 33; i++) { const x = i * 50 + 2; if (i % 4) g.p(`M${x - 5},804h10v78h-10Z`, g.lin(x - 5, 0, x + 5, 0, [0, '#8d1020'], [.4, '#e8433a'], [1, '#6d0a18']), OL, 1.6); }
  for (const [y, h] of [[790, 17], [836, 11], [876, 20]]) g.ink(`M0,${y}H1600V${y + h}H0Z`, shu(y, y + h), 2.4).line(`M0,${y + 3}H1600`, '#ffc3a8', 1.6, 'opacity=".7"');
  for (const x of [202, 602, 1002, 1402]) { g.ink(`M${x - 15},776h30V900h-30Z`, g.lin(x - 15, 0, x + 15, 0, [0, '#8d1020'], [.35, '#ff6a55'], [.6, '#d92e30'], [1, '#6d0a18']), 2.6).ink(`M${x - 18},764h36v18h-36Z`, gold(x - 18, 0, x + 18, 0), 2.2).ink(`M${x - 11},764C${x - 24},746 ${x - 12},730 ${x},716C${x + 12},730 ${x + 24},746 ${x + 11},764Z`, g.rad(x - 6, 742, 30, [0, '#fff8dc'], [.4, '#ffdf82'], [1, '#a5681a']), 2.4); for (const y of [798, 884]) g.ink(`M${x - 17},${y - 8}h34v14h-34Z`, gold(x - 17, 0, x + 17, 0), 1.8); }
  // 左：酒の膳と団子、右：金の千成びょうたんの馬印
  { const x = 300, y = 1010; g.e(x, y + 14, 120, 18, '#120608', 0, 0, 'opacity=".5"').ink(`M${x - 92},${y - 78}H${x + 92}L${x + 78},${y - 58}H${x - 78}Z`, '#a5602c', 2.4).ink(`M${x - 64},${y - 58}H${x + 64}L${x + 74},${y + 12}H${x - 74}Z`, g.lin(x - 70, 0, x + 70, 0, [0, '#8a4a1e'], [.4, '#d9954e'], [1, '#6b3412']), 2.4).c(x, y - 24, 15, '#4a2410', OL, 2);
    for (const [a, b] of [[-42, 0], [-14, 0], [14, 0], [42, 0], [-28, -24], [0, -24], [28, -24], [-14, -47], [14, -47], [0, -70]]) g.c(x + a, y - 95 + b, 16, g.rad(x + a - 5, y - 101 + b, 22, [0, '#ffffff'], [.6, '#f8f0e4'], [1, '#c9b9c4']), OL, 2);
    for (const [a, k, q] of [[-106, 1, -12], [-122, 1.15, -22], [-92, .9, 2]]) { const px = x + a, d = `M${px},${y - 20}Q${px + q * .4},${y - 120 * k} ${px + q * 2.6},${y - 190 * k}`; g.line(d, '#6b5a2c', 3); g.line(`M${px + q * 2.6},${y - 190 * k}c${q * .5},-22 ${q * 1.6},-34 ${q * 3},-40`, '#e9d9a8', 9, 'opacity=".95"'); } g.ink(`M${x - 122},${y - 34}h34l-5,44h-24Z`, g.lin(x - 122, 0, x - 88, 0, [0, '#1f3a78'], [.4, '#6f8bcb'], [1, '#16244a']), 2.2); }
  { const x = 1316, y = 1012; g.e(x, y + 6, 66, 12, '#120608', 0, 0, 'opacity=".5"').ink(`M${x - 44},${y - 16}H${x + 44}L${x + 56},${y + 6}H${x - 56}Z`, '#2a1a2c', 2.4).line(`M${x},${y - 14}V${y - 330}`, OL, 11).line(`M${x},${y - 14}V${y - 330}`, '#8d1020', 7); const hy = (a, b, k) => { g.ink(`M${x + a},${y + b}c${-12 * k},0 ${-13 * k},${16 * k} ${-6 * k},${23 * k}c${-20 * k},${8 * k} ${-18 * k},${42 * k} ${6 * k},${42 * k}s${26 * k},${-34 * k} ${6 * k},${-42 * k}c${7 * k},${-7 * k} ${6 * k},${-23 * k} ${-6 * k},${-23 * k}Z`, g.rad(x + a - 6 * k, y + b + 30 * k, 46 * k, [0, '#fff8dc'], [.4, '#ffdf82'], [.75, '#d2902f'], [1, '#8c5a14']), 2.2).line(`M${x + a - 7 * k},${y + b + 23 * k}h${14 * k}`, '#c3202a', 4 * k); }; for (const [a, b] of [[-52, -286], [52, -286], [-32, -262], [32, -262], [-62, -232], [62, -232], [0, -238], [-32, -206], [32, -206]]) hy(a, b, .82); hy(0, -392, 1.5); }
  // まわりの暗がり
  g.p('M0,0H1600V1200H0Z', g.rad(800, 480, 1080, [0, '#050618', 0], [.6, '#050618', .05], [.85, '#04040f', .42], [1, '#030308', .7]));
  g.p('M0,1000H1600V1200H0Z', g.lin(0, 1000, 0, 1200, [0, '#050408', 0], [1, '#050408', .42]));
}

const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require(path.join(process.env.NODE_PATH?.split(':')[0] ?? '/usr/lib/node_modules', 'playwright')); }
const b = await pw.chromium.launch(), T = fs.mkdtempSync(path.join(os.tmpdir(), 'rm-')); fs.mkdirSync(dir, { recursive: true });
for (const [n, f] of [['kin', kin], ['tenshu', tenshu]]) {
  if (only && only !== 'all' && only !== n) continue; f(); const L = g.L.main, svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200" width="1600" height="1200" stroke-linejoin="round" stroke-linecap="round"><defs>${L.defs.join('')}<filter id="gr"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  .5 .5 0 0 -.1"/></filter></defs>${L.out.join('')}</svg>`, page = path.join(T, n + '.html');
  fs.writeFileSync(page, `<style>body{margin:0;background:#000}i{position:absolute;inset:0;width:1600px;height:1200px;filter:url(#gr);opacity:.07;mix-blend-mode:overlay}</style>${svg}<i></i>`);
  const pg = await b.newPage({ viewport: { width: 1600, height: 1200 } }); await pg.goto(pathToFileURL(page).href); const png = await pg.screenshot({ clip: { x: 0, y: 0, width: 1600, height: 1200 } });
  for (let q = .86; ; q -= .03) { const u = await pg.evaluate(async ([s, q]) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = Object.assign(document.createElement('canvas'), { width: 1600, height: 1200 }); c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', q); }, [png.toString('base64'), q]), buf = Buffer.from(u.split(',')[1], 'base64'); if (buf.length > 178000 && q > .6) continue; fs.writeFileSync(path.join(dir, `room_${n}.webp`), buf); console.log(n, buf.length, 'q' + q.toFixed(2)); break; }
  await pg.close();
}
await b.close(); fs.rmSync(T, { recursive: true });
