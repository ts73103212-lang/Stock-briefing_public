/** 決まりの案を、本体を変えずに比べる道具（docs/PLAN-1.5.md の測定）。npx vite-node tools/battle-plan.ts 相手 from to '[設定,…]'。集計は battle-sum.py */
import { battleOf, type BattleKey } from '../src/content/battles';
import { battlePoints, matchOf, sumPoints, type DayPoints } from '../src/engine/battle';
import { botThink, type BotId } from '../src/engine/bots';
import { PATTERN_POOL } from '../src/engine/day';
import { internalEnv } from '../src/engine/env';
import { evaluate } from '../src/engine/evaluate';
import { PRO, Rival } from '../src/engine/rivals';
import { Rng } from '../src/engine/rng';
import { probUp } from '../src/engine/tape';
import { Session } from '../src/engine/session';
interface Cfg { n: string; cap?: number; hold?: number; chase?: boolean; carry?: boolean; loss?: number; capital?: number; tune?: any; me?: string[]; days?: number; early?: boolean; fee?: number; /** 毎日1つの銘柄で大きな発表があったとする（場中決算の代わり。上下は半々） */ event?: boolean; /** 相乗り: 君が1つに大きく（big=持ち金比）張って何分たったら、何倍で同じ側に乗るか */ ride?: { after: number; lo: number; hi: number; big: number; noStop?: boolean; /** 含み益が元手の何%を超えたら */ gain?: number; /** 自分の読みがこれ以上同じ側のときだけ */ agree?: number; /** 読みがこれを下回ったら降りる */ off?: number; /** 予定のある発表の直前に、大きな持ち高を見たら乗る */ event?: boolean } }
const [key, from, to, js] = process.argv.slice(2), B = battleOf(key as BattleKey), $ = !!B.money, C = JSON.parse(js!) as Cfg[], P0 = JSON.stringify(PRO);
function ride(rv: Rival, x: Session, R: NonNullable<Cfg['ride']>, code: string) {
  const r = new Rng('ride|' + code), on = x.sim.stocks.map(() => false), wait = x.sim.stocks.map(() => R.after + r.int(0, 8)), k = x.sim.stocks.map(() => r.range(R.lo, R.hi)), w = rv as any, stack = w.stack.bind(rv), think = rv.think.bind(rv);
  w.stack = (K: unknown, s: unknown, i: number, m: number) => { if (!on[i]) stack(K, s, i, m); };
  rv.think = () => {
    const m = x.sim.minute; x.sim.stocks.forEach((s, i) => {
      const p = x.broker.pos.get(i), up = probUp(s.features()), mine = p ? (p.side > 0 ? up : 1 - up) : 0, b = rv.broker, q = b.pos.get(i); if (s.quoting) return;
      if (on[i] && !p) { on[i] = false; if (q) b.close(i); return; }
      if (p && !on[i] && m < 312 && p.qty * p.avg >= R.big * x.broker.equity && m - p.trade.entries[0]!.m >= wait[i]! && !(R.noStop && p.stop !== null) && (R.gain === undefined || (p.side * (s.last - p.avg) * p.qty) / x.broker.capital >= R.gain / 100) && mine >= (R.agree ?? 0)) { on[i] = true; rides++; }
      const near = R.event && (x as any).ev?.k === i && m >= (x as any).ev.at - 3 && m < (x as any).ev.at + 25; if (on[i] && !near && mine < (R.off ?? 0)) { on[i] = false; if (q) b.close(i); return; } const E = (x as any).ev as { k: number; at: number } | undefined; if (R.event && E && E.k === i && p && m >= E.at - 3 && m < E.at + 25 && p.qty * p.avg >= R.big * x.broker.equity) on[i] = true; if (!on[i] || !p) return; const want = Math.floor((p.qty * k[i]!) / 100) * 100;
      if (q && q.side !== p.side) { b.close(i); return; } const have = q?.qty ?? 0; if (q) q.stop = q.target = null;
      if (have < want) { const n = Math.min(want - have, b.maxQty(i, p.side)); if (n >= 100) b.order({ stock: i, side: p.side, qty: n }); } else if (have > want * 1.3) b.close(i, have - want);
    }); think();
  };
}
let rides = 0;
const base = B.money?.capital ?? 3e6;
for (let z = +from!; z < +to!; z++) for (const c of C) for (const id of c.me ?? ['skilled', 'ace', 'allin', 'spread', 'grab']) {
  Object.assign(PRO, JSON.parse(P0)); if (c.tune) { const t = c.tune, K = (PRO as any)[key!]; Object.assign(K, t, t.hot ? { hot: { ...K.hot, ...t.hot } } : {}); }
  const D = c.days ?? B.days; const me: DayPoints[] = [], foe: DayPoints[] = [], pats = new Rng('bt|SIM' + z).shuffle(PATTERN_POOL[B.d]); let a = 0, b = 0, M = c.capital ?? base, F = M, lead1 = 0; rides = 0;
  for (let day = 0; day < D; day++) {
    const code = `BT-SIM${z}-${day + 1}`, L = sumPoints(me) - sumPoints(foe), cap = c.carry ? Math.max(1e5, M) : c.capital ?? base, fc = c.carry ? Math.max(1e5, F) : c.capital ?? base;
    const rule = $ ? { ...(c.cap ? { cap: c.cap } : {}), ...(c.hold ? { hold: c.hold } : {}) } : undefined;
    const x = new Session({ cfg: { code, difficulty: B.d, patterns: Array.from({ length: B.stocks }, (_, i) => pats[(day * B.stocks + i) % pats.length]!), env: internalEnv(code), capital: cap }, mode: 'battle', leverage: B.leverage, coach: false, ...(B.short ? {} : { cash: true }), battle: { foe: B.foe, day, days: D, key: B.key, short: B.short, ...($ ? { money: true, rule, chase: !!c.chase, lead: L } : {}) } } as any);
    const rv = new Rival(B.foe, x.sim, fc, !B.short, { oni: B.key === 'oni', ...rule, chase: $ && !!c.chase, lead: () => { const v = L + (x.broker.equity - cap) - (rv.broker.equity - fc); return c.early && v > 0 ? v + 0.005 * fc : v; } }); (x.rivals as Rival[])[0] = rv; if (c.ride) ride(rv, x, c.ride, code);
    const bot = (id === 'grab' ? (L > 0 ? 'watcher' : 'allin') : id === 'grabS' ? (L > 0 ? 'watcher' : 'skilled') : id) as BotId; let dead = false, dr = false;
    if (c.event) { const r = new Rng('ev|' + code), P = (x.sim as any).plan, ev = { k: r.int(0, B.stocks - 1), at: r.pick([120, 180, 240]), dir: r.chance(0.5) ? 1 : -1 }; P.ir = ev; (x as any).ev = ev; }
    while (!x.sim.closed) { const i = x.tick(); if (i.minuteEnd && !i.closed) { if (id === 'event') { const ev = (x as any).ev, s = x.sim.stocks[ev.k]!; if (x.sim.minute === ev.at - 5 && !s.quoting) { const side = new Rng('go|' + code).chance(0.5) ? 1 : -1, q = x.broker.maxQty(ev.k, side); if (q >= 100) x.act({ k: 'order', o: { stock: ev.k, side, qty: q } }); } }
      else if (!dead) for (let k = 0; k < x.sim.stocks.length; k++) botThink(bot, x, k);
      if (c.loss) { if (!dead && x.broker.equity - cap < -c.loss * cap) { dead = true; } if (dead) for (const k of [...x.broker.pos.keys()]) x.broker.close(k); if (!dr && rv.broker.equity - fc < -c.loss * fc) { dr = true; rv.think = () => {}; } if (dr) for (const k of [...rv.broker.pos.keys()]) rv.broker.close(k); } } x.events.length = 0; }
    const rs = evaluate(rv.broker, rv.calm, x.sim.stocks, rv.maxDd); me.push(battlePoints(x.result(), $)); foe.push(battlePoints(rs, $)); a += x.broker.trades.length; b += rv.broker.trades.length; const tax = (c.fee ?? 0) * x.broker.trades.filter(t => t.exits.some(e => e.why === 'close')).length; if (tax) { const l = me[me.length - 1]! as any; l.total -= tax; l.profit = (l.profit ?? 0) - tax; } M = cap + x.broker.realized - tax; F = fc + rv.broker.realized; if (!day) lead1 = me[0]!.total - foe[0]!.total;
  }
  console.log(`${c.n}|${id}`, matchOf(me, foe), Math.round(sumPoints(me)), Math.round(sumPoints(foe)), (a / D).toFixed(1), (b / D).toFixed(1), lead1 > 0 ? 1 : 0, (rides / D).toFixed(2));
}
