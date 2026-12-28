import { Broker, type HouseRule, type ReasonTag, type Side } from './broker';
import type { DaySim } from './day';
import { calmOnEntry, calmOnExit, type CalmEvent } from './judge';
import { Rng } from './rng';
import { dueIn } from './scenarios/report';
import { probUp } from './tape';
import { CONT, LOT, SUB } from './tse';

export type RivalId = 'mirai' | 'daisuke' | 'kuro' | 'frank' | 'daniele';
/** ふだんの相場に同席する3人。フランク先生とダニエレは、バトルのときだけ売買する */
export const REGULARS: RivalId[] = ['mirai', 'daisuke', 'kuro'];
/** 一緒に取引する仲間の席。「鬼」は、本気のフランク先生 */
export type SeatId = RivalId | 'oni';
export const SEAT_IDS: SeatId[] = ['mirai', 'daisuke', 'kuro', 'frank', 'oni', 'daniele'];
/** 一度に呼べる人数 */
export const SEATS = 3;
/** 席の人が、どの流儀で売買するか */
export const seatOf = (x: SeatId): { id: RivalId; oni: boolean } => (x === 'oni' ? { id: 'frank', oni: true } : { id: x, oni: false });
/** 約定した1回分。仲間の売り買いを、その場で画面に出すため */
export interface RivalFill { stock: number; act: 'buy' | 'sell' | 'short' | 'cover'; price: number; qty: number; /** 決済で決まった損益 */ pnl: number | null }
export interface RivalSay { m: number; who: RivalId; act: 'buy' | 'sell' | 'short' | 'cover' | 'win' | 'lose' | 'stop' | 'flat' | 'across' | 'after'; price: number }

/** 上の3人の流儀。先の値動きは見ず、見込みの傾きが強い銘柄から順に席（seats）を埋め、伸びたら守りを上げ（trail）、傾きが消えたらすぐ降りる（flip）。
 *  張り方は、勝負をゲームとして解いた答え（docs/PLAN-1.8.md）。each=1つに使う額（持ち金に対する割合）。behind=君に先を行かれたときの、本気の張り方。
 *  枠（信用の倍率・1銘柄の上限）は、いつも君と同じ */
export interface Pro { up: number; stop: number; target: number; trail: number; seats: number; each: number; max: number; cool: number; flip: number; hold: number; from: number; till: number; behind?: Partial<Pro> }
/** 1回の売買の見込み（銘柄の1日の値幅σに対する割合）。大量の対戦で測った、傾き p のときの平均の取り分 = a + b×(p−0.5) */
export const GAIN = { a: 0.07, b: 0.8 };
export const PRO: Record<'frank' | 'oni' | 'daniele', Pro> = {
  frank: { up: 0.63, stop: 0.45, target: 1, trail: 0.55, seats: 2, each: 0.28, max: 40, cool: 28, flip: 0.46, hold: 5, from: 15, till: 300 },
  oni: { up: 0.62, stop: 0.4, target: 1.2, trail: 0.5, seats: 3, each: 0.33, max: 40, cool: 25, flip: 0.48, hold: 4, from: 12, till: 300, behind: { each: 0.5, cool: 12, target: 2, trail: 0.7, stop: 0.5, flip: 0.44 } },
  daniele: { up: 0.64, stop: 0.5, target: 2, trail: 0.7, seats: 5, each: 0.4, max: 60, cool: 8, flip: 0.44, hold: 3, from: 8, till: 305, behind: { seats: 4, each: 0.5 } },
};
/** バトルの決まり。lev=信用の倍率（君と同じ）、chase=先に行かれたら張り方を変えるか（鬼とダニエレ）、lead=君がどれだけ先にいるか（前の日までの分も含む円）、you=君の持ち高 */
export interface RivalRule extends HouseRule { oni?: boolean; lev?: number; /** 張り方を比べるときの、流儀の差しかえ（tools/battle-plan.ts）と、見込みの金額を考えずに張る印 */ pro?: Pro; plain?: boolean; chase?: boolean; lead?: () => number; you?: Broker }
/** 相乗り。君が1つに大きく（1銘柄の上限の big 以上）張って after 分ほどたち、自分の読みも同じ側（agree 以上）なら、君の lo〜hi 倍で同じ側に乗る。読みが off を割ったら降りる。
 *  乗るのは自分が先にいる（君に負けていない）ときだけ、一度に1つまで。先にいる側は、同じ賭けを持てば差がひっくり返りにくい。負けている側がまねても追いつけないので、そのときは自分の売買に集中する。決算の前だけは、いつでも乗る。
 *  見るのは君の持ち高とチャートだけで、結果は知らない（測定は docs/PLAN-1.5.md と docs/PLAN-1.8.md） */
