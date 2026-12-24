import { tail, type Scenario } from './common';

export const breakout: Scenario = {
  id: 'breakout',
  setup: r => ({ daily: 'box', gap: r.range(-0.1, 0.35), market: r.range(-0.4, 0.7) }),
  *run(c) {
    const conv = c.rng.next(); // 本気度。出来高に表れる
    const top = Math.max(c.u + 0.45, Math.min(1.1, c.s.levels.filter(l => l.kind === 'R' && l.u > c.u + 0.3).sort((a, b) => a.u - b.u)[0]?.u ?? c.u + 0.7));
    c.s.addLevel('boxTop', 'R', top, 0.95, 'ボックス上限');
    yield* c.hover(c.u, c.r(8, 20), 0.15, 0.9);
    yield* c.move('momo', top - 0.1, c.r(22, 45), { vol: 1.0 });
    c.mark('contra', -1, '上限で売りに押される', '何度も跳ね返されてきた値段。ここで買って捕まっている人と、利益を確定したい人の売りが待っている。', 1.4);
    yield* c.move('profit', top - c.r(0.3, 0.45), c.r(12, 24), { vol: 0.8 });
    yield* c.hover(top - 0.24, c.r(12, 26), 0.09, 0.55 + conv * 0.5);
    yield* c.move('momo', top + 0.13, c.r(7, 14), { vol: 0.8 + conv * 2.4, max: 0.16 });
    yield* c.wait(3);
    const ok = c.resolve({
      id: 'breakout', dir: 1, base: -0.05, w: { rvol: 1.1, market: 0.55, sector: 0.3, daily: 0.25, late: -0.3 },
      question: `ボックス上限${c.yen(top)}を上に抜けた。このまま走る？`,
      yes: '出来高をともなって売り物を吸収した。様子見だった人の買いと、売り方の買い戻しが続いた。',
      no: '抜けた瞬間の買いが一巡すると、後に続く人がいなかった。飛び乗った人の損切りが下げを速めた。',
    });
    if (ok) {
      c.mark('momo', 1, '本物のブレイク', '抜けたあと、元の上限が今度は支えになった。出来高は「本気の人数」を表している。', 2.4);
      yield* c.move('momo', top + c.r(0.5, 0.9), c.r(14, 26), { vol: 2.2 });
      yield* c.move('profit', top + c.r(0.12, 0.3), c.r(12, 22), { vol: 1 });
      yield* c.move('inst', top + c.r(0.8, 1.5), c.r(30, 55), { vol: 1.5 });
      yield* tail(c, 0.6);
    } else {
      c.mark('herd', -1, 'ブレイクのダマシ', '高値を抜けたのに続かない。飛び乗った人が一斉に含み損になり、その損切りが次の売りになった。', 2.6);
      yield* c.move('herd', top - c.r(0.35, 0.6), c.r(12, 22), { vol: 1.5 });
      yield* c.move('profit', top - c.r(0.7, 1.25), c.r(30, 55), { vol: 1.1 });
      yield* tail(c, -0.5);
    }
  },
};

export const triangle: Scenario = {
  id: 'triangle',
  setup: r => ({ daily: r.chance(0.6) ? 'up' : 'flat', gap: r.range(-0.3, 0.4), weights: { momo: 0.8 } }),
  *run(c) {
    const mid = c.u + c.r(-0.1, 0.1); let amp = c.r(0.55, 0.75), side: 1 | -1 = c.rng.sign();
    c.mark('contra', 0, '値幅が縮んでいく', '高値は切り下がり、安値は切り上がる。買い手と売り手の我慢比べで、参加者がどんどん減っていく。', 1.8);
    for (let i = 0; i < 6 && c.left > 90; i++) { yield* c.move(side > 0 ? 'contra' : 'profit', mid + side * amp, c.r(14, 24), { vol: Math.max(0.45, 1.1 - i * 0.13) }); amp *= c.r(0.62, 0.76); side = -side as 1 | -1; }
    yield* c.hover(mid, c.r(6, 14), 0.06, 0.45);
    const f = c.f(); const dir: 1 | -1 = c.rng.next() < 0.5 + 0.22 * f.market + 0.18 * f.daily ? 1 : -1;
    yield* c.move('momo', mid + dir * 0.3, c.r(5, 9), { vol: c.r(1, 3), max: 0.16 });
    const ok = c.resolve({
      id: 'triangle_break', dir, base: 0.0, w: { rvol: 0.9, market: 0.6, daily: 0.5 },
      question: `三角保ち合いを${dir > 0 ? '上' : '下'}に放れた。この向きに走る？`,
      yes: '溜まっていた注文が一方向に流れ、反対側にいた人の損切りが勢いを足した。',
      no: '最初の放れはダマシだった。慌てて付いていった人を置き去りにして、逆へ動いた。',
    });
    const go = ok ? dir : (-dir as 1 | -1);
    c.mark('momo', go, ok ? '三角の放れ' : '放れのダマシ', ok ? '値幅が縮んだあとは、溜まった注文が一気に動く。どちらに放れるかは、放れてから判断しても遅くない。' : '片方に放れてから逆に走る動き。最初の一歩に全力で乗ると、逃げ場がなくなる。', 2.4);
    yield* c.move('momo', mid + go * c.r(0.8, 1.4), c.r(24, 44), { vol: 1.8 });
    yield* tail(c, go * 0.5);
  },
};

