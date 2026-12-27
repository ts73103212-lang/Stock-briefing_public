import { Broker, type HouseRule, type ReasonTag, type Side } from './broker';
import type { DaySim } from './day';
import { calmOnEntry, calmOnExit, type CalmEvent } from './judge';
import { Rng } from './rng';
import { probUp } from './tape';
import { CONT, LOT } from './tse';

export type RivalId = 'mirai' | 'daisuke' | 'kuro' | 'frank' | 'daniele';
/** ふだんの相場に同席する3人。フランク先生とダニエレは、バトルのときだけ売買する */
export const REGULARS: RivalId[] = ['mirai', 'daisuke', 'kuro'];
export interface RivalSay { m: number; who: RivalId; act: 'buy' | 'sell' | 'short' | 'cover' | 'win' | 'lose' | 'stop'; price: number }

/** 上の3人の流儀。先の値動きは見ず、見込みが傾いた銘柄を小さく次々に回して、勝ちを積み上げる。
 *  1つに寄せない（share）、伸びたら守りを上げる（trail）、傾きが消えたらすぐ降りる（flip）。hot は、リードされたときの本気 */
interface Pro { up: number; stop: number; target: number; trail: number; risk: number; share: number; max: number; cool: number; flip: number; hold: number; from: number; till: number; lev: number; hot?: { lev: number; risk: number } }
export const PRO: Record<'frank' | 'oni' | 'daniele', Pro> = {
  frank: { up: 0.63, stop: 0.45, target: 1, trail: 0.55, risk: 0.52, share: 0.25, max: 14, cool: 28, flip: 0.46, hold: 5, from: 15, till: 300, lev: 1 },
  oni: { up: 0.62, stop: 0.4, target: 1.2, trail: 0.5, risk: 0.62, share: 0.26, max: 14, cool: 25, flip: 0.48, hold: 4, from: 12, till: 300, lev: 1, hot: { lev: 1.6, risk: 1.7 } },
  daniele: { up: 0.62, stop: 0.4, target: 1.3, trail: 0.35, risk: 0.42, share: 0.14, max: 30, cool: 8, flip: 0.5, hold: 3, from: 8, till: 305, lev: 1, hot: { lev: 3.3, risk: 1.5 } },
};
/** バトルの決まり。chase=少しでも先に行かれたら本気を出すか（鬼とダニエレ）、lead=君がどれだけ先にいるか（前の日までの分も含む円）、you=君の持ち高 */
export interface RivalRule extends HouseRule { oni?: boolean; chase?: boolean; lead?: () => number; you?: Broker }
/** 相乗り。君が1つに大きく（持ち金の big 以上）張って after 分ほどたち、自分の読みも同じ側（agree 以上）なら、君の lo〜hi 倍で同じ側に乗る。読みが off を割ったら降りる。
 *  見るのは君の持ち高とチャートだけで、結果は知らない。いつでも乗ると自分の売買がへって弱くなるので、読みが合うときに限る（測定は docs/PLAN-1.5.md） */
export const RIDE = { big: 0.35, after: 15, wait: 8, lo: 0.5, hi: 0.8, agree: 0.5, off: 0.42, till: 312 };

