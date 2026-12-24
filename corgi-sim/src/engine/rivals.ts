import { Broker, type ReasonTag, type Side } from './broker';
import type { DaySim } from './day';
import { calmOnEntry, calmOnExit, type CalmEvent } from './judge';
import { probUp } from './tape';
import { CONT, LOT } from './tse';

export type RivalId = 'mirai' | 'daisuke' | 'kuro';
export interface RivalSay { m: number; who: RivalId; act: 'buy' | 'sell' | 'short' | 'cover' | 'win' | 'lose' | 'stop'; price: number }

/** 同じ相場を、同じ情報だけで売買する3人。未来も脚本も見ていない */
export class Rival {
  readonly broker: Broker; says: RivalSay[] = []; calm: CalmEvent[] = []; private cool = 0; private n = 0;
  constructor(readonly id: RivalId, readonly sim: DaySim, capital: number) { this.broker = new Broker(sim, capital, 1, probUp); }

  onTick() {
    this.broker.onTick();
    for (const e of this.broker.drain()) {
      const m = Math.max(0, this.sim.minute);
      if (e.type === 'entry') this.calm.push(...calmOnEntry(this.broker, e.trade, e.entry, this.sim.stocks[e.trade.stock]!)); if (e.type === 'exit') this.calm.push(...calmOnExit(e.trade, e.exit, e.flat));
      if (e.type === 'entry') this.says.push({ m, who: this.id, act: e.trade.side > 0 ? 'buy' : 'short', price: e.entry.price });
      if (e.type === 'exit' && e.flat) this.says.push({ m, who: this.id, act: e.exit.why === 'stop' ? 'stop' : e.trade.pnl > 0 ? 'win' : 'lose', price: e.exit.price });
    }
  }
  private enter(i: number, side: Side, stopU: number, targetU: number | null, riskPct: number, tag: ReasonTag) {
    const s = this.sim.stocks[i]!, sg = s.spec.sigma, p = s.last; const stop = p * Math.exp(-side * stopU * sg), target = targetU === null ? null : p * Math.exp(side * targetU * sg);
    const q = Math.min(this.broker.maxQty(i, side), Math.max(LOT, Math.floor((this.broker.equity * riskPct) / 100 / Math.abs(p - stop) / LOT) * LOT));
    if (q >= LOT) { this.broker.order({ stock: i, side, qty: q, stop: s.px(s.toU(stop)), target: target === null ? null : s.px(s.toU(target)), tag }); this.n++; }
  }
  /** 1分が終わるたびに考える */
  think() {
    const m = this.sim.minute, b = this.broker; if (m >= CONT - 1) return;
    this.sim.stocks.forEach((s, i) => {
      if (s.quoting || m < s.openAt + 1) return; const p = b.pos.get(i), f = s.features(), up = probUp(f);
      if (this.id === 'daisuke') {
        if (p) {
          const mv = p.side * (s.u - s.toU(p.avg));
          if (mv > 0.38) b.close(i); else if (mv < -1.5) { b.close(i); this.cool = m + 25; }
          else if (mv < -0.5 && p.trade.entries.length < 3) { const q = b.maxQty(i, 1); if (q >= LOT) b.order({ stock: i, side: 1, qty: Math.min(q, p.qty), tag: 'none' }); }
        } else if (m > this.cool && this.n < 9 && m < 300) {
          const r5 = s.ret(5); const top = s.toU(s.last) > s.dayHigh - 0.06;
          if ((r5 > 0.24 && f.rvol > 0.1 && top) || r5 > 0.5) { const q = Math.floor((b.maxQty(i, 1) * 0.62) / LOT) * LOT; if (q >= LOT) { b.order({ stock: i, side: 1, qty: q, tag: 'none' }); this.n++; this.cool = m + 12; } }
        }
      } else if (this.id === 'kuro') {
        if (p) { const against = p.side > 0 ? up < 0.4 : up > 0.6; if (against && m - p.trade.entries[0]!.m > 12) b.close(i); else if (m > 312) b.close(i); }
        else if (this.n < 2 && m > 40 && m < 270 && m > this.cool) {
          const side: Side = up > 0.5 ? 1 : -1; const pp = Math.max(up, 1 - up); if ((f.ext * side > 0.35 && pp > 0.55) || pp > 0.665) { this.enter(i, side, 0.5, 0.95, 0.6, f.ext * side > 0.35 ? 'fade' : 'pullback'); this.cool = m + 45; }
        }
      } else {
        if (p) { const mv = s.u - s.toU(p.avg); if (up < 0.4 || m > 314) b.close(i); else if (mv > 0.55 && p.stop !== null && p.stop < p.avg) b.setStop(i, s.px(s.toU(p.avg) + 0.02)); }
        else if (this.n < 3 && m > 18 && m < 265 && m > this.cool && up > 0.61 && f.ext > -0.2 && f.burst < 0.45) { this.enter(i, 1, 0.45, 0.9, 1, 'pullback'); this.cool = m + 40; }
      }
    });
  }
}
