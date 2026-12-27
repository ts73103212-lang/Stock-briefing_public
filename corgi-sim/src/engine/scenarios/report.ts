import type { Difficulty, PatternId } from '../../content/types';
import type { Director, Script } from '../director';
import { reportNews } from '../news';
import type { Rng } from '../rng';
import type { StockSim } from '../stock';
import { AM, clock } from '../tse';
import type { ReportResult, StockSpec } from '../types';
import { tail } from './common';

/**
 * 取引時間中の決算。どの銘柄に何時に出るかは、朝から画面に出す。中身は発表の瞬間に引く。
 * それまでは、この世のどこにも決まっていない（s.report.res が null）ので、先生も相手も知りようがない。
 */
/** 予定が入る割合（題材に決算のない1銘柄あたり）。3銘柄の日で、およそ3日に1回になる */
const RATE: Record<Difficulty, number> = { 1: 0, 2: 0.135, 3: 0.145, 4: 0.145, 5: 0.145 };
/** 発表の時刻。10時台〜14時台のきりのよい時刻か、後場の寄り付き */
const TIMES: [m: number, w: number][] = [[60, 1], [75, 1], [90, 2], [105, 1], [120, 2], [135, 1], [AM, 3], [180, 2], [195, 1], [210, 2], [225, 1], [240, 3], [255, 1], [270, 2], [285, 0.6]];
/** すでに決算や業績の話が題材になっている型には、もう一つ決算を重ねない */
const HAS_NEWS: PatternId[] = ['earnings_surge', 'revision_up', 'sell_the_news', 'bad_news_out', 'offering', 'rumor_spike'];
/** 良い数字でも売られる割合・悪い数字でも買われる割合 */
const TWIST = 0.3;

export function planReport(r: Rng, d: Difficulty, specs: StockSpec[], force?: boolean): { k: number; at: number } | null {
  const free = specs.map((_, i) => i).filter(i => !HAS_NEWS.includes(specs[i]!.pattern)), x = r.next(), k = free.length ? r.pick(free) : 0, at = r.weighted(TIMES, t => t[1])[0];
  if (force) return { k, at }; if (force === false || !free.length) return null;
  return x < 1 - (1 - RATE[d]) ** free.length ? { k, at } : null;
}

/** 決算で値が飛ぶ大きさの見込み（1日の標準的な値幅σの何倍か）。上下は同じ。朝から分かる材料だけで決まるので、画面に出してよい */
export const reportJump = (s: StockSim) => 1.45 * s.spec.react.own;
/** 決算をまたいだときに見込まれる値幅（値段に対する割合） */
export const reportMove = (s: StockSim) => Math.min(reportJump(s) * s.spec.sigma, (s.limitUp - s.spec.prevClose) / s.spec.prevClose);

/** 発表の分に、それまでの脚本に代わって走る */
export function* report(c: Director): Script {
  const s = c.s, r = c.rng, u0 = c.u, from = s.last, noise = s.w.noise, own = s.spec.react.own;
  const dir: 1 | -1 = r.chance(0.5) ? 1 : -1, good = r.chance(TWIST) ? dir < 0 : dir > 0, shock = Math.min(2.2, Math.max(0.45, r.logn(0.38))), str = Math.min(0.95, 0.42 * shock + r.range(0, 0.12));
  const edge = s.toU(dir > 0 ? s.limitUp : s.limitDown), D = dir * Math.min(1.45 * own * shock, Math.abs(edge - u0) * 0.8), n = reportNews(r, s.spec.company, good, dir, str, c.m);
  s.decisions.push({ minute: c.m, price: from, id: 'report', question: `${clock(c.m)}に決算の発表。値段は上と下、どちらへ飛ぶ？`, dir: 1, p: 0.5, ok: dir > 0, evidence: [{ key: 'news', v: 0, w: 0, note: '中身は、発表の瞬間までだれも知らない' }], yes: n.why, no: n.why });
  s.calm(); c.news(n.news); s.w.noise = noise * 1.7; c.vol(5);
  // 大きな驚きは特別気配になり、そのあいだは売買できない。小さければ、次の値段がいきなり離れた所に付く
  const mins = Math.abs(D) > 1.5 ? r.int(2, 6) : c.m === AM && Math.abs(D) > 0.9 ? r.int(1, 3) : 0, res: ReportResult = { good, dir, title: n.news.title, why: n.why, from, to: null, open: c.m + mins }, name = `${clock(c.m)}の決算は${good ? '良い数字' : '悪い数字'}、株価は${dir > 0 ? '上へ' : '下へ'}`; s.report!.res = res;
  if (mins) { s.special(0, u0 + D, c.m + mins); yield; yield* c.until(() => !s.quoting, 12); } else { s.leap(u0 + D * c.r(0.7, 0.95)); s.script.momo += D * 0.2; yield; }
  res.to = s.last; c.vol(4.5); const at = c.u, pct = Math.abs((s.px(at) / from - 1) * 100).toFixed(1);
  c.mark('momo', dir, name, `${n.why}${mins ? '注文が片側にかたより、特別気配をはさんで' : '次に付いた値段は、いきなり'}${pct}%${dir > 0 ? '上' : '下'}。損切りの注文も、この飛んだ先で約定する。発表の前に中身を知っていた人はいない。上と下は五分五分だった。`, 3.5, s.report!.minute);
  yield* c.hover(at + dir * 0.05, r.int(4, 10), 0.32, 3.6); if (c.left < 16) { s.w.noise = noise; return; }
  const ok = c.resolve({
    id: 'report_follow', dir, base: -0.3, w: { news: 1.3, ext: 0.6, priced: 0.6, market: 0.45, sector: 0.3 },
    question: `決算で${c.yen(c.u)}まで飛んだ。この向きの動きは、まだ続く？`,
    yes: dir > 0 ? '買いそびれた人が、押したところを拾った。値段の見直しには、数分では足りなかった。' : '逃げそびれた人が、戻ったところで売った。値段の見直しには、数分では足りなかった。',
    no: dir > 0 ? '飛んだ値段で利益を確定する売りが出て、上げは続かなかった。最初の反応が、少し行き過ぎていた。' : '飛んだ値段なら安いと見た買いが入り、下げは続かなかった。最初の反応が、少し行き過ぎていた。',
  });
  if (ok) { yield* c.move('inst', c.u + dir * c.r(0.35, 0.95), Math.min(c.left - 4, c.r(25, 55)), { vol: 2 }); s.w.noise = noise * 1.1; yield* tail(c, dir * 0.5); }
  else { yield* c.move(dir > 0 ? 'profit' : 'contra', at - (at - u0) * c.r(0.25, 0.65), Math.min(c.left - 4, c.r(22, 50)), { vol: 1.9 }); s.w.noise = noise * 1.1; yield* tail(c, -dir * 0.3); }
}
/** 発表まで何分か。予定がない・もう出たなら null */
export const dueIn = (s: StockSim) => (s.report && !s.report.res ? Math.max(0, s.report.minute - Math.max(0, s.minute)) : null);
/** 発表までに昼休みをはさむか。「あと5分」と言うと、画面の時計と合わなくなる */
export const overLunch = (s: StockSim) => !!s.report && !s.report.res && s.minute < AM && s.report.minute >= AM;
