import { tail, type Scenario } from './common';
import { badNews, earnings, early, offering as mkOffering, revisionUp, rumor, rumorReply } from '../news';
import type { Director, Script } from '../director';

/** 材料で飛んだあとの2つの道 */
function* afterSpike(c: Director, hi: number, ok: boolean, stay: number): Script {
  if (ok) {
    yield* c.hover(hi - 0.25, c.r(12, 24), 0.14, 1.5);
    yield* c.move('inst', hi + c.r(0.4, 1.0), c.r(35, 65), { vol: 1.6 }); yield* tail(c, 0.6);
  } else {
    yield* c.move('profit', hi - (hi - stay) * c.r(0.4, 0.6), c.r(18, 34), { vol: 1.6 });
    yield* c.move('herd', hi - (hi - stay) * c.r(0.75, 1.1), c.r(34, 60), { vol: 1.2 }); yield* tail(c, -0.4);
  }
}

export const earnings_surge: Scenario = {
  id: 'earnings_surge',
  setup: r => ({ daily: r.pick(['flat', 'base', 'up'] as const), gap: r.range(-0.15, 0.25), preRun: r.range(0, 0.4) }),
  *run(c) {
    const at = Math.round(c.rng.pick([c.r(60, 120), c.r(155, 200)])), sup = c.r(0.3, 0.95);
    yield* c.hover(c.u, Math.max(4, at - c.m), 0.2, 0.65);
    const base = c.u; const n = early(earnings(c.rng, c.s.spec.company, sup, c.m)); c.news(n);
    c.mark('momo', 1, '取引時間中に好決算', `${n.body}数字を読んだ順に買いが入った。`, 2);
    yield* c.move('momo', base + (0.7 + sup * c.r(0.6, 1.2)) * c.own, c.r(4, 9), { vol: 4.5, max: 0.42 });
    const hi = c.u; yield* c.move('profit', hi - c.r(0.2, 0.4), c.r(5, 10), { vol: 2.4 });
    const ok = c.resolve({
      id: 'earnings_follow', dir: 1, base: -0.55, w: { news: 1.7, priced: 0.8, market: 0.5, rvol: 0.3 },
      question: '好決算で急騰し、いったん押した。もう一段上がる？',
      yes: '予想を大きく超える数字だったので、値段の見直し（評価替え）に時間がかかり、大口の買いが続いた。',
      no: '良い数字ではあったが、驚きは小さかった。急騰で買った人の利益確定に押し戻された。',
    });
    c.mark(ok ? 'inst' : 'profit', ok ? 1 : -1, ok ? '評価の見直しが続く' : '初動で終わる', ok ? '本当に強い決算は、数分では買い終わらない。初動を逃しても、押し目を待つ時間があった。' : '急騰の初動は速すぎて、飛び乗ると高値づかみになりやすい。続くかどうかは「予想との差」と「押したあとの買い」で見る。', 2.4);
    yield* afterSpike(c, hi, ok, base);
  },
};

export const revision_up: Scenario = {
  id: 'revision_up',
  setup: (r, co) => { const sup = r.range(0.1, 0.95), pre = r.range(0, 0.9); return { daily: pre > 0.55 ? 'runup' : r.pick(['flat', 'up', 'base'] as const), preRun: pre, gap: 0.9 + sup * r.range(0.8, 1.6), quoteDelay: r.int(3, 11), news: [revisionUp(r, co, sup, -1)], weights: { herd: 1.3 } }; },
  *run(c) {
    yield* c.until(() => !c.s.quoting, 20);
    c.mark('herd', 1, '特別買い気配のあと、ようやく寄り付く', '買い注文が多すぎて、すぐには値段が決まらなかった。気配を切り上げ、売り手が出てきたところで寄り付いた。', 1.6, 0);
    yield* c.move(c.rng.chance(0.5) ? 'herd' : 'profit', c.u + c.r(-0.25, 0.35), c.r(5, 11), { vol: 2.2 });
    const hi = c.dayHighU();
    yield* c.hover(c.u, c.r(4, 10), 0.12, 1.6);
    const ok = c.resolve({
      id: 'revision_follow', dir: 1, base: -0.3, w: { news: 1.5, priced: 1.0, vwap: 0.5, market: 0.4, gap: -0.25 },
      question: '上方修正で大きく高く始まった。ここからさらに買われる？',
      yes: '市場の予想を超える修正だった。寄り付きでは買いきれなかった大口が、押すたびに拾った。',
      no: '「上方修正」の文字だけで買った人が多かった。予想の範囲と分かると、先に買っていた人が売り抜けた。',
    });
    c.mark(ok ? 'inst' : 'profit', ok ? 1 : -1, ok ? '予想を超える修正だった' : '寄り付きが材料のゴールに', ok ? '見出しではなく「市場予想との差」が続きを決めた。' : '好材料は、出た瞬間には株価に入り終えていることがある。寄り付きの高い値段で買う理由を、言葉にできたかどうか。', 2.4);
    yield* afterSpike(c, Math.max(hi, c.u + 0.1), ok, 0.3);
  },
};

