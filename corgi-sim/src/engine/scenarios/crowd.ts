import { tail, type Scenario } from './common';
import { marketNews, sectorNews, theme } from '../news';
import { SECTORS } from '../../content/companies';

export const short_squeeze: Scenario = {
  id: 'short_squeeze', caps: ['mid', 'small'],
  setup: r => ({ daily: r.pick(['down', 'slump', 'base'] as const), preRun: r.range(0.2, 0.7), gap: r.range(-0.1, 0.5), shortInterest: r.range(0.65, 1), market: r.range(-0.3, 0.7) }),
  *run(c) {
    yield* c.hover(c.u, c.r(10, 24), 0.16, 0.9);
    const t = c.u + c.r(0.55, 0.8); yield* c.move('momo', t, c.r(24, 42), { vol: 1.3 });
    c.mark('shorts', 0, '売り方の含み損がふくらむ', '空売りの残高が多い銘柄。株価が上がるほど、売っている人の損が増えていく。まだ我慢している段階。', 1.8);
    yield* c.hover(t - 0.08, c.r(8, 18), 0.09, 1);
    const ok = c.resolve({
      id: 'squeeze', dir: 1, base: -0.45, w: { squeeze: 1.4, rvol: 0.6, market: 0.5, vwap: 0.3 },
      question: '空売りの多い銘柄が、じわじわ上がっている。踏み上げになる？',
      yes: '我慢の限界を超えた売り方が、値段を問わず買い戻した。買い戻しが上げを呼び、次の買い戻しを呼んだ。',
      no: '上がったところで新しい空売りが入り、買い手が力負けした。',
    });
    if (ok) {
      c.mark('shorts', 1, '踏み上げ', '空売りの損には上限がない。だから逃げるときは必死になる。良い会社だから上がったのではなく、買わされて上がった。', 2.8);
      yield* c.move('shorts', c.u + c.r(0.9, 1.7), c.r(16, 30), { vol: 3.2, max: 0.22 }); const hi = c.u;
      c.mark('profit', -1, '買い戻しが終わると', '買わなければいけない人がいなくなると、支えが消える。踏み上げの天井は、いつも突然やってくる。', 2);
      yield* c.move('profit', hi - c.r(0.5, 0.9), c.r(20, 38), { vol: 1.6 }); yield* tail(c, -0.15);
    } else { c.mark('shorts', -1, '売り方の勝ち', '空売りが多い＝必ず踏み上がる、ではない。売り方には売り方の根拠がある。', 2.2); yield* c.move('shorts', c.open - c.r(0.2, 0.7), c.r(28, 50), { vol: 1.3 }); yield* tail(c, -0.5); }
  },
};

export const inago_tower: Scenario = {
  id: 'inago_tower', caps: ['small'],
  setup: (r, co) => ({ daily: r.pick(['flat', 'base'] as const), gap: r.range(0.1, 0.7), sigma: 1.25, liquidity: 1.6, news: [theme(r, co, -1)], weights: { herd: 2, momo: 1.25, profit: 0.6 } }),
  *run(c) {
    yield* c.hover(c.u, c.r(5, 18), 0.18, 1.3); let hi = c.u, legs = 0, alive = true;
    c.mark('herd', 1, 'SNSで人気に火がつく', '業績は変わっていないのに、「上がっているから買う」人が集まり始めた。値動きそのものが宣伝になる。', 1.8);
    while (alive && c.left > 70 && legs < 5) {
      legs++; yield* c.move('herd', c.u + c.r(0.5, 0.95), c.r(7, 15), { vol: 2.2 + legs * 0.6, max: 0.2 }); hi = Math.max(hi, c.u);
      yield* c.move('profit', c.u - c.r(0.2, 0.4), c.r(4, 9), { vol: 2 });
      alive = c.resolve({
        id: 'inago_leg', dir: 1, base: 0.65 - legs * 0.32, w: { rvol: 0.5, ext: 0.5, wick: 0.35, market: 0.2 },
        question: `急騰${legs}段目のあと、押してきた。まだ新しい買い手は来る？`,
        yes: '乗り遅れた人が「次こそ」と押し目に飛びついた。',
        no: '新しい買い手が尽きた。最初に買った人たちが売り始め、出口に人が殺到した。',
      });
    }
    c.mark('herd', -1, 'イナゴタワーの崩壊', '「自分より高く買ってくれる人」がいなくなった瞬間に終わる。上げた時間の何分の一かで、同じ値段まで戻っていく。', 2.8);
    yield* c.move('herd', hi - (hi - c.open) * c.r(0.55, 0.8), c.r(10, 20), { vol: 3.6, max: 0.26 });
    yield* c.move('contra', c.u + (hi - c.u) * c.r(0.2, 0.35), c.r(8, 16), { vol: 1.8 }); yield* c.move('herd', c.open + c.r(-0.3, 0.3), c.r(28, 55), { vol: 1.3 }); yield* tail(c, -0.4);
  },
};

