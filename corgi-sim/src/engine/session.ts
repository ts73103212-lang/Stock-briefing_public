import type { Difficulty } from '../content/types';
import { Broker, type BrokerEvent, type HouseRule, type OrderReq } from './broker';
import { Coach, type CoachSay } from './coach';
import { DaySim, type StepInfo } from './day';
import { evaluate, type Score } from './evaluate';
import { calmOnEntry, calmOnExit, calmOnLoosen, calmTotal, type CalmEvent } from './judge';
import { REGULARS, Rival, SEATS, seatOf, type RivalFill, type RivalId, type SeatId } from './rivals';
import { sealOf } from './rng';
import { probUp } from './tape';
import type { DayConfig, News } from './types';

export type Action =
  | { k: 'order'; o: OrderReq } | { k: 'close'; i: number; q?: number } | { k: 'stop'; i: number; p: number | null } | { k: 'target'; i: number; p: number | null } | { k: 'cancel'; id: number };
export interface LoggedAction { t: number; a: Action }
export type SessionMode = 'free' | 'daily' | 'stage' | 'replay' | 'battle';
/** バトルの1日。相手と、何日目かだけを持つ */
export interface BattleDay { foe: RivalId; day: number; days: number; key: string; short: boolean; /** 損益だけの勝負か */ money?: boolean; rule?: HouseRule; /** 相手は、リードされると本気を出すか */ chase?: boolean; /** 前の日までに、君が先に行っている金額（円） */ lead?: number; /** 日ごとの損益を、次の日の持ち金に持ち越すか */ carry?: boolean; /** 持ち越しの勝負での、今日の相手の持ち金 */ foeCapital?: number }
/** 連続トレードの1日。base は初日の元手、purses は今日の仲間の持ち金（前の日までの損益を持ち越した額） */
export interface RunDay { id: string; day: number; days: number; base: number; purses: number[] }
export interface SessionInit { cfg: DayConfig; mode: SessionMode; stageId?: string; leverage: number; coach: boolean; assisted?: boolean; battle?: BattleDay; /** 現物だけの相場。同じ日に売ったお金は、同じ銘柄の買いに使えない（信用取引が開くと外れる） */ cash?: boolean; /** フリートレードに呼んだ仲間。いなければ、いつもの3人が同席する */ seats?: SeatId[]; run?: RunDay }
/** 相場の作り方が変わる変更（乱数の使い方・係数・シナリオの分岐など）をしたら1つ増やす。中断データは再計算で復元するため、版が違うと別の展開になる */
export const ENGINE = 4;
export interface SavedSession { init: SessionInit; ticks: number; log: LoggedAction[]; at: number; v?: number; /** 本番だけ。この時点で手じまいしたときの損益 */ pnl?: number }

export type SessionEvent =
  | { type: 'broker'; e: BrokerEvent } | { type: 'calm'; e: CalmEvent } | { type: 'coach'; say: CoachSay; stock: number } | { type: 'news'; n: News; stock: number }
  | { type: 'open' } | { type: 'lunch' } | { type: 'afternoon' } | { type: 'closed' } | { type: 'rival'; who: RivalId; act: string; price: number } | { type: 'mate'; /** 何番目の仲間か */ i: number; f: RivalFill };

/** 1回のプレイ。画面からもテスト用ボットからも同じ入口で動かす */
export class Session {
  readonly sim: DaySim; readonly broker: Broker; readonly rivals: Rival[]; readonly seal: string; readonly init: SessionInit;
  calm: CalmEvent[] = []; log: LoggedAction[] = []; ticks = 0; events: SessionEvent[] = []; equityCurve: number[] = []; maxDd = 0; private peak: number;
  private coaches: Coach[]; private seen = new Set<News>(); private score: Score | null = null;

  constructor(init: SessionInit) {
    this.init = init; this.sim = new DaySim(init.cfg); this.seal = sealOf(init.cfg.code);
    this.broker = new Broker(this.sim, init.cfg.capital, init.leverage, probUp, !!init.cash, init.battle?.rule); this.peak = init.cfg.capital;
    const b = init.battle, seats = !b && init.seats?.length ? [...new Set(init.seats)].slice(0, SEATS) : null;
    this.rivals = (b ? [{ id: b.foe, oni: b.key === 'oni' }] : (seats ?? REGULARS).map(seatOf)).map(({ id, oni }, i) => new Rival(id, this.sim, init.battle?.foeCapital ?? init.run?.purses[i] ?? init.cfg.capital, !!init.cash, { oni, ...init.battle?.rule, lev: init.leverage, chase: init.battle?.chase, you: this.broker, lead: () => { const r = this.rivals[0]!.broker; return (init.battle?.lead ?? 0) + this.broker.equity - this.broker.capital - (r.equity - r.capital); } }));
    this.coaches = this.sim.stocks.map(s => new Coach(s, (init.coach ? init.cfg.difficulty : 5) as Difficulty));
    for (const s of this.sim.stocks) for (const n of s.news) this.seen.add(n); for (const n of this.sim.market.news) this.seen.add(n); // 寄り付き前に出ていた知らせは、速報として流さない
  }
  get calmValue() { return calmTotal(this.calm); }