export const sell_the_news: Scenario = {
  id: 'sell_the_news',
  setup: (r, co) => { const pre = r.range(0.5, 1); return { daily: 'runup', preRun: pre, gap: r.range(0.1, 0.8), news: [earnings(r, co, r.range(-0.15, 0.2), -1, r.range(18, 48))], weights: { herd: 1.2 } }; },
  *run(c) {
    yield* c.move('herd', c.u + c.r(0.05, 0.3), c.r(4, 10), { vol: 2 }); const hi = c.u;
    c.mark('herd', 1, '見出しは最高、株価は伸びない', '大幅増益の見出しで買いが入った。ただ、株価は決算前の2週間ですでに大きく上がっていた。', 1.6, 0);
    yield* c.move('inst', c.u - c.r(0.2, 0.35), c.r(5, 12), { vol: 1.8 });
    const ok = c.resolve({
      id: 'sell_the_news', dir: -1, base: 0.0, w: { priced: 1.1, news: 0.6, vwap: 0.4, market: 0.5 },
      question: '良い決算なのに上がらない。ここから売られる？',
      yes: '期待で先に買っていた人にとって、決算発表は「売るための行事」だった。',
      no: '売りが出尽くすと、良い業績そのものを評価する買いが残った。',
    });
    if (ok) {
      c.mark('inst', -1, '材料出尽くし', '良い数字だったのに下がったのは、市場がもう知っていたから。株価は「良いか悪いか」ではなく「予想より良いか悪いか」で動く。', 2.8);
      yield* c.move('inst', c.open - c.r(0.6, 1.1), c.r(30, 55), { vol: 1.7 });
      yield* c.move('contra', c.u + c.r(0.2, 0.4), c.r(12, 24), { vol: 0.9 }); yield* c.move('herd', c.open - c.r(1.0, 1.6), c.r(40, 65), { vol: 1.1 }); yield* tail(c, -0.5);
    } else { c.mark('inst', 1, '売りをこなして上へ', '出尽くし売りを、中身を評価した買いが受け止めた。先回りが多かったぶん、売りも早く終わった。', 2.3); yield* c.move('inst', hi + c.r(0.3, 0.8), c.r(35, 60), { vol: 1.5 }); yield* tail(c, 0.5); }
  },
};

export const bad_news_out: Scenario = {
  id: 'bad_news_out',
  setup: (r, co) => { const sup = -r.range(0.05, 0.7); return { daily: 'slump', preRun: r.range(0.3, 1), gap: -r.range(0.3, 1.1), news: [badNews(r, co, sup, -1)], shortInterest: r.range(0.4, 0.8) }; },
  *run(c) {
    yield* c.move('herd', c.u - c.r(0.15, 0.45), c.r(5, 14), { vol: 2 }); const lo = c.u;
    c.mark('herd', -1, '悪いニュースに投げ売り', '見出しを見て怖くなった人が売った。ただ、株価は発表前からずっと下がっていた。', 1.6, 0);
    yield* c.move('contra', c.u + c.r(0.18, 0.32), c.r(6, 12), { vol: 1.4 });
    const ok = c.resolve({
      id: 'bad_news_out', dir: 1, base: 0.1, w: { priced: 1.1, news: 0.9, market: 0.5, vwap: 0.4, rvol: 0.2 },
      question: '悪いニュースなのに、下げ渋っている。ここから戻る？',
      yes: '悪い話を予想して売っていた人が、発表を区切りに買い戻した。',
      no: '想定より悪い内容だった。買い戻しが一巡すると、長く持っていた人の売りが続いた。',
    });
    if (ok) { c.mark('shorts', 1, '悪材料出尽くし', '「これ以上悪い話は出ない」と分かると、空売りしていた人は利益を確定する。その買い戻しが最初の上げを作った。', 2.7); yield* c.move('shorts', c.open + c.r(0.3, 0.7), c.r(24, 44), { vol: 1.7 }); yield* c.move('inst', c.open + c.r(0.7, 1.4), c.r(40, 70), { vol: 1.2 }); yield* tail(c, 0.5); }
    else { c.mark('inst', -1, 'まだ織り込めていなかった', '下げ渋りは、売り手の一休みだった。「悪いニュースで下がらない」と判断するには、VWAPを超える買いが必要だった。', 2.4); yield* c.move('inst', lo - c.r(0.5, 1.0), c.r(30, 55), { vol: 1.6 }); yield* tail(c, -0.6); }
  },
};

