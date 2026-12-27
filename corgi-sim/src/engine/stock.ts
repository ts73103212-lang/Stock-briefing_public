import { Rng } from './rng';
import { buildHistory, dailyLevels, type History } from './history';
import { observe, type View } from './observe';
import type { MarketSim } from './market';
import { AM, BARS, CONT, limitWidth, roundTick, SUB, tickSize, volShape, volumeShape } from './tse';
import { ACTORS, newBars, type Actor, type Bars, type Beat, type Decision, type Features, type Level, type LevelKind, type LimitEvent, type News, type Report, type StockSpec, type Weights } from './types';

/** 1分あたりの標準的な揺れ（日中σ単位） */
export const SM = 0.0555;
const zero = (): Record<Actor, number> => ({ inst: 0, momo: 0, contra: 0, shorts: 0, profit: 0, herd: 0, market: 0 });
export interface Print { m: number; price: number; size: number; side: 1 | -1 }

/**
 * 1銘柄の需給シミュレーション。
 * u は「前日終値からの距離」を1日の標準的な値幅(σ)で割ったもの。すべての力は u/分 で表す。
 */
export class StockSim {
  readonly spec: StockSpec; readonly hist: History; readonly limitUp: number; readonly limitDown: number;
  u = 0; vwapU = 0; openU = 0; last: number; bid: number; ask: number;
  bars: Bars = newBars(); vwap: number[] = []; levels: Level[]; news: News[] = [];
  beats: Beat[] = []; decisions: Decision[] = [];
  flowLog: Record<Actor, number[]> = { inst: [], momo: [], contra: [], shorts: [], profit: [], herd: [], market: [] };
  tape: Print[] = []; walls: { price: number; size: number; until: number; fake: boolean }[] = [];
  idx = 0; minute = -1; quoting = false; openAt = 0; closed = false;
  w: Weights; shortInterest: number;
  /** 脚本が1分ごとに書き込む力 */
  script = zero(); volTarget = 1; private vol = 1;
  /** 参加者の持ち高と平均コスト */
  herd = 0; herdCost = 0; shorts: number; shortCost: number;
  att = 0.4;
  /** 大口が「流れに沿って」売買する傾き。画面に見える手がかりと同じ材料で決まる */
  lean = 0;
  /** 突発のIRなどで値幅制限へ向かった記録。pin は張り付いている向き、queue は張り付きに並ぶ注文の厚さ（板の普段の何倍か） */
  event: LimitEvent | null = null; pin: 0 | 1 | -1 = 0; queue = 0; queueTo = 0;
  /** 取引時間中の決算の予定。時刻は寄り付き前から分かる。中身（res）は発表の瞬間まで null */
  report: Report | null = null;
  private halt: { m: number; sub: number; to: number; until: number } | null = null;
  private bursts: { actor: Actor; left: number; tau: number }[] = [];
  private rng: Rng; private uHist: number[] = []; private pv = 0; private vv = 0; private sprd: number; private flow = 0;
  /** すぐ消える細かなゆらぎ（板の薄いところをつつく注文）。ヒゲのもと */
  private micro = 0;