export const double_top: Scenario = {
  id: 'double_top',
  setup: r => ({ daily: r.chance(0.6) ? 'up' : 'peak', gap: r.range(0, 0.5), market: r.range(-0.7, 0.4) }),
  *run(c) {
    const o = c.u, h1 = o + c.r(0.75, 1.15), neck = h1 - c.r(0.45, 0.65);
    yield* c.move('momo', h1, c.r(28, 48), { vol: 1.5 });
    c.mark('profit', -1, 'ひとつ目の山', '朝から買った人の利益確定が集まって、上げがいったん止まった。', 1.2);
    const peak = c.u; yield* c.move('profit', neck, c.r(16, 28), { vol: 0.95 });
    c.s.addLevel('neck', 'S', neck - 0.04, 0.8, 'ネックライン');
    const strong = c.rng.next(); yield* c.move('momo', peak - c.r(-0.02, 0.1), c.r(20, 38), { vol: 0.65 + strong * 0.9 });
    yield* c.wait(2);
    const ok = c.resolve({
      id: 'double_top', dir: -1, base: 0.4, w: { rvol: -0.9, market: 0.55, wick: 0.4, daily: 0.2 },
      question: `ひとつ目の山（${c.yen(peak)}）まで戻ってきた。また跳ね返される？`,
      yes: '2度目の高値で買う人が減っていた。「超えられない」と見た人たちが先を争って売った。',
      no: '1度目の売り物はもう出尽くしていた。高値を超えた瞬間、売り方の買い戻しが走った。',
    });
    if (ok) {
      yield* c.move('profit', neck + 0.02, c.r(16, 26), { vol: 1.2 });
      c.mark('shorts', -1, 'ネックラインに迫る', '2つの山の間の安値。ここを割ると「今日の高値圏で買った人」がほぼ全員含み損になる。', 1.8);
      yield* c.move('herd', neck - c.r(0.4, 0.8), c.r(18, 34), { vol: 1.7 });
      c.mark('herd', -1, 'ダブルトップ完成', 'ネックラインを割り、損切りが連鎖した。形そのものより「捕まった人が多い」ことが下げの力になる。', 2.4);
      yield* tail(c, -0.6);
    } else {
      c.mark('shorts', 1, 'ダブルトップ崩れ', '「天井だ」と決めつけた空売りが踏まれて、買い戻しが上げを速めた。形は、完成するまで形ではない。', 2.5);
      yield* c.move('shorts', peak + c.r(0.35, 0.8), c.r(18, 34), { vol: 1.9 });
      yield* tail(c, 0.6);
    }
  },
};

