/** 決まりの案を、本体を変えずに比べる道具（docs/PLAN-1.5.md の測定）。npx vite-node tools/battle-plan.ts 相手 from to '[設定,…]'。集計は battle-sum.py */
import { battleOf, type BattleKey } from '../src/content/battles';
import { battlePoints, matchOf, sumPoints, type DayPoints } from '../src/engine/battle';
import { botThink, type BotId } from '../src/engine/bots';
import { PATTERN_POOL } from '../src/engine/day';
import { internalEnv } from '../src/engine/env';
import { evaluate } from '../src/engine/evaluate';
import { PRO, Rival } from '../src/engine/rivals';
import { Rng } from '../src/engine/rng';
import { Session } from '../src/engine/session';
interface Cfg { n: string; cap?: number; hold?: number; chase?: boolean; carry?: boolean; loss?: number; capital?: number; tune?: any; me?: string[]; days?: number; early?: boolean; fee?: number }
const [key, from, to, js] = process.argv.slice(2), B = battleOf(key as BattleKey), $ = !!B.money, C = JSON.parse(js!) as Cfg[], P0 = JSON.stringify(PRO);
const base = B.money?.capital ?? 3e6;
for (let z = +from!; z < +to!; z++) for (const c of C) for (const id of c.me ?? ['skilled', 'ace', 'allin', 'spread', 'grab']) {
  Object.assign(PRO, JSON.parse(P0)); if (c.tune) { const t = c.tune, K = (PRO as any)[key!]; Object.assign(K, t, t.hot ? { hot: { ...K.hot, ...t.hot } } : {}); }
  const D = c.days ?? B.days; const me: DayPoints[] = [], foe: DayPoints[] = [], pats = new Rng('bt|SIM' + z).shuffle(PATTERN_POOL[B.d]); let a = 0, b = 0, M = c.capital ?? base, F = M, lead1 = 0;
  for (let day = 0; day < D; day++) {
    const code = `BT-SIM${z}-${day + 1}`, L = sumPoints(me) - sumPoints(foe), cap = c.carry ? Math.max(1e5, M) : c.capital ?? base, fc = c.carry ? Math.max(1e5, F) : c.capital ?? base;
    const rule = $ ? { ...(c.cap ? { cap: c.cap } : {}), ...(c.hold ? { hold: c.hold } : {}) } : undefined;
    const x = new Session({ cfg: { code, difficulty: B.d, patterns: Array.from({ length: B.stocks }, (_, i) => pats[(day * B.stocks + i) % pats.length]!), env: internalEnv(code), capital: cap }, mode: 'battle', leverage: B.leverage, coach: false, ...(B.short ? {} : { cash: true }), battle: { foe: B.foe, day, days: D, key: B.key, short: B.short, ...($ ? { money: true, rule, chase: !!c.chase, lead: L } : {}) } } as any);
    const rv = new Rival(B.foe, x.sim, fc, !B.short, { oni: B.key === 'oni', ...rule, chase: $ && !!c.chase, lead: () => { const v = L + (x.broker.equity - cap) - (rv.broker.equity - fc); return c.early && v > 0 ? v + 0.005 * fc : v; } }); (x.rivals as Rival[])[0] = rv;
    const bot = (id === 'grab' ? (L > 0 ? 'watcher' : 'allin') : id === 'grabS' ? (L > 0 ? 'watcher' : 'skilled') : id) as BotId; let dead = false, dr = false;
    while (!x.sim.closed) { const i = x.tick(); if (i.minuteEnd && !i.closed) { if (!dead) for (let k = 0; k < x.sim.stocks.length; k++) botThink(bot, x, k);
      if (c.loss) { if (!dead && x.broker.equity - cap < -c.loss * cap) { dead = true; } if (dead) for (const k of [...x.broker.pos.keys()]) x.broker.close(k); if (!dr && rv.broker.equity - fc < -c.loss * fc) { dr = true; rv.think = () => {}; } if (dr) for (const k of [...rv.broker.pos.keys()]) rv.broker.close(k); } } x.events.length = 0; }
    const rs = evaluate(rv.broker, rv.calm, x.sim.stocks, rv.maxDd); me.push(battlePoints(x.result(), $)); foe.push(battlePoints(rs, $)); a += x.broker.trades.length; b += rv.broker.trades.length; const tax = (c.fee ?? 0) * x.broker.trades.filter(t => t.exits.some(e => e.why === 'close')).length; if (tax) { const l = me[me.length - 1]! as any; l.total -= tax; l.profit = (l.profit ?? 0) - tax; } M = cap + x.broker.realized - tax; F = fc + rv.broker.realized; if (!day) lead1 = me[0]!.total - foe[0]!.total;
  }
  console.log(`${c.n}|${id}`, matchOf(me, foe), Math.round(sumPoints(me)), Math.round(sumPoints(foe)), (a / D).toFixed(1), (b / D).toFixed(1), lead1 > 0 ? 1 : 0);
}