  constructor(spec: StockSpec, rng: Rng) {
    this.spec = spec; this.rng = rng; const s = spec.setup;
    this.hist = buildHistory(rng.fork('hist'), s.daily, spec.prevClose, spec.sigma, spec.dayVolume, spec.large, s.preRun);
    this.levels = dailyLevels(this.hist, spec.prevClose, spec.sigma, spec.large);
    const lw = limitWidth(spec.prevClose); this.limitUp = roundTick(spec.prevClose + lw, spec.large, 'down'); this.limitDown = Math.max(1, roundTick(spec.prevClose - lw, spec.large, 'up'));
    this.w = { momo: 1, contra: 1, herd: 1, profit: 1, noise: 1, level: 1, ...s.weights };
    this.shortInterest = s.shortInterest ?? rng.range(0.1, 0.45); this.shorts = this.shortInterest * 0.7; this.shortCost = -0.2;
    this.news = [...(s.news ?? [])]; this.openAt = s.quoteDelay ?? 0; this.quoting = this.openAt > 0;
    this.u = this.quoting ? Math.sign(s.gap) * 0.3 : s.gap; this.sprd = (spec.large || spec.company.cap === 'mid' ? 1 : 2) + (spec.company.market === 'growth' ? 1 : 0);
    this.att += Math.abs(s.gap) * 0.35 + (s.news?.length ? 0.5 : 0);
    this.last = this.bid = this.ask = this.px(this.u); this.quote(); this.preQuote();
  }
  /** 寄り付き前の気配。本当の寄り値とは少しずれる（ずれ方は値動きと関係がなく、手がかりにならない）。相場の乱数には触れない */
  private guideU = 0;
  private preQuote() {
    const S = this.spec, r = new Rng(`guide|${S.prevClose}|${S.dayVolume}|${S.setup.gap}`); this.guideU = S.setup.gap * (1 + 0.1 * r.normal()) + 0.09 * r.normal();
    const p = Math.max(this.limitDown, Math.min(this.limitUp, this.px(this.guideU))); this.last = this.bid = this.ask = p; this.guideU = this.toU(p);
  }
  setRng(r: Rng) { this.rng = r; }
  px(u: number) { return roundTick(this.spec.prevClose * Math.exp(u * this.spec.sigma), this.spec.large); }
  toU(p: number) { return Math.log(p / this.spec.prevClose) / this.spec.sigma; }
  get tickYen() { return tickSize(this.last, this.spec.large); }
  /** 寄り付き前の気配（前日比%）。実際の寄り値とは少しずれる */
  get setupGapPct() { return Math.round(this.guideU * this.spec.sigma * 1000) / 10; }
  /** n分前からの動き */
  ret(n: number) { const h = this.uHist; return h.length ? this.u - h[Math.max(0, h.length - 1 - n)]! : 0; }
  get dayHigh() { return this.toU(Math.max(...this.bars.h.slice(this.openAt))); }
  get dayLow() { return this.toU(Math.min(...this.bars.l.slice(this.openAt))); }

  /** 取引時間中の特別気配。この分の sub ティック目から売買を止め、until 分に to の値段で再開する */
  special(sub: number, to: number, until: number) { this.halt = { m: this.minute, sub, to, until }; }
  /** 値幅制限に張り付かせる（0 ではがす）。注文が片側だけに並び、反対側の注文は待たされる */
  stick(dir: 0 | 1 | -1, queue = 0) { this.pin = dir; this.queue = this.queueTo = queue; }
  /** それまでの脚本が残した余波を消す。一大事は、それまでの筋書きより強い */
  calm() { this.bursts = []; this.walls = []; this.script = zero(); }
  /** 次の値段が、いきなり離れた所に付く。間の値段では売買できない */
  leap(to: number) { const u = Math.max(this.toU(this.limitDown), Math.min(this.toU(this.limitUp), to)); this.flowLog.momo[this.minute]! += u - this.u; this.u = u; }
  burst(actor: Actor, size: number, tau = 4) { this.bursts.push({ actor, left: size, tau }); }
  addLevel(id: string, kind: LevelKind, u: number, strength: number, label: string): Level {
    const l: Level = { id, kind, u, price: this.px(u), strength, label, tests: 0, broken: false, brokenAt: -1, from: Math.max(0, this.minute), near: false };
    this.levels = this.levels.filter(o => o.id !== id && Math.abs(o.u - u) > 0.1); this.levels.push(l); return l;
  }
  publish(n: News) { this.news.push(n); this.att += 1 + Math.abs(n.surprise); }

  private quote() {
    const p = Math.max(this.limitDown, Math.min(this.limitUp, this.spec.prevClose * Math.exp((this.u + this.micro) * this.spec.sigma)));
    const t = tickSize(p, this.spec.large), L = this.spec.large;
    this.bid = roundTick(p - (t * this.sprd) / 2, L, 'near'); this.ask = roundTick(this.bid + t * this.sprd, L);
    this.bid = Math.max(this.limitDown, Math.min(this.bid, this.limitUp)); this.ask = Math.max(this.bid, Math.min(this.ask, this.limitUp));
    const up = this.rng.next() < 0.5 + 0.35 * Math.tanh(this.flow / 0.03);
    this.last = up ? this.ask : this.bid; return up;
  }
  get lockedUp() { return this.last >= this.limitUp && this.bid >= this.limitUp; }
  get lockedDown() { return this.last <= this.limitDown && this.ask <= this.limitDown + this.tickYen * this.sprd; }