export const creep_crash: Scenario = {
  id: 'creep_crash',
  setup: r => ({ daily: r.chance(0.6) ? 'up' : 'runup', preRun: 0.4, gap: r.range(-0.1, 0.3), market: r.range(0, 0.4), weights: { noise: 0.72, contra: 0.9 } }),
  *run(c) {
    const o = c.u, end = c.r(150, 235);
    c.mark('contra', 1, 'ゆっくり、少しずつ上がる', '小さな押し目買いだけで、じりじり上がっていく。誰もが「今日は安全だ」と感じ始める。', 1.6);
    while (c.m < end - 20) { yield* c.move('contra', c.u + c.r(0.12, 0.26), c.r(14, 24), { vol: Math.max(0.4, 0.95 - c.m / 330) }); yield* c.move('profit', c.u - c.r(0.03, 0.1), c.r(4, 8), { vol: 0.5 }); }
    const ok = c.resolve({
      id: 'creep_end', dir: -1, base: 0.1, w: { rvol: -0.8, ext: 0.5, market: 0.7, late: 0.2 },
      question: '出来高が細ったまま、じり高が続いている。急に崩れる？',
      yes: '下に買い注文がほとんどなかった。まとまった売りが一つ出ただけで、階段を踏み外した。',
      no: '売り急ぐ人が出ないまま、じり高は引けまで続いた。',
    });
    if (ok) {
      c.mark('inst', -1, 'コツコツドカン', '半日かけて積んだ上げを、十数分で失った。静かな上げの間、損切りの注文は同じ場所にたまり続けていた。', 2.8);
      yield* c.move('inst', o + (c.u - o) * c.r(0, 0.35), c.r(7, 15), { vol: 3, max: 0.26 }); yield* c.move('contra', c.u + c.r(0.15, 0.35), c.r(10, 20), { vol: 1.3 }); yield* tail(c, -0.4);
    } else { c.mark('contra', 1, 'じり高が続く', '崩れると決めつけて空売りしても、崩れるまで待てなければ負ける。タイミングのない予想は使えない。', 2); yield* c.move('contra', c.u + c.r(0.25, 0.6), Math.max(20, c.left * 0.7), { vol: 0.8 }); yield* tail(c, 0.3); }
  },
};

export const panic_rebound: Scenario = {
  id: 'panic_rebound',
  setup: r => ({ daily: r.pick(['down', 'peak', 'slump'] as const), preRun: r.range(0.2, 0.6), gap: r.range(-0.7, -0.1), market: r.range(-0.9, 0.1), weights: { herd: 1.4 } }),
  *run(c) {
    const o = c.u; yield* c.move('inst', o - c.r(0.4, 0.6), c.r(22, 38), { vol: 1.2 });
    yield* c.move('contra', c.u + c.r(0.08, 0.16), c.r(6, 12), { vol: 0.8 });
    c.mark('herd', -1, '下げが加速する', '追証（保証金の追加）を払えない人の、強制的な売りも混じり始めた。怖さが怖さを呼ぶ。', 1.6);
    const sold = c.rng.next(); yield* c.move('herd', o - c.r(1.5, 2.2), c.r(16, 28), { vol: 1.8 + sold * 3, max: 0.2 }); const lo = c.u;
    yield* c.move('contra', lo + c.r(0.15, 0.28), c.r(4, 8), { vol: 2 + sold * 2 });
    const ok = c.resolve({
      id: 'capitulation', dir: 1, base: -0.45, w: { rvol: 1.0, ext: 0.5, wick: 0.35, market: 0.5 },
      question: '投げ売りが殺到し、長い下ヒゲが出た。ここが底になる？',
      yes: 'この日いちばんの出来高で、売りたい人が全員売り終わった。買い手から見れば、もう邪魔な売りがない。',
      no: '出来高がまだ足りなかった。投げきれていない人が残っていて、戻りを待たずに売ってきた。',
    });
    if (ok) { c.mark('contra', 1, 'セリングクライマックス', '全員があきらめた瞬間が、売り物のなくなる瞬間。ただし、底はあとからしか分からない。小さく入って、安値割れで切るのが付き合い方。', 2.8); yield* c.move('contra', lo + (o - lo) * c.r(0.5, 0.75), c.r(28, 50), { vol: 1.8 }); yield* tail(c, 0.3); }
    else { c.mark('herd', -1, 'もう一段の投げ', '落ちてくるナイフは、床に刺さってから拾う。早すぎる底値買いが、次の投げ売りになった。', 2.6); yield* c.move('herd', lo - c.r(0.4, 0.9), c.r(18, 34), { vol: 1.8 }); yield* tail(c, -0.3); }
  },
};

