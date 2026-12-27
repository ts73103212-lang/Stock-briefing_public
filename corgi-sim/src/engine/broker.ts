import type { DaySim } from './day';
import type { StockSim } from './stock';
import { CONT, LOT, roundTick, volumeShape } from './tse';
import type { Features } from './types';

export type Side = 1 | -1;
export type ExitWhy = 'manual' | 'stop' | 'target' | 'close' | 'time';
/** 損益だけの勝負の決まり。cap=1つの銘柄に使える割合の上限、hold=1つの建玉を持てる長さ（分。昼休みは数えない） */
export interface HouseRule { cap?: number; hold?: number }
export type ReasonTag = 'breakout' | 'pullback' | 'rebound' | 'fade' | 'news' | 'none';
export const TAG_NAME: Record<ReasonTag, string> = { breakout: 'ブレイク', pullback: '押し目・戻り', rebound: '反発ねらい', fade: '逆張り', news: '材料', none: 'なんとなく' };

/** 上限の言い方。0.5 → 「持ち金の半分」 */
export const CAP_NAME = (c: number) => (c === 0.5 ? '持ち金の半分' : `持ち金の${Math.round(1 / c)}分の1`);

export interface Fill { m: number; price: number; qty: number }
export interface Entry extends Fill { feat: Features; pUp: number; add: boolean; losing: boolean; tag: ReasonTag | null; stop: number | null; target: number | null; equity: number; /** 待って約定した指値か / 入った時点で見えていた、次の節目までの距離 */ limit: boolean; room: number }
export interface Exit extends Fill { why: ExitWhy; feat: Features; pnl: number }
export interface Trade {
  id: number; stock: number; side: Side; entries: Entry[]; exits: Exit[];
  stop0: number | null; target0: number | null; tag: ReasonTag | null; /** 1株あたりの想定損失。注文のときに画面で見えていた幅 */ risk0: number | null;
  stopMoves: { m: number; from: number | null; to: number | null; worse: boolean }[];
  pnl: number; best: number; worst: number; bestM: number; worstM: number; maxQty: number; open: boolean; limitEntry: boolean;
}
export interface Position { stock: number; side: Side; qty: number; avg: number; stop: number | null; target: number | null; trade: Trade }
export interface Pending { id: number; stock: number; side: Side; qty: number; price: number | null; stop: number | null; target: number | null; tag: ReasonTag | null; m: number; /** 注文を出したときの値段 / 約定まで待ったか */ ref: number; waited?: boolean }
export interface OrderReq { stock: number; side: Side; qty: number; price?: number | null; stop?: number | null; target?: number | null; tag?: ReasonTag | null }
export type BrokerEvent =
  | { type: 'entry'; trade: Trade; entry: Entry; limit: boolean }
  | { type: 'exit'; trade: Trade; exit: Exit; flat: boolean }
  | { type: 'reject'; stock: number; why: string };

/** 賭けた向きの、次の節目までの距離（σ単位）。入った時点で見えているものだけを数える */
function roomOf(s: StockSim, d: Side, price: number, m: number) { let room = 1.1; for (const l of s.levels) { const x = d * (l.u - s.toU(price)); if (l.from <= m && x > 0.12 && x < room) room = x; } return room; }

/** 仮想の証券会社。約定・建玉・注文を管理する。相場の乱数には触れない（誰が売買しても同じ相場になる） */
export class Broker {
  realized = 0; readonly trades: Trade[] = []; readonly pos = new Map<number, Position>(); pending: Pending[] = []; events: BrokerEvent[] = [];
  private nid = 1; private probe: (f: Features) => number;
  /** 現物だけの口座か。同じ日に売ったお金を、同じ銘柄の買いにもう一度使うこと（差金決済）はできない */
  constructor(readonly sim: DaySim, readonly capital: number, readonly leverage: number, probe: (f: Features) => number, readonly cash = false, readonly rule: HouseRule = {}) { this.probe = probe; }
  private sold = new Map<number, number>();