export const RIDE = { big: 0.7, after: 15, wait: 8, lo: 0.5, hi: 0.8, agree: 0.5, off: 0.42, till: 312 };

/** 決算への構え。だれも中身を知らない。out=発表の何分前に手じまう（小さくする）か、shy=何分前から新しく入らないか、keep=鬼とダニエレが残す割合。
 *  ride=君がその銘柄に大きく張っていたら、鬼とダニエレが発表の何分前から乗るか。発表の直前に張っても間に合うよう、最後の1分まで見ている */
export const EVENT = { out: { mirai: 15, kuro: 10, frank: 12, oni: 12, daniele: 10 }, shy: 30, keep: 0.34, ride: 20, wait: { mirai: 25, kuro: 3, frank: 10, oni: 5, daniele: 3 } };

/** クロさんの流儀。見込みの傾きと、入る・守る・伸ばすの基準 */
export const KURO = { max: 5, gap: 20, pp: 0.64, fade: 0.55, stop: 0.5, target: 0.95, risk: 1, from: 15 };
/** 何銘柄も見る日の、1銘柄に使う資金の上限（余力に対する割合） */
const SHARE = 0.6;
/** 同じ相場を、同じ情報だけで売買する仲間。未来も脚本も見ていない */
export class Rival {
  readonly broker: Broker; says: RivalSay[] = []; fills: RivalFill[] = []; calm: CalmEvent[] = []; /** その日の最大の落ち込み（元手比%） */ maxDd = 0; private peak = 0; private cool = 0; private cools: number[] = []; private n = 0;
  /** 相乗りした売買（売買の番号 → 始めた時刻と、君の何倍か。report は、読みではなく「決算の前に君が大きく張っていたから」乗った印）。終わったあとの「相手の売り買い」で理由を明かす */ readonly rides = new Map<number, { m: number; k: number; report?: true }>(); /** 決算の前に手じまっている最中の銘柄 */ private leaving: boolean[] = []; private trimmed: boolean[] = []; private dice?: boolean; private on: boolean[] = []; private rider: { wait: number; k: number }[] = [];
  constructor(readonly id: RivalId, readonly sim: DaySim, capital: number, /** 君が現物だけの日は、買いしかしないミライちゃんも同じ決まりで売買する */ cash = false, readonly rule: RivalRule = {}) { this.peak = capital; const K = this.pro; this.broker = new Broker(sim, capital, K ? rule.lev ?? 1 : id === 'daisuke' ? 2 : 1, probUp, cash && id === 'mirai', rule); }
  private get style(): keyof typeof EVENT.out { return this.id === 'daisuke' ? 'mirai' : this.rule.oni ? 'oni' : (this.id as 'mirai'); }
  private get pro(): Pro | null { return this.rule.pro ?? (this.id === 'frank' || this.id === 'daniele' ? PRO[this.rule.oni ? 'oni' : this.id] : null); }

