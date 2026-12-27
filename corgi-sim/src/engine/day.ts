import { COMPANIES, REACT } from '../content/companies';
import { PATTERN_IDS, type Company, type Difficulty, type Macro, type PatternId, type React } from '../content/types';
import { Director, type Script } from './director';
import { CALM_MACRO, drawMacro, pushOf, reactOf, WIND } from './macro';
import { MarketSim } from './market';
import { pickOverlays } from './overlays';
import { Rng } from './rng';
import { SCENARIOS } from './scenarios';
import { planLimit, takeOver, type LimitPlan } from './scenarios/limit';
import { planReport, report } from './scenarios/report';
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

const PRIME = COMPANIES.filter(c => c.market !== 'growth'), GROWTH = COMPANIES.filter(c => c.market === 'growth');
/** 1銘柄がグロースになる割合。難易度1と授業では出さない */
export const GROWTH_SHARE: Record<Difficulty, number> = { 1: 0, 2: 0.1, 3: 0.18, 4: 0.26, 5: 0.32 };
/** 授業では、どの業種も同じように動く */
const PLAIN: React = { fx: 0, rate: 0, oil: 0, us: 0, mkt: 1, own: 1 };

interface Morning { macro: Macro; lesson: boolean; growth: boolean }
function makeSpec(r: Rng, pattern: PatternId, d: Difficulty, used: Set<string>, day: Morning): StockSpec {
  const sc = SCENARIOS[pattern], fit = (all: Company[]) => all.filter(c => (!sc.caps || sc.caps.includes(c.cap)) && !used.has(c.code)); const young = day.growth ? fit(GROWTH) : [], pool = young.length ? young : fit(PRIME);
  const company: Company = r.pick(pool.length ? pool : PRIME); used.add(company.code);
  const large = company.cap === 'large', mid = company.cap === 'mid', g = company.market === 'growth', setup = sc.setup(r.fork('setup'), company, d);
  // グロースは値幅制限が広い値段の会社にする。値動きが大きい分、ふつうの値段では制限にすぐ届いてしまい、売買できない日が増える
  const band = [[1000, 1350], [1500, 1850], [2000, 2450]] as const, at = g ? r.range(0, 3) : 0, zone = band[Math.min(2, Math.floor(at))]!;
  const prevClose = roundTick(g ? zone[0] + (zone[1] - zone[0]) * (at % 1) : large ? (r.chance(0.6) ? r.range(1200, 2950) : r.range(3050, 4900)) : mid ? r.range(1000, 2950) : r.range(620, 2300), large);
  const sigma = (large ? r.range(0.013, 0.02) : mid ? r.range(0.019, 0.03) : r.range(0.028, 0.044)) * (setup.sigma ?? 1) * (g ? 1.22 : 1);
  const turnover = (large ? r.range(8, 32) : mid ? r.range(1.2, 6) : r.range(0.35, 1.8)) * 1e9 * (g ? 0.4 : 1);
  const react = day.lesson ? PLAIN : reactOf(company), push = day.lesson ? 0 : pushOf(react, day.macro);
  if (!day.lesson) { // 材料で開く窓は業種ごとの飛びやすさで伸び縮みし、朝の条件の分だけずれる。窓が主役の型の、窓の向きまでは変えない
    if (setup.news?.length) setup.gap *= Math.sqrt(react.own);
    const to = setup.gap + push * WIND.gap; setup.gap = Math.abs(setup.gap) < 0.4 ? to : Math.sign(setup.gap) * Math.max(Math.abs(setup.gap) * 0.7, Math.sign(setup.gap) * to);
  }
  return { company, pattern, difficulty: d, setup, prevClose, sigma, beta: large ? r.range(0.8, 1.2) : mid ? r.range(0.7, 1.3) : r.range(0.4, 1.1), dayVolume: Math.round(turnover / prevClose / 100) * 100, large, react, wind: day.lesson ? 0 : (push - pushOf(REACT[company.sector], day.macro)) * WIND.day };
}

export interface StepInfo { minuteEnd: boolean; lunch: boolean; closed: boolean }

/** 1日ぶんの相場。step() を呼ぶたびに1ティックだけ進む。先の値動きは存在しない */
export class DaySim {
  readonly cfg: DayConfig; readonly market: MarketSim; readonly stocks: StockSim[] = []; readonly directors: Director[] = [];
  minute = -1; sub = SUB - 1; closed = false;
  private scripts: Script[][] = []; /** 突発のIRなどの予定。授業では作らない */ private plan: LimitPlan | null = null;

  constructor(cfg: DayConfig) {
    this.cfg = cfg; const r = new Rng(`day|${cfg.code}|${cfg.difficulty}`); const used = new Set<string>();
    const lesson = !!cfg.lesson, macro = lesson ? CALM_MACRO : drawMacro(cfg.code, cfg.env.trend), young = new Rng(`growth|${cfg.code}|${cfg.difficulty}`);
    const grow = cfg.patterns.map((_, i) => { const x = young.next(); return cfg.growth !== undefined ? cfg.growth && !i : !lesson && x < GROWTH_SHARE[cfg.difficulty]; });
    const specs = cfg.patterns.map((p, i) => makeSpec(r.fork('stock' + i), p, cfg.difficulty, used, { macro, lesson, growth: grow[i]! }));
    const tilt = specs[0]!.setup.market;
    this.market = new MarketSim(r.fork('market'), cfg.env, tilt, lesson, specs.map(s => s.company.sector), macro);
    specs.forEach((spec, i) => {
      if (cfg.difficulty === 5) spec.setup.weights = { ...spec.setup.weights, noise: (spec.setup.weights?.noise ?? 1) * 1.12 };
      const st = new StockSim(spec, r.fork('sim' + i)); st.idx = i; st.attach(this.market); const dir = new Director(st, this.market, r.fork('dir' + i), cfg.difficulty);
      this.stocks.push(st); this.directors.push(dir);
      this.scripts.push([SCENARIOS[spec.pattern].run(dir), ...pickOverlays(dir, cfg.difficulty, !!cfg.lesson).map(o => o(dir))]);
    });
    // 決算の予定。時刻だけを決めて、画面に出す。中身は発表の瞬間まで引かない
    const q = lesson && !cfg.report ? null : planReport(new Rng(`report|${cfg.code}|${cfg.difficulty}`), cfg.difficulty, specs, cfg.report); if (q) this.stocks[q.k]!.report = { minute: q.at, res: null };
    if (!cfg.lesson) this.plan = planLimit(new Rng(`limit|${cfg.code}|${cfg.difficulty}`), cfg.difficulty, this.directors);
  }

  step(): StepInfo {
    const info: StepInfo = { minuteEnd: false, lunch: false, closed: false };
    if (this.closed) { info.closed = true; return info; }
    if (this.sub === SUB - 1) {
      this.minute++; this.sub = 0;
      if (this.cfg.reseedAt !== undefined && this.minute === this.cfg.reseedAt) this.reseed(this.cfg.reseed ?? 'x');
      if (this.minute >= CONT) { this.market.tick(CONT, 0); for (const s of this.stocks) s.closeAuction(); this.closed = true; info.closed = info.minuteEnd = true; return info; }
      this.stocks.forEach((s, i) => { s.beginMinute(this.minute); const big = this.plan && takeOver(this.plan, this.directors[i]!, i); if (big) { this.plan = null; this.scripts[i] = [big]; }
        if (s.report && !s.report.res && this.minute === s.report.minute) this.scripts[i] = [report(this.directors[i]!)];
        this.scripts[i] = this.scripts[i]!.filter(g => !g.next().done); });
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
