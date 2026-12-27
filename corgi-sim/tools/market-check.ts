/**
 * 相場の作りを実測する。
 *   npx vite-node tools/market-check.ts report 1500   … 場中決算の頻度・向き・値幅と、発表前の「読み取り確率」の当たり具合
 *   npx vite-node tools/market-check.ts macro 1500    … 朝の外の条件と、業種ごとの値動きの傾き
 *   npx vite-node tools/market-check.ts growth 600    … プライムとグロースの値動き・出来高・制限到達
 *   npx vite-node tools/market-check.ts limit 1500    … ストップ高安に届いた日の割合（1日あたり）
 * 3つめの数字は開始位置。分けて同時に走らせるときに使う。
 */
import { REACT } from '../src/content/companies';
import type { Difficulty, SectorId } from '../src/content/types';
import { DaySim, PATTERN_POOL } from '../src/engine/day';
import { internalEnv } from '../src/engine/env';
import { pushOf, windsOf } from '../src/engine/macro';
import { Rng } from '../src/engine/rng';
import { reportMove } from '../src/engine/scenarios/report';
import { probUp } from '../src/engine/tape';
import { CONT } from '../src/engine/tse';

const [what = 'report', N = 600, off = 0] = [process.argv[2], +(process.argv[3] ?? 600), +(process.argv[4] ?? 0)];
const day = (tag: string, k: number, d: Difficulty, n: number) => { const code = `${tag}${d}-${k}`, r = new Rng('p' + code); return new DaySim({ code, difficulty: d, patterns: Array.from({ length: n }, () => r.pick(PATTERN_POOL[d])), env: internalEnv(code), capital: 3e6 }); };
const pct = (a: number, b: number) => `${((a / Math.max(1, b)) * 100).toFixed(1)}%±${(196 * Math.sqrt(((a / Math.max(1, b)) * (1 - a / Math.max(1, b))) / Math.max(1, b))).toFixed(1)}`;
const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / Math.max(1, x.length), q = (x: number[], p: number) => [...x].sort((a, b) => a - b)[Math.floor(p * (x.length - 1))] ?? 0;