export const offering: Scenario = {
  id: 'offering', caps: ['mid', 'small'],
  setup: (r, co) => { const dil = r.range(3, 16); return { daily: r.chance(0.6) ? 'up' : 'runup', preRun: r.range(0.1, 0.5), gap: -(0.8 + dil * r.range(0.07, 0.12)), quoteDelay: r.int(2, 9), news: [mkOffering(r, co, dil, -1)], weights: { herd: 0.9 } }; },
  *run(c) {
    yield* c.until(() => !c.s.quoting, 20);
    c.mark('inst', -1, '増資で1株の取り分が薄まる', '新しい株が増えると、同じ利益をより多くの株で分けることになる。理屈どおりに売りが殺到し、特別売り気配から始まった。', 1.8, 0);
    yield* c.move('contra', c.u + c.r(0.15, 0.45), c.r(8, 18), { vol: 2 });
    const ok = c.resolve({
      id: 'offering_sold', dir: -1, base: 0.05, w: { news: 1.0, market: 0.5, vwap: 0.6, rvol: 0.3 },
      question: '大きく下げて始まり、少し戻した。まだ売られる？',
      yes: '1株の取り分が薄まるのを嫌う人が、戻ったところで売った。買い手も、公募の値段が決まるまで急がなかった。',
      no: '薄まる分は寄り付きの下げで値段に入り終えていた。成長のための増資と見た買いが入った。',
    });
    if (ok) { c.mark('shorts', -1, '戻りを売られる', '増資の発表後は、売り圧力が数日続くことが多い。値ごろ感だけの買いは、その受け皿になりやすい。', 2.3); yield* c.move('inst', c.open - c.r(0.5, 1.1), c.r(34, 60), { vol: 1.4 }); yield* tail(c, -0.5); }
    else { c.mark('contra', 1, '売りが一巡して戻す', '薄まる分の多くは、始まりの下げで値段に入ったと見る買いが勝った。ただ、下げ幅だけで「行き過ぎ」とは決められない。', 2.3); yield* c.move('contra', c.open + c.r(0.6, 1.2), c.r(38, 66), { vol: 1.4 }); yield* tail(c, 0.4); }
  },
};

export const rumor_spike: Scenario = {
  id: 'rumor_spike', caps: ['mid', 'small'],
  setup: r => ({ daily: r.pick(['flat', 'base', 'down'] as const), gap: r.range(-0.2, 0.2), weights: { herd: 1.4 } }),
  *run(c) {
    yield* c.hover(c.u, c.r(30, 90), 0.18, 0.6); const base = c.u;
    c.news(rumor(c.rng, c.s.spec.company, c.m)); c.mark('momo', 1, '観測報道で急騰', '正式発表ではない「関係者の話」。本当なら大きいが、確かめる方法がない。それでも速い人から買っていく。', 2);
    yield* c.move('momo', base + c.r(1.2, 2.0) * c.own, c.r(5, 10), { vol: 4.5, max: 0.42 }); const hi = c.u;
    yield* c.hover(hi - 0.3, c.r(14, 32), 0.2, 2);
    const ok = c.resolve({
      id: 'rumor_confirm', dir: 1, base: -0.35, w: { wick: 0.5, market: 0.25, rvol: 0.35 },
      extra: [{ key: 'news', v: -0.4, w: 0.4, note: '情報源は「関係者」だけで、会社の発表はまだない' }],
      question: '会社のコメントが出る直前。報道は本当だった？',
      yes: '会社が事実上認めた。半信半疑だった人が一斉に買いに回った。',
      no: '会社が否定的なコメントを出した。根拠がなくなり、買った人全員が出口に走った。',
    });
    c.news(rumorReply(c.s.spec.company, ok, c.m));
    if (ok) { c.mark('inst', 1, '会社が事実上認める', '賭けに勝った形。ただし確かめようのない情報に大きく張るのは、判断ではなく丁半博打に近い。', 2.3); yield* c.move('inst', hi + c.r(0.5, 1.2), c.r(8, 18), { vol: 3.5, max: 0.3 }); yield* c.hover(c.u - 0.1, c.r(20, 40), 0.18, 1.3); yield* tail(c, 0.3); }
    else { c.mark('herd', -1, '会社が否定', '出口は狭い。全員が同時に売ろうとすると、思った値段では逃げられない。', 2.5); yield* c.move('herd', base + c.r(0, 0.4), c.r(6, 13), { vol: 4, max: 0.4 }); yield* tail(c, -0.3); }
  },
};
