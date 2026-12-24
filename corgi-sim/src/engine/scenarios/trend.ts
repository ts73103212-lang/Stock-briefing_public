import { tail, type Scenario } from './common';

export const trend_up: Scenario = {
  id: 'trend_up', caps: ['large', 'mid'],
  setup: r => ({ daily: 'up', gap: r.range(0.05, 0.5), market: r.range(-0.2, 0.8), weights: { contra: 0.8, profit: 0.8 } }),
  *run(c) {
    yield* c.hover(c.u, c.r(4, 14), 0.2, 1.1);
    c.mark('inst', 1, '大口の買いが始まる', '年金や投信などの大口が、値を上げすぎないように少しずつ買い始めた。押すたびに買いが出るのはこのため。', 2);
    let legs = 0, alive = true;
    while (alive && c.left > 45 && legs < 5) {
      const base = c.u;
      yield* c.move('inst', base + c.r(0.45, 0.95), c.r(18, 36), { vol: 1.35 });
      const top = c.u; legs++;
      if (c.left < 40) break;
      yield* c.move('profit', top - (top - base) * c.r(0.38, 0.62), c.r(10, 20), { vol: 0.75 });
      const dry = c.f().rvol < 0;
      alive = c.resolve({
        id: 'pullback', dir: 1, base: 0.35 - legs * 0.12, w: { vwap: 0.6, slope: 0.4, market: 0.6, daily: 0.4 },
        extra: [{ key: 'rvol', v: dry ? 0.7 : -0.5, w: 0.4, note: dry ? '押している間の出来高が細っている（投げ売りではない）' : '押しているのに出来高が多い（本気の売りが混じる）' }],
        question: `高値から${c.yen(c.u)}まで押した。押し目は買われる？`,
        yes: '大口はまだ買い終わっておらず、押し目に次の買いを入れた。',
        no: '大口の買いが一巡していた。支えを失い、押し目買い勢の損切りも重なった。',
      });
      if (alive) c.mark('contra', 1, '押し目買いが支える', '売りが細ったところに、待っていた買いが入って下げ止まった。高値を追わず、ここを待つのが「押し目買い」。', 1.4);
      else {
        c.mark('inst', -1, '大口の買いが止まる', '上げを作っていた買い手が手を引いた。上昇トレンドは、誰かが買い続けている間だけ続く。', 2);
        yield* c.move('profit', base - c.r(0.1, 0.5), c.r(18, 34), { vol: 1.4 });
      }
    }
    yield* tail(c, alive ? 0.7 : -0.4);
  },
};

export const trend_down: Scenario = {
  id: 'trend_down', caps: ['large', 'mid'],
  setup: r => ({ daily: 'down', gap: r.range(-0.6, 0), market: r.range(-0.8, 0.2), weights: { contra: 0.8 } }),
  *run(c) {
    yield* c.hover(c.u, c.r(4, 14), 0.2, 1.1);
    c.mark('inst', -1, '大口の売りが始まる', '大口が持ち株を減らし始めた。戻ったところで売りたい人が多く、上値が重い。', 2);
    let legs = 0, alive = true;
    while (alive && c.left > 45 && legs < 5) {
      const base = c.u;
      yield* c.move('inst', base - c.r(0.45, 0.9), c.r(18, 36), { vol: 1.3 });
      const low = c.u; legs++;
      if (c.left < 40) break;
      yield* c.move('contra', low + (base - low) * c.r(0.38, 0.62), c.r(10, 22), { vol: 0.8 });
      const dry = c.f().rvol < 0;
      alive = c.resolve({
        id: 'rally_sold', dir: -1, base: 0.35 - legs * 0.12, w: { vwap: 0.6, slope: 0.4, market: 0.6, daily: 0.4 },
        extra: [{ key: 'rvol', v: dry ? 0.7 : -0.5, w: 0.4, note: dry ? '戻りの出来高が少ない（本気の買いではない）' : '戻りに出来高がともなう（買い手が本気かもしれない）' }],
        question: `安値から${c.yen(c.u)}まで戻した。この戻りは売られる？`,
        yes: '「やっと戻った、今のうちに」と、含み損の人のやれやれ売りと大口の売りが重なった。',
        no: '大口の売りが一巡していた。空売り勢の買い戻しも入り、戻りが本物になった。',
      });
      if (alive) c.mark('inst', -1, '戻り売り', '下げの途中の反発は、逃げ遅れた人の「助かった売り」に押されやすい。安く見えるだけで買うと、この売りを受け止める側になる。', 1.4);
      else {
        c.mark('shorts', 1, '売り方が買い戻す', '新しい売りが出なくなり、空売りしていた人が利益を確定するために買い戻した。', 2);
        yield* c.move('shorts', base + c.r(0.1, 0.5), c.r(18, 34), { vol: 1.4 });
      }
    }
    yield* tail(c, alive ? -0.7 : 0.4);
  },
};

