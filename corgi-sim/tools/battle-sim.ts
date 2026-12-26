/** バトルの強さの確認。npx vite-node tools/battle-sim.ts [難易度] [日数] [銘柄数] [信用倍率] */
import { battlePoints } from '../src/engine/battle';
import { playBot, type BotId } from '../src/engine/bots';
import { PATTERN_POOL } from '../src/engine/day';
import { internalEnv } from '../src/engine/env';
import { Rng } from '../src/engine/rng';
import { Session } from '../src/engine/session';
import type { Difficulty } from '../src/content/types';

const d = Number(process.argv[2] ?? 3) as Difficulty, N = Number(process.argv[3] ?? 60), K = Number(process.argv[4] ?? 1), LV = Number(process.argv[5] ?? 1), WHO = ['mirai', 'daisuke', 'kuro', 'frank', 'oni', 'daniele'] as const, ME: BotId[] = ['textbook', 'patient', 'watcher', 'yolo', 'nanpin', 'random', 'randomStop'];
const T: Record<string, { t: number[]; p: number[]; j: number[]; n: number[] }> = {}; const add = (k: string, s: Session['result'] extends () => infer R ? R : never, n: number) => { const b = battlePoints(s), r = (T[k] ??= { t: [], p: [], j: [], n: [] }); r.t.push(b.total); r.p.push(s.pnlPct); r.j.push(b.judge); r.n.push(n); };
for (let i = 0; i < N; i++) { const code = `BT${d}-${i}`, cfg = { code, difficulty: d, patterns: new Rng(code).shuffle(PATTERN_POOL[d]).slice(0, K), env: internalEnv(code), capital: 3_000_000 };
  for (const foe of WHO) { const x = new Session({ cfg, mode: 'battle', leverage: 1, coach: false, battle: { foe: foe === 'oni' ? 'frank' : foe, day: 0, days: 1, key: foe, short: true } }); while (!x.sim.closed) { x.tick(); x.events.length = 0; } const r = x.rivalScores()[0]!; add(foe, r.score, r.trades); }
  for (const m of ME) { const x = new Session({ cfg, mode: 'free', leverage: LV, coach: false }); playBot(m, x); add('*' + m, x.result(), x.broker.trades.length); } }
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length, q = (a: number[], k: number) => [...a].sort((x, y) => x - y)[Math.floor(a.length * k)]!;
for (const [k, r] of Object.entries(T)) console.log(`d${d} ${k.padEnd(11)} 点${avg(r.t).toFixed(0).padStart(4)}  損益 平均${avg(r.p).toFixed(2).padStart(6)}%  10%点${q(r.p, 0.1).toFixed(1).padStart(5)} 中央${q(r.p, 0.5).toFixed(1).padStart(5)} 90%点${q(r.p, 0.9).toFixed(1).padStart(5)}  判断${avg(r.j).toFixed(0).padStart(3)}  回数${avg(r.n).toFixed(1)}`);
const DAYS: Record<string, number> = { mirai: 3, daisuke: 3, kuro: 4, frank: 4, oni: 4, daniele: 5 }; const R = new Rng('match'); for (const m of ME) console.log(`d${d} *${m.padEnd(10)} 勝率 ` + WHO.map(w => { let k = 0; const M = 2000, n = DAYS[w]!; for (let z = 0; z < M; z++) { let a = 0, b = 0; for (let y = 0; y < n; y++) { const i = Math.floor(R.next() * N); a += T['*' + m]!.t[i]!; b += T[w]!.t[i]!; } if (a > b) k++; } return `${w} ${Math.round((100 * k) / M)}%`; }).join('  '));
