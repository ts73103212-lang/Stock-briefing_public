import type { SectorId } from '../content/types';
import { Rng } from './rng';
import { BARS, CONT, SUB, volShape } from './tse';
import { newBars, type Bars, type MarketEnv, type News } from './types';

/** 架空の指数「コーギー平均（CG225）」とセクターの強弱 */
export class MarketSim {
  readonly sigma: number; readonly prevClose: number;
  bars: Bars = newBars(); news: News[] = [];
  logRet = 0; tickRet = 0;
  sectors = new Map<SectorId, { log: number; drift: number; tick: number; path: number[] }>();
  private segs: { until: number; slope: number }[] = [];
  private shocks: { left: number; tau: number }[] = [];
  private rng: Rng; private started = false;

  constructor(rng: Rng, env: MarketEnv, tilt: number | undefined, calm: boolean, sectorIds: SectorId[]) {
    this.rng = rng;
    this.sigma = [0.007, 0.0095, 0.013, 0.019][Math.max(0, Math.min(3, Math.round(env.vol)))]! * (calm ? 0.85 : 1);
    this.prevClose = Math.round(rng.range(39000, 46000) * 100) / 100;
    const day = tilt !== undefined ? tilt * rng.range(0.8, 1.5) : rng.normal() * 0.6 + env.trend * 0.3;
    const gap = day * 0.25 + rng.normal() * 0.25 + env.trend * 0.08; this.logRet = gap * this.sigma;
    const flip = tilt === undefined && !calm && rng.chance(0.3);
    let at = 0;
    for (const until of [40, 150, 235, BARS]) {
      const share = (until - at) / CONT; const back = flip && at >= 150 ? -1.3 : 1;
      this.segs.push({ until, slope: (day * back * share + rng.normal() * 0.22) / (until - at) }); at = until;
    }
    for (const id of sectorIds) if (!this.sectors.has(id)) this.sectors.set(id, { log: (env.sectors[id] ?? 0) * 0.0015, drift: ((env.sectors[id] ?? 0) * 0.35 + rng.normal() * 0.35) / CONT, tick: 0, path: [] });
  }
  setRng(r: Rng) { this.rng = r; }
  /** 突発的な指数の動き。size は指数の日中σ単位 */
  shock(size: number, tau = 12) { this.shocks.push({ left: size, tau }); }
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
    for (const s of this.sectors.values()) { s.tick = first ? 0 : (s.drift * dt + r.normal() * 0.022 * Math.sqrt(dt)) * this.sigma; s.log += s.tick; }
    const p = Math.round(this.prevClose * Math.exp(this.logRet) * 100) / 100, b = this.bars;
    if (sub === 0) { b.o.push(p); b.h.push(p); b.l.push(p); b.c.push(p); b.v.push(1); for (const s of this.sectors.values()) s.path.push(s.log); }
    else { const i = b.c.length - 1; b.c[i] = p; b.h[i] = Math.max(b.h[i]!, p); b.l[i] = Math.min(b.l[i]!, p); for (const s of this.sectors.values()) s.path[i] = s.log; }
  }
  get changePct() { return (Math.exp(this.logRet) - 1) * 100; }
}