  tick(): StepInfo {
    const before = this.sim.minute, info = this.sim.step(); this.ticks++; const m = this.sim.minute;
    if (before < 0) this.events.push({ type: 'open' }); if (m === 150 && this.sim.sub === 0) this.events.push({ type: 'afternoon' });
    this.broker.onTick(); this.collect(); this.rivals.forEach((r, i) => { r.onTick(); const F = r.fills.splice(0); if (this.init.seats?.length) for (const f of F) this.events.push({ type: 'mate', i, f }); });
    this.sim.stocks.forEach((s, i) => { for (const n of s.news) if (!this.seen.has(n)) { this.seen.add(n); this.events.push({ type: 'news', n, stock: i }); } });
    for (const n of this.sim.market.news) if (!this.seen.has(n)) { this.seen.add(n); this.events.push({ type: 'news', n, stock: -1 }); }
    if (info.minuteEnd) {
      for (const r of this.rivals) { r.think(); r.mark(); for (const s of r.says.splice(0)) this.events.push({ type: 'rival', who: s.who, act: s.act, price: s.price }); }
      const eq = this.broker.equity; this.equityCurve.push(eq); this.peak = Math.max(this.peak, eq); this.maxDd = Math.max(this.maxDd, ((this.peak - eq) / this.init.cfg.capital) * 100);
      if (!info.closed) this.coaches.forEach((c, i) => { const say = c.onMinute(this.broker.pos.get(i)?.side ?? 0); if (say) this.events.push({ type: 'coach', say, stock: i }); });
    }
    if (info.lunch) this.events.push({ type: 'lunch' }); if (info.closed) this.events.push({ type: 'closed' });
    return info;
  }
  private collect() {
    for (const e of this.broker.drain()) {
      this.events.push({ type: 'broker', e }); let c: CalmEvent[] = [];
      if (e.type === 'entry') c = calmOnEntry(this.broker, e.trade, e.entry, this.sim.stocks[e.trade.stock]!); if (e.type === 'exit') c = calmOnExit(e.trade, e.exit, e.flat, this.sim.stocks[e.trade.stock]!);
      if (e.type === 'entry' && e.entry.add) { const mv = e.trade.stopMoves[e.trade.stopMoves.length - 1]; if (mv?.worse && mv.m === e.entry.m && !this.calm.some(x => x.key === 'loosen' && x.m === mv.m)) c.push(calmOnLoosen(mv.m)); }
      for (const x of c) { this.calm.push(x); this.events.push({ type: 'calm', e: x }); }
    }
  }
  act(a: Action) {
    this.log.push({ t: this.ticks, a }); const b = this.broker;
    if (a.k === 'order') b.order(a.o); else if (a.k === 'close') b.close(a.i, a.q); else if (a.k === 'cancel') b.cancel(a.id);
    else if (a.k === 'target') b.setTarget(a.i, a.p);
    else { const t = b.pos.get(a.i)?.trade, n = t?.stopMoves.length ?? 0; b.setStop(a.i, a.p); const mv = t?.stopMoves[n]; if (mv?.worse && !this.calm.some(c => c.key === 'loosen' && c.m === mv.m)) { const e = calmOnLoosen(mv.m); this.calm.push(e); this.events.push({ type: 'calm', e }); } }
    this.collect(); for (const r of this.rivals) r.onAct();
  }
  drain() { const e = this.events; this.events = []; return e; }
  result(): Score { return (this.score ??= evaluate(this.broker, this.calm, this.sim.stocks, this.maxDd)); }
  rivalScores() { return this.rivals.map(r => ({ id: r.id, ...(r.rule.oni ? { oni: true } : {}), score: evaluate(r.broker, r.calm, this.sim.stocks, r.maxDd), pnlPct: (r.broker.realized / Math.max(1, r.broker.capital)) * 100, trades: r.broker.trades.length })); }

  save(): SavedSession { return { init: this.init, ticks: this.ticks, log: this.log, at: Date.now(), v: ENGINE }; }
  /** 途中から再開。同じ相場コードなので、記録した操作をなぞるだけで完全に元に戻る */
  static resume(s: SavedSession): Session {
    const x = new Session(s.init); let k = 0; const play = () => { while (k < s.log.length && s.log[k]!.t <= x.ticks) x.act(s.log[k++]!.a); };
    play(); while (x.ticks < s.ticks && !x.sim.closed) { x.tick(); play(); } x.events = []; return x;
  }
}