  /** 1分の始まり。脚本を動かす前に呼ぶ */
  beginMinute(m: number) { this.minute = m; this.script = zero(); for (const a of ACTORS) this.flowLog[a].push(0); if (this.halt && m >= this.halt.until) { this.u = this.halt.to; this.halt = null; this.quoting = false; } if (this.quoting && !this.halt && m >= this.openAt) { this.quoting = false; this.u = this.spec.setup.gap; } if (m === this.openAt) this.openU = this.u;
    if (m > this.openAt + 4) {
      const f = this.features(), k = [2.1, 1.6, 1.25, 0.85, 0.75][this.spec.difficulty - 1]!;
      this.lean = 0.0032 * k * Math.max(-1.6, Math.min(1.6, 0.5 * f.vwap + 0.45 * f.slope + 0.55 * f.market + 0.35 * f.sector + 0.3 * f.daily + 0.7 * f.news + 0.4 * f.burst + 0.9 * f.ext));
    }
  }

  tick(sub: number, mk: MarketSim) {
    const m = this.minute, dt = 1 / SUB, r = this.rng, S = this.spec, W = this.w;
    if (this.halt && (m > this.halt.m || sub >= this.halt.sub)) { if (!this.quoting) { this.quoting = true; if (this.event && !this.event.run) this.event.run = this.last; } }
    if (this.pin || (this.halt && this.quoting)) { this.stuck(sub); return; }
    if (this.quoting) { // 特別気配: 値だけが切り上がり、売買は成立しない
      const g = S.setup.gap; this.u += (g * 0.95 - this.u) * (1 / Math.max(1, (this.openAt - m) * SUB - sub)); this.quote(); this.last = this.px(this.u); this.write(sub, 0); return;
    }
    if (m === this.openAt && sub === 0) { this.herdCost = this.u; if (S.setup.gap > 0.4) { this.herd += 0.12 * W.herd * Math.min(2, S.setup.gap); } }
    const F = zero(); const u = this.u, vu = this.vwapU || u, r5 = this.ret(5), att = 0.7 + 0.5 * this.att;
    // 順張り: 直近の動きに乗る。伸び切ると続かない
    F.momo += 0.0115 * W.momo * att * Math.tanh(r5 / 0.13) * Math.max(0, 1 - Math.abs(u - vu) / 2.4);
    // 押し目・逆張り: VWAPから離れるほど戻そうとする
    F.contra -= 0.009 * W.contra * Math.tanh((u - vu) / 0.8);
    // 節目の攻防
    for (const l of this.levels) {
      if (l.from > m) continue; const d = u - l.u, cool = l.brokenAt >= 0 && m - l.brokenAt < 8;
      if (Math.abs(d) < 0.13 && !cool) {
        if (!l.near) { l.near = true; l.tests++; l.strength *= 0.9; }
        const push = 0.045 * l.strength * W.level * (1 - Math.abs(d) / 0.13);
        if (l.kind === 'S' && d > -0.05) F.contra += push; else if (l.kind === 'R' && d < 0.05) F.contra -= push;
      } else if (Math.abs(d) > 0.22) l.near = false;
      if (!cool && ((l.kind === 'R' && d > 0.09) || (l.kind === 'S' && d < -0.09)) && m > this.openAt + 1) {
        const dir = d > 0 ? 1 : -1; l.broken = true; l.brokenAt = m; l.kind = dir > 0 ? 'S' : 'R'; l.tests = 0;
        const x = this.features(m); const go = 0.25 + 0.55 * x.rvol + 0.3 * dir * x.market + r.normal() * 0.5;
        this.burst(go > 0 ? 'momo' : 'contra', dir * go * l.strength * 0.4 * W.momo, 4);
        this.att += 0.25 * l.strength;
      }
    }
    // イナゴ個人: 遅れて飛びつき、含み損に耐えられず投げる
    const chase = Math.max(0, Math.tanh(this.ret(12) / 0.35) - 0.35);
    if (chase > 0) { const f = 0.014 * W.herd * att * chase; F.herd += f; this.herdCost = (this.herdCost * this.herd + u * f * dt) / (this.herd + f * dt + 1e-9); this.herd += f * dt; }
    if (this.herd > 0.02 && u < this.herdCost - 0.45) { const f = Math.min(this.herd / dt, 0.055 * Math.min(1, 0.3 + this.herd * 1.6)); F.herd -= f; this.herd -= f * dt; }
    // 空売り: 上がりすぎに売り、担がれると買い戻す
    if (u - vu > 0.55 && r5 < 0.02) { const f = 0.009 * (0.4 + this.shortInterest); F.shorts -= f; this.shortCost = (this.shortCost * this.shorts + u * f * dt) / (this.shorts + f * dt + 1e-9); this.shorts += f * dt; }
    if (this.shorts > 0.02 && u > this.shortCost + 0.8) { const f = Math.min(this.shorts / dt, 0.03 * this.shorts * Math.min(2.5, u - this.shortCost)); F.shorts += f; this.shorts -= f * dt; }
    else if (this.shorts > 0.02 && u < this.shortCost - 1.1) { const f = 0.006 * this.shorts; F.shorts += f; this.shorts -= f * dt; }
    // 利益確定
    F.profit -= 0.010 * W.profit * Math.max(0, Math.tanh((u - this.openU - 0.9) / 0.7));
    for (const b of this.bursts) { const f = b.left / b.tau; F[b.actor] += f; b.left -= f * dt; }
    F.inst += this.lean;
    let total = 0; for (const a of ACTORS) { F[a] += this.script[a]; if (a !== 'market') total += F[a]; }
    const sec = mk.sectors.get(S.company.sector)!; F.market = ((S.beta * S.react.mkt * mk.tickRet + sec.tick) / S.sigma) / dt + S.wind / CONT / S.sigma;
    total += F.market; this.flow = total;
    const shape = volShape(m); let z = r.normal(); if (r.next() < 0.004) z *= 3.2;
    this.micro += -this.micro * 0.22 + r.normal() * 0.026 * shape * W.noise * (0.7 + 0.3 * att);
    const amp = SM * 0.86 * shape * W.noise * (0.85 + 0.15 * att);
    let nu = u + total * dt + z * amp * Math.sqrt(dt);
    const hiU = this.toU(this.limitUp), loU = this.toU(this.limitDown); nu = Math.max(loU, Math.min(hiU, nu)); this.u = nu;
    const ll = this.flowLog; for (const a of ACTORS) ll[a][m]! += F[a] * dt;
    // 出来高
    this.vol += (this.volTarget - this.vol) * 0.12;
    this.att += (0.012 * Math.min(4, Math.abs(r5) / (SM * 2.2)) - this.att * 0.03) * dt * 2;
    const locked = this.lockedUp || this.lockedDown;
    let v = (S.dayVolume / CONT / SUB) * volumeShape(m) * this.vol * (0.55 + 0.5 * att) * (0.62 + 0.3 * Math.abs(z) + 7 * Math.abs(total - F.market)) * r.logn(0.35) * (S.setup.liquidity ?? 1) * (locked ? 0.12 : 1);
    if (m === this.openAt && sub === 0) v *= 5 + this.openAt * 0.8;
    const size = Math.max(100, Math.round(v / 100) * 100);
    const up = this.quote(); this.write(sub, size);
    this.tape.push({ m, price: this.last, size: Math.max(100, Math.round((size * r.range(0.15, 0.7)) / 100) * 100), side: up ? 1 : -1 }); if (this.tape.length > 40) this.tape.shift();
    if (sub === SUB - 1) this.uHist.push(this.u);
  }

