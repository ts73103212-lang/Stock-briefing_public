/** 読み取り確率の校正: npm run calibrate。何千日ぶんもの架空相場から「手がかり→その後の向き」を学習する */
import { writeFileSync } from 'node:fs';
import type { Difficulty } from '../src/content/types';
import { DaySim, PATTERN_POOL } from '../src/engine/day';
import { internalEnv } from '../src/engine/env';
import { Rng } from '../src/engine/rng';
import { FEATURES } from '../src/engine/types';

const N = +(process.argv[2] ?? 3000), keys = [...FEATURES, 'marketMa', 'gap'] as string[], B = 0.45, H = 100, skip = new Set(['mom', 'squeeze', 'marketMa', 'gap']);
const X: number[][] = [], Y: number[] = [], D: number[] = []; const r = new Rng('calib');
for (let k = 0; k < N; k++) {
  const d = (1 + (k % 5)) as Difficulty; const day = new DaySim({ code: `CAL${k}`, difficulty: d, patterns: [r.pick(PATTERN_POOL[d])], env: internalEnv('c' + k), capital: 3e6 }); const s = day.stocks[0]!;
  const at = new Set(Array.from({ length: 6 }, () => r.int(6, 285))); const snap: [number, number[], number][] = [];
  day.runTo(999, () => { if (day.sub === 5 && at.has(day.minute) && !s.quoting) { const f = s.features(); const w = 1 - f.due; /* 決算を待つ銘柄は、tape.ts と同じように手がかりを割り引く */ snap.push([day.minute, [...FEATURES.map(k2 => f[k2] * w), f.market * f.ma * w, f.gap * w], s.toU(s.last)]); } });
  for (const [m, x, u0] of snap) {
    let y = -1; const end = Math.min(325, m + H);
    for (let i = m + 1; i <= end; i++) { const hi = s.toU(s.bars.h[i]!), lo = s.toU(s.bars.l[i]!); if (hi >= u0 + B && lo > u0 - B) { y = 1; break; } if (lo <= u0 - B && hi < u0 + B) { y = 0; break; } }
    if (y < 0) { const e = s.toU(s.bars.c[end]!) - u0; if (Math.abs(e) < 0.12) continue; y = e > 0 ? 1 : 0; }
    X.push(x); Y.push(y); D.push(d);
  }
}
const n = X.length, cut = Math.floor(n * 0.8), w = keys.map(() => 0); let b = 0;
for (let it = 0; it < 500; it++) {
  const g = keys.map(() => 0); let gb = 0;
  for (let i = 0; i < cut; i++) { let z = b; const x = X[i]!; for (let j = 0; j < w.length; j++) z += w[j]! * x[j]!; const e = 1 / (1 + Math.exp(-z)) - Y[i]!; gb += e; for (let j = 0; j < w.length; j++) g[j]! += e * x[j]!; }
  b -= (1.2 * gb) / cut; for (let j = 0; j < w.length; j++) w[j] = skip.has(keys[j]!) ? 0 : Math.max(0, w[j]! - 1.2 * (g[j]! / cut + 0.0015 * w[j]!)); // 負の重みは使わない（初心者に説明できる向きだけにする）
}
const pred = (x: number[]) => 1 / (1 + Math.exp(-(b + x.reduce((a, v, j) => a + v * w[j]!, 0))));
const te = X.slice(cut).map((x, i) => [pred(x), Y[cut + i]!, D[cut + i]!] as const);
const auc = (t: typeof te) => { const s = t.slice().sort((a, c) => a[0] - c[0]); let rank = 0, pos = 0; s.forEach((v, i) => { if (v[1]) { rank += i + 1; pos++; } }); return (rank - (pos * (pos + 1)) / 2) / (pos * (s.length - pos)); };
console.log(`標本 ${n} / 検証AUC ${auc(te).toFixed(3)} / 難易度別`, [1, 2, 3, 4, 5].map(d => auc(te.filter(t => t[2] === d)).toFixed(3)).join(' '));
for (let q = 0; q < 10; q++) { const s = te.slice().sort((a, c) => a[0] - c[0]); const seg = s.slice(Math.floor((q * s.length) / 10), Math.floor(((q + 1) * s.length) / 10)); console.log(`予測 ${(seg.reduce((a, v) => a + v[0], 0) / seg.length).toFixed(2)} → 実際 ${(seg.reduce((a, v) => a + v[1], 0) / seg.length).toFixed(2)}`); }
console.log(keys.map((k, j) => `${k}:${w[j]!.toFixed(2)}`).join('  '), 'bias', b.toFixed(3));
if (!process.argv.includes('--dry')) writeFileSync(new URL('../src/engine/tapeWeights.ts', import.meta.url), `/** tools/calibrate.ts が書き出す。手で編集しない */\nexport const TAPE_BIAS = 0;\nexport const TAPE_WEIGHTS: Record<string, number> = ${JSON.stringify(Object.fromEntries(keys.map((k, j) => [k, Math.round(w[j]! * 1000) / 1000])), null, 2)};\n`);