  private st(i: number): StockSim { return this.sim.stocks[i]!; }
  private get m() { return Math.max(0, this.sim.minute); }
  unrealized(i?: number): number { let s = 0; for (const p of this.pos.values()) if (i === undefined || p.stock === i) s += p.side * (this.mark(p) - p.avg) * p.qty; return s; }
  private mark(p: Position) { const s = this.st(p.stock); return this.sim.closed ? s.last : p.side > 0 ? s.bid : s.ask; }
  get equity() { return this.capital + this.realized + this.unrealized(); }
  get exposure() { let s = 0; for (const p of this.pos.values()) s += p.qty * p.avg; for (const o of this.pending) if (!this.reduces(o)) s += o.qty * (o.price ?? this.st(o.stock).last); return s; }
  /** 含み損は引き、含み益はまだ使えない（実際の信用取引と同じ） */
  get power() { return Math.max(0, (this.equity - Math.max(0, this.unrealized())) * this.leverage - this.exposure); }
  /** 手元に残っているお金。持っている株や、待っている注文の分は引いてある。含み損益では動かない */
  get wallet() { return Math.max(0, this.capital + this.realized - this.exposure); }
  /** その銘柄を今日売って、今日はもうその銘柄に使えないお金。別の銘柄には使える */
  lockedOf(i: number) { return this.cash ? this.sold.get(i) ?? 0 : 0; }
  /** その銘柄に使えるお金 */
  powerOf(i: number) { return Math.max(0, this.power - this.lockedOf(i)); }
  /** 上限のある勝負で、その銘柄にあといくら使えるか */
  capLeft(i: number) { const cap = this.rule.cap; if (!cap) return Infinity; let used = 0; const p = this.pos.get(i); if (p) used += p.qty * p.avg; for (const o of this.pending) if (o.stock === i && !this.reduces(o)) used += o.qty * (o.price ?? this.st(i).last); return Math.max(0, (this.equity - Math.max(0, this.unrealized())) * this.leverage * cap - used); }
  /** 持ち時間のある勝負で、その建玉をあと何分持てるか */
  timeLeft(i: number) { const p = this.pos.get(i); return p && this.rule.hold ? Math.max(0, this.rule.hold - (this.m - p.trade.entries[0]!.m)) : null; }
  maxQty(i: number, side: Side, price?: number): number { const p = price ?? (side > 0 ? this.st(i).ask : this.st(i).bid); return Math.floor(Math.min(side > 0 ? this.powerOf(i) : this.power, this.capLeft(i)) / (p * 1.002) / LOT) * LOT; }
  private reduces(o: { stock: number; side: Side }) { const p = this.pos.get(o.stock); return !!p && p.side !== o.side; }

  /** 注文が大きいほど、自分の注文で値がすべる */
  private slip(s: StockSim, qty: number): number {
    const pm = (s.spec.dayVolume / CONT) * volumeShape(Math.min(CONT - 1, this.m)) * (s.spec.setup.liquidity ?? 1); return Math.min(6, Math.floor(qty / Math.max(500, pm * 0.35)));
  }
  /** いま成行で出したときの、おおよその約定値段 */
  quote(i: number, side: Side, qty: number) { return this.fillPrice(this.st(i), side, qty); }
  private fillPrice(s: StockSim, side: Side, qty: number, extra = 0): number {
    const t = s.tickYen, base = side > 0 ? s.ask : s.bid; if (s.pin && s.pin === -side && !extra) return base; /* 張り付きには反対側の注文が山ほど並んでいるので、株数が多くても値段は動かない */ const p = base + side * t * (this.slip(s, qty) + extra);
    return roundTick(Math.max(s.limitDown, Math.min(s.limitUp, p)), s.spec.large);
  }