export const double_bottom: Scenario = {
  id: 'double_bottom',
  setup: r => ({ daily: r.chance(0.6) ? 'down' : 'slump', gap: r.range(-0.6, 0.1), market: r.range(-0.4, 0.7), preRun: r.range(0.1, 0.5) }),
  *run(c) {
    const o = c.u, l1 = o - c.r(0.75, 1.15), neck = l1 + c.r(0.45, 0.65);
    yield* c.move('inst', l1, c.r(28, 48), { vol: 1.5 });
    c.mark('contra', 1, 'ひとつ目の谷', '安いと見た買いと、空売りの買い戻しで下げが止まった。', 1.2);
    const bot = c.u; yield* c.move('contra', neck, c.r(16, 28), { vol: 0.95 });
    c.s.addLevel('neck', 'R', neck + 0.04, 0.8, 'ネックライン');
    yield* c.move('herd', bot + c.r(-0.04, 0.08), c.r(20, 38), { vol: 0.6 + c.rng.next() * 0.9 });
    yield* c.wait(2);
    const ok = c.resolve({
      id: 'double_bottom', dir: 1, base: 0.4, w: { rvol: -0.9, market: 0.55, wick: 0.4, daily: 0.2 },
      question: `ひとつ目の谷（${c.yen(bot)}）まで下げてきた。また下げ止まる？`,
      yes: '売りたい人は1度目の下げで売り終わっていた。少ない買いでも株価が浮き上がった。',
      no: 'まだ売り物が残っていた。前の安値を割り、底だと思って買った人の損切りが重なった。',
    });
    if (ok) {
      yield* c.move('contra', neck - 0.02, c.r(16, 28), { vol: 1.2 });
      yield* c.move('shorts', neck + c.r(0.4, 0.8), c.r(18, 34), { vol: 1.7 });
      c.mark('shorts', 1, 'ダブルボトム完成', 'ネックラインを超え、空売りの買い戻しが上げを後押しした。底で売り物が枯れていたことがカギ。', 2.4);
      yield* tail(c, 0.6);
    } else {
      c.mark('herd', -1, '二番底が抜けた', '「同じ値段で止まるはず」と買った人の損切りが、下げの燃料になった。底値買いこそ、切る場所が必要。', 2.5);
      yield* c.move('herd', bot - c.r(0.35, 0.8), c.r(18, 34), { vol: 1.9 });
      yield* tail(c, -0.5);
    }
  },
};

export const head_shoulders: Scenario = {
  id: 'head_shoulders',
  setup: r => ({ daily: 'up', gap: r.range(0, 0.4), market: r.range(-0.6, 0.3) }),
  *run(c) {
    const o = c.u, neck = o + c.r(0.15, 0.35), sh = neck + c.r(0.4, 0.5), hd = neck + c.r(0.75, 0.95);
    yield* c.move('momo', sh, c.r(20, 34), { vol: 1.5 });
    yield* c.move('profit', neck, c.r(12, 20), { vol: 1 });
    yield* c.move('momo', hd, c.r(20, 34), { vol: 1.35 });
    c.mark('profit', -1, '頭（いちばん高い山）', '高値は更新したが、買いの勢いは最初の山より弱い。大口は少しずつ売り上がっていた。', 1.4);
    yield* c.move('inst', neck + 0.03, c.r(16, 26), { vol: 1.1 });
    c.s.addLevel('neck', 'S', neck - 0.04, 0.9, 'ネックライン');
    yield* c.move('contra', sh - c.r(0, 0.12), c.r(16, 26), { vol: 0.55 + c.rng.next() * 0.6 });
    c.mark('contra', 0, '右肩で息切れ', '前の高値まで戻れない。買い手の数が山ごとに減っている。', 1.4);
    yield* c.move('profit', neck + 0.04, c.r(12, 20), { vol: 1.1 });
    const ok = c.resolve({
      id: 'head_shoulders', dir: -1, base: 0.3, w: { market: 0.6, slope: 0.4, rvol: 0.35, late: -0.2 },
      question: `3つの山を作って、ネックライン${c.yen(neck)}まで来た。割れて下げる？`,
      yes: '頭と両肩で買った人が全員含み損になり、あきらめの売りが続いた。',
      no: 'ネックラインで待っていた買いが強く、早まった空売りの買い戻しが入った。',
    });
    if (ok) { yield* c.move('herd', neck - c.r(0.6, 1.0), c.r(22, 40), { vol: 1.8 }); c.mark('herd', -1, '三尊完成', '山の高さと同じくらい下げることが多いと言われる形。目安であって、約束ではない。', 2.3); yield* tail(c, -0.6); }
    else { yield* c.move('shorts', sh + c.r(0, 0.5), c.r(20, 38), { vol: 1.6 }); c.mark('shorts', 1, '三尊くずれ', '有名な形ほど、先回りする人が多い。その買い戻しが反対の動きを作ることがある。', 2.4); yield* tail(c, 0.5); }
  },
};

