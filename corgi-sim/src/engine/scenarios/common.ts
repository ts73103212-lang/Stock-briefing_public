import type { Company, Difficulty, PatternId } from '../../content/types';
import type { Director, Script } from '../director';
import type { Rng } from '../rng';
import type { ScenarioSetup } from '../types';
import { AM, CONT } from '../tse';

export interface Scenario {
  id: PatternId;
  /** 似合う銘柄の大きさ */
  caps?: Company['cap'][];
  setup(r: Rng, c: Company, d: Difficulty): ScenarioSetup;
  run(c: Director): Script;
}

/** 主役の出来事が終わったあとの時間。小さな波と小さな分岐を引けまで作る */
export function* tail(c: Director, bias: number): Script {
  let b = bias;
  while (c.left > 24) {
    const kind = c.rng.next();
    if (c.m < AM && c.m > AM - 22) { yield* c.hover(c.u, AM - c.m, 0.12, 0.7); continue; }
    if (kind < 0.42) yield* c.hover(c.u + b * 0.08, c.r(16, 34), 0.17, 0.8);
    else {
      const f = c.f(), from = c.u;
      const tide = b + 0.8 * f.market + 0.6 * f.slope + 0.4 * f.sector + 0.4 * f.daily + 0.6 * f.news + 0.9 * f.ext;
      const dir: 1 | -1 = c.rng.chance(0.5 + 0.36 * Math.tanh(tide)) ? 1 : -1;
      yield* c.move(dir > 0 ? 'inst' : 'profit', from + dir * c.r(0.3, 0.7), c.r(14, 28), { vol: 1.1 });
      if (c.left < 30) break;
      const good = c.resolve({
        id: 'follow', dir, base: -0.05, w: { vwap: 0.45, ma: 0.35, market: 0.55, burst: 0.3, ext: 0.7, room: 0.25 },
        question: dir > 0 ? `${c.yen(c.u)}まで上げてきた。この上げは続く？` : `${c.yen(c.u)}まで下げてきた。この下げは続く？`,
        yes: dir > 0 ? '押し目を待っていた買い手が追いかけ、上げが伸びた。' : '戻りを待っていた売り手が値を下げて売り、下げが深くなった。',
        no: dir > 0 ? '追いかける買い手が続かず、短期勢の利益確定で押し戻された。' : '売りが一巡し、割安と見た買いで切り返した。',
      });
      if (good) { yield* c.move('momo', c.u + dir * c.r(0.25, 0.55), c.r(10, 22), { vol: 1.35 }); b = dir * Math.max(0.3, Math.abs(b)); }
      else { yield* c.move(dir > 0 ? 'profit' : 'contra', from - dir * c.r(0, 0.25), c.r(10, 24), { vol: 1.1 }); b *= f.market * dir > 0 ? 0.8 : -0.4; }
    }
  }
  c.vol(1.15);
  yield* c.press(b >= 0 ? 'inst' : 'profit', 0.004 * Math.sign(b || 1) * Math.min(1, Math.abs(b)), Math.max(0, c.left - 1));
}

export const toLunch = (c: Director) => Math.max(0, AM - c.m);
export { AM, CONT };
export const capPct = (x: number) => Math.round(x * 100);
