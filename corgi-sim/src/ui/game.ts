import { signal } from '@preact/signals';
import { CUTS, JEERS, REACTIONS, RIVAL_LINES } from '../content/lines';
import { stageById } from '../content/stages';
import type { CharId, Line } from '../content/types';
import type { Broker, ReasonTag, Side } from '../engine/broker';
import { seatOf, type RivalFill, type SeatId } from '../engine/rivals';
import { dueIn, overLunch } from '../engine/scenarios/report';
import { ENGINE, Session, type SavedSession, type SessionEvent, type SessionInit } from '../engine/session';
import type { StockSim } from '../engine/stock';
import { clock, CONT, LOT, roundTick, SUB } from '../engine/tse';
import { beginSession, finishSession, flush, isReal, keepSession, notify, openPnl, openWaits, readyInit, save, stageInit, toasts, update } from '../game/store';
import { buzz, heat, sfx } from './lib/audio';
import { coins, pop } from './lib/fx';
import { pick, signed } from './lib/fmt';
import { go, play, route, sheetOpen, term } from './nav';

export interface Feed { m: number; who: CharId; mood: string; text: string; term?: string; hot?: boolean; /** 仲間として席についている人の、つぶやき */ seat?: SeatId }
const RIVAL_MOOD: Record<string, Record<string, string>> = { mirai: { buy: 'think', short: 'think', win: 'happy', lose: 'worry', stop: 'worry', flat: 'think', across: 'worry', after: 'normal' }, daisuke: { buy: 'hype', short: 'cool', win: 'hype', lose: 'panic', stop: 'sorry', flat: 'panic', across: 'hype', after: 'rush' }, kuro: { buy: 'loupe', short: 'doubt', win: 'smile', lose: 'doubt', flat: 'doubt', across: 'loupe', after: 'loupe' }, frank: { buy: 'teach', short: 'teach', win: 'laugh', lose: 'worry', stop: 'worry', idle: 'smile', sell: 'smile', cover: 'smile', flat: 'smile', across: 'teach', after: 'teach' }, daniele: { buy: 'normal', short: 'sneer', win: 'laugh', lose: 'rage', stop: 'aside', idle: 'sneer', flat: 'aside', across: 'sneer', after: 'normal' } };
const JEER_MOOD: Record<string, string> = { big_win: 'rage', take_profit: 'aside', stop_hit: 'laugh', patience: 'normal', limit_hit: 'aside', no_stop: 'shout' };
export const SPEEDS = [0.5, 1, 2, 4, 8] as const;
export type QtyBy = 'fix' | 'risk' | 'half' | 'max';
/** rr は損切り幅の何倍で利確するか。tp は値段を直接決めたとき */
export interface DraftOrder { side: Side; qty: number; limit: number | null; stop: number | null; rr: number; tp: number | null; tag: ReasonTag | null; /** 開くたびに変わる番号 */ id: number; /** 株数の決め方。fix のほかは、損切りや指値を動かすと株数も計算し直す */ by: QtyBy; /** 損切りの決め方。auto=おすすめ、数字=近・中・遠（σの何倍か）、fix=自分で決めた値段 */ stopBy: 'auto' | 'fix' | number }