if (what === 'report') {
  for (const d of [1, 2, 3, 4, 5] as const) for (const n of [1, 3]) { let c = 0; for (let k = off; k < off + N; k++) if (day('RP', k, d, n).stocks.some(s => s.report)) c++; console.log(`難易度${d} ${n}銘柄: 決算のある日 ${pct(c, N)}（${N}日）`); }
  let up = 0, n = 0, good = 0, gd = 0, bu = 0, halt = 0, lim = 0; const jump: number[] = [], ratio: number[] = [], vol: number[] = [], calib = new Map<string, { n: number; w: number; p: number }>();
  for (const d of [3, 4, 5] as const) for (let k = off; k < off + N; k++) {
    const t = day('RP', k, d, 3), s = t.stocks.find(x => x.report); if (!s) continue; const m = s.report!.minute, seen: [number, number, number][] = []; let exp = 0;
    t.runTo(m - 1, () => { if (t.sub === 5) { const w = m - 1 - t.minute; if (w === 0) exp = reportMove(s); if ([0, 5, 15, 30, 60, 100].includes(w)) seen.push([w, probUp(s.features()), s.u]); } }); t.runTo(9999); const r = s.report!.res!; n++;
    if (r.dir > 0) up++; if (r.good) { good++; if (r.dir < 0) gd++; } else if (r.dir > 0) bu++; if (r.open > m) halt++; const j = Math.abs(Math.log(r.to! / r.from)); jump.push(j * 100); ratio.push(j / exp);
    const b = s.bars.v, mid = (a: number, z: number) => mean(b.slice(a, z)); vol.push(mid(r.open, r.open + 5) / Math.max(1, mid(m - 15, m))); if (s.bars.h.some(x => x >= s.limitUp) || s.bars.l.some(x => x <= s.limitDown)) lim++;
    // 発表の前に見えていた確率は、そのあと値がどちらへ 0.6σ 先に動いたかと合っているか
    for (const [w, p, u] of seen) { const i0 = m - 1 - w; let hit = 0; for (let i = i0 + 1; i < CONT && !hit; i++) { const hi = s.toU(s.bars.h[i]!) - u, lo = s.toU(s.bars.l[i]!) - u; if (hi > 0.6 && lo < -0.6) hit = s.toU(s.bars.c[i]!) > u ? 1 : -1; else if (hi > 0.6) hit = 1; else if (lo < -0.6) hit = -1; } if (!hit) continue; const side = p >= 0.5 ? 1 : -1, c = calib.get(String(w)) ?? { n: 0, w: 0, p: 0 }; c.n++; c.p += Math.max(p, 1 - p); if (hit === side) c.w++; calib.set(String(w), c); }
  }
  console.log(`発表 ${n}回: 上 ${pct(up, n)} ／ 良い数字 ${pct(good, n)} ／ 良い数字で下 ${pct(gd, good)} ／ 悪い数字で上 ${pct(bu, n - good)} ／ 特別気配 ${pct(halt, n)} ／ 制限に届いた ${pct(lim, n)}`);
  console.log(`飛んだ幅: 平均 ${mean(jump).toFixed(2)}% 中央 ${q(jump, .5).toFixed(2)}% 9割 ${q(jump, .9).toFixed(2)}% 最大 ${q(jump, 1).toFixed(2)}% ／ 見込みに対して平均 ${mean(ratio).toFixed(2)}倍 9割 ${q(ratio, .9).toFixed(2)}倍 ／ 出来高 中央 ${q(vol, .5).toFixed(1)}倍`);
  for (const [w, c] of [...calib].sort((a, b) => +a[0] - +b[0])) console.log(`発表の${w}分前の読み: 平均 ${((c.p / c.n) * 100).toFixed(1)}% → 実際 ${pct(c.w, c.n)}（${c.n}回）`);
} else if (what === 'macro') {
  const by = new Map<SectorId, { up: number[]; dn: number[]; gu: number[]; gd: number[] }>(); let ok = 0, all = 0, ok2 = 0, all2 = 0;
  for (const d of [2, 3, 4, 5] as const) for (let k = off; k < off + N; k++) {
    const t = day('MC', k, d, 3); t.runTo(9999);
    for (const s of t.stocks) { const c = s.spec.company, p = pushOf(s.spec.react, t.market.macro), b = by.get(c.sector) ?? { up: [], dn: [], gu: [], gd: [] }; by.set(c.sector, b); const u = s.u, g = s.toU(s.bars.o[s.openAt]!);
      if (p > 0.2) { b.up.push(u); b.gu.push(g); } else if (p < -0.2) { b.dn.push(u); b.gd.push(g); }
      const w = windsOf(c, t.market.macro), net = w.reduce((a, x) => a + x.dir * x.size, 0); if (Math.abs(net) >= 0.25) { all++; if (u * net > 0) ok++; } if (Math.abs(net) >= 1) { all2++; if (u * net > 0) ok2++; } }
  }
  console.log(`画面に出る追い風・向かい風と、引けの向き（前日比）が合った割合: ${pct(ok, all)}（${all}銘柄日）／ 強い（1以上） ${pct(ok2, all2)}（${all2}）`);
  for (const [id, b] of by) console.log(`${id.padEnd(10)} 追い風の日 前日比 ${mean(b.up).toFixed(2)}σ 上昇 ${pct(b.up.filter(x => x > 0).length, b.up.length)}（${b.up.length}） ／ 向かい風の日 ${mean(b.dn).toFixed(2)}σ 上昇 ${pct(b.dn.filter(x => x > 0).length, b.dn.length)}（${b.dn.length}） ／ mkt ${REACT[id].mkt} own ${REACT[id].own}`);
} else if (what === 'growth') {
  const g = { prime: { rng: [] as number[], abs: [] as number[], v: [] as number[], lim: 0, n: 0, sp: [] as number[] }, growth: { rng: [] as number[], abs: [] as number[], v: [] as number[], lim: 0, n: 0, sp: [] as number[] } };
  for (const d of [2, 3, 4, 5] as const) { let c = 0; for (let k = off; k < off + N; k++) { const t = day('GR', k, d, 3); t.runTo(9999); for (const s of t.stocks) { const x = g[s.spec.company.market === 'growth' ? 'growth' : 'prime'], hi = Math.max(...s.bars.h), lo = Math.min(...s.bars.l); if (x === g.growth) c++; x.n++; x.rng.push(((hi - lo) / s.spec.prevClose) * 100); x.abs.push(Math.abs(s.last / s.spec.prevClose - 1) * 100); x.v.push((s.bars.v.reduce((a, b) => a + b, 0) * s.last) / 1e8); x.sp.push(((s.ask - s.bid) / s.last) * 100); if (hi >= s.limitUp || lo <= s.limitDown) x.lim++; } } console.log(`難易度${d}: グロースの割合 ${pct(c, N * 3)}`); }
  for (const [k, x] of Object.entries(g)) console.log(`${k}: ${x.n}銘柄日 高安の幅 中央 ${q(x.rng, .5).toFixed(1)}% 9割 ${q(x.rng, .9).toFixed(1)}% ／ 前日比の大きさ 中央 ${q(x.abs, .5).toFixed(1)}% ／ 売買代金 中央 ${q(x.v, .5).toFixed(1)}億円 ／ 売りと買いの差 中央 ${q(x.sp, .5).toFixed(2)}% ／ 制限到達 ${pct(x.lim, x.n)}`);
} else for (const n of [1, 3]) for (const d of [1, 2, 3, 4, 5] as const) {
  let up = 0, dn = 0, any = 0; const M = n === 1 ? N : Math.round(N / 3);
  for (let k = off; k < off + M; k++) { const t = day('LF', k, d, n); t.runTo(9999); const U = t.stocks.some(s => Math.max(...s.bars.h) >= s.limitUp), D = t.stocks.some(s => Math.min(...s.bars.l) <= s.limitDown); if (U) up++; if (D) dn++; if (U || D) any++; }
  console.log(`${n}銘柄 難易度${d}: 上 ${pct(up, M)} 下 ${pct(dn, M)} どちらか ${pct(any, M)}（${M}日）`);
}