  /** 1分ごとに、落ち込みを君と同じ方法で測る */
  mark() { const e = this.broker.equity; this.peak = Math.max(this.peak, e); this.maxDd = Math.max(this.maxDd, ((this.peak - e) / this.broker.capital) * 100); }
  onTick() {
    this.broker.onTick();
    for (const e of this.broker.drain()) {
      const m = Math.max(0, this.sim.minute);
      if (e.type === 'entry') this.calm.push(...calmOnEntry(this.broker, e.trade, e.entry, this.sim.stocks[e.trade.stock]!)); if (e.type === 'exit') this.calm.push(...calmOnExit(e.trade, e.exit, e.flat, this.sim.stocks[e.trade.stock]!));
      if (e.type !== 'reject') { const x = e.type === 'entry' ? e.entry : e.exit, up = e.type === 'entry' ? e.trade.side > 0 : e.trade.side < 0; this.fills.push({ stock: e.trade.stock, act: e.type === 'entry' ? (up ? 'buy' : 'short') : up ? 'cover' : 'sell', price: x.price, qty: x.qty, pnl: e.type === 'exit' ? e.exit.pnl : null }); }
      const st = this.sim.stocks[e.type === 'reject' ? 0 : e.trade.stock]!, i = st.idx, d = dueIn(st), r = st.report?.res;
      if (e.type === 'entry') this.says.push({ m, who: this.id, act: d !== null && d <= EVENT.ride ? 'across' : r && m - r.open <= 40 ? 'after' : e.trade.side > 0 ? 'buy' : 'short', price: e.entry.price });
      if (e.type === 'exit' && e.flat) { this.says.push({ m, who: this.id, act: this.leaving[i] ? 'flat' : e.exit.why === 'stop' ? 'stop' : e.trade.pnl > 0 ? 'win' : 'lose', price: e.exit.price }); this.leaving[i] = false; }
    }
  }
  /** 見比べる銘柄が多い日は、1つに資金を寄せきらず、次の好機の分を残す */
  private room(i: number, side: Side) { const q = this.broker.maxQty(i, side), n = this.sim.stocks.length; return n < 2 ? q : Math.min(q, Math.floor((this.broker.equity * this.broker.leverage * SHARE) / this.sim.stocks[i]!.last / LOT) * LOT); }
  private enter(i: number, side: Side, stopU: number, targetU: number | null, riskPct: number, tag: ReasonTag) {
    const s = this.sim.stocks[i]!, sg = s.spec.sigma, p = s.last; const stop = p * Math.exp(-side * stopU * sg), target = targetU === null ? null : p * Math.exp(side * targetU * sg);
    const q = Math.min(this.room(i, side), Math.max(LOT, Math.floor((this.broker.equity * riskPct) / 100 / Math.abs(p - stop) / LOT) * LOT));
    if (q >= LOT) { this.broker.order({ stock: i, side, qty: q, stop: s.px(s.toU(stop)), target: target === null ? null : s.px(s.toU(target)), tag }); this.n++; }
  }
  /** 決算への構え。true を返したら、その銘柄ではこの1分は何もしない */
  private brace(s: DaySim['stocks'][number], i: number, m: number): boolean {
    const b = this.broker, p = b.pos.get(i), d = dueIn(s), who = this.style, big = who === 'oni' || who === 'daniele', r = s.report?.res;
    if (d === null) return !!r && !p && m < r.open + EVENT.wait[who]; if (d > EVENT.shy) return false; if (!p) return true;
    if (d <= EVENT.out[who] && !big) { this.leaving[i] = true; b.close(i); return true; }
    if (d <= EVENT.out[who] && !this.trimmed[i]) { this.trimmed[i] = true; const keep = Math.floor((p.qty * EVENT.keep) / LOT) * LOT; if (!keep) this.leaving[i] = true; b.close(i, p.qty - keep); return true; }
    return false;
  }
  /** 儲けの見込みがいちばん大きくなる株数と、その金額（円）。大きな注文は自分で値段を動かすので、行きと帰りのすべりを引いて選ぶ */
  private best(s: DaySim['stocks'][number], i: number, side: Side, edge: number, want: number): { q: number; yen: number } {
    const b = this.broker, mu = s.last * s.spec.sigma * (GAIN.a + GAIN.b * edge), one = b.quote(i, side, LOT), top = Math.min(b.maxQty(i, side), Math.floor(want / s.last / LOT) * LOT); let r = { q: 0, yen: 0 };
    for (const f of [1, 0.8, 0.6, 0.45, 0.33, 0.24, 0.17, 0.12, 0.08, 0.05]) { const q = Math.floor((top * f) / LOT) * LOT; if (q < LOT) break; const yen = q * (mu - 2 * Math.abs(b.quote(i, side, q) - one)); if (yen > r.yen) r = { q, yen }; } return r;
  }
  /** いまの張り方。少しでも先に行かれたら、本気の張り方に変える */
  private way(): Pro { const K = this.pro!; return K.behind && this.rule.chase && (this.rule.lead?.() ?? 0) > 0 ? { ...K, ...K.behind } : K; }
  /** 上の3人の売り買い。強い所から席を埋め、何度も勝ちを積む */
  private stack(K: Pro, s: DaySim['stocks'][number], i: number, m: number) {
    const b = this.broker, p = b.pos.get(i), up = probUp(s.features());
    if (p) {
      const mv = p.side * (s.u - s.toU(p.avg)), mine = p.side > 0 ? up : 1 - up; if (m > 316 || (m - p.trade.entries[0]!.m > K.hold && mine < K.flip)) { b.close(i); return; }
      if (mv > K.trail && p.stop !== null) { const st = s.px(s.u - p.side * K.trail); if (p.side * (st - p.stop) > 0) b.setStop(i, st); } return;
    }
    if (b.pos.size >= K.seats || this.n >= K.max || m < K.from || m > K.till || m < (this.cools[i] ?? 0) || Math.max(up, 1 - up) < K.up) return;
    const side: Side = up > 0.5 ? 1 : -1, last = s.last, stop = s.px(s.toU(last) - side * K.stop), want = b.equity * K.each, q = this.rule.plain ? Math.min(b.maxQty(i, side), Math.floor(want / last / LOT) * LOT) : this.best(s, i, side, Math.abs(up - 0.5), want).q;
    if (q >= LOT) { b.order({ stock: i, side, qty: q, stop, target: s.px(s.toU(last) + side * K.target), tag: s.features().ext * side > 0.35 ? 'fade' : 'pullback' }); this.n++; this.cools[i] = m + K.cool; }
  }
  /** 君の大きな賭けに、同じ側で乗る。乗っている間は、その銘柄の自分の売買を休む */
  private ride(you: Broker, m: number) {
    if (!this.rider.length) { const r = new Rng('ride|' + this.sim.cfg.code); this.rider = this.sim.stocks.map(() => ({ wait: RIDE.after + r.int(0, RIDE.wait), k: r.range(RIDE.lo, RIDE.hi) })); }
    this.sim.stocks.forEach((s, i) => {
      if (s.quoting) return; const b = this.broker, p = you.pos.get(i), q = b.pos.get(i), up = probUp(s.features()), mine = p ? (p.side > 0 ? up : 1 - up) : 0, R = this.rider[i]!;
      // 決算の前だけは、自分の読みに関係なく乗る。君が一発で突き放そうとしても、同じ賭けを半分ほど持っている
      const d = dueIn(s), across = d !== null && d <= EVENT.ride;
      if (this.on[i] && (!p || (mine < RIDE.off && !across))) { this.on[i] = false; if (q) b.close(i); return; }
      const room = across || (!this.on.some(Boolean) && (this.rule.lead?.() ?? 0) <= 0);
      if (p && !this.on[i] && room && m < RIDE.till && p.qty * p.avg >= RIDE.big * (this.rule.cap ?? 1) * you.equity && ((across && (d <= 3 || m - p.trade.entries[0]!.m >= 2)) || (m - p.trade.entries[0]!.m >= R.wait && mine >= RIDE.agree))) this.on[i] = true;
      if (!this.on[i] || !p) return; if (q && q.side !== p.side) { b.close(i); if (!across) return; }
      const now = b.pos.get(i), want = Math.floor((p.qty * R.k) / LOT) * LOT, have = now?.qty ?? 0; if (now) now.stop = now.target = null;
      if (have < want) { const n = Math.min(want - have, b.maxQty(i, p.side)); if (n >= LOT) b.order({ stock: i, side: p.side, qty: n }); } else if (have > want * 1.3) b.close(i, have - want);
      const t = b.pos.get(i)?.trade; if (t && !this.rides.has(t.id)) this.rides.set(t.id, { m, k: R.k, ...(across ? { report: true as const } : {}) });
    });
  }
  /** 君が注文した直後。決算の発表の寸前に張ったときは、次の1分を待たずに乗る（1分の切れ目をねらっても、置いていかれない） */
  onAct() { const m = this.sim.minute; if (this.pro && this.rule.chase && this.rule.you && this.sim.sub === SUB - 1 && this.sim.stocks.some(s => dueIn(s) === 1)) this.ride(this.rule.you, m); }
  /** 1分が終わるたびに考える */
  think() {
    const m = this.sim.minute, b = this.broker; if (m >= CONT - 1) return;
    if (this.pro) { const K = this.way(); if (this.rule.chase && this.rule.you) this.ride(this.rule.you, m); const go = (s: DaySim['stocks'][number], i: number) => { if (!s.quoting && m >= s.openAt + 1 && !this.on[i] && !this.brace(s, i, m)) this.stack(K, s, i, m); };
      const L = this.sim.stocks.map((s, i) => { if (b.pos.has(i)) return { s, i, e: Infinity }; if (s.quoting) return { s, i, e: 0 }; const up = probUp(s.features()), e = Math.abs(up - 0.5); return { s, i, e: this.rule.plain ? e : e < K.up - 0.5 ? 0 : this.best(s, i, up > 0.5 ? 1 : -1, e, b.equity * K.each).yen }; }).sort((x, y) => (x.e === y.e ? x.i - y.i : y.e - x.e)); for (const { s, i } of L) go(s, i); return; }
    this.sim.stocks.forEach((s, i) => {
      if (s.quoting || m < s.openAt + 1) return; const p = b.pos.get(i), f = s.features(), up = probUp(f);
      if (this.id === 'daisuke') {
        // 決算は、ときどき全力でまたぐ。向きは、直前の勢いで決めるだけ（中身は知らない）
        const d = dueIn(s); if (d !== null && d <= 8) { this.dice ??= new Rng('dice|' + this.sim.cfg.code).chance(0.5); if (!p && this.dice && m > this.cool) { const side: Side = s.ret(20) >= 0 ? 1 : -1, q = Math.floor((b.maxQty(i, side) * (this.sim.stocks.length > 1 ? 0.5 : 0.8)) / LOT) * LOT; if (q >= LOT) { b.order({ stock: i, side, qty: q, tag: 'none' }); this.n++; } } return; }
        // 大勝ちか、大負けか。勢いに全力で乗り、遠い損切りと遠い利確で1日を賭ける
        if (p) {
          const mv = p.side * (s.u - s.toU(p.avg)); if (mv > 1.5) b.close(i); else if (mv < -1.15) { b.close(i); this.cool = m + 40; }
          else if (mv < -0.45 && p.trade.entries.length < 2) { const q = b.maxQty(i, p.side); if (q >= LOT) b.order({ stock: i, side: p.side, qty: q, tag: 'none' }); }
        } else if (m > this.cool && this.n < 2 && m < 240) {
          const r5 = s.ret(5), side: Side = r5 > 0 ? 1 : -1, edge = side > 0 ? s.toU(s.last) > s.dayHigh - 0.08 : s.toU(s.last) < s.dayLow + 0.08, feel = (side > 0 ? up : 1 - up) > 0.53;
          if (feel && ((Math.abs(r5) > 0.18 && edge) || Math.abs(r5) > 0.45 || (m > 50 && !this.n && edge))) { const q = Math.floor((b.maxQty(i, side) * (this.sim.stocks.length > 1 ? 0.5 : 0.8)) / LOT) * LOT; if (q >= LOT) { b.order({ stock: i, side, qty: q, tag: 'none' }); this.n++; this.cool = m + 20; } }
        }
      } else if (this.brace(s, i, m)) return;
      else if (this.id === 'kuro') {
        // 発表のあとの、行きすぎた反応の逆を取る。見込みが不利でなければ、いつもの半分の大きさで
        const r = s.report?.res, back = r ? (-r.dir as Side) : 1; if (!p && r && this.n < KURO.max && m > this.cool && m <= r.open + 25 && f.ext * back > 0.3 && (back > 0 ? up : 1 - up) > 0.47) { this.enter(i, back, KURO.stop, KURO.target, KURO.risk * 0.5, 'fade'); this.cool = m + KURO.gap; return; }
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
