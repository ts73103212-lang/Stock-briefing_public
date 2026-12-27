import type { Difficulty } from '../../content/types';
import type { Director, Script } from '../director';
import { bigNews } from '../news';
import type { Rng } from '../rng';
import { AM, CONT, SUB } from '../tse';
import type { Actor } from '../types';
import { tail } from './common';

/**
 * 値幅制限いっぱいまで走る一大事。1日に多くて1回、銘柄が何本あっても同じ割合で起きる。
 * 元の相場とは別の乱数で決めるので、起きない日の値動きは1円も変わらない。授業では呼ばない。
 */
const IR_RATE = [0.01, 0.066, 0.13, 0.146, 0.158] as const, UP_SHARE = 0.47;
/** 小さい会社ほど、一つの発表で会社の値段が変わる */
const CAP = { small: 1, mid: 0.9, large: 0.45 } as const;
/** 1日あたりの頻度は、市場の区別や決算が増えても変えない。グロースは一大事がなくても制限に届くことがあるので、その分をここで引く */
const heft = (c: Director) => { const x = c.s.spec.company; return CAP[x.cap] * (x.market === 'growth' ? 0.7 : 1); };
const [FIRST, LAST] = [12, 282];

/** 型の値動きが止まらなくなる連鎖。その分かれ道が「強い側」に決着した日だけ、まれに起きる */
const CHAIN: Record<string, { ok: boolean; dir: 1 | -1; p: number; actor: Actor; title: string; text: string }> = {
  squeeze: { ok: true, dir: 1, p: 0.16, actor: 'shorts', title: '踏み上げが止まらない', text: '買い戻しが値段を上げ、その値段が次の買い戻しを呼んだ。売りたい人は高い値段を待って引っ込み、買い注文だけが積み上がっていく。' },
  earnings_follow: { ok: true, dir: 1, p: 0.08, actor: 'momo', title: '好決算に、売り手がいなくなる', text: '数字を見て、持っている人が売るのをやめた。買いたい人だけが増え、値段が一気に切り上がっていく。' },
  revision_follow: { ok: true, dir: 1, p: 0.05, actor: 'momo', title: '上方修正に、売り手がいなくなる', text: '予想を超える修正と分かり、持っている人が売るのをやめた。買いたい人だけが増え、値段が一気に切り上がっていく。' },
  creep_end: { ok: true, dir: -1, p: 0.3, actor: 'herd', title: '投げ売りが投げ売りを呼ぶ', text: '同じ場所にたまっていた損切りが、次々に発動した。その売りがまた値段を下げ、次の損切りに火をつけていく。' },
  capitulation: { ok: false, dir: -1, p: 0.3, actor: 'herd', title: '底が抜ける', text: '「もう十分に下げた」と買った人まで投げ始めた。買いたい人は値段を下げて待つだけで、受け止める人がいない。' },
  offering_sold: { ok: true, dir: -1, p: 0.22, actor: 'herd', title: '増資の売りが止まらない', text: '戻りを待っていた人が、あきらめて売り始めた。薄まる分よりずっと大きく下げても、買い手が現れない。' },
  bad_news_out: { ok: false, dir: -1, p: 0.28, actor: 'herd', title: '悪材料に、買い手がいなくなる', text: '下げ渋りを見て買った人が、いっせいに出口へ向かった。買いたい人は値段を下げて待つだけになった。' },
};

export interface LimitPlan { r: Rng; ir: { k: number; at: number; dir: 1 | -1 } | null; seen: number[]; next: { k: number; at: number; id: string } | null }
export function planLimit(r: Rng, d: Difficulty, cs: Director[], from = 0): LimitPlan {
  const k = r.weighted(cs.map((_, i) => i), i => (cs[i]!.s.report ? 0 : heft(cs[i]!))), s = cs[k]!.s, on = r.next() < IR_RATE[d - 1]! * heft(cs[k]!) && !s.report, dir = r.next() < UP_SHARE ? 1 : -1, x = r.next(), at = x < 0.1 ? AM : Math.max(s.openAt + FIRST, Math.round(FIRST + (LAST - FIRST) * r.next()));
  return { r, ir: on && at > from ? { k, at, dir } : null, seen: cs.map(c => c.s.decisions.length), next: null };
}
/** 毎分の頭に銘柄ごとに呼ぶ。一大事が始まる分だけ、それまでの脚本に代わる新しい脚本を返す */
export function takeOver(p: LimitPlan, c: Director, k: number): Script | null {
  const q = p.ir, n = p.next, ds = c.s.decisions; if (c.s.report) return null; // 決算を待つ銘柄には、もう一つの一大事を重ねない
  if (q && q.k === k && c.m === q.at) return ir(c, q.dir);
  if (n && n.k === k && c.m >= n.at) return chain(c, n.id);
  if (ds.length > p.seen[k]!) { p.seen[k] = ds.length; const d = ds[ds.length - 1]!, t = CHAIN[d.id]; if (!n && t && d.ok === t.ok && c.left > 60 && Math.abs(edge(c, t.dir) - c.u) < 7 && p.r.chance(t.p)) p.next = { k, at: c.m + p.r.int(3, 7), id: d.id }; }
  return null;
}