export const dead_cat: Scenario = {
  id: 'dead_cat',
  setup: r => ({ daily: r.pick(['down', 'peak'] as const), gap: r.range(-0.8, -0.2), market: r.range(-0.7, 0.2) }),
  *run(c) {
    const o = c.u; yield* c.move('inst', o - c.r(0.9, 1.4), c.r(35, 60), { vol: 1.5 }); const lo = c.u;
    c.mark('inst', -1, '朝からの下げ', '大口の売りが続き、VWAPは右肩下がり。買った人のほとんどが含み損になった。', 1.4);
    yield* c.move('contra', lo + (o - lo) * c.r(0.35, 0.55), c.r(22, 40), { vol: 0.6 + c.rng.next() * 0.9 });
    const ok = c.resolve({
      id: 'dead_cat', dir: -1, base: 0.2, w: { slope: 0.5, vwap: 0.5, market: 0.6, rvol: -0.7, daily: 0.2 },
      question: '大きく下げたあと、するすると戻してきた。この戻りは続かない？',
      yes: '戻りを作ったのは空売りの買い戻しだけだった。新しい買い手がいないので、買い戻しが終わると元の下げに戻った。',
      no: '出来高をともなう本物の買いだった。VWAPを超え、売り方が降参した。',
    });
    if (ok) { c.mark('shorts', -1, '自律反発の終わり', '下げの途中の反発は速くて魅力的に見える。見分ける手がかりは、出来高とVWAPだった。', 2.6); yield* c.move('inst', lo - c.r(0.2, 0.7), c.r(30, 55), { vol: 1.4 }); yield* tail(c, -0.6); }
    else { c.mark('inst', 1, '戻りが本物になる', 'VWAPを超えて定着した。「下げトレンドだから売り」と決めつけた空売りが、上げの燃料になった。', 2.3); yield* c.move('shorts', o + c.r(0.1, 0.5), c.r(28, 50), { vol: 1.6 }); yield* tail(c, 0.5); }
  },
};

export const v_shape: Scenario = {
  id: 'v_shape', caps: ['large', 'mid'],
  setup: r => ({ daily: r.pick(['up', 'flat'] as const), gap: r.range(-0.2, 0.4), market: r.range(-0.1, 0.5) }),
  *run(c) {
    yield* c.hover(c.u, c.r(25, 70), 0.2, 0.9); const o = c.u;
    c.mark('momo', -1, '理由の分からない急落', 'ニュースはない。まとまった売りを自動売買が追いかけ、損切りが連鎖した。画面の前では、理由が分からないのが一番怖い。', 1.8);
    yield* c.move('momo', o - c.r(1.0, 1.6), c.r(6, 13), { vol: 3.2, max: 0.32 }); const lo = c.u;
    yield* c.hover(lo + 0.12, c.r(4, 9), 0.08, 2);
    const ok = c.resolve({
      id: 'v_shape', dir: 1, base: 0.1, w: { market: 0.8, daily: 0.5, ext: 0.5, news: 0.4 },
      question: 'ニュースのない急落。すぐに元へ戻る？',
      yes: '会社の中身は何も変わっていなかった。安く買える大口が、落ちた分をそのまま拾った。',
      no: '売り手には、まだ画面に出ていない事情があったようだ。戻りは弱く、値段が一段下に落ち着いた。',
    });
    if (ok) { c.mark('inst', 1, 'V字回復', '材料のない急落は戻ることも多い。でも「戻るはず」は根拠ではない。下げ止まりを確かめてから、小さく。', 2.4); yield* c.move('inst', o + c.r(-0.1, 0.3), c.r(12, 26), { vol: 2.2, max: 0.18 }); yield* tail(c, 0.4); }
    else { c.mark('inst', -1, '戻らない急落', '理由が見えない下げで買い向かうのは、暗い階段を下りるのと同じ。', 2.4); yield* c.move('contra', lo + c.r(0.2, 0.4), c.r(10, 20), { vol: 1.3 }); yield* c.move('inst', lo - c.r(0.1, 0.5), c.r(28, 50), { vol: 1.2 }); yield* tail(c, -0.4); }
  },
};

