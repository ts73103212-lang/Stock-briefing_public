import { REACT } from '../content/companies';
import type { Macro, SectorId } from '../content/types';
import { CALM_MACRO, macroNews, pushOf, WIND } from './macro';
import { Rng } from './rng';
import { BARS, CONT, SUB, volShape } from './tse';
import { newBars, type Bars, type MarketEnv, type News } from './types';

/** 架空の指数「コーギー平均（CG225）」とセクターの強弱 */
export class MarketSim {
  readonly sigma: number; readonly prevClose: number;
  bars: Bars = newBars(); news: News[] = [];
  logRet = 0; tickRet = 0;
  sectors = new Map<SectorId, { log: number; drift: number; tick: number; path: number[]; shocks: { left: number; tau: number }[] }>();
  private segs: { until: number; slope: number }[] = [];
  private shocks: { left: number; tau: number }[] = [];
  private rng: Rng; private started = false; private readonly calm: boolean;

  /** macro は朝の外の条件。寄り付き前の画面に出してよい（news にも同じ中身の文が入っている） */
  constructor(rng: Rng, env: MarketEnv, tilt: number | undefined, calm: boolean, sectorIds: SectorId[], readonly macro: Macro = CALM_MACRO) {
    this.rng = rng; this.calm = calm;
    this.sigma = [0.007, 0.0095, 0.013, 0.019][Math.max(0, Math.min(3, Math.round(env.vol)))]! * (calm ? 0.85 : 1);
    this.prevClose = Math.round(rng.range(39000, 46000) * 100) / 100;
    const day = (tilt !== undefined ? tilt * rng.range(0.8, 1.5) : rng.normal() * 0.6 + env.trend * 0.3) + macro.us * 0.12;
    const gap = day * 0.25 + rng.normal() * 0.25 + env.trend * 0.08 + macro.us * WIND.us; this.logRet = gap * this.sigma;
    const flip = tilt === undefined && !calm && rng.chance(0.3);
    let at = 0;
    for (const until of [40, 150, 235, BARS]) {
      const share = (until - at) / CONT; const back = flip && at >= 150 ? -1.3 : 1;
      this.segs.push({ until, slope: (day * back * share + rng.normal() * 0.22) / (until - at) }); at = until;
    }
    for (const id of sectorIds) if (!this.sectors.has(id)) { const w = pushOf(REACT[id], macro); this.sectors.set(id, { log: (env.sectors[id] ?? 0) * 0.0015 + w * 0.001, drift: ((env.sectors[id] ?? 0) * 0.35 + rng.normal() * 0.35 + (w * WIND.day) / this.sigma) / CONT, tick: 0, path: [], shocks: [] }); }
    const n = macroNews(macro); if (n) this.news.push(n);
  }
  setRng(r: Rng) { this.rng = r; }
  /** 突発的な指数の動き。size は指数の日中σ単位 */
  shock(size: number, tau = 12) { this.shocks.push({ left: size, tau }); }
  /** 取引中の急な知らせ。指数だけでなく、その条件に敏感な業種ほど大きくつられる（授業では指数だけ） */
  jolt(n: News, size: number, tau = 12) {
    this.news.push(n); this.shock(size, tau); const j = this.calm ? undefined : n.macro;
    if (j) for (const [id, s] of this.sectors) s.shocks.push({ left: REACT[id][j[0]] * j[1] * Math.abs(size) * 0.5, tau });
  }
  sectorFlow(id: SectorId, perDay: number) { const s = this.sectors.get(id); if (s) s.drift += perDay / CONT; }

  tick(minute: number, sub: number) {
    const first = !this.started; this.started = true; const dt = 1 / SUB, r = this.rng;
    if (first) this.tickRet = 0;
    else {
      const seg = this.segs.find(s => minute < s.until) ?? this.segs[this.segs.length - 1]!;
      let f = seg.slope;
      for (const s of this.shocks) { const x = s.left / s.tau; f += x; s.left -= x * dt; }
      const ret = (f * dt + r.normal() * 0.05 * volShape(minute) * Math.sqrt(dt)) * this.sigma;
      this.tickRet = ret; this.logRet += ret;
    }
    for (const s of this.sectors.values()) {
      let f = s.drift; if (!first) for (const z of s.shocks) { const x = z.left / z.tau; f += x; z.left -= x * dt; }
      s.tick = first ? 0 : (f * dt + r.normal() * 0.022 * Math.sqrt(dt)) * this.sigma; s.log += s.tick;
    }
    const p = Math.round(this.prevClose * Math.exp(this.logRet) * 100) / 100, b = this.bars;
    if (sub === 0) { b.o.push(p); b.h.push(p); b.l.push(p); b.c.push(p); b.v.push(1); for (const s of this.sectors.values()) s.path.push(s.log); }
    else { const i = b.c.length - 1; b.c[i] = p; b.h[i] = Math.max(b.h[i]!, p); b.l[i] = Math.min(b.l[i]!, p); for (const s of this.sectors.values()) s.path[i] = s.log; }
  }
  get changePct() { return (Math.exp(this.logRet) - 1) * 100; }
}
