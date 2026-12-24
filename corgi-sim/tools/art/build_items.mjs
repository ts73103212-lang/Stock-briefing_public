// アイテムの SVG と index.json を書き出す:  node build_items.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, '../../public/art/items');
fs.mkdirSync(OUT, { recursive: true });
const sets = [];
for (const f of ['items_hats', 'items_wear', 'items_body', 'items_hand']) {
  if (fs.existsSync(path.join(here, f + '.mjs'))) sets.push(Object.values(await import(`./${f}.mjs`))[0]);
}
const index = {}; let bad = 0;
for (const set of sets) for (const [id, it] of Object.entries(set)) {
  const g = it.make(), e = { thumb: it.thumb };
  for (const [layer, suf] of [['main', ''], ['back', '_back'], ['front', '_front']]) {
    const s = g.svg(layer), f = path.join(OUT, id + suf + '.svg');
    if (s) { fs.writeFileSync(f, s); if (s.length > 40000) { console.warn('大きい', id + suf, s.length); bad++; } }
    else if (fs.existsSync(f)) fs.unlinkSync(f);
    if (layer !== 'main') e[layer] = !!s;
  }
  if (it.opt.tuck) e.tuck = true;
  index[id] = e;
}
await fitThumbs();
fs.writeFileSync(path.join(OUT, 'index.json'), '{\n' + Object.entries(index).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
console.log(Object.keys(index).length, 'items', bad ? `(${bad} too large)` : '');

/** ショップ用の切り抜き枠を、実際に描かれた範囲（落ち影は除く）から決める。playwright が無ければ定義の値のまま */
async function fitThumbs() {
  let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch { console.warn('playwright が無いので thumb は手書きの値'); return; }
  const b = await pw.chromium.launch(), pg = await b.newPage();
  for (const [id, e] of Object.entries(index)) {
    const src = ['_back', '', '_front'].filter(s => s === '' || e[s.slice(1)]).map(s => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(OUT, id + s + '.svg')).toString('base64'));
    const [x0, y0, x1, y1] = await pg.evaluate(async src => {
      const c = Object.assign(document.createElement('canvas'), { width: 800, height: 1000 }), k = c.getContext('2d');
      for (const s of src) { const i = new Image(); i.src = s; await i.decode(); k.drawImage(i, 0, 0, 800, 1000); }
      const d = k.getImageData(0, 0, 800, 1000).data; let r = [800, 1000, 0, 0];
      for (let y = 0; y < 1000; y++) for (let x = 0; x < 800; x++) if (d[(y * 800 + x) * 4 + 3] > 150) r = [Math.min(r[0], x), Math.min(r[1], y), Math.max(r[2], x), Math.max(r[3], y)];
      return r;
    }, src);
    const w = Math.round(Math.max(x1 - x0, y1 - y0) * 1.16);
    e.thumb = [Math.round((x0 + x1 - w) / 2), Math.round((y0 + y1 - w) / 2), w, w];
  }
  await b.close();
}