/** 取引画面の進行役。時計を進め、起きた出来事をセリフ・音・演出に変える */
export class Game {
  readonly frame = signal(0); readonly paused = signal(true); readonly cur = signal(0); readonly feed = signal<Feed[]>([]); readonly draft = signal<DraftOrder | null>(null);
  readonly flash = signal<{ kind: 'bell' | 'lunch' | 'news' | 'close'; title: string; text?: string; id: number } | null>(null); readonly fast = signal(false); readonly alert = signal<number[]>([]);
  /** 「鬼」とダニエレの割り込み。前に出たとき・抜かれたときに、一日に1回ずつまで */ readonly cut = signal<{ pose: string; text: string; id: number } | null>(null);
  /** 仲間がいま売り買いした印（何番目の仲間か → 中身）。少しの間だけ、札を光らせる */ readonly hits = signal<Record<number, { f: RivalFill; id: number } | undefined>>({});
  private raf = 0; private last = 0; private acc = 0; private quietUntil = 0; private saved = 0; private fid = 0; private cool = new Map<string, number>(); done = false; at: (() => { x: number; y: number }) | null = null;
  constructor(readonly s: Session) { this.done = s.sim.closed; this.paused.value = s.sim.minute < 0; }
  /** 注文の直後は、同じ場所に別のボタンが現れる。二度押しで反対の注文が出ないよう、少しの間だけ受け付けない */
  private until = 0; get locked() { return performance.now() < this.until; } private lock(ms = 320) { this.until = performance.now() + ms; }
  /** 場中は、注文を考えている間も時間が流れる。止まるのは、先生の案内（paused）、ひと休みのメニュー（rest）、用語の説明、早送り中の決算の5分前（hold）だけ */
  rest = false; readonly hold = signal(false); /** アプリを離れたときに、画面がメニューを開く */ onAway: (() => void) | null = null;
  get frozen() { return this.paused.value || this.rest || !!term.value || this.hold.value; }
  /** 注文票や小窓を開いている間は、速くても等倍までにする。考えているうちに、一日が終わってしまわないため */
  get slow() { return !!this.draft.value || sheetOpen(); }
  get stock(): StockSim { return this.s.sim.stocks[this.cur.value]!; }
  get speed() { return save.value.settings.speed; }
  start() { this.last = performance.now(); cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.loop); document.addEventListener('visibilitychange', this.vis); addEventListener('pagehide', this.persist); }
  stop() { cancelAnimationFrame(this.raf); document.removeEventListener('visibilitychange', this.vis); removeEventListener('pagehide', this.persist); if (!this.done) this.persist(); }
  private vis = () => { if (document.hidden) { this.onAway?.(); this.persist(); } };
  persist = () => { if (this.done || this.s.sim.closed) return; this.saved = performance.now(); keepSession(this.s); flush(); };
  pause(v: boolean) { this.paused.value = v; if (!v) this.last = performance.now(); }
  /** 決算の5分前で止まっていた時間を、また動かす */ resume() { this.hold.value = false; this.last = performance.now(); }
  setSpeed(v: number) { update(s => { s.settings = { ...s.settings, speed: v }; }); this.resume(); }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop); const dt = Math.min(0.25, (now - this.last) / 1000); this.last = now; if (this.done || this.frozen) return;
    this.acc += this.fast.value && !this.slow ? Math.min(140, dt * 1560) : dt * SUB * (this.slow ? Math.min(1, this.speed) : this.speed); let n = Math.floor(this.acc); if (!n) return; this.acc -= n;
    while (n-- > 0 && !this.done) { this.s.tick(); this.beforeReport(); this.handle(this.s.drain()); this.rally(); if (this.s.sim.sub === 0) this.follow(); if (this.hold.value) break; if (this.s.sim.closed) { this.finish(); break; } }
    this.frame.value++; if (now - this.saved > 6000) this.persist();
  };
  /** 前の日までの差も入れて、どちらが前にいるか。null=まだ並んでいる */
  private side: boolean | null | undefined; private cuts = new Set<string>();
  private rally() {
    const b = this.s.init.battle, k = b?.key; if ((k !== 'oni' && k !== 'daniele') || this.s.sim.sub || this.s.sim.minute < 0) return; const me = this.s.broker, foe = this.s.rivals[0]!.broker, lead = b!.lead ?? 0, gap = lead + me.equity - me.capital - foe.equity + foe.capital, edge = this.s.init.cfg.capital * 0.003;
    if (this.side === undefined) this.side = lead ? lead < 0 : this.s.sim.minute > 5 ? gap < 0 : null; const up = gap < -edge ? true : gap > edge ? false : this.side; if (up === this.side || up === null) return; this.side = up; const n = up ? 'up' : 'down'; if (this.fast.value || this.cuts.has(n) || this.flash.value || this.draft.value) return;
    this.cuts.add(n); const id = ++this.fid; this.cut.value = { ...pick(CUTS[k][n]), id }; sfx('taiko'); buzz([20, 30, 40]); this.quietUntil = performance.now() + 2600; setTimeout(() => { if (this.cut.value?.id === id) this.cut.value = null; }, 2600);
  }
  /** 株や注文を持ったまま早送りしているときは、決算の5分前に時間を止める。普段の速さに戻すだけでは、考える間がない */
  private beforeReport() { if (!this.fast.value || this.s.sim.sub) return; const B = this.s.broker, x = this.s.sim.stocks.find(s => dueIn(s) === 5 && (B.pos.has(s.idx) || B.pending.some(o => o.stock === s.idx))); if (!x) return; this.fast.value = false; this.acc = 0; this.hold.value = true; if (x.idx !== this.cur.value) this.alert.value = [...new Set([...this.alert.value, x.idx])]; sfx('bell'); this.show('news', `${overLunch(x) ? '昼休みのあと、' : 'あと5分で'}${x.spec.company.name}の決算`, `${clock(x.report!.minute)}に発表の予定。${overLunch(x) ? '前場は、あと5分です。' : ''}時間を止めました。またぐか、手じまうかを決めたら、「再開する」を押してください。`); }
  private say(l: Line | Feed, m = this.s.sim.minute) { const f: Feed = 'm' in l ? l : { m, who: l.who, mood: l.mood, text: l.text }; this.feed.value = [...this.feed.value.slice(-59), f]; }
  private react(k: string, gap = 0) { const foe = this.s.init.battle?.foe, L: Line[] | undefined = foe === 'daniele' ? JEERS[k]?.map(text => ({ who: 'daniele', mood: JEER_MOOD[k] ?? 'sneer', text }) as Line) : foe ? REACTIONS[k]?.filter(l => l.who === foe) : REACTIONS[k]; if (!L?.length) return; const m = this.s.sim.minute; if (gap && m - (this.cool.get(k) ?? -999) < gap) return; this.cool.set(k, m); this.say(pick(L)); this.quietUntil = performance.now() + 2600; }
  private show(kind: 'bell' | 'lunch' | 'news' | 'close', title: string, text?: string) { const id = ++this.fid; this.flash.value = { kind, title, ...(text ? { text } : {}), id }; setTimeout(() => { if (this.flash.value?.id === id) this.flash.value = null; }, kind === 'news' ? 5200 : 2000); }
  private xy() { return this.at?.() ?? { x: innerWidth / 2, y: innerHeight * 0.4 }; }
  afterAct() { this.handle(this.s.drain()); this.frame.value++; this.persist(); }

  private handle(ev: SessionEvent[]) {
    for (const e of ev) {
      const m = this.s.sim.minute;
      if (e.type === 'open') { sfx('bell'); this.show('bell', '寄り付き', '取引が始まりました'); this.react('open_bell'); }
      else if (e.type === 'lunch') { sfx('bell'); this.show('lunch', '前引け', 'お昼休みをはさんで後場へ'); this.react('lunch'); }
      else if (e.type === 'afternoon') this.react('afternoon');
      else if (e.type === 'news') { sfx('news'); heat(7000); buzz([20, 60, 20]); if (this.s.broker.pos.size || this.s.broker.pending.length) this.fast.value = false; /* 保有や注文があるときだけ、考える時間を渡す */ if (e.stock >= 0 && e.stock !== this.cur.value) this.alert.value = [...new Set([...this.alert.value, e.stock])]; this.show('news', e.n.title, e.n.body); }
      else if (e.type === 'coach') { if (this.fast.value || performance.now() < this.quietUntil || e.stock !== this.cur.value) continue; this.say({ m, who: 'frank', mood: e.say.mood, text: e.say.text, ...(e.say.term ? { term: e.say.term } : {}) }); }
      else if (e.type === 'mate') { if (this.fast.value || !save.value.settings.live) continue; const id = ++this.fid, i = e.i; this.hits.value = { ...this.hits.value, [i]: { f: e.f, id } }; setTimeout(() => { if (this.hits.value[i]?.id === id) this.hits.value = { ...this.hits.value, [i]: undefined }; }, /* 速く進めている間は短く。光り続けて、損益が見えなくならないように */ Math.max(700, 2400 / Math.sqrt(Math.max(1, this.speed)))); }
      else if (e.type === 'rival') { if (this.fast.value || (!save.value.settings.rivals && !this.s.init.battle) || performance.now() < this.quietUntil) continue; if (this.s.init.battle?.money || this.s.init.seats?.length) { const k = 'say' + e.who; if (m - (this.cool.get(k) ?? -99) < 12) continue; this.cool.set(k, m); } /* 上の3人は何度も売り買いするので、つぶやきは間をあける */ const L = RIVAL_LINES[e.who][e.act as 'buy']; if (L?.length && Math.random() < 0.75) this.say({ m, who: e.who, mood: RIVAL_MOOD[e.who][e.act] ?? 'normal', text: pick(L), seat: this.s.init.seats?.find(x => seatOf(x).id === e.who) }); }
      else if (e.type === 'calm') { const c = e.e; if (c.delta < 0) { sfx('down'); buzz([30, 40, 30]); const k = ({ chase: 'chase', nanpin: 'nanpin', revenge: 'revenge', overtrade: 'overtrade', nostop: 'no_stop' } as Record<string, string>)[c.key]; if (k) this.react(k); } else if (c.key === 'patience') this.react('patience'); if (this.s.calmValue < 35) this.react('calm_low', 40); }
      else if (e.type === 'broker') {
        const b = e.e, p = this.xy();
        if (b.type === 'reject') { sfx('warn'); this.say({ m, who: 'frank', mood: 'worry', text: b.why }); }
        else if (b.type === 'entry') { sfx(b.trade.side > 0 ? 'buy' : 'sell'); buzz(18); this.fast.value = false; if (b.limit) this.react('limit_hit'); else this.react(b.trade.side > 0 ? 'buy' : 'sell_short'); }
        else { const x = b.exit, cap = this.s.init.cfg.capital, big = Math.abs(b.trade.pnl) > cap * 0.012; pop(p.x, p.y, `${signed(x.pnl)}円`, x.pnl > 0 ? '#ffe6a3' : '#b9c8ea', big ? 34 : 26); buzz(x.pnl > 0 ? [15, 30, 15] : 30); if (x.pnl > 0) { sfx('win'); coins(p.x, p.y, Math.min(40, 8 + Math.round((x.pnl / cap) * 2600))); } else sfx(x.why === 'stop' ? 'stop' : 'lose'); if (!b.flat) continue; if (this.draft.value && b.trade.stock === this.cur.value) this.draft.value = null; /* 持ち株がなくなったら、買い増しの注文票は閉じる */ if (x.why !== 'manual') this.lock(900); /* 自動で決済された直後は「全部売る」が「空売り」に変わるので、押し間違いを受け付けない */ if (x.why === 'close') this.react('forced_close'); else if (x.why === 'stop' && b.trade.pnl <= 0) this.react('stop_hit'); else if (b.trade.pnl > 0) this.react(big ? 'big_win' : 'take_profit'); else this.react(big ? 'big_loss' : 'stop_hit'); }
      }
    }
    const mv = this.stock; if (this.s.sim.sub === 0 && !mv.quoting && (Math.abs(mv.ret(3)) > 0.42 || mv.lockedUp || mv.lockedDown)) heat();
    if (this.s.sim.minute === CONT - 15 && this.s.sim.sub === 0 && this.s.broker.pos.size) this.react('near_close', 999);
    if (!this.s.broker.trades.length && this.s.sim.minute === 90 && this.s.sim.sub === 0) this.react('wait_good', 999);
  }
  private finish() { this.done = true; this.fast.value = false; this.draft.value = null; sfx('gong'); this.show('close', '大引け', '一日おつかれさま'); this.frame.value++; const out = finishSession(this.s); play.out = out; setTimeout(() => { if (route.value.n === 'trade' && play.s === this.s) go({ n: 'result' }); }, 1900); }

  // ── 注文 ──
  openDraft(side: Side) { if (this.locked || this.done) return; this.lock(520); this.fast.value = false; const s = this.stock, sg = save.value; const p = this.s.broker.pos.get(s.idx), stop = p?.stop ?? stopRoom(s, side, side > 0 ? s.ask : s.bid, suggestStop(s, side)); const d: DraftOrder = { side, qty: 0, limit: null, stop, rr: p ? 0 : 2, tp: null, tag: null, id: ++this.fid, by: 'fix', stopBy: p?.stop != null ? 'fix' : 'auto' }; if (sg.settings.oneTap && !p) { d.by = 'risk'; d.qty = qtyOf(this.s, s, d); this.submit(d, true); return; } d.qty = qtyOf(this.s, s, d); this.draft.value = d; sfx('paper'); }
  patch(x: Partial<DraftOrder>) {
    const d = this.draft.value; if (!d) return; const n: DraftOrder = { ...d, ...(x.rr !== undefined ? { tp: null } : {}), ...(x.qty !== undefined ? { by: 'fix' as const } : {}), ...(x.stop !== undefined ? { stopBy: 'fix' as const } : {}), ...x };
    if (x.by !== undefined || (n.by !== 'fix' && x.qty === undefined && (x.stop !== undefined || x.limit !== undefined))) n.qty = qtyOf(this.s, this.stock, n); this.draft.value = n;
  }
  /** 注文票を開いている間も値段は動く。おすすめや「近・中・遠」で決めた損切りと、割合で決めた株数は、1分ごとに今の値段に合わせ直す。自分で決めた値段は動かさない */
  private follow() {
    const d = this.draft.value, s = this.stock; if (!d || d.limit !== null || waiting(s, d.side)) return; const px = entryPx(s, d), n = { ...d };
    if (d.stop !== null && d.stopBy !== 'fix') n.stop = stopRoom(s, d.side, px, d.stopBy === 'auto' ? suggestStop(s, d.side) : px - d.side * s.spec.sigma * px * d.stopBy); if (d.by !== 'fix') n.qty = qtyOf(this.s, s, n);
    if (n.stop !== d.stop || n.qty !== d.qty) this.draft.value = n;
  }
  cancelDraft() { this.draft.value = null; }
  submit(d = this.draft.value, now = false) { if (!d || this.done || (!now && this.locked)) return; this.lock(); const s = this.stock, px = entryPx(s, d), held = this.s.broker.pos.get(s.idx), qty = Math.min(d.qty, maxOf(this.s.broker, s.idx, d)); if (!qty || (d.stop !== null && !(held && held.side !== d.side) && d.side * (px - d.stop) <= 0)) { sfx('warn'); return; } /* 押す直前に、値段が損切りを追いこした */ this.s.act({ k: 'order', o: { stock: s.idx, side: d.side, qty, price: d.limit, stop: d.stop, target: targetOf(s, d, px), tag: d.tag } }); this.draft.value = null; if (d.limit !== null || s.minute < 0) sfx('paper'); this.afterAct(); }
  close(part?: 'half') { const s = this.stock, p = this.s.broker.pos.get(s.idx); if (!p || this.locked || this.done) return; this.lock(); const q = part ? halfOf(p.qty) : undefined; this.s.act({ k: 'close', i: s.idx, ...(q ? { q } : {}) }); this.afterAct(); }
  move(k: 'stop' | 'target', p: number | null) { this.s.act({ k, i: this.stock.idx, p } as never); sfx('tap'); this.afterAct(); }
}
/** 値が付くのを待っているか（寄り付き前、特別気配や、買い手・売り手のいないストップ高安） */
export const waiting = (s: StockSim, side: Side) => s.minute < 0 || s.quoting || (side > 0 ? s.lockedUp : s.lockedDown);
/** 入る値段の見当。今より不利な指値は、すぐに今の値段で約定する */
export const entryPx = (s: StockSim, d: DraftOrder) => { const now = d.side > 0 ? s.ask : s.bid; return d.limit === null || (!waiting(s, d.side) && d.side * (d.limit - now) >= 0) ? now : d.limit; };
/** 利確の「1倍」にあたる値幅。損切りがなければ標準の幅を使う */
export const unitOf = (s: StockSim, d: DraftOrder, px: number) => Math.max(s.tickYen, d.stop !== null ? Math.abs(px - d.stop) : px * s.spec.sigma * 0.45);
export const targetOf = (s: StockSim, d: DraftOrder, px: number): number | null => { if (d.tp !== null && d.side * (d.tp - px) > 0) return d.tp; if (!d.rr) return null; const r = unitOf(s, d, px); const t = roundTick(Math.max(s.limitDown, Math.min(s.limitUp, px + d.side * r * d.rr)), s.spec.large); return d.side * (t - px) > 0 ? t : null; };
/** 損切りを置く余地があるか。値幅制限に張り付いた値段から逆向きに入るときは、その先に値段がないので「なし」にする */
export const stopRoom = (s: StockSim, side: Side, px: number, v: number): number | null => { const x = roundTick(Math.max(s.limitDown, Math.min(s.limitUp, v)), s.spec.large); return side * (px - x) > 0 ? x : null; };
/** 直近の安値（高値）の少し外側。近すぎず遠すぎない範囲に収める */
export function suggestStop(s: StockSim, side: Side): number { const n = s.bars.c.length, px = s.last, sg = s.spec.sigma * px; let ext = px; for (let i = Math.max(s.openAt, n - 20); i < n; i++) ext = side > 0 ? Math.min(ext, s.bars.l[i]!) : Math.max(ext, s.bars.h[i]!); const d = Math.max(0.3 * sg, Math.min(0.7 * sg, side * (px - ext) + 0.06 * sg)); return roundTick(Math.max(s.limitDown, Math.min(s.limitUp, px - side * d)), s.spec.large, side > 0 ? 'down' : 'up'); }
/** 「半分」で決済する株数 */
export const halfOf = (qty: number) => Math.max(LOT, Math.floor(qty / 2 / LOT) * LOT);
/** 注文票で選べるいちばん多い株数。反対売買（持っている株を減らす注文）は、持っている分まで */
export const maxOf = (B: Broker, i: number, d: Pick<DraftOrder, 'side' | 'limit'>) => { const p = B.pos.get(i); return p && p.side !== d.side ? p.qty : B.maxQty(i, d.side, d.limit ?? undefined); };
/** 手元のお金。信用取引の日は、借りられる分も入れた「使えるお金」 */
export const purseOf = (B: Broker) => (B.leverage > 1 ? { name: '使えるお金', v: B.power } : { name: '手元のお金', v: B.wallet });
/** amount=出ていくお金か、戻るお金。pnl=決済で決まる損益。before と after は、手元のお金（信用取引の日は使えるお金） */
export interface CashPlan { out: boolean; qty: number; fill: number; amount: number; pnl: number; before: number; after: number }
/** その株数で注文・決済すると、お金がどう動くか。Broker と同じ計算なので、値が動かなければ約定のあとと同じ額になる。
 *  fill を渡すと、その値段で約定したものとして数える。wait は、約定を待つ注文（含み損益は、まだ動かない） */