  order(r: OrderReq): boolean {
    const s = this.st(r.stock); if (this.sim.closed || r.qty <= 0) return false;
    const o: Pending = { id: this.nid++, stock: r.stock, side: r.side, qty: Math.floor(r.qty / LOT) * LOT, price: r.price ?? null, stop: r.stop ?? null, target: r.target ?? null, tag: r.tag ?? null, m: this.m, ref: r.side > 0 ? s.ask : s.bid }; if (o.price !== null && (this.sim.minute < 0 || s.quoting || o.side * (o.price - o.ref) < 0)) o.ref = o.price;
    if (!o.qty) return false;
    if (!this.reduces(o) && o.qty > this.maxQty(o.stock, o.side, o.price ?? undefined)) { this.events.push({ type: 'reject', stock: r.stock, why: o.side > 0 && this.lockedOf(o.stock) > 0 ? '今日この銘柄を売ったお金は、今日はもう同じ銘柄に使えないんだ。別の銘柄になら使えるよ' : this.capLeft(o.stock) < this.power ? `この勝負では、1つの銘柄に使えるのは${CAP_NAME(this.rule.cap!)}までだよ` : '買付余力が足りません' }); return false; }
    const waiting = this.sim.minute < 0 || s.quoting || (o.side > 0 ? s.lockedUp : s.lockedDown);
    if (o.price === null && !waiting) { this.exec(o, this.fillPrice(s, o.side, o.qty), false); return true; }
    if (o.price !== null && !waiting && (o.side > 0 ? s.ask <= o.price : s.bid >= o.price)) { this.exec(o, this.capped(o, this.fillPrice(s, o.side, o.qty)), false); return true; }
    o.waited = true; this.pending.push(o); return true;
  }
  cancel(id: number) { this.pending = this.pending.filter(o => o.id !== id); }
  setStop(i: number, price: number | null) {
    const p = this.pos.get(i); if (!p) return; const s = this.st(i);
    if (price !== null && (p.side > 0 ? price >= s.last : price <= s.last)) return;
    const worse = p.stop !== null && (price === null || p.side * (price - p.stop) < -1e-9);
    p.trade.stopMoves.push({ m: this.m, from: p.stop, to: price, worse }); p.stop = price; if (p.trade.stop0 === null && price !== null) { p.trade.stop0 = price; p.trade.risk0 = Math.abs(p.avg - price); }
  }
  setTarget(i: number, price: number | null) { const p = this.pos.get(i); if (!p) return; if (price !== null && (p.side > 0 ? price <= this.st(i).last : price >= this.st(i).last)) return; p.target = price; if (p.trade.target0 === null) p.trade.target0 = price; }
  close(i: number, qty?: number, why: ExitWhy = 'manual') {
    const p = this.pos.get(i); if (!p) return; const s = this.st(i); const q = Math.min(p.qty, qty ?? p.qty), side = -p.side as Side;
    if (why !== 'close' && (s.quoting || (side > 0 ? s.lockedUp : s.lockedDown))) { this.events.push({ type: 'reject', stock: i, why: '値が付いていないため、いまは約定できません' }); return; }
    let f = why === 'close' ? s.last : this.fillPrice(s, side, q, why === 'stop' ? 1 : 0); if (why === 'target' && p.target !== null) f = p.side > 0 ? Math.max(p.target, f) : Math.min(p.target, f);
    this.reduce(p, q, f, why);
  }

  /** 指値より悪い値段では約定しない */
  private capped(o: Pending, f: number) { return o.price === null ? f : o.side > 0 ? Math.min(o.price, f) : Math.max(o.price, f); }
  /** 値が付くのを待っている間に飛んだら、損切りと利確も同じ幅だけ動かす */
  private shift(o: Pending, price: number) {
    const s = this.st(o.stock), d = price - o.ref, wrong = (o.stop !== null && o.side * (price - o.stop) <= 0) || (o.target !== null && o.side * (o.target - price) <= 0);
    if (!d || !(wrong || (o.price === null && o.waited))) return;
    const mv = (v: number | null) => (v === null ? null : roundTick(Math.max(s.limitDown, Math.min(s.limitUp, v + d)), s.spec.large)); o.stop = mv(o.stop); o.target = mv(o.target);
  }

