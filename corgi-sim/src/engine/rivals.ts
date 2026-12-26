import { Broker, type ReasonTag, type Side } from './broker';
import type { DaySim } from './day';
import { calmOnEntry, calmOnExit, type CalmEvent } from './judge';
import { probUp } from './tape';
import { CONT, LOT } from './tse';

export type RivalId = 'mirai' | 'daisuke' | 'kuro' | 'frank' | 'daniele';
/** ふだんの相場に同席する3人。フランク先生とダニエレは、バトルのときだけ売買する */
export const REGULARS: RivalId[] = ['mirai', 'daisuke', 'kuro'];
export interface RivalSay { m: number; who: RivalId; act: 'buy' | 'sell' | 'short' | 'cover' | 'win' | 'lose' | 'stop'; price: number }

/** 強い2人の流儀。見込みの傾きと、入る・守る・伸ばすの基準だけが違う */
interface Pro { up: number; stop: number; target: number; risk: number; max: number; flip: number; from: number; trail: number; ext: number }
export const PRO: Record<'frank' | 'oni' | 'daniele', Pro> = {
  frank: { up: 0.62, stop: 0.45, target: 1, risk: 1, max: 3, flip: 0.42, from: 14, trail: 0.55, ext: 0.6 },
  oni: { up: 0.63, stop: 0.44, target: 1.4, risk: 1.8, max: 4, flip: 0.42, from: 10, trail: 0.65, ext: 0.6 },
  daniele: { up: 0.62, stop: 0.42, target: 1.3, risk: 1.2, max: 4, flip: 0.42, from: 10, trail: 0.6, ext: 0.6 },
};

/** 何銘柄も見る日の、1銘柄に使う資金の上限（余力に対する割合）と、1銘柄ふえるごとに増える売買の回数 */
const SHARE = 0.6, MORE = 0.5;
/** 同じ相場を、同じ情報だけで売買する仲間。未来も脚本も見ていない */
export class Rival {
  readonly broker: Broker; says: RivalSay[] = []; calm: CalmEvent[] = []; /** その日の最大の落ち込み（元手比%） */ maxDd = 0; private peak = 0; private cool = 0; private n = 0;
  constructor(readonly id: RivalId, readonly sim: DaySim, capital: number, /** 君が現物だけの日は、買いしかしないミライちゃんも同じ決まりで売買する */ cash = false, /** フランク先生の本気モード */ readonly oni = false) { this.peak = capital; this.broker = new Broker(sim, capital, id === 'daisuke' || id === 'daniele' ? 2 : 1, probUp, cash && id === 'mirai'); }

  /** 1分ごとに、落ち込みを君と同じ方法で測る */
  mark() { const e = this.broker.equity; this.peak = Math.max(this.peak, e); this.maxDd = Math.max(this.maxDd, ((this.peak - e) / this.broker.capital) * 100); }
  onTick() {
    this.broker.onTick();
    for (const e of this.broker.drain()) {
      const m = Math.max(0, this.sim.minute);
      if (e.type === 'entry') this.calm.push(...calmOnEntry(this.broker, e.trade, e.entry, this.sim.stocks[e.trade.stock]!)); if (e.type === 'exit') this.calm.push(...calmOnExit(e.trade, e.exit, e.flat, this.sim.stocks[e.trade.stock]!));
      if (e.type === 'entry') this.says.push({ m, who: this.id, act: e.trade.side > 0 ? 'buy' : 'short', price: e.entry.price });
      if (e.type === 'exit' && e.flat) this.says.push({ m, who: this.id, act: e.exit.why === 'stop' ? 'stop' : e.trade.pnl > 0 ? 'win' : 'lose', price: e.exit.price });
    }
  }
  /** 見比べる銘柄が多い日は、1つに資金を寄せきらず、次の好機の分を残す */
  private room(i: number, side: Side) { const q = this.broker.maxQty(i, side), n = this.sim.stocks.length; return n < 2 ? q : Math.min(q, Math.floor((this.broker.equity * this.broker.leverage * SHARE) / this.sim.stocks[i]!.last / LOT) * LOT); }
  private enter(i: number, side: Side, stopU: number, targetU: number | null, riskPct: number, tag: ReasonTag) {
    const s = this.sim.stocks[i]!, sg = s.spec.sigma, p = s.last; const stop = p * Math.exp(-side * stopU * sg), target = targetU === null ? null : p * Math.exp(side * targetU * sg);
    const q = Math.min(this.room(i, side), Math.max(LOT, Math.floor((this.broker.equity * riskPct) / 100 / Math.abs(p - stop) / LOT) * LOT));
    if (q >= LOT) { this.broker.order({ stock: i, side, qty: q, stop: s.px(s.toU(stop)), target: target === null ? null : s.px(s.toU(target)), tag }); this.n++; }
  }
  /** 1分が終わるたびに考える */
  think() {
    const m = this.sim.minute, b = this.broker; if (m >= CONT - 1) return;
    this.sim.stocks.forEach((s, i) => {
      if (s.quoting || m < s.openAt + 1) return; const p = b.pos.get(i), f = s.features(), up = probUp(f);
      if (this.id === 'daisuke') {
        // 大勝ちか、大負けか。勢いに全力で乗り、遠い損切りと遠い利確で1日を賭ける
        if (p) {
          const mv = p.side * (s.u - s.toU(p.avg)); if (mv > 1.5) b.close(i); else if (mv < -1.15) { b.close(i); this.cool = m + 40; }
          else if (mv < -0.45 && p.trade.entries.length < 2) { const q = b.maxQty(i, p.side); if (q >= LOT) b.order({ stock: i, side: p.side, qty: q, tag: 'none' }); }
        } else if (m > this.cool && this.n < 2 && m < 240) {
          const r5 = s.ret(5), side: Side = r5 > 0 ? 1 : -1, edge = side > 0 ? s.toU(s.last) > s.dayHigh - 0.08 : s.toU(s.last) < s.dayLow + 0.08, feel = (side > 0 ? up : 1 - up) > 0.53;
          if (feel && ((Math.abs(r5) > 0.18 && edge) || Math.abs(r5) > 0.45 || (m > 50 && !this.n && edge))) { const q = Math.floor((b.maxQty(i, side) * (this.sim.stocks.length > 1 ? 0.5 : 0.8)) / LOT) * LOT; if (q >= LOT) { b.order({ stock: i, side, qty: q, tag: 'none' }); this.n++; this.cool = m + 20; } }
        }
      } else if (this.id === 'frank' || this.id === 'daniele') {
        const K = PRO[this.oni ? 'oni' : this.id];
        if (p) {
          const mv = p.side * (s.u - s.toU(p.avg)), mine = p.side > 0 ? up : 1 - up, held = m - p.trade.entries[0]!.m;
          if (m > 316 || (held > 10 && mine < K.flip)) b.close(i);
          else if (mv > K.trail && p.stop !== null) { const st = s.px(s.u - p.side * K.trail), be = s.px(s.toU(p.avg) + p.side * 0.03), to = p.side > 0 ? Math.max(st, be) : Math.min(st, be); if (p.side * (to - p.stop) > 0) b.setStop(i, to); }
        } else if (this.n < K.max + MORE * (this.sim.stocks.length - 1) && m >= K.from && m < 285 && m > this.cool) {
          const side: Side = up > 0.5 ? 1 : -1; if (Math.max(up, 1 - up) > K.up && f.burst < K.ext) { this.enter(i, side, K.stop, K.target, K.risk, f.ext * side > 0.35 ? 'fade' : 'pullback'); this.cool = m + 22; }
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