export function cashPlan(B: Broker, i: number, side: Side, qty: number, fill = B.quote(i, side, qty), wait = false): CashPlan {
  const p = B.pos.get(i), s = B.sim.stocks[i]!, out = !p || p.side === side, q = out ? qty : Math.min(p.qty, qty), pnl = out ? 0 : Math.round(p.side * (fill - p.avg) * q), amount = out ? fill * q : p.avg * q + pnl;
  const mark = (d: Side) => (d > 0 ? s.bid : s.ask), un = B.unrealized() + (out ? (wait ? 0 : side * (mark(side) - fill) * q) : -p.side * (mark(p.side) - p.avg) * q), base = B.capital + B.realized + pnl;
  /* 逆向きの待ち注文は、株を持ったとたんに「減らす注文」に変わり、押さえていたお金が戻る */ const free = p || wait ? 0 : B.pending.reduce((a, o) => a + (o.stock === i && o.side !== side ? o.qty * (o.price ?? s.last) : 0), 0), use = B.exposure - free + (out ? amount : -p.avg * q);
  return { out, qty: q, fill, amount, pnl, before: purseOf(B).v, after: Math.max(0, B.leverage > 1 ? (base + Math.min(0, un)) * B.leverage - use : base - use) };
}
/** 注文票に入れる株数。最初は100株。ボタンで、1%リスク・余力の半分・最大に変えられる */
export function qtyOf(x: Session, s: StockSim, d: DraftOrder): number { const max = maxOf(x.broker, s.idx, d); return d.by === 'risk' ? riskQty(x, s, d, 1) : d.by === 'max' ? max : d.by === 'half' ? Math.min(max, Math.max(LOT, Math.floor(max / 2 / LOT) * LOT)) : Math.min(max, d.qty || LOT); }
export function riskQty(x: Session, s: StockSim, d: DraftOrder, pctRisk: number): number { const px = entryPx(s, d), r = d.stop === null ? px * s.spec.sigma * 1.1 : Math.max(s.tickYen, Math.abs(px - d.stop)); const q = Math.floor((x.broker.equity * pctRisk) / 100 / r / LOT) * LOT; return Math.max(0, Math.min(Math.max(LOT, q), maxOf(x.broker, s.idx, d))); }

