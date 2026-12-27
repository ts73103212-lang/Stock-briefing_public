/** 張り方をくらべる。同じ相場の1日に、張り方だけを変えた相手と、いろいろな売り方の挑戦者を同席させ、1日の損益（%）を並べて出す。
 *  だれが売買しても相場は変わらないので、差は張り方だけから出る。集計と、勝つ割合の計算は tools/battle-plan.py
 *  npx vite-node tools/battle-plan.ts 相手 from to 出力 [決まりの上書きjson（{"capital":1e8,"lev":2,"cap":0.5}）] */
import { appendFileSync, writeFileSync } from 'node:fs';
import { battleOf, type BattleKey } from '../src/content/battles';
import { botThink, type BotId } from '../src/engine/bots';
import { Broker } from '../src/engine/broker';
import { DaySim, PATTERN_POOL } from '../src/engine/day';
import { internalEnv } from '../src/engine/env';
import { PRO, Rival, type Pro } from '../src/engine/rivals';
import { Rng } from '../src/engine/rng';
import type { Session } from '../src/engine/session';
import { probUp } from '../src/engine/tape';

const [key, from, to, out, opt = '{}'] = process.argv.slice(2) as [BattleKey, string, string, string, string?], B = battleOf(key), N = B.stocks, base = PRO[key as 'oni'];
/** 決まり。省くと本番と同じ */
const { capital, lev, cap, try: more } = { capital: B.money!.capital, lev: B.leverage as number, cap: B.money!.cap, ...(JSON.parse(opt) as { capital?: number; lev?: number; cap?: number; try?: Record<string, Partial<Pro>> }) };
interface Plan { name: string; pro: Pro; plain?: boolean }
const P = (name: string, seats: number, each: number): Plan => ({ name, pro: { ...base, behind: undefined, seats, each, max: 99 } });
// k=同時に持つ銘柄の数（強い順に席を埋める）、plain=強い順に、決まりの中で使えるいっぱい、full=さらに値幅とすべりを見て、儲けの見込みが大きい銘柄と株数を選ぶ、half=その半分。old は 1.7.0 までの張り方（3つか5つに、小さく均等に）
const plans: Plan[] = [{ name: 'old', pro: { ...base, behind: undefined, seats: N, each: N > 3 ? 0.14 : 0.25, max: N > 3 ? 30 : 14 }, plain: true }];
for (const k of [1, 2, 3, 4, 5]) if (k <= N) { const e = Math.min(cap, lev / k); plans.push({ ...P(`k${k}/plain`, k, e), plain: true }, P(`k${k}/full`, k, e), P(`k${k}/half`, k, e / 2)); }
for (const [n, x] of Object.entries(more ?? {})) { const k = x.seats ?? N; plans.push({ name: n, pro: { ...base, behind: undefined, max: 99, seats: k, each: Math.min(cap, lev / k), ...x } }); }
const bots: { name: string; id: BotId; cap: number; lev: number }[] = (['skilled', 'ace', 'skilledw', 'acew', 'allin', 'spread', 'event', 'straddle'] as BotId[]).map(id => ({ name: id, id, cap, lev }));

const names = [...plans.map(p => p.name), ...bots.map(b => b.name)]; writeFileSync(out, JSON.stringify({ key, names, plans: plans.length }) + '\n');
for (let z = Number(from); z < Number(to); z++) { const pats = new Rng('bt|SIM' + z).shuffle(PATTERN_POOL[B.d]), rows: string[] = [];
  for (let day = 0; day < B.days; day++) {
    const code = `BT-SIM${z}-${day + 1}`, sim = new DaySim({ code, difficulty: B.d, patterns: Array.from({ length: N }, (_, i) => pats[(day * N + i) % pats.length]!), env: internalEnv(code), capital });
    const R = plans.map(p => new Rival(B.foe, sim, capital, false, { oni: key === 'oni', cap, lev, plain: p.plain, pro: { ...p.pro } })), M = bots.map(b => { const k = new Broker(sim, capital, b.lev, probUp, false, { cap: b.cap }); const x = { sim, broker: k, act(a: { k: string; o?: never; i?: number; q?: number; p?: number | null }) { if (a.k === 'order') k.order(a.o!); else if (a.k === 'close') k.close(a.i!, a.q); else if (a.k === 'stop') k.setStop(a.i!, a.p!); else if (a.k === 'target') k.setTarget(a.i!, a.p!); } }; return { b, k, x: x as unknown as Session }; });
    while (!sim.closed) { const i = sim.step(); for (const r of R) r.onTick(); for (const m of M) { m.k.onTick(); m.k.drain(); } if (i.minuteEnd) { for (const r of R) { r.think(); r.says.length = 0; } if (!i.closed) for (const m of M) for (let k = 0; k < N; k++) botThink(m.b.id, m.x, k); } }
    rows.push(JSON.stringify({ z, day, r: [...R.map(r => r.broker), ...M.map(m => m.k)].map(b => +((b.realized / b.capital) * 100).toFixed(4)), n: [...R.map(r => r.broker), ...M.map(m => m.k)].map(b => b.trades.length),
      // 1回ごとの売買の質。入ったときの見込み（賭けた向き）と、代金に対する損益%
      t: R[0]!.broker.trades.map(t => [+(t.side > 0 ? t.entries[0]!.pUp : 1 - t.entries[0]!.pUp).toFixed(3), +((t.pnl / (t.entries[0]!.price * t.maxQty)) * 100).toFixed(3)]) }));
  } appendFileSync(out, rows.join('\n') + '\n'); }
