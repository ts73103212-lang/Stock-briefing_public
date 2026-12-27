import type { Difficulty } from '../content/types';
import type { Director, Script } from './director';
import { rating, marketNews } from './news';
import { CONT } from './tse';

/** 難易度が上がると重なる「外乱」。主役の脚本と同時に走る */
type Overlay = (c: Director) => Script;

const iceberg: Overlay = function* (c) {
  yield* c.wait(Math.round(c.r(25, 160))); const dir = c.rng.sign(), mins = Math.round(c.r(35, 70));
  const from = c.m; yield* c.press('inst', dir * 0.009, mins);
  c.mark('inst', dir, dir > 0 ? '見えない大口の買い' : '見えない大口の売り', '注文を小さく刻んで、板に見えないように執行していた。値段は少しずつしか動かないのに、出来高だけが積み上がるのが手がかり。', 1.5, from);
};
const fakeWall: Overlay = function* (c) {
  yield* c.wait(Math.round(c.r(30, 220))); const up = c.rng.chance(0.5); const u = c.u + (up ? 1 : -1) * c.r(0.12, 0.2); const S = c.s.spec;
  c.s.walls.push({ price: c.s.px(u), size: Math.round((S.dayVolume / CONT) * c.r(4, 8)), until: c.m + 9, fake: true });
  yield* c.press('contra', up ? -0.012 : 0.012, 9); yield* c.press('momo', up ? 0.022 : -0.022, 9);
  c.mark('momo', up ? 1 : -1, '消えた厚い板', '板に並んでいた大きな注文が、近づいた途端に消えた。約定させる気のない注文に見えた。板の数字は「予定」でしかない。', 1.6);
};
const wobble: Overlay = function* (c) {
  yield* c.wait(Math.round(c.r(60, 250))); const up = c.rng.chance(0.45), d: 1 | -1 = up ? 1 : -1; const size = d * c.r(0.6, 1.1); c.mk.jolt(marketNews(c.rng, up, c.m), size, 10);
  yield* c.wait(12); c.mark('market', d, '地合いが揺れた', '個別の動きとは別に、指数がまとまって動いた。自分の銘柄が理由なく動いたら、まず指数を見る。', 1.4);
};
const analyst: Overlay = function* (c) {
  yield* c.wait(Math.round(c.r(30, 200))); const up = c.rng.chance(0.5), d: 1 | -1 = up ? 1 : -1; c.news(rating(c.rng, c.s.spec.company, up, c.m)); c.s.burst('momo', d * c.r(0.2, 0.45) * c.own);
  c.mark('momo', d, up ? '投資判断の引き上げ' : '投資判断の引き下げ', '証券会社の評価が伝わり、短期の売買が反応した。効き目は数分から数十分のことが多い。', 1.3);
};
const stopHunt: Overlay = function* (c) {
  yield* c.wait(Math.round(c.r(40, 220)));
  const b = c.s.bars, n = b.l.length, lo = Math.min(...b.l.slice(Math.max(0, n - 40), n - 3)), hi = Math.max(...b.h.slice(Math.max(0, n - 40), n - 3));
  const uLo = c.s.toU(lo), uHi = c.s.toU(hi), down = c.u - uLo < uHi - c.u, to = down ? uLo - 0.1 : uHi + 0.1; if (Math.abs(to - c.u) > 0.5) return;
  const back = c.u; yield* c.move('momo', to, 4, { vol: 1.8, max: 0.16 }); yield* c.move(down ? 'contra' : 'profit', back, 7, { max: 0.12 });
  c.mark('momo', 0, down ? '安値を少しだけ割って戻る' : '高値を少しだけ超えて戻る', '直近の高値・安値のすぐ外には、損切りの注文が集まる。そこまで値が振れてから戻ることがある。損切りは、線から少しだけ離して置こう。', 1.7);
};

export function pickOverlays(c: Director, d: Difficulty, lesson: boolean): Overlay[] {
  const all = [iceberg, fakeWall, wobble, analyst, stopHunt]; const n = lesson ? Math.max(0, d - 3) : d <= 1 ? 0 : d === 2 ? (c.rng.chance(0.45) ? 1 : 0) : d === 3 ? 1 + (c.rng.chance(0.4) ? 1 : 0) : d === 4 ? 2 + (c.rng.chance(0.4) ? 1 : 0) : 3 + (c.rng.chance(0.5) ? 1 : 0);
  return c.rng.shuffle(all).slice(0, n);
}