export function startSession(want: SessionInit, again: (() => SessionInit) | null) { const init = readyInit(want); beginSession(init); play.s = new Session(init); play.out = null; play.again = again; play.reviewed = play.outro = false; go({ n: 'trade' }); }
const restore = (a: SavedSession) => { try { return (a.v ?? 1) === ENGINE ? Session.resume(a) : null; } catch { return null; } };
/** 同じ条件でもう一度。授業は新しい一日、それ以外は同じ一日の復習になる */
export const againOf = (i: SessionInit) => () => { const st = i.stageId ? stageById(i.stageId) : undefined; return st ? stageInit(st) : { ...i, assisted: true, mode: 'replay' as const }; };
/** 読みかけの解説を開き直す */
export function reopenLast() { const L = save.value.last, x = L && restore(L.s); if (!L || !x) { update(s => { s.last = null; }, true); notify({ t: 'info', text: '更新のため、この日の解説は開けませんでした。成績は残っています' }); return; } play.s = x; play.out = { ...L.out, rivals: x.rivalScores() }; play.again = L.s.init.battle || L.s.init.run ? null : againOf(L.s.init); play.reviewed = false; play.outro = false; if (!toasts.value.length && L.t?.length) toasts.value = L.t; go({ n: 'result' }); }
/** 中断中の相場があるときは、消してよいか確かめてから始める */
export const dropText = () => (save.value.active?.init.battle ? '新しく始めると、中断しているバトルは棄権になり、負けとして記録されます。' : save.value.active?.init.run ? '新しく始めると、中断している連続トレードは、ここで終わりになります。' : save.value.active && isReal(save.value.active.init) ? `新しく始めると、中断した相場は${openWaits() ? '、まだ値の付いていない銘柄があるので、値が付いたところで手じまいになります。損益が' : `その時の値段で手じまいになります。損益${signed(openPnl())}円が`}口座に入り、続きは遊べません。` : '新しく始めると、中断した相場は消えます。');
export const askStart = signal<(() => void) | null>(null);
export const guardStart = (f: () => void) => { if (save.value.active) askStart.value = f; else f(); };
export function resumeSession(a: SavedSession) {
  const x = restore(a);
  if (!x) { update(s => { s.active = null; }, true); notify({ t: 'info', text: '更新のため、中断した相場は続けられません。成績と口座は無事です' }); return; }
  play.s = x; play.out = null; play.again = a.init.battle || a.init.run ? null : againOf(a.init); play.reviewed = play.outro = false; go({ n: 'trade' }); }
export const nowClock = (s: Session) => (s.sim.minute < 0 ? '8:59' : s.sim.closed ? '15:30' : clock(s.sim.minute));