const edge = (c: Director, dir: 1 | -1) => c.s.toU(dir > 0 ? c.s.limitUp : c.s.limitDown);
const HL = (dir: 1 | -1) => (dir > 0 ? 'ストップ高' : 'ストップ安');
/** 特別気配にして、寄るまで待つ */
function* special(c: Director, sub: number, to: number, mins: number): Script { c.s.special(sub, to, Math.min(CONT - 1, c.m + mins)); yield; yield* c.until(() => !c.s.quoting, 20); }

function* ir(c: Director, dir: 1 | -1): Script {
  const s = c.s, r = c.rng, u0 = c.u, L = edge(c, dir), D = L - u0, big = bigNews(r, s.spec.company, dir, c.m, s.spec.prevClose, dir > 0 ? s.limitUp : s.limitDown, s.news), T = big.news.title, noise = s.w.noise;
  s.event = { kind: 'ir', dir, minute: c.m, title: T, from: s.last, run: 0, open: -1, lock: -1, peel: -1 }; s.calm(); c.news(big.news); s.w.noise = noise * 2;
  c.mark('momo', dir, `突発の発表「${T.replace(/^.*?(、|に(?=公開))/, '')}」`, `${big.news.body}朝の時点では、だれも知らなかった。見出しを読み終えるころには${dir > 0 ? '買い' : '売り'}注文だけが殺到し、特別気配になっていた。`, 3.6);
  // 出た瞬間だけは売買できる。すぐに注文が片寄り、特別気配へ。昼休みに出たときは、後場の頭から気配だけになる
  const ticks = c.m === AM ? 0 : r.int(1, 3), sure = r.chance(big.direct); if (ticks) s.script.momo += (D * c.r(0.07, 0.18) * SUB) / ticks;
  yield* special(c, ticks, sure ? L : u0 + D * c.r(0.5, 0.78), sure ? r.int(4, 10) : r.int(3, 8));
  if (!sure) {
    s.event.open = c.m; const at = c.u; c.mark('profit', 0, '特別気配のあと、寄り付く', `気配が${dir > 0 ? '切り上がり' : '切り下がり'}、反対側の注文が出てきた所で値が付いた。発表の前からは、もう${Math.abs(Math.round((s.px(at) / s.event.from - 1) * 100))}%も離れている。`, 2.9); c.vol(3);
    yield* c.hover(at + dir * 0.1, r.int(3, 9), 0.4, 3);
    const ok = c.resolve({
      id: 'limit_run', dir, base: 0.1, w: { market: 0.45, priced: 0.6, wick: 0.3, sector: 0.3 }, extra: [{ key: 'news', v: big.str - 0.35, w: 1.1, note: big.note }],
      question: `大きな発表のあと、${c.yen(c.u)}まで飛んだ。このまま${HL(dir)}まで走る？`,
      yes: dir > 0 ? '寄り付きで買えなかった人が、高い値段でも追いかけた。売りたい人は、もっと上を待って注文を引っ込めた。' : '寄り付きで売れなかった人が、安い値段でも手放した。買いたい人は、もっと下を待って注文を引っ込めた。',
      no: dir > 0 ? '飛んだ値段で利益を確定する人が多く、追いかけた買いをのみ込んだ。発表は本物でも、値段は先に行き過ぎていた。' : '飛んだ値段なら安いと見た買いが、投げ売りを受け止めた。発表は本物でも、値段は先に行き過ぎていた。',
    });
    if (!ok) {
      yield* c.move(dir > 0 ? 'profit' : 'contra', u0 + D * c.r(0.3, 0.45), r.int(6, 14), { vol: 2.6, max: 1.2 }); s.w.noise = noise * 1.4; yield* c.move(dir > 0 ? 'profit' : 'contra', u0 + D * c.r(0.1, 0.35), r.int(12, 34), { vol: 1.8, max: 0.6 });
      c.mark('profit', -dir as 1 | -1, `${HL(dir)}には届かず`, `発表の${dir > 0 ? '良さ' : '悪さ'}と、その値段で${dir > 0 ? '買って' : '売って'}よいかは別の話。飛んだあとに追いかけた人は、${dir > 0 ? 'いちばん高い所の買い手' : 'いちばん安い所の売り手'}になった。`, 3.2); s.w.noise = noise * 1.15; yield* tail(c, -dir * 0.25); return;
    }
    yield* c.move('momo', L, r.int(4, 14), { vol: 3.4, max: 1.4, until: () => Math.abs(L - c.u) < 0.06 }); if (Math.abs(L - c.u) > 0.12) yield* special(c, 0, L, 2);
  }
  s.w.noise = noise * 1.3; yield* lock(c, dir, u0, big.str, big.note, 'momo'); s.w.noise = noise * 1.15; yield* after(c, dir);
}