  private exec(o: Pending, price: number, limit: boolean) {
    const p = this.pos.get(o.stock); if (p && p.side !== o.side) { this.reduce(p, Math.min(p.qty, o.qty), price, 'manual'); return; }
    const risk0 = o.stop === null ? null : Math.abs(o.ref - o.stop); this.shift(o, price); const s = this.st(o.stock), feat = s.features(), losing = !!p && p.side * (price - p.avg) < 0;
    const e: Entry = { m: this.m, price, qty: o.qty, feat, pUp: this.probe(feat), add: !!p, losing, tag: o.tag, stop: o.stop ?? p?.stop ?? null, target: o.target ?? p?.target ?? null, equity: this.equity, limit, room: roomOf(s, o.side, price, this.m) };
    let trade: Trade;
    if (p) { p.avg = (p.avg * p.qty + price * o.qty) / (p.qty + o.qty); p.qty += o.qty; if (o.stop !== null && o.stop !== p.stop) { p.trade.stopMoves.push({ m: this.m, from: p.stop, to: o.stop, worse: p.stop !== null && p.side * (o.stop - p.stop) < -1e-9 }); p.stop = o.stop; if (p.trade.stop0 === null) { p.trade.stop0 = o.stop; p.trade.risk0 = Math.abs(p.avg - o.stop); } } if (o.target !== null) p.target = o.target; trade = p.trade; trade.entries.push(e); trade.maxQty = Math.max(trade.maxQty, p.qty); }
    else {
      trade = { id: this.trades.length + 1, stock: o.stock, side: o.side, entries: [e], exits: [], stop0: o.stop, target0: o.target, tag: o.tag, risk0, stopMoves: [], pnl: 0, best: 0, worst: 0, bestM: this.m, worstM: this.m, maxQty: o.qty, open: true, limitEntry: limit };
      this.trades.push(trade); this.pos.set(o.stock, { stock: o.stock, side: o.side, qty: o.qty, avg: price, stop: o.stop, target: o.target, trade });
    }
    this.events.push({ type: 'entry', trade, entry: e, limit });
  }
  private reduce(p: Position, qty: number, price: number, why: ExitWhy) {
    const pnl = Math.round(p.side * (price - p.avg) * qty); this.realized += pnl; if (this.cash && p.side > 0) this.sold.set(p.stock, (this.sold.get(p.stock) ?? 0) + price * qty); p.qty -= qty; const t = p.trade; t.pnl += pnl;
    const x: Exit = { m: this.sim.closed ? CONT : this.m, price, qty, why, feat: this.st(p.stock).features(), pnl }; t.exits.push(x);
    if (p.qty <= 0) { t.open = false; this.pos.delete(p.stock); this.pending = this.pending.filter(o => !(o.stock === p.stock && o.side !== p.side)); }
    this.events.push({ type: 'exit', trade: t, exit: x, flat: p.qty <= 0 });
  }

  /** 1ティックごとに呼ぶ。待っている注文と、損切り・利確を処理する */
  onTick() {
    if (this.sim.closed) { this.pending = []; for (const i of [...this.pos.keys()]) this.close(i, undefined, 'close'); return; }
    for (const o of [...this.pending]) {
      const s = this.st(o.stock); if (s.quoting || (o.side > 0 ? s.lockedUp : s.lockedDown)) continue;
      const hit = o.price === null || (o.side > 0 ? s.ask <= o.price : s.bid >= o.price); if (!hit) continue;
      this.pending = this.pending.filter(x => x !== o);
      // 待っている間に値が飛んで余力を超えたら、買える分だけ約定する
      if (o.price === null && !this.reduces(o)) { o.qty = Math.min(o.qty, this.maxQty(o.stock, o.side, this.fillPrice(s, o.side, o.qty))); if (o.qty <= 0) { this.events.push({ type: 'reject', stock: o.stock, why: '値段が飛んで、余力が足りなくなりました。注文は取り消しです' }); continue; } }
      this.exec(o, this.capped(o, this.fillPrice(s, o.side, o.qty)), o.price !== null);
    }
    for (const p of [...this.pos.values()]) {
      const s = this.st(p.stock); if (s.quoting) continue; const px = p.side * (s.last - p.avg), t = p.trade;
      if (px > t.best) { t.best = px; t.bestM = this.m; } if (px < t.worst) { t.worst = px; t.worstM = this.m; }
      if (p.stop !== null && (p.side > 0 ? s.last <= p.stop : s.last >= p.stop)) { if (!(p.side > 0 ? s.lockedDown : s.lockedUp)) this.close(p.stock, undefined, 'stop'); }
      else if (p.target !== null && (p.side > 0 ? s.bid >= p.target : s.ask <= p.target)) this.close(p.stock, undefined, 'target');
      else if (this.timeLeft(p.stock) === 0 && !(p.side > 0 ? s.lockedDown : s.lockedUp)) this.close(p.stock, undefined, 'time');
    }
  }
  drain(): BrokerEvent[] { const e = this.events; this.events = []; return e; }
}
