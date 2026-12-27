// build_oni.py から呼ばれる。フランク先生の「鬼：本気モード」— 目はいつもの茶色い丸い目のまま、装いで本気を見せる
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { FACE, taper, shots } from './face_svg.mjs';
const T = process.argv[2], ART = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public/art'), rig = JSON.parse(fs.readFileSync(path.join(ART, 'frank/rig.json'))), H = rig.heads.smile;
const im = (s, st = '') => `<img src="file://${s.startsWith('/') ? s : `${ART}/${s}`}" style="${st}">`;
const ht = `transform-origin:${rig.hatOrigin[0]}px ${rig.hatOrigin[1]}px;transform:translate(${H.hat.x}px,${H.hat.y}px) rotate(${H.hat.rot}deg) scale(${H.hat.scale * (H.hat.sx ?? 1)},${H.hat.scale})`;
const ink = '#24130b', line = (d, w, o = 1, c = ink) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" opacity="${o}"/>`;
/** 設定画の目。外の角が左。m=-1 で反対の目（光の点だけは反転させない）。sx は顔の向きに合わせた幅 */
const eye = ([x, y, m, sx], id) => {
  const sh = 'M-26,7C-22,-6 -13,-15.5 0,-15.5C12,-15 21,-7 24,4C21,14 11,19.5 -1,19.5C-13,19 -21,14 -26,7Z';
  return `<g transform="translate(${x},${y}) scale(${m * sx},1)"><path d="M-37,9C-32,-14 -14,-29 4,-28C20,-27 32,-14 33,3C32,20 16,28 -2,27C-18,26 -30,19 -37,9Z" fill="#c26a16" opacity=".42" filter="url(#b4)"/>
  <clipPath id="${id}"><path d="${sh}"/></clipPath><path d="${sh}" fill="#fff8ee"/>
  <g clip-path="url(#${id})"><circle cx="1" cy="1" r="17.6" fill="url(#ir)"/><circle cx="1" cy="1" r="17.4" fill="none" stroke="#2c1409" stroke-width="2"/><path d="M-12,8C-8,16 10,16 14,8C11,20 -9,20 -12,8Z" fill="#b9793a" opacity=".75"/><ellipse cx="1.4" cy=".6" rx="10" ry="11.6" fill="#120907"/>
  <path d="M-30,-24H30V0C20,-10 8,-11 0,-11C-10,-11 -20,-4 -28,8Z" fill="#2a120a" opacity=".38"/><circle cx="${-5.5 * m}" cy="-5.6" r="4.4" fill="#fff"/><circle cx="${7 * m}" cy="8" r="1.9" fill="#ffe9c8" opacity=".8"/></g>
  <path d="M-26,7C-21,14 -13,19 -1,19.5C11,19.5 21,14 24,4" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linecap="round"/>
  <path d="M-33,10C-29,8.5 -27,6 -26,2C-20,-12 -11,-20.6 2,-20.4C15,-19.6 25,-10 29.5,6.5C27.5,6 25,5 24,4C20,-6.5 11,-14 0,-14.4C-12,-14.2 -20,-6 -24,6C-26,9 -30,10.6 -33,10Z" fill="${ink}" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/>
  <path d="M-21,-17C-13,-25 -2,-28 10,-25.5" fill="none" stroke="#a8561a" stroke-width="1.7" stroke-linecap="round" opacity=".75"/></g>`;
};
// 眉: 設定画と同じ形のまま、鼻側をほんの少しだけ下げて引き締める
const brow = ([x, y, m, sx]) => `<g transform="translate(${x},${y}) scale(${m * sx},1) translate(1,4.5) rotate(15)"><path d="M-25,-34C-14,-43 3,-46 17,-40C24,-37 29,-32 31,-26C32,-22.5 29,-21 26,-23C15,-32 -4,-36 -25,-34Z" fill="#b8671a" stroke="#a3560f" stroke-width="1.1" stroke-linejoin="round"/></g>`;
const L = [-53, 0, 1, .98], R = [53, 0, -1, .92];
const over = `<svg viewBox="0 0 800 1000"><defs><filter id="b4" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="4"/></filter><filter id="b2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4"/></filter>
  <linearGradient id="ir" gradientUnits="userSpaceOnUse" x1="0" y1="-17" x2="0" y2="19"><stop offset="0" stop-color="#3b1c0c"/><stop offset=".45" stop-color="#6a3a18"/><stop offset="1" stop-color="#9c6028"/></linearGradient></defs>
  <g transform="${FACE}">${eye(L, 'l')}${eye(R, 'r')}${brow(L)}${brow(R)}
    <path d="M-34,86C-20,92 34,92 48,84C40,98 -24,100 -34,86Z" fill="#d9a27c" opacity=".45" filter="url(#b2)"/>
    ${line('M7.5,58V73', 2.6)}${taper([[7.5, 73.5], [-5, 79], [-24, 80], [-42, 79.5]], 2, ink)}${taper([[7.5, 73.5], [20, 78.5], [37, 78], [52, 75.5]], 2, ink)}</g></svg>`;
const fig = `<div class="f">${im('frank/body.webp')}${im('items/body_oni.svg')}${im('frank/arm.webp')}${im('items/body_oni_front.svg')}${im(`${T}/oni_head.png`)}${over}${im('items/hat_oni.svg', ht)}</div>`;
const css = 'html,body{margin:0;background:transparent}.f{position:relative;width:800px;height:1000px;overflow:hidden}.f>*{position:absolute;left:0;top:0;width:800px;height:1000px}';
await shots(T, [{ name: 'oni_fig', w: 800, h: 1000 }], () => `<style>${css}</style>${fig}`);
