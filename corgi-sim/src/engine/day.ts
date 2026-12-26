import { COMPANIES } from '../content/companies';
import { PATTERN_IDS, type Company, type Difficulty, type PatternId } from '../content/types';
import { Director, type Script } from './director';
import { MarketSim } from './market';
import { pickOverlays } from './overlays';
import { Rng } from './rng';
import { SCENARIOS } from './scenarios';
import { planLimit, takeOver, type LimitPlan } from './scenarios/limit';
import { StockSim } from './stock';
import { AM, CONT, roundTick, SUB } from './tse';
import type { DayConfig, StockSpec } from './types';

/** 難易度ごとに出やすい型 */
export const PATTERN_POOL: Record<Difficulty, PatternId[]> = {
  1: ['trend_up', 'trend_down', 'range', 'breakout', 'double_bottom', 'quiet_day', 'yorizoko', 'vwap_battle'],
  2: ['trend_up', 'trend_down', 'range', 'breakout', 'double_top', 'double_bottom', 'yoriten', 'yorizoko', 'gap_fill', 'vwap_battle', 'round_number', 'earnings_surge', 'revision_up', 'quiet_day'],
  3: ['breakout', 'triangle', 'double_top', 'double_bottom', 'yoriten', 'yorizoko', 'gap_fill', 'lunch_flip', 'closing_drive', 'earnings_surge', 'revision_up', 'sell_the_news', 'bad_news_out', 'short_squeeze', 'creep_crash', 'panic_rebound', 'dead_cat', 'sector_rotation', 'inago_tower', 'trend_up', 'trend_down'],
  4: PATTERN_IDS.filter(p => p !== 'quiet_day'), 5: PATTERN_IDS.filter(p => p !== 'range' && p !== 'quiet_day'),
};

function makeSpec(r: Rng, pattern: PatternId, d: Difficulty, used: Set<string>): StockSpec {
  const sc = SCENARIOS[pattern]; const pool = COMPANIES.filter(c => (!sc.caps || sc.caps.includes(c.cap)) && !used.has(c.code));
  const company: Company = r.pick(pool.length ? pool : COMPANIES); used.add(company.code);
  const large = company.cap === 'large'; const setup = sc.setup(r.fork('setup'), company, d);
  const prevClose = roundTick(large ? (r.chance(0.6) ? r.range(1200, 2950) : r.range(3050, 4900)) : company.cap === 'mid' ? r.range(1000, 2950) : r.range(620, 2300), large);
  const sigma = (large ? r.range(0.013, 0.02) : company.cap === 'mid' ? r.range(0.019, 0.03) : r.range(0.028, 0.044)) * (setup.sigma ?? 1);
  const turnover = (large ? r.range(8, 32) : company.cap === 'mid' ? r.range(1.2, 6) : r.range(0.35, 1.8)) * 1e9;
  return { company, pattern, difficulty: d, setup, prevClose, sigma, beta: large ? r.range(0.8, 1.2) : company.cap === 'mid' ? r.range(0.7, 1.3) : r.range(0.4, 1.1), dayVolume: Math.round(turnover / prevClose / 100) * 100, large };
}

export interface StepInfo { minuteEnd: boolean; lunch: boolean; closed: boolean }

/** 1日ぶんの相場。step() を呼ぶたびに1ティックだけ進む。先の値動きは存在しない */
export class DaySim {
  readonly cfg: DayConfig; readonly market: MarketSim; readonly stocks: StockSim[] = []; readonly directors: Director[] = [];
  minute = -1; sub = SUB - 1; closed = false;
  private scripts: Script[][] = []; /** 突発のIRなどの予定。授業では作らない */ private plan: LimitPlan | null = null;

  constructor(cfg: DayConfig) {
    this.cfg = cfg; const r = new Rng(`day|${cfg.code}|${cfg.difficulty}`); const used = new Set<string>();
    const specs = cfg.patterns.map((p, i) => makeSpec(r.fork('stock' + i), p, cfg.difficulty, used));
    const tilt = specs[0]!.setup.market;
    this.market = new MarketSim(r.fork('market'), cfg.env, tilt, !!cfg.lesson, specs.map(s => s.company.sector));
    specs.forEach((spec, i) => {
      if (cfg.difficulty === 5) spec.setup.weights = { ...spec.setup.weights, noise: (spec.setup.weights?.noise ?? 1) * 1.12 };
      const st = new StockSim(spec, r.fork('sim' + i)); st.idx = i; st.attach(this.market); const dir = new Director(st, this.market, r.fork('dir' + i), cfg.difficulty);
      this.stocks.push(st); this.directors.push(dir);
      this.scripts.push([SCENARIOS[spec.pattern].run(dir), ...pickOverlays(dir, cfg.difficulty, !!cfg.lesson).map(o => o(dir))]);
    });
    if (!cfg.lesson) this.plan = planLimit(new Rng(`limit|${cfg.code}|${cfg.difficulty}`), cfg.difficulty, this.directors);
  }

  step(): StepInfo {
    const info: StepInfo = { minuteEnd: false, lunch: false, closed: false };
    if (this.closed) { info.closed = true; return info; }
    if (this.sub === SUB - 1) {
      this.minute++; this.sub = 0;
      if (this.cfg.reseedAt !== undefined && this.minute === this.cfg.reseedAt) this.reseed(this.cfg.reseed ?? 'x');
      if (this.minute >= CONT) { this.market.tick(CONT, 0); for (const s of this.stocks) s.closeAuction(); this.closed = true; info.closed = info.minuteEnd = true; return info; }
      this.stocks.forEach((s, i) => { s.beginMinute(this.minute); const big = this.plan && takeOver(this.plan, this.directors[i]!, i); if (big) { this.plan = null; this.scripts[i] = [big]; } this.scripts[i] = this.scripts[i]!.filter(g => !g.next().done); });
    } else this.sub++;
    this.market.tick(this.minute, this.sub);
    for (const s of this.stocks) s.tick(this.sub, this.market);
    if (this.sub === SUB - 1) { info.minuteEnd = true; info.lunch = this.minute === AM - 1; }
    return info;
  }
  /** minute 分の終わりまで進める */
  runTo(minute: number, each?: () => boolean | void) { while (!this.closed && !(this.minute >= minute && this.sub === SUB - 1)) { this.step(); if (each?.()) return; } }
  private reseed(tag: string) {
    const r = new Rng(`reseed|${this.cfg.code}|${tag}`); this.market.setRng(r.fork('m'));
    this.stocks.forEach((s, i) => { s.setRng(r.fork('s' + i)); this.directors[i]!.rng = r.fork('d' + i); });
    // まだ起きていない一大事は、この先の乱数の一部。引き直した相場では、ふだんと同じまれさで起きる
    if (this.plan) this.plan = planLimit(new Rng(`limit|${this.cfg.code}|${tag}`), this.cfg.difficulty, this.directors, this.minute - 1);
  }
}
