// 目視確認用の一覧画像を作る:  node tools/art/preview.mjs <出力先> [--only id,id] [--head laugh] [--scale 1] [--box x,y,w,h]
//   heads.png    5表情 × 帽子なし      default.png  5表情 × いつもの服
//   items_N.png  全アイテムを着せた姿   mix.png      組み合わせ6種   thumbs.png ショップ用の切り抜き
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(process.env.NODE_PATH?.split(':')[0] ?? '/usr/lib/node_modules', 'playwright')); }
const here = path.dirname(fileURLToPath(import.meta.url)), ART = path.join(here, '../../public/art');
const args = process.argv.slice(2), out = args[0] && !args[0].startsWith('--') ? args[0] : './art-preview';
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
fs.mkdirSync(out, { recursive: true });
const rig = JSON.parse(fs.readFileSync(path.join(ART, 'frank/rig.json'))), idx = JSON.parse(fs.readFileSync(path.join(ART, 'items/index.json')));
const U = p => pathToFileURL(path.join(ART, p)).href;
const tf = (t, o) => `transform-origin:${o[0]}px ${o[1]}px;transform:translate(${t.x}px,${t.y}px) rotate(${t.rot}deg) scale(${t.scale * (t.sx ?? 1)},${t.scale})`;
/** 重ね順の見本。アプリ側も同じ順番で重ねる */
export function frank({ head = 'laugh', hat, face, neck, body, hand, arm = 'arm', tilt = 0 }) {
  const H = rig.heads[head], im = (src, st = '') => `<img src="${U(src)}" style="${st}">`;
  const it = (id, suf = '', st = '') => id && (suf === '' || idx[id]?.[suf.slice(1)]) ? im(`items/${id}${suf}.svg`, st) : '';
  const ht = tf(H.hat, rig.hatOrigin), ft = tf(H.face, rig.faceOrigin);
  return `<div class="f">${it(body, '_back')}${it(neck, '_back')}${it(hand, '_back')}${it(hand)}${im('frank/body.webp')}${it(body)}${it(neck)}${im(`frank/${arm}.webp`)}${it(body, '_front')}${it(hand, '_front')}`
    + `<div class="h" style="transform-origin:${rig.neckPivot[0]}px ${rig.neckPivot[1]}px;transform:rotate(${tilt}deg)">${it(hat, '_back', ht)}${im(hat && idx[hat]?.tuck ? `frank/${H.tuck}` : `frank/head_${head}.webp`)}${it(face, '', ft)}${it(hat, '', ht)}</div></div>`;
}
const DEF = { hat: 'hat_top', neck: 'neck_tie', hand: 'hand_pointer' };
const css = `*{margin:0}body{background:#0d1a33;font:22px sans-serif;color:#cfd8ee}.g{display:flex;flex-wrap:wrap;width:max-content}.c{position:relative;overflow:hidden}.c>p{position:absolute;left:8px;bottom:4px;opacity:.75}.f,.h{position:absolute;left:0;top:0;width:800px;height:1000px}.f img{position:absolute;left:0;top:0;width:800px;height:1000px}`;
const cell = (o, label, k, box = BOX) => `<div class="c" style="width:${box[2] * k}px;height:${box[3] * k}px"><div style="transform-origin:0 0;transform:scale(${k}) translate(${-box[0]}px,${-box[1]}px);position:absolute">${frank(o)}</div><p>${label}</p></div>`;
const BOX = opt('box')?.split(',').map(Number) ?? [120, 20, 680, 960], BW = BOX[2];
const b = await pw.chromium.launch(), only = opt('only')?.split(','), K = +opt('scale', .62);
async function sheet(name, cells, perRow, w) {
  const pg = await b.newPage({ viewport: { width: Math.ceil(perRow * w), height: 100 } });
  const f = path.join(out, `_${name}.html`); fs.writeFileSync(f, `<style>${css}</style><div class="g" style="width:${Math.ceil(perRow * w)}px">${cells.join('')}</div>`);
  await pg.goto(pathToFileURL(f).href); await pg.waitForLoadState('networkidle');
  await pg.screenshot({ path: path.join(out, name + '.png'), fullPage: true }); await pg.close(); fs.unlinkSync(f);
}
const heads = Object.keys(rig.heads);
if (!only) {
  await sheet('heads', heads.map(h => cell({ head: h }, h, K)), 5, BW * K);
  await sheet('default', heads.map(h => cell({ head: h, ...DEF, arm: h === 'teach' ? 'point' : 'arm', hand: h === 'teach' ? undefined : DEF.hand }, h, K)), 5, BW * K);
  const mixes = [
    { hat: 'hat_kabuto', body: 'body_haori', hand: 'hand_sensu' }, { head: 'smile', hat: 'hat_santa', body: 'body_santa', hand: 'hand_balloon', neck: 'neck_bell' },
    { head: 'wonder', hat: 'hat_hunting', body: 'body_vest', neck: 'neck_bow', face: 'face_monocle', hand: 'hand_loupe' }, { hat: 'hat_crown', body: 'body_tuxedo', neck: 'neck_bow', face: 'face_star', hand: 'hand_soroban' },
    { head: 'teach', hat: 'hat_wizard', body: 'body_cape', face: 'face_round', neck: 'neck_medal', arm: 'point' }, { head: 'worry', hat: 'hat_hachimaki', body: 'body_happi', hand: 'hand_bone' }];
  await sheet('mix', mixes.map((m, i) => cell(m, `mix ${i + 1}`, K * 1.15)), 3, BW * K * 1.15);
}
const ids = Object.keys(idx).filter(i => !only || only.includes(i)), slotOf = id => id.split('_')[0], hd = opt('head');
if (hd !== 'all') {
  for (let i = 0; i < ids.length; i += 12) await sheet(`items_${i / 12 + 1}`, ids.slice(i, i + 12).map(id => cell({ head: hd ?? 'laugh', [slotOf(id)]: id }, id, K)), Math.min(6, ids.length), BW * K);
} else for (const id of ids) await sheet(`heads_${id}`, heads.map(h => cell({ head: h, [slotOf(id)]: id }, `${id} / ${h}`, K)), 5, BW * K);
if (!only) await sheet('thumbs', ids.map(id => { const [x, y, w] = idx[id].thumb; const k = 170 / w; return `<div class="c" style="width:180px;height:200px"><div style="width:170px;height:170px;overflow:hidden;position:relative;background:#1b2c52;border-radius:16px;margin:5px"><div class="f" style="transform-origin:0 0;transform:scale(${k}) translate(${-x}px,${-y}px)">${['_back', '', '_front'].filter(s => s === '' || idx[id][s.slice(1)]).map(s => `<img src="${U(`items/${id}${s}.svg`)}">`).join('')}</div></div><p style="font-size:13px">${id}</p></div>`; }), 9, 180);
await b.close(); console.log('→', path.resolve(out));