function* chain(c: Director, id: string): Script {
  const s = c.s, r = c.rng, t = CHAIN[id]!, dir = t.dir, u0 = c.u, L = edge(c, dir), D = L - u0, noise = s.w.noise; s.event = { kind: 'chain', dir, minute: c.m, title: t.title, from: s.last, run: 0, open: -1, lock: -1, peel: -1 }; s.calm(); s.w.noise = noise * 1.4;
  c.mark(t.actor, dir, t.title, t.text, 3.4); const legs = r.int(2, 3);
  for (let i = 1; i <= legs; i++) { yield* c.move(t.actor, u0 + D * (i / (legs + 0.7)), r.int(5, 10), { vol: 3.2, max: 0.9 }); if (i < legs) yield* c.move(dir > 0 ? 'profit' : 'contra', c.u - D * c.r(0.04, 0.09), r.int(2, 5), { vol: 2.4, max: 0.5 }); }
  yield* special(c, 0, L, r.int(3, 6)); yield* lock(c, dir, u0, -0.25, '材料ではなく、注文の片寄りだけで動いた値段', t.actor); s.w.noise = noise * 1.1; yield* after(c, dir);
}

/** はがれたあと。もう一度買われる（売られる）か、さらに戻すかは五分。平均へ戻ろうとする力も弱め、どちらにも賭けにくくする */
function* after(c: Director, dir: 1 | -1): Script { c.s.w.contra *= 0.35; yield* tail(c, c.rng.sign() * 0.45 + dir * 0.45); }
/** 値幅制限に張り付く。引けまで続くか、途中ではがれるかは、分かれ道として手がかりから決める */
function* lock(c: Director, dir: 1 | -1, u0: number, str: number, note: string, actor: Actor): Script {
  const s = c.s, r = c.rng, e = s.event!, L = edge(c, dir), thick = 60 + 60 * r.next() + Math.max(0, str) * 60; e.lock = c.m; s.stick(dir, thick); s.addLevel('limit', dir > 0 ? 'R' : 'S', L, 0.6, HL(dir)); const buy = dir > 0 ? '買い' : '売り', at = `${(dir > 0 ? s.limitUp : s.limitDown).toLocaleString()}円`, other = dir > 0 ? '売り' : '買い';
  c.mark(actor, dir, `${HL(dir)}に張り付く`, `${at}より${dir > 0 ? '上' : '下'}では、今日はもう売買できない決まり。${buy}注文だけが山になり、${other}たい人がいない。${dir > 0 ? '買いたくても買えず、空売りしていた人は買い戻せない。' : '売りたくても売れず、持っている人は値段を見ているしかない。'}`, 3.5);
  if (c.left < 22) { yield* c.wait(c.left); return; }
  const ok = c.resolve({
    id: 'limit_hold', dir, base: 0.1, w: { market: 0.4, late: 0.75, priced: 0.4 }, extra: [{ key: 'news', v: str - 0.2, w: 1, note }],
    question: `${HL(dir)}（${at}）に張り付いた。引けまで続く？`,
    yes: dir > 0 ? '売り物はほとんど出なかった。買えなかった人の注文を残したまま、一日が終わった。' : '買い手はほとんど現れなかった。売れなかった人の注文を残したまま、一日が終わった。',
    no: dir > 0 ? 'この値段なら売ってもよい、という人が少しずつ増え、並んでいた買い注文をのみ込んだ。' : 'この値段なら買ってもよい、という人が少しずつ増え、並んでいた売り注文をのみ込んだ。',
  });
  // 並ぶ注文は、続く日でも減ったり増えたりする。はがれる前には必ず薄くなるが、薄くなれば必ずはがれるわけではない
  const wave = function* (n: number): Script { for (let i = 0; i < n; i++) { if (i % 13 === 0) s.queueTo = thick * (r.chance(0.25) ? c.r(0.12, 0.4) : c.r(0.6, 1.4)); yield; } };
  if (ok) { yield* wave(c.left); return; }
  yield* wave(Math.round(c.r(5, Math.min(95, c.left - 14)))); s.queueTo = 1; yield* c.wait(r.int(3, 6)); s.stick(0); e.peel = c.m;
  // 公開買付け（str > 1）は買い取りの値段が支えになるので、はがれても浅い
  s.att += 1; yield* c.move(dir > 0 ? 'profit' : 'contra', L - (L - u0) * c.r(0.12, 0.42) * (str > 1 ? 0.4 : 1), r.int(3, 7), { vol: 3.4, max: 1.6 });
  c.mark(dir > 0 ? 'profit' : 'contra', -dir as 1 | -1, `${HL(dir)}がはがれる`, `並んでいた${buy}注文がのみ込まれ、値段が動き出した。${dir > 0 ? '張り付きの間に並べた買い注文は、この瞬間に約定する。「買えた」のは、上で買う人がいなくなったからでもある。' : '張り付きの間に並べた売り注文は、この瞬間に約定する。「売れた」のは、下で買う人が戻ってきたからでもある。'}`, 3.4, e.peel);
}
