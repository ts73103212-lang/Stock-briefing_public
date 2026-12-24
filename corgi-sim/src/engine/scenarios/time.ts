import { AM, tail, toLunch, type Scenario } from './common';
import { marketNews, rating } from '../news';

export const yoriten: Scenario = {
  id: 'yoriten',
  setup: (r, co) => { const pre = r.range(0.2, 0.9); return { daily: pre > 0.5 ? 'runup' : 'up', preRun: pre, gap: r.range(0.7, 1.5), market: r.range(-0.6, 0.4), weights: { herd: 1.4 }, news: r.chance(0.5) ? [rating(r, co, true, -1)] : [] }; },
  *run(c) {
    yield* c.move('herd', c.u + c.r(0.15, 0.55), c.r(4, 13), { vol: 1.6, max: 0.2 });
    const hi = c.u; c.mark('herd', 1, '寄り付きの買いが集まる', '夜のうちに「明日は買いだ」と決めた人の注文が、朝の数分に集中した。いちばん熱い時間帯。', 1.6, 0);
    yield* c.move('inst', c.u - c.r(0.2, 0.35), c.r(5, 10), { vol: 1.3 });
    const ok = c.resolve({
      id: 'yoriten', dir: -1, base: 0.2, w: { priced: 0.8, market: 0.6, vwap: 0.45, gap: -0.3, rvol: -0.3 },
      question: '高く始まったあと、上げの勢いが鈍ってきた。ここが天井になる？',
      yes: '寄り付きで買いたい人は全員買い終わっていた。残ったのは、高く売りたい人だけ。',
      no: '押したところにもう一段の買いが入り、寄り付きの高値を超えていった。',
    });
    if (ok) {
      c.mark('inst', -1, '大口は朝の熱気に売りをぶつける', 'たくさん売りたい大口にとって、買いが殺到する寄り付きは絶好の売り場。個人の成行買いが、その受け皿になった。', 2.6);
      yield* c.move('inst', c.open - c.r(0.1, 0.4), c.r(18, 36), { vol: 1.3 });
      const bounce = c.u; yield* c.move('contra', bounce + c.r(0.2, 0.4), c.r(12, 22), { vol: 0.8 });
      c.mark('herd', -1, '戻りを売られる', '寄り付きで買った人が「せめて買値で逃げたい」と売りを並べ、VWAPの手前で跳ね返された。', 1.6);
      yield* c.move('herd', c.open - c.r(0.6, 1.2), c.r(40, 75), { vol: 1 });
      yield* tail(c, -0.5);
    } else {
      c.mark('inst', 1, '押し目に大口の買い', '高く始まっても、まだ買い足りない人がいた。寄り天を決めつけて空売りした人は踏み上げられた。', 2.4);
      yield* c.move('inst', hi + c.r(0.3, 0.8), c.r(24, 45), { vol: 1.6 });
      yield* tail(c, 0.6);
    }
  },
};

export const yorizoko: Scenario = {
  id: 'yorizoko',
  setup: r => ({ daily: r.chance(0.5) ? 'slump' : 'down', preRun: r.range(0.2, 0.8), gap: -r.range(0.7, 1.4), market: r.range(-0.4, 0.6) }),
  *run(c) {
    yield* c.move('herd', c.u - c.r(0.15, 0.5), c.r(4, 14), { vol: 1.8, max: 0.2 });
    const lo = c.u; c.mark('herd', -1, '朝いちばんの投げ売り', '前の晩から不安だった人が、寄り付きの成行で一斉に手放した。値段を見ずに売る人が多い時間。', 1.6, 0);
    yield* c.move('contra', c.u + c.r(0.2, 0.35), c.r(5, 11), { vol: 1.3 });
    const ok = c.resolve({
      id: 'yorizoko', dir: 1, base: 0.1, w: { priced: 0.8, market: 0.7, vwap: 0.45, rvol: 0.35, wick: 0.3 },
      question: '安く始まって、下げの勢いが鈍ってきた。ここが底になる？',
      yes: '売りたい人は寄り付きで売り終わっていた。あとは少しの買いで値が戻っていく。',
      no: '戻ったところに次の売りが待っていた。朝の投げは、まだ前半戦だった。',
    });
    if (ok) {
      c.mark('contra', 1, '売り物が枯れる', '投げ売りが一巡すると、値を下げてまで売る人がいなくなる。VWAPを上回ったあたりから空気が変わった。', 2.4);
      yield* c.move('contra', c.open + c.r(0.05, 0.35), c.r(24, 44), { vol: 1.2 }); yield* c.move('inst', c.open + c.r(0.5, 1.1), c.r(40, 70), { vol: 1.1 });
      yield* tail(c, 0.5);
    } else { c.mark('inst', -1, '戻りに大口の売り', '底に見えたのは、売り手が一息ついただけだった。「安い」と「下げ止まった」は別のこと。', 2.4); yield* c.move('inst', lo - c.r(0.3, 0.8), c.r(26, 48), { vol: 1.5 }); yield* tail(c, -0.5); }
  },
};

