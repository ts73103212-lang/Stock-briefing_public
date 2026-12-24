/** 攻略法の損得を大量対戦で確かめる: npm run balance [日数] */
import type { Difficulty } from '../src/content/types';
import { BOTS, playBot, type BotId } from '../src/engine/bots';
import { PATTERN_POOL } from '../src/engine/day';
import { internalEnv } from '../src/engine/env';
import { Rng } from '../src/engine/rng';
import { Session } from '../src/engine/session';
import { sessionReward } from '../src/game/economy';
const N = +(process.argv[2] ?? 150);
const only = process.argv[3]?.split(',');
for (const id of (Object.keys(BOTS) as BotId[]).filter(b => !only || only.includes(b))) {
  const r = new Rng('bal'); let j = 0, pnl = 0, xp = 0, bn = 0, win = 0, tr = 0; const rk: Record<string, number> = {}, q: Record<string, number> = {}, ps: number[] = [], riv: Record<string, [number, number]> = {}; const ax = [0, 0, 0, 0];
  for (let k = 0; k < N; k++) {
    const d = (1 + (k % 4)) as Difficulty; const x = new Session({ cfg: { code: 'BAL' + k, difficulty: d, patterns: [r.pick(PATTERN_POOL[d])], env: internalEnv('b' + k), capital: 3e6 }, mode: 'free', leverage: 1, coach: false });
    const s = playBot(id, x); j += s.judgement; pnl += s.pnlPct; ps.push(s.pnlPct); if (s.pnl > 0) win++; tr += s.reviews.length; const w = sessionReward(s, 1, false); xp += w.xp; bn += w.bones; rk[s.rank] = (rk[s.rank] ?? 0) + 1; q[s.quadrant] = (q[s.quadrant] ?? 0) + 1; [s.entry, s.risk, s.exit, s.discipline].forEach((v, i) => (ax[i]! += v));
    if (id === 'watcher') for (const v of x.rivalScores()) { const a = (riv[v.id] ??= [0, 0]); a[0] += v.score.judgement; a[1] += v.pnlPct; }
  }
  const sd = Math.sqrt(ps.reduce((a, v) => a + (v - pnl / N) ** 2, 0) / N);
  console.log(`${BOTS[id].padEnd(14, '　')} 判断${(j / N).toFixed(0)} [入${(ax[0]! / N).toFixed(0)} 険${(ax[1]! / N).toFixed(0)} 出${(ax[2]! / N).toFixed(0)} 律${(ax[3]! / N).toFixed(0)}] 損益${(pnl / N).toFixed(2)}%±${sd.toFixed(2)} 勝${((win / N) * 100).toFixed(0)}% 回数${(tr / N).toFixed(1)} XP${(xp / N).toFixed(0)} 骨${(bn / N).toFixed(0)}`, JSON.stringify(rk), JSON.stringify(q));
  if (id === 'watcher') console.log('  ライバル', Object.entries(riv).map(([a, v]) => `${a}: 判断${(v[0] / N).toFixed(0)} 損益${(v[1] / N).toFixed(2)}%`).join(' / '));
}