  /** 売買がほとんど成立しない時間。特別気配は値だけが動き、張り付きは制限いっぱいの値段でわずかに約定する */
  private stuck(sub: number) {
    const m = this.minute, h = this.halt, r = this.rng, S = this.spec, d = this.pin || Math.sign((h?.to ?? 0) - this.u) || 1, ll = this.flowLog, was = this.u; this.micro = 0; this.flow = d * 0.05;
    if (this.pin) {
      this.last = this.bid = this.ask = this.pin > 0 ? this.limitUp : this.limitDown; this.u = this.toU(this.last); this.queue += (this.queueTo - this.queue) * 0.07 + this.queue * r.normal() * 0.03;
      const v = Math.max(100, Math.round(((S.dayVolume / CONT / SUB) * volumeShape(m) * 0.35 * r.logn(0.6)) / 100) * 100); this.write(sub, v); ll.momo[m]! += d * 0.0012; ll.herd[m]! += d * 0.0008; ll.profit[m]! -= d * 0.002;
      this.tape.push({ m, price: this.last, size: Math.max(100, Math.round((v * r.range(0.15, 0.7)) / 100) * 100), side: this.pin }); if (this.tape.length > 40) this.tape.shift();
    } else { this.u += (h!.to - this.u) / Math.max(1, (h!.until - m) * SUB - sub); this.quote(); this.last = Math.max(this.limitDown, Math.min(this.limitUp, this.px(this.u))); this.write(sub, 0); ll.momo[m]! += (this.u - was) * 0.12; ll.herd[m]! += (this.u - was) * 0.06; }
    this.att += (0.05 - this.att * 0.03) / SUB; if (sub === SUB - 1) this.uHist.push(this.u);
  }