export const gap_fill: Scenario = {
  id: 'gap_fill',
  setup: r => { const g = r.sign() * r.range(0.6, 1.1); return { daily: r.chance(0.5) ? 'flat' : g > 0 ? 'down' : 'up', gap: g, market: r.range(-0.4, 0.4) }; },
  *run(c) {
    const g = c.open || c.u, up = g > 0, dir: 1 | -1 = up ? -1 : 1;
    c.s.addLevel('gapFill', up ? 'S' : 'R', 0, 0.7, '前日終値（窓埋め）');
    yield* c.hover(c.u, c.r(10, 22), 0.2, 1.1);
    const ok = c.resolve({
      id: 'gap_fill', dir, base: 0.15, w: { vwap: 0.6, market: 0.6, daily: 0.4, rvol: -0.35 },
      question: up ? '窓を開けて高く始まった。前日終値まで下げて窓を埋める？' : '窓を開けて安く始まった。前日終値まで戻して窓を埋める？',
      yes: '窓の中には売買した人がいないので、支えも壁も少ない。動き出すと前日終値まで吸い寄せられた。',
      no: '窓を開けた理由が本物だった。待っていた人が窓埋めをあきらめて追いかけ、逆に伸びた。',
    });
    if (ok) {
      c.mark('contra', dir, '窓を埋めにいく', '急に飛んだ値段には、置いていかれた人がいる。前日終値は多くの人が意識する目的地になった。', 2);
      yield* c.move(up ? 'profit' : 'contra', 0, c.r(35, 65), { vol: 1.1 });
      const turn = c.resolve({
        id: 'gap_filled', dir: up ? 1 : -1, base: 0.1, w: { market: 0.6, daily: 0.5, ext: 0.5 },
        question: '窓を埋めた。ここから元の方向へ戻る？',
        yes: '窓埋めを目標にしていた人が利益を確定し、流れが反転した。', no: '窓を埋めても勢いが止まらず、そのまま突き抜けた。',
      });
      const d2 = turn ? (up ? 1 : -1) : dir; c.mark('momo', d2 as 1 | -1, '窓埋め完了のあと', '目的地に着くと、同じ方向に張っていた人が一斉に降りる。次の動きはここからもう一度考え直す。', 1.7);
      yield* c.move('momo', d2 * c.r(0.4, 0.8), c.r(22, 40), { vol: 1.2 }); yield* tail(c, d2 * 0.4);
    } else {
      c.mark('inst', up ? 1 : -1, '窓を埋めずに走る', '「窓は必ず埋まる」と信じて逆張りした人の損切りが、動きをさらに速めた。', 2.2);
      yield* c.move('inst', g + (up ? 1 : -1) * c.r(0.6, 1.2), c.r(40, 70), { vol: 1.4 }); yield* tail(c, up ? 0.6 : -0.6);
    }
  },
};