export const market_shock: Scenario = {
  id: 'market_shock',
  setup: r => ({ daily: r.pick(['up', 'flat', 'base'] as const), gap: r.range(0, 0.4), market: r.range(0.1, 0.5) }),
  *run(c) {
    yield* c.hover(c.u + 0.1, c.r(8, 18), 0.15); yield* c.move('inst', c.u + c.r(0.4, 0.7), c.r(30, 60), { vol: 1.1 });
    yield* c.wait(Math.round(c.r(5, 60))); const up = c.rng.chance(0.2), d: 1 | -1 = up ? 1 : -1;
    const news = marketNews(c.rng, up, c.m), size = d * c.r(1.3, 2.2); c.mk.jolt(news, size, c.r(9, 16)); c.vol(2.2); c.s.att += 1.2;
    c.mark('market', d, up ? '地合いが急好転' : '地合いが急変', up ? '指数が急に上がり、個別の材料に関係なく買いが広がった。' : '指数が急落。個別の会社に悪い話がなくても、まとめて売られる。大口はまず「売れるもの」から売る。', 2.4);
    yield* c.wait(Math.round(c.r(14, 22)));
    const ok = c.resolve({
      id: 'shock_follow', dir: d, base: 0.05, w: { market: 0.7, sector: 0.5, vwap: 0.5, daily: 0.3, ext: 0.4 },
      question: up ? '指数につられて急騰した。この銘柄の上げは続く？' : '指数につられて急落した。この銘柄の下げは続く？',
      yes: up ? '乗り遅れた人の買いが続いた。' : '買っていた人の損切りと信用買いの投げが、指数より遅れて出てきた。',
      no: up ? '指数だけの上げで、この銘柄を買う理由はなかった。' : '巻き込まれて売られただけだった。指数が落ち着くと、真っ先に買い戻された。',
    });
    if (ok) { yield* c.move(up ? 'momo' : 'herd', c.u + d * c.r(0.5, 1.0), c.r(28, 50), { vol: 1.6 }); c.mark('herd', d, up ? '全面高に乗る' : '遅れてきた投げ売り', up ? '地合いが良いと、多少の弱さは隠れる。' : '地合いの急変では、まず守りを固める。考えるのは持ち高を軽くしてからでも遅くない。', 2); yield* tail(c, d * 0.5); }
    else { c.mark('inst', -d as 1 | -1, up ? '指数についていけない' : '強い株から戻る', up ? '全体が上がっているのに上がれない株は、後で弱さが出やすい。' : '同じ急落でも、戻る速さに株の強さが出る。急落の日は「どれが先に戻るか」を見る日。', 2.2); yield* c.move(up ? 'profit' : 'inst', c.u - d * c.r(0.6, 1.1), c.r(28, 50), { vol: 1.4 }); yield* tail(c, -d * 0.5); }
  },
};

export const sector_rotation: Scenario = {
  id: 'sector_rotation', caps: ['large', 'mid'],
  setup: r => ({ daily: r.pick(['flat', 'base', 'up'] as const), gap: r.range(-0.1, 0.4), market: r.range(-0.4, 0.4) }),
  *run(c) {
    const co = c.s.spec.company; yield* c.hover(c.u, c.r(15, 50), 0.17, 0.8);
    c.mk.news.push(sectorNews(SECTORS[co.sector].name, true, c.m)); c.mk.sectorFlow(co.sector, c.r(0.8, 1.5));
    c.mark('market', 1, 'セクターに資金が入る', `${SECTORS[co.sector].short}の大手に好材料。同じ業種の銘柄にも「連れ高」の買いが広がった。`, 2);
    const base = c.u; yield* c.move('momo', base + c.r(0.55, 0.95), c.r(18, 34), { vol: 1.8 });
    if (co.cap !== 'large') yield* c.wait(4);
    const ok = c.resolve({
      id: 'sector_follow', dir: 1, base: -0.1, w: { sector: 0.9, market: 0.4, rvol: 0.5, ext: 0.4, daily: 0.3 },
      question: '業種への買いで連れ高した。資金はとどまる？',
      yes: '業種全体の見直しが続き、出遅れていたこの銘柄にも大口の買いが回ってきた。',
      no: '短期の資金は足が速い。次のテーマへ移っていくと、理由のない上げだけが残った。',
    });
    if (ok) { c.mark('inst', 1, '本格的な業種買い', '個別ではなく業種ごと買う資金は、数時間から数日かけて入る。流れの大きさを、業種の強さで測る。', 2.3); yield* c.move('inst', c.u + c.r(0.5, 1.0), c.r(40, 70), { vol: 1.4 }); yield* tail(c, 0.6); }
    else { c.mk.sectorFlow(co.sector, -1.8); c.mark('profit', -1, '資金が次へ移る', '連れ高は「本命が買われているから」上がっただけ。本命が止まると、真っ先に売られるのも連れ高の銘柄。', 2.4); yield* c.move('profit', base + c.r(-0.2, 0.2), c.r(28, 52), { vol: 1.2 }); yield* tail(c, -0.4); }
  },
};