/** クロさんの流儀。見込みの傾きと、入る・守る・伸ばすの基準 */
export const KURO = { max: 5, gap: 20, pp: 0.64, fade: 0.55, stop: 0.5, target: 0.95, risk: 1, from: 15 };
/** 何銘柄も見る日の、1銘柄に使う資金の上限（余力に対する割合） */
const SHARE = 0.6;
/** 同じ相場を、同じ情報だけで売買する仲間。未来も脚本も見ていない */
export class Rival {
  readonly broker: Broker; says: RivalSay[] = []; calm: CalmEvent[] = []; /** その日の最大の落ち込み（元手比%） */ maxDd = 0; private peak = 0; private cool = 0; private cools: number[] = []; private n = 0;
  /** 相乗りした売買（売買の番号 → 始めた時刻と、君の何倍か）。終わったあとの「相手の売り買い」で理由を明かす */ readonly rides = new Map<number, { m: number; k: number }>(); private on: boolean[] = []; private rider: { wait: number; k: number }[] = [];
  constructor(readonly id: RivalId, readonly sim: DaySim, capital: number, /** 君が現物だけの日は、買いしかしないミライちゃんも同じ決まりで売買する */ cash = false, readonly rule: RivalRule = {}) { this.peak = capital; const K = this.pro; this.broker = new Broker(sim, capital, K ? (rule.chase && K.hot ? K.hot.lev : K.lev) : id === 'daisuke' ? 2 : 1, probUp, cash && id === 'mirai', rule); }
  private get pro(): Pro | null { return this.id === 'frank' || this.id === 'daniele' ? PRO[this.rule.oni ? 'oni' : this.id] : null; }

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
  /** 上の3人の売り買い。小さく、何度も、勝ちを積む */
  private stack(K: Pro, s: DaySim['stocks'][number], i: number, m: number) {
    const b = this.broker, p = b.pos.get(i), up = probUp(s.features());
    if (p) {
      const mv = p.side * (s.u - s.toU(p.avg)), mine = p.side > 0 ? up : 1 - up; if (m > 316 || (m - p.trade.entries[0]!.m > K.hold && mine < K.flip)) { b.close(i); return; }
      if (mv > K.trail && p.stop !== null) { const st = s.px(s.u - p.side * K.trail); if (p.side * (st - p.stop) > 0) b.setStop(i, st); } return;
    }
    if (this.n >= K.max || m < K.from || m > K.till || m < (this.cools[i] ?? 0) || Math.max(up, 1 - up) < K.up) return;
    const side: Side = up > 0.5 ? 1 : -1, hot = !!this.rule.chase && !!K.hot && (this.rule.lead?.() ?? 0) > 0, lev = hot ? K.hot!.lev : K.lev, risk = K.risk * (hot ? K.hot!.risk : 1), last = s.last, stop = s.px(s.toU(last) - side * K.stop);
    const q = Math.min(b.maxQty(i, side), Math.floor((b.equity * lev * K.share) / last / LOT) * LOT, Math.floor((b.equity * risk) / 100 / Math.max(1, Math.abs(last - stop)) / LOT) * LOT);
    if (q >= LOT) { b.order({ stock: i, side, qty: q, stop, target: s.px(s.toU(last) + side * K.target), tag: s.features().ext * side > 0.35 ? 'fade' : 'pullback' }); this.n++; this.cools[i] = m + K.cool; }
  }
  /** 君の大きな賭けに、同じ側で乗る。乗っている間は、その銘柄の自分の売買を休む */
  private ride(you: Broker, m: number) {
    if (!this.rider.length) { const r = new Rng('ride|' + this.sim.cfg.code); this.rider = this.sim.stocks.map(() => ({ wait: RIDE.after + r.int(0, RIDE.wait), k: r.range(RIDE.lo, RIDE.hi) })); }
    this.sim.stocks.forEach((s, i) => {
      if (s.quoting) return; const b = this.broker, p = you.pos.get(i), q = b.pos.get(i), up = probUp(s.features()), mine = p ? (p.side > 0 ? up : 1 - up) : 0, R = this.rider[i]!;
      if (this.on[i] && (!p || mine < RIDE.off)) { this.on[i] = false; if (q) b.close(i); return; }
      if (p && !this.on[i] && m < RIDE.till && p.qty * p.avg >= RIDE.big * you.equity && m - p.trade.entries[0]!.m >= R.wait && mine >= RIDE.agree) this.on[i] = true;
      if (!this.on[i] || !p) return; if (q && q.side !== p.side) { b.close(i); return; }
      const want = Math.floor((p.qty * R.k) / LOT) * LOT, have = q?.qty ?? 0; if (q) q.stop = q.target = null;
      if (have < want) { const n = Math.min(want - have, b.maxQty(i, p.side)); if (n >= LOT) b.order({ stock: i, side: p.side, qty: n }); } else if (have > want * 1.3) b.close(i, have - want);
      const t = b.pos.get(i)?.trade; if (t && !this.rides.has(t.id)) this.rides.set(t.id, { m, k: R.k });
    });
  }
  /** 1分が終わるたびに考える */
  think() {
    const m = this.sim.minute, b = this.broker; if (m >= CONT - 1) return;
    const K = this.pro; if (K) { if (this.rule.chase && this.rule.you) this.ride(this.rule.you, m); this.sim.stocks.forEach((s, i) => { if (!s.quoting && m >= s.openAt + 1 && !this.on[i]) this.stack(K, s, i, m); }); return; }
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
      } else if (this.id === 'kuro') {
        if (p) { const against = p.side > 0 ? up < 0.4 : up > 0.6; if (against && m - p.trade.entries[0]!.m > 12) b.close(i); else if (m > 312) b.close(i); }
        else if (this.n < KURO.max && m > KURO.from && m < 270 && m > this.cool) {
          const side: Side = up > 0.5 ? 1 : -1; const pp = Math.max(up, 1 - up); if ((f.ext * side > 0.35 && pp > KURO.fade) || pp > KURO.pp) { this.enter(i, side, KURO.stop, KURO.target, KURO.risk, f.ext * side > 0.35 ? 'fade' : 'pullback'); this.cool = m + KURO.gap; }
        }
      } else {
        if (p) { const mv = s.u - s.toU(p.avg); if (up < 0.4 || m > 314) b.close(i); else if (mv > 0.55 && p.stop !== null && p.stop < p.avg) b.setStop(i, s.px(s.toU(p.avg) + 0.02)); }
        else if (this.n < 3 && m > 18 && m < 265 && m > this.cool && up > 0.61 && f.ext > -0.2 && f.burst < 0.45) { this.enter(i, 1, 0.45, 0.9, 1, 'pullback'); this.cool = m + 40; }
      }
    });
  }
}
