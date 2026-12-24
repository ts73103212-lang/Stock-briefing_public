/** 値動きの見本帳を作る開発用ツール: vite-node tools/gallery.ts <出力html> [型ID,...] [難易度] [本数] */
import { writeFileSync } from 'node:fs';
import { PATTERN_IDS, type Difficulty, type PatternId } from '../src/content/types';
import { DaySim } from '../src/engine/day';
import { internalEnv } from '../src/engine/env';

const [out = '/tmp/gallery.html', ids = '', diff = '2', count = '3'] = process.argv.slice(2);
const list = (ids && ids !== 'all' ? ids.split(',') : [...PATTERN_IDS]) as PatternId[];
let html = '<body style="margin:0;background:#0a1428;color:#cdd;font:11px sans-serif;display:flex;flex-wrap:wrap;gap:6px;padding:6px">';
for (const id of list) for (let k = 0; k < +count; k++) {
  const d = new DaySim({ code: `G${k}-${id}`, difficulty: +diff as Difficulty, patterns: [id], env: internalEnv('g' + k), capital: 3e6 });
  d.runTo(999); const s = d.stocks[0]!, b = s.bars, W = 460, H = 200, n5 = 5;
  const bars: number[][] = []; for (let i = 0; i < b.c.length; i += n5) { const j = Math.min(b.c.length, i + n5); bars.push([b.o[i]!, Math.max(...b.h.slice(i, j)), Math.min(...b.l.slice(i, j)), b.c[j - 1]!, b.v.slice(i, j).reduce((a, c) => a + c, 0), i]); }
  const hi = Math.max(...b.h, s.spec.prevClose), lo = Math.min(...b.l, s.spec.prevClose), Y = (p: number) => 14 + (1 - (p - lo) / (hi - lo)) * 140, X = (i: number) => (i / 326) * W, vm = Math.max(...bars.map(x => x[4]!));
  let g = `<line x1=0 x2=${W} y1=${Y(s.spec.prevClose)} y2=${Y(s.spec.prevClose)} stroke="#567" stroke-dasharray=3 />`;
  for (const [o, h, l, c, v, i] of bars as [number, number, number, number, number, number][]) { const col = c >= o ? '#ff6b6b' : '#4aa8ff', x = X(i + 2.5); g += `<line x1=${x} x2=${x} y1=${Y(h)} y2=${Y(l)} stroke="${col}"/><rect x=${x - 2.4} width=4.8 y=${Math.min(Y(o), Y(c))} height=${Math.max(1, Math.abs(Y(o) - Y(c)))} fill="${col}"/><rect x=${x - 2.4} width=4.8 y=${H - (v / vm) * 36} height=${(v / vm) * 36} fill="${col}88"/>`; }
  g += `<polyline fill=none stroke="#e9c46a" points="${s.vwap.map((p, i) => `${X(i)},${Y(p)}`).join(' ')}"/>`;
  const ix = d.market.bars.c, ih = Math.max(...ix), il = Math.min(...ix); g += `<polyline fill=none stroke="#ffffff44" points="${ix.map((p, i) => `${X(i)},${20 + (1 - (p - il) / (ih - il)) * 50}`).join(' ')}"/>`;
  for (const q of s.decisions) g += `<circle cx=${X(q.minute)} cy=${Y(q.price)} r=4 fill="${q.ok ? '#7f7' : '#f7a'}"><title>${q.question} p=${q.p.toFixed(2)}</title></circle>`;
  html += `<div><b>${id}</b> #${k} σ${(s.spec.sigma * 100).toFixed(1)}% gap${s.spec.setup.gap.toFixed(2)} 終値${s.last} (${((s.last / s.spec.prevClose - 1) * 100).toFixed(1)}%) [${s.decisions.map(q => (q.p * 100).toFixed(0) + (q.ok ? '○' : '×')).join(' ')}]<br><svg width=${W} height=${H} style="background:#0f1e3c">${g}</svg></div>`;
}
writeFileSync(out, html);