export const vwap_battle: Scenario = {
  id: 'vwap_battle', caps: ['large', 'mid'],
  setup: r => ({ daily: r.chance(0.5) ? 'up' : 'down', gap: r.range(-0.4, 0.4), weights: { contra: 1.1 } }),
  *run(c) {
    const d0 = c.rng.sign(); yield* c.move('momo', c.u + d0 * c.r(0.4, 0.7), c.r(14, 26), { vol: 1.4 });
    c.mark('inst', 0, 'VWAPをはさんだ攻防', 'VWAPは今日の参加者の平均コスト。大口はこの値段を基準に売買するので、近づくと注文がぶつかる。', 1.8);
    let side: 1 | -1 = d0, n = 0;
    while (c.left > 60 && n < 6) {
      const vw = () => c.s.vwapU; yield* c.move(side > 0 ? 'profit' : 'contra', vw(), c.r(10, 20), { vol: 1 }); n++;
      const hold = c.resolve({
        id: 'vwap_test', dir: side, base: 0.35 - n * 0.06, w: { slope: 0.7, market: 0.6, daily: 0.35, rvol: 0.15 },
        question: side > 0 ? `上からVWAP（${c.yen(vw())}）まで下げてきた。支えられる？` : `下からVWAP（${c.yen(vw())}）まで戻してきた。跳ね返される？`,
        yes: side > 0 ? '平均コストで買いたい大口の注文が受け止めた。' : '「平均まで戻ったら逃げたい」売りに押し返された。',
        no: side > 0 ? 'VWAPを割り、今日買った人は平均で含み損に。逃げる売りが増えた。' : 'VWAPを奪い返し、空気が変わった。買い戻しも入った。',
      });
      if (!hold) { side = -side as 1 | -1; c.mark('momo', side, side > 0 ? 'VWAPを奪回' : 'VWAPを割り込む', side > 0 ? '平均コストの上に戻ると、今日買った人は平均で含み益になり、売り急ぐ人が減る。' : '平均コストの下では、今日買った人は平均で含み損。戻ると売られやすくなる。', 1.7); }
      yield* c.move(side > 0 ? 'inst' : 'profit', vw() + side * c.r(0.35, 0.7), c.r(14, 28), { vol: 1.25 });
    }
    yield* tail(c, side * 0.6);
  },
};

export const round_number: Scenario = {
  id: 'round_number',
  setup: r => ({ daily: r.chance(0.7) ? 'up' : 'base', gap: r.range(0, 0.4), market: r.range(-0.3, 0.6) }),
  *run(c) {
    const S = c.s.spec, step = S.prevClose < 500 ? 50 : S.prevClose < 1000 ? 100 : S.prevClose < 3000 ? 250 : S.prevClose < 10000 ? 500 : 1000;
    let rn = Math.ceil((S.prevClose * Math.exp((c.u + 0.4) * S.sigma)) / step) * step; let ru = c.s.toU(rn);
    if (ru > c.u + 1.7) { const half = rn - step / 2; if (c.s.toU(half) > c.u + 0.35) { rn = half; ru = c.s.toU(half); } }
    ru = Math.min(ru, c.u + 1.7);
    c.s.addLevel('round', 'R', ru, 1, `節目 ${rn.toLocaleString()}円`); c.s.walls.push({ price: c.s.px(ru), size: (S.dayVolume / 325) * 6, until: 999, fake: false });
    yield* c.move('momo', ru - 0.06, c.r(30, 60), { vol: 1.2 });
    c.mark('contra', -1, '節目の売り壁', 'きりのいい値段には「ここまで来たら売ろう」という指値が集まる。板にも厚い売りが並んだ。', 1.8);
    let ok = false, n = 0;
    while (!ok && n < 3 && c.left > 70) {
      n++; yield* c.move('profit', ru - c.r(0.22, 0.42), c.r(10, 20), { vol: 0.85 }); yield* c.move('momo', ru + 0.02, c.r(10, 20), { vol: 0.9 + c.rng.next() * 1.4 });
      ok = c.resolve({
        id: 'round_break', dir: 1, base: -0.85 + n * 0.25, w: { rvol: 0.9, market: 0.5, daily: 0.3 },
        extra: [{ key: 'tests', v: n > 1 ? 0.6 : -0.4, w: 0.4, note: `節目への挑戦は${n + 1}回目` }],
        question: `節目の${rn.toLocaleString()}円に挑戦中。超えて定着する？`,
        yes: '並んでいた売り指値が全部食われた。心理的な天井が、今度は「割れたら困る値段」になった。',
        no: '壁を崩しきれず、待ちきれなくなった買い手から先に降りた。',
      });
    }
    if (ok) { c.s.walls = []; c.mark('momo', 1, '節目を突破', '壁が消えると、上に売り物が少ない。様子見の人が一斉に買いに回った。', 2.2); yield* c.move('momo', ru + c.r(0.4, 0.9), c.r(16, 34), { vol: 2 }); yield* tail(c, 0.5); }
    else { c.mark('profit', -1, '節目で力尽きる', '何度挑んでも超えられず、「今日は無理だ」という空気が広がった。', 2.2); yield* c.move('profit', ru - c.r(0.6, 1.1), c.r(24, 44), { vol: 1.2 }); yield* tail(c, -0.4); }
  },
};