export const lunch_flip: Scenario = {
  id: 'lunch_flip',
  setup: r => ({ daily: r.chance(0.5) ? 'flat' : 'up', gap: r.range(-0.4, 0.4), market: 0 }),
  *run(c) {
    const d0 = c.rng.sign(), base = c.u;
    yield* c.hover(c.u, c.r(6, 14), 0.15);
    yield* c.move(d0 > 0 ? 'momo' : 'inst', base + d0 * c.r(0.6, 0.95), c.r(45, 70), { vol: 1.1 });
    c.mark('momo', d0, d0 > 0 ? '前場は買い優勢' : '前場は売り優勢', '前場の流れに乗った人が、利益を抱えたまま昼休みに入った。', 1.2);
    yield* c.hover(c.u, toLunch(c), 0.14, 0.75);
    const withNews = c.rng.chance(0.6);
    if (withNews) { c.mk.news.push(marketNews(c.rng, d0 < 0, AM)); c.mk.shock(-d0 * c.r(0.5, 0.95), 18); }
    yield* c.wait(5);
    const ok = c.resolve({
      id: 'lunch_flip', dir: -d0 as 1 | -1, base: withNews ? 0.35 : -0.15, w: { market: 0.8, ext: 0.4, burst: 0.4, vwap: 0.2 },
      question: d0 > 0 ? '後場が始まった。前場の上げは続かず、流れが変わる？' : '後場が始まった。前場の下げは止まり、流れが変わる？',
      yes: '昼休みの間に状況を見直した人が、後場の寄り付きで一斉に反対側へ動いた。',
      no: '昼の様子見が終わると、前場と同じ買い手（売り手）が戻ってきた。',
    });
    const dir = ok ? -d0 : d0;
    c.mark('inst', dir as 1 | -1, ok ? '後場で流れが反転' : '後場も流れは継続', ok ? '後場寄りは「二度目の寄り付き」。大口は昼休みの間に注文を組み直してくる。前場の感覚を引きずらないこと。' : '昼をまたいで流れが続くのは、買い手（売り手）がまだ途中だということ。', 2.3);
    yield* c.move('inst', ok ? base + dir * c.r(0.1, 0.6) : c.u + dir * c.r(0.4, 0.8), c.r(34, 60), { vol: 1.5 });
    yield* tail(c, dir * 0.6);
  },
};

export const closing_drive: Scenario = {
  id: 'closing_drive', caps: ['large', 'mid'],
  setup: r => ({ daily: r.chance(0.5) ? 'up' : 'down', gap: r.range(-0.25, 0.25), market: r.range(-0.3, 0.3), weights: { momo: 0.8 } }),
  *run(c) {
    const mid = c.u; yield* c.hover(mid, c.r(120, 160), 0.26, 0.75);
    yield* c.until(() => c.m > 222, 120);
    const dir = c.rng.sign();
    c.mark('inst', dir, '大口の注文が静かに始まる', `14時前から、出来高が少しずつ増えていた。大口が引けまでに${dir > 0 ? '買い' : '売り'}切りたい量を持っていた。`, 1.8);
    yield* c.move('inst', c.u + dir * c.r(0.3, 0.45), c.r(16, 26), { vol: 1.5 });
    const ok = c.resolve({
      id: 'closing_drive', dir, base: 0.2, w: { burst: 0.7, market: 0.6, vwap: 0.4, daily: 0.2 },
      question: `終盤に${dir > 0 ? '上' : '下'}へ動き出した。大引けまで一方通行になる？`,
      yes: '期限のある注文は値段を選んでいられない。引けに向けて同じ方向の注文が重なった。',
      no: '大口の注文は思ったより早く終わった。乗った短期勢が引け前に手じまい、元へ戻った。',
    });
    if (ok) { c.mark('inst', dir, '引けに向けた一方通行', '指数の入れ替えや投信の売買など、「今日の終値で」済ませたい注文が集まった。', 2.2); yield* c.move('inst', c.u + dir * c.r(0.7, 1.2), Math.max(20, c.left - 4), { vol: 2 }); }
    else { c.mark('momo', -dir as 1 | -1, '引け前の手じまい', '日をまたぎたくない人の決済が、動きを打ち消した。', 2); yield* c.move('momo', mid, Math.max(16, c.left * 0.6), { vol: 1.3 }); }
    yield* c.press('inst', 0, Math.max(0, c.left - 1));
  },
};