  /** 15:30 のクロージング・オークション */
  closeAuction() {
    if (this.pin) { this.beginMinute(CONT); this.write(0, Math.round((this.spec.dayVolume * 0.02 * this.rng.logn(0.3)) / 100) * 100); this.closed = true; return; }
    this.beginMinute(CONT); this.u += this.rng.normal() * 0.07 + this.flow * 0.6; this.quote();
    this.last = Math.min(this.limitUp, Math.max(this.limitDown, this.px(this.u)));
    this.write(0, Math.round((this.spec.dayVolume * 0.045 * this.rng.logn(0.3)) / 100) * 100); this.closed = true;
  }
  private write(sub: number, v: number) {
    const b = this.bars, p = this.last;
    if (sub === 0) { b.o.push(p); b.h.push(p); b.l.push(p); b.c.push(p); b.v.push(v); }
    else { const i = b.c.length - 1; b.c[i] = p; b.h[i] = Math.max(b.h[i]!, p); b.l[i] = Math.min(b.l[i]!, p); b.v[i]! += v; }
    this.pv += p * v; this.vv += v; const vw = this.vv ? this.pv / this.vv : p;
    if (sub === 0) this.vwap.push(vw); else this.vwap[this.vwap.length - 1] = vw;
    this.vwapU = this.toU(vw);
  }

  private mk!: MarketSim;
  attach(mk: MarketSim) { this.mk = mk; }
  view(): View {
    const S = this.spec, mk = this.mk;
    return { t: Math.max(0, this.minute), prevClose: S.prevClose, sigma: S.sigma, dayVolume: S.dayVolume * (S.setup.liquidity ?? 1), bars: this.bars, prev: this.hist.prev, daily: this.hist.daily, vwap: this.vwap, levels: this.levels, news: this.news, shortInterest: this.shortInterest, openAt: this.openAt, index: mk.bars.c, indexSigma: mk.sigma, indexPrev: mk.prevClose, sector: mk.sectors.get(S.company.sector)?.path ?? [], mkt: S.react.mkt, report: this.report?.minute ?? null, reopen: this.report?.res?.open ?? null };
  }
  features(t = this.bars.c.length - 1): Features { return observe(this.view(), Math.max(0, Math.min(t, this.bars.c.length - 1))); }

  /** 気配板（上下 n 本）。節目と壁の近くは厚い */
  board(n = 6): { price: number; size: number; side: 1 | -1 }[] {
    const out: { price: number; size: number; side: 1 | -1 }[] = []; const S = this.spec, base = (S.dayVolume / CONT) * 0.28;
    const depth = (p: number, side: 1 | -1) => {
      const h = Math.abs(Math.sin(p * 12.9898 + Math.floor(this.minute / 2) * 78.233 + side) * 43758.5453) % 1;
      let q = base * (0.45 + h * 1.1); const u = this.toU(p);
      for (const l of this.levels) if (l.from <= this.minute && Math.abs(l.u - u) < 0.035 && (l.kind === 'S') === (side < 0)) q += base * 5 * l.strength;
      for (const wl of this.walls) if (wl.until > this.minute && Math.abs(wl.price - p) < this.tickYen * 0.6) q += wl.size;
      return Math.max(100, Math.round(q / 100) * 100);
    };
    let a = this.ask, b = this.bid; const up: typeof out = [];
    if (this.pin) { // 張り付き: 反対側の注文は一つもない。制限いっぱいの値段に、順番待ちの列ができる
      const d = this.pin, wait = Math.max(100, Math.round((base * this.queue) / 100) * 100); let p = this.last;
      for (let i = 0; i < n && p >= this.limitDown && p <= this.limitUp; i++) { out.push({ price: p, size: i ? depth(p, -d as 1 | -1) : wait, side: -d as 1 | -1 }); p = d > 0 ? roundTick(p - tickSize(p, S.large), S.large) : roundTick(p + tickSize(p + 0.05, S.large), S.large); }
      return d > 0 ? out : out.reverse();
    }
    for (let i = 0; i < n && a <= this.limitUp; i++) { up.push({ price: a, size: depth(a, 1), side: 1 }); a = roundTick(a + tickSize(a + 0.05, S.large), S.large); }
    out.push(...up.reverse());
    for (let i = 0; i < n && b >= this.limitDown; i++) { out.push({ price: b, size: depth(b, -1), side: -1 }); b = roundTick(b - tickSize(b, S.large), S.large); }
    return out;
  }
}
export { AM, BARS, CONT };