export const range: Scenario = {
  id: 'range',
  setup: r => ({ daily: r.chance(0.5) ? 'flat' : 'box', gap: r.range(-0.2, 0.2), market: r.range(-0.25, 0.25), weights: { momo: 0.7, contra: 1.3 } }),
  *run(c) {
    const mid = c.u + c.r(-0.15, 0.15), half = c.r(0.32, 0.5), up = mid + half, dn = mid - half;
    yield* c.hover(c.u, c.r(6, 12), 0.15, 1);
    let side: 1 | -1 = c.rng.sign(), n = 0, broke = 0 as 0 | 1 | -1;
    c.mark('contra', 0, '売り買いが釣り合う', '強い材料がなく、上では利益確定、下では押し目買い。値幅の中を行ったり来たりする日。', 1.4);
    while (c.left > 50 && n < 7) {
      yield* c.move(side > 0 ? 'contra' : 'profit', side > 0 ? up : dn, c.r(16, 30), { vol: 0.85 });
      if (n === 1) { c.s.addLevel('rgTop', 'R', up + 0.05, 0.7, 'ボックス上限'); c.s.addLevel('rgBot', 'S', dn - 0.05, 0.7, 'ボックス下限'); }
      n++;
      if (n < 2) { side = -side as 1 | -1; continue; }
      const hold = c.resolve({
        id: 'range_edge', dir: -side as 1 | -1, base: 0.75 - n * 0.14, w: { market: 0.55, ext: 0.4, daily: 0.2, burst: 0.4 },
        extra: [{ key: 'tests', v: n > 4 ? -0.6 : 0.5, w: 0.4, note: `この端を試すのはおよそ${Math.ceil(n / 2)}回目` }],
        question: side > 0 ? `ボックス上限の${c.yen(c.u)}付近。はね返される？` : `ボックス下限の${c.yen(c.u)}付近。下げ止まる？`,
        yes: side > 0 ? 'いつもの場所で利益確定売りが出て、箱の中へ戻された。' : 'いつもの場所で押し目買いが入り、箱の中へ戻った。',
        no: side > 0 ? '売り物が買い尽くされ、上に抜けた。売り方の損切りも加わった。' : '支えていた買い手の損切りが重なり、下に抜けた。',
      });
      if (!hold) { broke = side; break; }
      side = -side as 1 | -1;
    }
    if (broke) {
      c.mark('momo', broke, broke > 0 ? '箱を上に抜けた' : '箱を下に抜けた', 'レンジは永遠には続かない。端で逆張りするなら、抜けたときに切る場所まで決めておく。', 2);
      yield* c.move('momo', (broke > 0 ? up : dn) + broke * half * c.r(0.9, 1.8), c.r(18, 34), { vol: 1.7 });
    }
    yield* tail(c, broke * 0.6);
  },
};

export const quiet_day: Scenario = {
  id: 'quiet_day', caps: ['mid', 'small'],
  setup: r => ({ daily: 'flat', gap: r.range(-0.12, 0.12), market: r.range(-0.15, 0.15), liquidity: 0.4, weights: { momo: 0.55, contra: 1.2, herd: 0.5, noise: 0.72 } }),
  *run(c) {
    const mid = c.u; c.vol(0.45);
    c.mark('contra', 0, '参加者が少ない', '材料がなく、大口も様子見。出来高が細く、少しの注文で値が飛ぶだけの日。', 2);
    let n = 0;
    while (c.left > 40) {
      yield* c.hover(mid, c.r(26, 46), 0.13, 0.45);
      if (c.left < 40) break;
      const dir = c.rng.sign(); n++;
      yield* c.move('momo', mid + dir * c.r(0.3, 0.42), c.r(6, 12), { vol: 0.8 });
      const fade = c.resolve({
        id: 'quiet_poke', dir: -dir as 1 | -1, base: 0.3, w: { rvol: -0.7, market: 0.4 },
        extra: [{ key: 'news', v: 0.6, w: 1, note: '材料のない日の急な動きには、後に続く人が少ない' }],
        question: dir > 0 ? '静かな相場で、急に上へ動いた。すぐ戻される？' : '静かな相場で、急に下へ動いた。すぐ戻される？',
        yes: '後に続く人がいなかった。薄い板を一人分の注文が動かしただけ。',
        no: '珍しく後続が入り、少しだけ流れが出た。',
      });
      yield* c.move(fade ? 'contra' : 'momo', fade ? mid : c.u + dir * c.r(0.15, 0.3), c.r(12, 24), { vol: 0.6 });
      if (n === 1) c.mark('momo', 0, '見せかけの動き', '出来高の少ない日の「抜け」は、続く人がいないと元に戻る。手数を減らすほど成績が良くなる日もある。', 1.6);
    }
    yield* c.hover(c.u, Math.max(0, c.left - 1), 0.1, 0.6);
  },
};
