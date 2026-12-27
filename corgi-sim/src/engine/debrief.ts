import { PATTERNS } from '../content/patterns';
import type { PatternId } from '../content/types';
import type { Trade } from './broker';
import { TAG_NAME } from './broker';
import type { Score, TradeReview } from './evaluate';
import { beforeReport } from './judge';
import { FEATURE_TEXT } from './observe';
import type { StockSim } from './stock';
import type { Factor } from './tape';
import { clock, CONT } from './tse';
import { ACTOR_NAME, ACTORS, type Actor, type Decision, type LimitEvent } from './types';

export type Mood = 'laugh' | 'smile' | 'teach' | 'worry' | 'wonder';
export interface Say { who: 'frank' | 'mirai' | 'daisuke' | 'kuro'; mood: string; text: string }
export interface Alt { name: string; pnl: number; note: string }
export interface Fact { text: string; good: boolean; term?: string }
export type Card =
  | { kind: 'truth'; pattern: PatternId; textbook: boolean | null; title: string; text: string; say: Say[] }
  | { kind: 'beat'; m: number; end: number; price: number; actor: Actor; tone: -1 | 0 | 1; title: string; text: string }
  | { kind: 'fork'; m: number; price: number; title: string; p: number; ok: boolean; dir: 1 | -1; facts: Fact[]; text: string; did: string; say: Say }
  | { kind: 'trade'; m: number; end: number; review: TradeReview; title: string; facts: Fact[]; good: string[]; better: string[]; alts: Alt[]; say: Say }
  | { kind: 'watch'; title: string; text: string; say: Say }
  | { kind: 'lesson'; title: string; points: string[]; terms: string[]; say: Say[] };

const pctT = (p: number) => `${Math.round(p * 100)}%`;
const yen = (n: number) => `${n < 0 ? '−' : ''}${Math.abs(Math.round(n)).toLocaleString()}円`;

/** 分岐の型が「教科書どおり」に決着したか。型ごとの主役の分岐で判定する */
const MAIN: Partial<Record<PatternId, [string, boolean]>> = {
  trend_up: ['pullback', true], trend_down: ['rally_sold', true], range: ['range_edge', true], breakout: ['breakout', true], triangle: ['triangle_break', true], double_top: ['double_top', true], double_bottom: ['double_bottom', true],
  head_shoulders: ['head_shoulders', true], yoriten: ['yoriten', true], yorizoko: ['yorizoko', true], gap_fill: ['gap_fill', true], vwap_battle: ['vwap_test', true], round_number: ['round_break', true], lunch_flip: ['lunch_flip', true], closing_drive: ['closing_drive', true],
  earnings_surge: ['earnings_follow', true], revision_up: ['revision_follow', true], sell_the_news: ['sell_the_news', true], bad_news_out: ['bad_news_out', true], offering: ['offering_sold', true], rumor_spike: ['rumor_confirm', false], short_squeeze: ['squeeze', true],
  creep_crash: ['creep_end', true], panic_rebound: ['capitulation', true], dead_cat: ['dead_cat', true], v_shape: ['v_shape', true], inago_tower: ['inago_leg', false], market_shock: ['shock_follow', true], sector_rotation: ['sector_follow', true], quiet_day: ['quiet_poke', true],
};
/** 決算の発表で、型の続きが途中で消えたか。型の分かれ道に決着がついて、しばらくたっていれば、消えていない */
const cutShort = (s: StockSim, d: Decision | undefined) => !!s.report?.res && (!d || d.minute > s.report.minute - 20);
export function wasTextbook(s: StockSim): boolean {
  if (s.event?.kind === 'ir') return false; // 突発のIRで型の続きが消えた日は、教科書どおりには終わっていない
  const m = MAIN[s.spec.pattern]; if (!m) return !s.report?.res; const ds = s.decisions.filter(d => d.id === m[0]); if (cutShort(s, ds[0])) return false; if (!ds.length) return true;
  if (s.spec.pattern === 'round_number') return ds.some(d => d.ok); return ds[0]!.ok === m[1];
}

export const factText = (f: Factor): Fact => ({ text: FEATURE_TEXT[f.key][f.v > 0 ? 'pos' : 'neg'], good: f.push > 0, term: FEATURE_TEXT[f.key].term });
/** 分かれ道で見えていた追い風と向かい風。「一日の終わりが近い」は、本当に終わりが近いときだけ */
export function forkFacts(d: Decision, min = 0.06, n = 4): Fact[] {
  return d.evidence.map(e => ({ e, c: e.v * e.w })).filter(x => Math.abs(x.c) > min && (x.e.key !== 'late' || d.minute >= 255)).sort((a, b) => Math.abs(b.c) - Math.abs(a.c)).slice(0, n).map(({ e, c }) => {
    const T = FEATURE_TEXT[e.key]; const signed = !['rvol', 'tests', 'late'].includes(e.key); const raw = signed ? e.v * d.dir : e.v;
    return { text: e.note ?? T[raw > 0 ? 'pos' : 'neg'], good: c > 0, term: T.term };
  });
}

const HL = (e: LimitEvent) => (e.dir > 0 ? 'ストップ高' : 'ストップ安'), PX = (n: number) => `${n.toLocaleString()}円`;
/** 引けまで張り付いたか */
const held = (e: LimitEvent) => e.lock >= 0 && e.peel < 0;
/** その分に、side の建玉を手じまえたか。特別気配の間と、逆側の張り付きの間は、注文を出しても約定しない */
const shut = (s: StockSim, side: 1 | -1, i: number) => { const e = s.event, p = s.report; if (p?.res && i >= p.minute && i < p.res.open) return true; return !!e && i >= e.minute && ((s.bars.v[i] === 0) || (e.lock >= 0 && side !== e.dir && i >= e.lock && (e.peel < 0 || i < e.peel) && i < CONT)); };
/** 一大事のあった日の、最初のカードと締めの言葉 */
function headline(s: StockSim, e: LimitEvent): { title: string; text: string; say: Say[] } {
  const N = PATTERNS[s.spec.pattern].name, up = e.dir > 0, lim = up ? s.limitUp : s.limitDown, buy = up ? '買い' : '売り';
  const end = e.lock < 0 ? `特別気配のあと${clock(Math.max(0, e.open))}に寄り付いたが、${HL(e)}には届かず、${PX(s.last)}で引けた。` : `${clock(e.lock)}に${HL(e)}（${PX(lim)}）へ張り付き、${held(e) ? `${buy}注文が残ったまま引けた。` : `${clock(e.peel)}にはがれて、${PX(s.last)}で引けた。`}`;
  if (e.kind === 'chain') return { title: `今日の正体は「${N}」`, text: `${PATTERNS[s.spec.pattern].why}\nただ、今日はそれだけで終わらなかった。${clock(e.minute)}から${e.title.replace(/、/g, '')}展開になり、${end}`, say: [{ who: 'frank', mood: 'wonder', text: '新しい材料はなかったよ。注文の片寄りだけで、ここまで動く日もまれにある。' }, { who: 'kuro', mood: 'smile', text: up ? '良い会社になったわけではないね。売る人が消えただけだよ。' : '悪い会社になったわけではないね。買う人が消えただけだよ。' }] };
  return { title: `今日の主役は「突発のIRで${e.lock < 0 ? (up ? '急騰' : '急落') : HL(e)}」`, text: `${clock(e.minute)}に、だれも予想していなかった発表が出た。「${e.title}」。\nそれまでは「${N}」の一日だったが、型の続きはそこで消えた。${end}`, say: [{ who: 'frank', mood: 'teach', text: 'いつ出るかは、ぼくにも分からない。だから株数だけは、先に決めておくんだ。' }, { who: 'kuro', mood: 'normal', text: e.lock < 0 ? '見出しが本物でも、その値段で乗ってよいかは別の話だね。' : held(e) ? `もし${up ? '空売り' : '買い'}を持っていたら、と考えてみたかな。出口は開いていないよ。` : '張り付いたから安心、とは限らないね。はがれるときは一瞬だよ。' }] };
}
/** 一大事をまたいだ取引、またはそのあとに入った取引への助言。line は出口の一言の差しかえ */
function eventNotes(t: Trade, s: StockSim): { good: string[]; better: string[]; line?: [boolean, string] } {
  const e = s.event, o = { good: [] as string[], better: [] as string[] } as { good: string[]; better: string[]; line?: [boolean, string] }; if (!e) return o;
  const first = t.entries[0]!, last = t.exits[t.exits.length - 1]!, mine = t.side === e.dir, what = e.kind === 'ir' ? '突発のIR' : '急な片寄り', ex = t.side > 0 ? '売りたくても売れない' : '買い戻したくても買い戻せない'; if (last.m < e.minute) return o;
  const slip = t.stop0 !== null && last.why === 'stop' ? (t.side * (t.stop0 - last.price)) / Math.max(1e-9, Math.abs(first.price - t.stop0)) : 0;
  if (first.m < e.minute) {
    if (mine) { if (t.pnl > 0) o.better.push(`${what}が味方した。ただ、読んで当てたのではなく、たまたま持っていた側だった。同じ株数で逆を向いていたら、同じくらいの金額を失っていた。`); }
    else o.better.push(`${what}が逆風になった。先に知る方法はない。変えられるのは「飛んでも耐えられる株数」だったかどうかだけ。`);
  } else if (e.peel >= 0 && first.m >= e.peel && first.m <= e.peel + 1 && mine) o.better.push(`張り付きの間に並べた注文は、はがれた瞬間に約定した。${t.side > 0 ? '「買えた」のは、上で買う人がいなくなったから' : '「売れた」のは、下で買う人が戻ってきたから'}でもある。並べたままにするかは、よく考えたい。`);
  else if (mine && t.pnl < 0) o.better.push('大きく飛んだあとの飛び乗りだった。残りの値幅と、戻されたときの落差を比べてから決めたい。');
  else if (!mine && t.pnl < 0) o.better.push(`大きな流れに逆らって入った。張り付いてしまうと、${ex}。`);
  if (!mine && last.why === 'close' && held(e)) o.line = [false, `${HL(e)}に張り付いたまま引け、${ex}一日だった。ここでは終値で決済したけれど、現実では翌日へ持ち越しになり、次の日も続けて${e.dir > 0 ? '高く' : '安く'}始まることがある。`];
  else if (mine && last.why === 'close' && held(e)) o.line = [false, `${HL(e)}に張り付いたまま、引けまで持っていた。${t.side > 0 ? '買い手' : '売り手'}はずっと並んでいたので、途中で半分だけ利益を確定しておく手もあった。`];
  else if (slip > 0.4 && last.m >= e.minute) o.line = [true, `損切りは${PX(t.stop0!)}に置いてあったが、値が付かないまま飛び、約定は${PX(last.price)}。1株あたりの損は、決めていた幅の${(1 + slip).toFixed(1)}倍になった。手順は正しかった。これが起きても困らない株数にしておくのが、最後の守りになる。`];
  return o;
}

/** 決算のあった日の取引への助言。結果ではなく、発表の前に分かっていたことだけで話す */
function reportNotes(r: TradeReview, s: StockSim): { good: string[]; better: string[]; line?: [boolean, string] } {
  const p = s.report, v = p?.res, t = r.trade, o = { good: [] as string[], better: [] as string[] } as { good: string[]; better: string[]; line?: [boolean, string] }; if (!p || !v) return o;
  const first = t.entries[0]!, last = t.exits[t.exits.length - 1]!, z = r.straddle, at = clock(p.minute);
  if (!z) {
    if (beforeReport(last, s) && (r.exit.kind === 'cutGood' || r.exit.kind === 'takeGood')) o.line = [true, `${at}の決算の前に手じまった。発表のあとにどちらへ動いたかは、この判断の良し悪しとは関係ない。五分五分のくじを引かなかった、それで十分。`];
    if (first.m >= v.open && first.m - v.open <= 6 && r.entry.chase) o.better.push('決算で飛んだ直後の飛び乗りだった。最初の反応は行き過ぎることも、足りないこともある。押し戻しがどこで止まるかを見てからでも遅くない。');
    return o;
  }
  const loss = `元手の約${z.pct.toFixed(1)}%`, luck = z.right ? '今回は味方の側へ飛んだけれど、読んで当てたのではない。同じことを繰り返せば、半分は逆へ飛ぶ。' : '今回は逆へ飛んだ。発表の前に知る方法はなかった。';
  if (z.pct <= 2.2) o.good.push(`${at}の決算を、${z.qty.toLocaleString()}株でまたいだ。逆へ飛んでも、損の見込みは${loss}。五分五分の発表に見合った大きさだった。${luck}`);
  else o.better.push(`${at}の決算を、${z.qty.toLocaleString()}株でまたいだ。逆へ飛べば${loss}を失う見込みの大きさ。${luck}またぐなら、2%に収まる株数まで減らしておきたい。`);
  const slip = t.stop0 !== null && last.why === 'stop' && last.m >= p.minute && last.m <= v.open + 1 ? (t.side * (t.stop0 - last.price)) / Math.max(1e-9, Math.abs(first.price - t.stop0)) : 0;
  if (slip > 0.4) o.line = [true, `損切りは${PX(t.stop0!)}に置いてあったが、決算で値段が飛び、約定は${PX(last.price)}。1株あたりの損は、決めていた幅の${(1 + slip).toFixed(1)}倍になった。間の値段では、だれも売買していない。決算をまたぐときの守りは、損切りの線ではなく株数になる。`];
  return o;
}

/** 保存済みの1分足で「もしこうしていたら」を計算する（値動きは変わらない前提。参考用） */
const whatIf = (s: StockSim, t: Trade, stopU: number | null, targetU: number | null, half: boolean) => t.entries.reduce((a, e) => a + whatIfOne(s, t, e, stopU, targetU, half), 0);
function whatIfOne(s: StockSim, t: Trade, e: Trade['entries'][number], stopU: number | null, targetU: number | null, half: boolean): number {
  const q = e.qty, b = s.bars, sg = s.spec.sigma, P = (u: number) => e.price * Math.exp(t.side * u * sg); let left = q, pnl = 0, stop = stopU === null ? null : P(-stopU), jump = false; const ev = s.event;
  for (let i = e.m + 1; i < b.c.length; i++) {
    // 値が付かない間は約定しない。再開したら、飛んだ先の値段で約定する（損切りは滑り、利確は得をする）
    if (shut(s, t.side, i)) { jump = true; continue; } if (s.report?.res && i === s.report.minute) jump = true; const off = jump ? b.o[i]! : null, gap = (x: number, d: 1 | -1) => (off !== null && d * (off - x) > 0 ? off : x), run = ev?.kind === 'ir' && i === ev.minute && ev.run ? ev.run : null; jump = !!run;
    const lo = run ? Math.min(b.o[i]!, run) : b.l[i]!, hi = run ? Math.max(b.o[i]!, run) : b.h[i]!;
    if (stop !== null && (t.side > 0 ? lo <= stop : hi >= stop)) return pnl + t.side * (gap(stop, -t.side as 1 | -1) - e.price) * left;
    if (targetU !== null && (t.side > 0 ? hi >= P(targetU) : lo <= P(targetU))) { const T = gap(P(targetU), t.side); if (!half || left < q) { if (!half) return pnl + t.side * (T - e.price) * left; } else { const h = Math.floor(q / 200) * 100; pnl += t.side * (T - e.price) * h; left -= h; stop = e.price; } }
  }
  return pnl + t.side * (b.c[b.c.length - 1]! - e.price) * left;
}

function tradeCard(r: TradeReview, s: StockSim, n: number): Card {
  const t = r.trade, e = t.entries[0]!, x = t.exits[t.exits.length - 1]!, j = r.entry, good: string[] = [], better: string[] = [];
  const act = t.side > 0 ? '買い' : '空売り', q = t.entries.reduce((a, z) => a + z.qty, 0).toLocaleString(), more = t.entries.length > 1 ? `（${t.entries.length}回に分けて）` : '', rk = j.riskPct + r.adds.reduce((a, z) => a + z.riskPct, 0);
  if (j.p >= 0.6) good.push(`入った時点の手がかりは${t.side > 0 ? '上' : '下'}向きが優勢（見込み${pctT(j.p)}）。根拠のある${act}だった。`);
  else if (j.p >= 0.52) good.push(`手がかりは少しだけ味方（見込み${pctT(j.p)}）。小さめに入るなら悪くない場面。`);
  else if (j.p >= 0.45) better.push(`入った時点では、追い風と向かい風が同じくらい（見込み${pctT(j.p)}）。もう少し傾くのを待つ手もあった。`);
  else better.push(`入った時点では向かい風が多かった（見込み${pctT(j.p)}）。${t.side > 0 ? '買う' : '売る'}理由がもう一つ欲しい場面。`);
  if (j.stopQuality === 'ok') { if (j.riskPct <= 2.2) good.push(`${t.stop0!.toLocaleString()}円に損切りを置き、1回の想定損失を元手の${j.riskPct.toFixed(1)}%にした。`); }
  else if (j.stopQuality === 'none') better.push('損切りの値段を決めずに入っていた。「どこまで来たら間違いを認めるか」を先に決めると、判断がぐっと楽になる。');
  else if (j.stopQuality === 'tight') better.push('損切りが近すぎた。ふだんの小さな揺れだけで引っかかってしまう距離だよ。');
  else better.push('損切りが遠すぎた。置いてあっても、届くころには大きな損になっている。');
  if (rk > 2.2) better.push(`${more ? '合わせて' : '1回で'}元手の${rk.toFixed(1)}%を失うかもしれない大きさだった。1〜2%に収まる株数まで減らしたい。`);
  if (j.rr !== null && j.rr >= 1.8) good.push(`${e.target === null ? '次の節目までの値幅' : 'ねらう利益'}は、想定損失の${j.rr.toFixed(1)}倍。そこまで届くなら、勝率4割でも引き合う計算。`);
  if (j.rr !== null && j.rr < 1) better.push('ねらえる値幅より、損切りまでの距離の方が長かった。勝っても割に合いにくい。');
  if (j.chase) better.push('急に動いたあとの飛び乗りだった。ひと休みを待つか、見送るか、の二択で考えたい。');
  if (r.adds.some(a => a.nanpin)) better.push('含み損のまま買い増した。平均の値段は良くなるけれど、間違っていたときの損は、増やした株数の分だけ速くふくらむ。');
  if (j.revenge) better.push('負けた直後に入り直していた。相場は逃げない。いったん席を立つくらいでちょうどいい。');
  const out: Record<typeof r.exit.kind, [boolean, string]> = {
    stopOk: [true, '決めた場所で損切りできた。小さく負けられる人だけが、次の好機に元気でいられる。'], stopLate: [false, '損切りが計画より遅れた。「戻るかも」と思った瞬間が、いちばん危ない。'],
    target: [true, 'ねらった値段で利益を確定できた。欲と相談しなくて済むのが、先に決めておく強み。'], trail: [true, '損切りを有利な方へ動かして、利益を守りながら伸ばした。'],
    cutEarly: [false, '損切りの線に届く前に手放した。手がかりはまだ崩れていなかったよ。'], cutGood: [true, '損切りに届く前に、流れが変わったのを見て降りた。良い撤退。'], panic: [false, 'わずかな逆行で手放した。入る前に「どのくらいの揺れは普通か」を見ておくと落ち着ける。'],
    takeGood: [true, '利益が乗っているうちに、自分で決めて確定した。納得のいく出口。'], takeEarly: [false, '手がかりはまだ味方だった。半分だけ確定して、残りを伸ばす手もあった。'], gaveBack: [false, 'いちばん良いときの利益を、ほとんど返してしまった。伸びたら、損切りを有利な方へ動かそう。近づけすぎには注意。'],
    flip: [false, '入ってすぐに手放した。これでは良い判断だったかどうかも確かめられない。入る前に、待つ値幅と時間を決めておこう。'],
    forced: [false, '大引けの強制決済まで持ってしまった。15:00を過ぎたら出口を探し始めたい。'],
  };
  if (t.stop0 === null) { out.cutEarly = [false, '手がかりがまだ崩れていないうちに手放した。損切りの線を先に決めておくと、待つ場所と降りる場所が分かれる。']; out.cutGood = [true, '流れが変わったのを見て降りた。次は、入るときに損切りの線も決めておこう。']; out.stopLate = [false, '損切りの線がないまま、損が大きくなるまで持ってしまった。']; }
  const ev = eventNotes(t, s), rp = reportNotes(r, s), [ok, line] = ev.line ?? rp.line ?? out[r.exit.kind]; good.push(...ev.good, ...rp.good); better.push(...ev.better, ...rp.better); (ok ? good : better).push(line);
  if (t.tag && t.tag !== 'none') good.push(`入る理由を「${TAG_NAME[t.tag]}」と言葉にしていた。あとで振り返れる取引は、必ず次につながる。`);
  const alts: Alt[] = [{ name: '実際の結果', pnl: t.pnl, note: '君の取引' }];
  alts.push({ name: '損切り「中」・利確2倍', pnl: whatIf(s, t, 0.45, 0.9, false), note: 'その銘柄のふだんの値動きに合わせて置く' }, ...(t.entries.every(z => z.qty >= 200) ? [{ name: '半分利確して残りは建値で守る', pnl: whatIf(s, t, 0.45, 0.45, true), note: '利益を確保しながら伸ばす' }] : []), { name: '損切りなしで引けまで持つ', pnl: whatIf(s, t, null, null, false), note: '何もしない場合' });
  const says: Record<TradeReview['quadrant'], Say> = {
    skillWin: { who: 'frank', mood: 'laugh', text: '判断も結果もそろった、気持ちのいい取引だね。' }, goodLoss: { who: 'frank', mood: 'smile', text: '負けたけれど、良い負け方だ。1回の結果でやり方を変えず、回数を重ねて確かめよう。' },
    luckyWin: { who: 'kuro', mood: 'doubt', text: '勝ったのは事実だね。でも、もう一度同じことをして勝てるかな。' }, badLoss: { who: 'frank', mood: 'worry', text: 'ここは一緒に直していこう。原因が分かっている負けは、怖くないよ。' },
  };
  return { kind: 'trade', m: e.m, end: x.m, review: r, title: `取引${n} ${act}${q}株${more} ${clock(e.m)}→${clock(x.m)}`, facts: [...j.pro, ...j.con].sort((a, b) => Math.abs(b.push) - Math.abs(a.push)).slice(0, 5).map(factText), good, better, alts, say: t.pnl === 0 ? { who: 'frank', mood: 'smile', text: '差し引きゼロ。お金は減らず、記録が一つ増えたね。' } : says[r.quadrant] };
}

function didNear(trades: Trade[], d: Decision): string {
  for (const t of trades) for (const e of t.entries) if (e.m >= d.minute - 6 && e.m <= d.minute + 12) return t.side === d.dir ? '君はこの向きに入っていた' : '君は逆の向きに入っていた';
  for (const t of trades) if (t.entries[0]!.m < d.minute && (t.exits[t.exits.length - 1]?.m ?? CONT) > d.minute) return t.side === d.dir ? '君はこの向きに持っていた' : '君は逆の向きに持っていた';
  return '君は様子を見ていた';
}

export function buildDebrief(s: StockSim, idx: number, score: Score, all: Trade[]): Card[] {
  const P = PATTERNS[s.spec.pattern], tb = wasTextbook(s), mine = all.filter(t => t.stock === idx), cards: Card[] = [];
  const big = s.event; if (big) cards.push({ kind: 'truth', pattern: s.spec.pattern, textbook: tb, ...headline(s, big) });
  else if (cutShort(s, s.decisions.find(d => d.id === MAIN[s.spec.pattern]?.[0]))) { const p = s.report!, v = p.res!; cards.push({ kind: 'truth', pattern: s.spec.pattern, textbook: tb, title: `今日の主役は「${clock(p.minute)}の決算」`, text: `朝から時刻だけが分かっていた決算が出た。「${v.title}」。${v.why}\nそれまでは「${P.name}」の一日だったが、型の続きはそこで消えた。上へ飛ぶか下へ飛ぶかは、発表の瞬間まで五分五分。中身を知っていた人は、どこにもいない。`, say: [{ who: 'frank', mood: 'teach', text: 'あとから理由を読むと、当然に見えるよね。でも発表の前は、逆の理由も同じくらい書けたんだよ。' }, { who: 'kuro', mood: 'normal', text: v.good === v.dir > 0 ? '当たった人の声は大きく聞こえるね。外れた人は、同じ数だけ黙っているよ。' : `${v.good ? '良い数字で売られ、' : '悪い数字で買われ、'}見出しだけ読んだ人は首をかしげるね。` }] }); }
  else cards.push({ kind: 'truth', pattern: s.spec.pattern, textbook: tb, title: `今日の正体は「${P.name}」`, text: (tb ? P.why : `${P.why}\nただし今日は、教科書どおりには進まなかった。${P.betrayal}`) + (s.report?.res ? `\n${clock(s.report.minute)}には、朝から予定されていた決算が出て、値段が${s.report.res.dir > 0 ? '上' : '下'}へ飛んだ。どちらへ飛ぶかは、発表の瞬間まで五分五分だった。` : ''), say: [{ who: 'frank', mood: 'teach', text: P.frank }, { who: 'kuro', mood: tb ? 'normal' : 'smile', text: P.kuro }] });
  const evs: Card[] = [];
  for (const b of [...s.beats].sort((a, b) => b.weight - a.weight).slice(0, 5)) evs.push({ kind: 'beat', m: b.minute, end: b.end ?? b.minute, price: b.price, actor: b.actor, tone: b.tone, title: b.title, text: b.text });
  const near = (d: Decision) => mine.some(t => t.entries.some(e => Math.abs(e.m - d.minute) < 12)); const main = MAIN[s.spec.pattern]?.[0], key = (d: Decision) => (big && d.id.startsWith('limit_') ? 1.5 : d.id === 'report' ? 2.5 : d.id === 'report_follow' ? 0.9 : d.id === main ? 0.8 : 0), cut = (d: Decision) => !!s.report?.res && d.minute < s.report.minute && d.minute > s.report.minute - 15;
  const ds = [...s.decisions].sort((a, b) => Number(near(b)) + key(b) - Number(near(a)) - key(a) || a.minute - b.minute).slice(0, 3);
  for (const d of ds) {
    const fair = d.p >= 0.45 && d.p <= 0.58;
    const say: Say = d.id === 'report' ? { who: 'frank', mood: 'teach', text: '答えは、発表の瞬間までどこにもなかった。当たっても外れても、実力には数えないでおこう。' } : d.ok === d.p >= 0.5 ? { who: 'frank', mood: 'teach', text: fair ? 'ほぼ五分五分。こういう所は、休むのも立派な選択だよ。' : '手がかりの多い方へ動いたね。それでも、外れる目は残っていたよ。' } : { who: 'kuro', mood: 'smile', text: `見込み${pctT(d.ok ? d.p : 1 - d.p)}の側が出たね。だから損切りが要るんだね。` };
    evs.push({ kind: 'fork', m: d.minute, price: d.price, title: d.question, p: d.p, ok: d.ok, dir: d.dir, facts: forkFacts(d), text: (d.id === 'report' ? `${d.ok ? '上' : '下'}へ飛んだ。` : '') + (d.ok ? d.yes : d.no) + (d.id === 'report' ? 'これは、あとから付いた理由。発表の前に分かっていたのは、時刻と、値が飛びやすいことだけだった。' : cut(d) ? 'ただ、このすぐあとに決算が出て、流れは入れ替わった。' : ''), did: didNear(mine, d), say });
  }
  let n = 0; for (const r of score.reviews) { n++; if (r.trade.stock !== idx) continue; evs.push(tradeCard(r, s, n)); }
  evs.sort((a, b) => ('m' in a ? a.m : 0) - ('m' in b ? b.m : 0)); cards.push(...evs);
  if (score.watch) cards.push({ kind: 'watch', title: '今日は一度も売買しなかった', text: score.judgement >= 72 && s.decisions.some(d => Math.abs(d.p - 0.5) > 0.13) ? '手がかりが片側に寄ったのは、ほんのひとときだけ。手を出さなかったのも、立派な判断。資金も気持ちも、明日に残っている。' : score.judgement >= 72 ? 'はっきりした優位のない一日だった。手を出さなかったのは、立派な判断。資金も気持ちも、明日に残っている。' : '手がかりのそろった場面はいくつかあった。見送りで失ったお金はない。どこなら入れたか、理由を書いてみよう。', say: { who: 'frank', mood: 'smile', text: score.judgement >= 72 ? '「待て」ができるのは、賢い証拠だよ。' : '見送った理由を一言残そう。それが次の目印になるよ。' } });
  const worst = pickLesson(score); if (big) cards.push({ kind: 'lesson', title: '次に生かすこと', points: [bigLesson(big), worst.points[0]!, '見出しを見て飛び乗る前に、「残りの値幅」と「戻されたときの落差」を比べる。割に合わなければ、見ているだけでいい。'], terms: [...new Set(['price_limit', 'special_quote', worst.terms[0]!])], say: [{ who: 'mirai', mood: big.lock < 0 ? 'think' : 'worry', text: big.lock < 0 ? '良い発表と、良い買い場は、別のことなんですね。' : big.dir > 0 ? '買いたくても買えない日があるんですね…。空売りだったら、と思うと…。' : '売りたくても売れないなんて…。株数の大切さ、やっと分かりました。' }] });
  else if (score.reviews.some(r => r.trade.stock === idx && r.straddle)) { const heavy = score.reviews.some(r => r.trade.stock === idx && r.straddle && r.straddle.pct > 2.2); cards.push({ kind: 'lesson', title: '次に生かすこと', points: ['決算をまたぐ前に、「逆へ飛んだらいくら減るか」を先に計算する。元手の2%を超えるなら、減らすか手じまう。', '発表のあとの動きから入っても遅くない。方向が出てからなら、損切りの線も効く。', worst.points[0]!], terms: [...new Set(['earnings_straddle', 'position_size', worst.terms[0]!])], say: [{ who: 'mirai', mood: heavy ? 'worry' : 'happy', text: heavy ? '損切りを置いたから安心、じゃなかったんですね…。株数、計算し直します。' : '飛んでも困らない株数だと、発表も落ち着いて見ていられますね。' }] }); }
  else cards.push({ kind: 'lesson', title: '次に生かすこと', points: [...worst.points, ...P.tactics.slice(0, 1)].slice(0, 3), terms: worst.terms, say: [{ who: 'mirai', mood: 'happy', text: worst.mirai }] });
  return cards;
}

const bigLesson = (e: LimitEvent) => (e.kind === 'ir' ? '突発のIRは、だれにも読めない。損切りを置いていても、値が飛べば決めた値段では約定しない。守れるのは、飛んでも耐えられる株数だけ。' : '材料がなくても、注文が片側に寄ると止まらない日がある。損切りは、混み合う前の早い場所で出しておく。');
function pickLesson(s: Score): { points: string[]; terms: string[]; mirai: string } {
  const rs = s.reviews;
  if (rs.some(r => r.entry.stopQuality === 'none')) return { points: ['注文と同時に損切りを置く。値段はチャートの線を動かすだけで決められる。', '損切り幅から株数を逆算する。「1%リスク」ボタンが計算してくれる。'], terms: ['stop_loss', 'position_size'], mirai: '入る前に、出口を決める…。メモしました！' };
  if (rs.some(r => r.adds.some(a => a.nanpin))) return { points: ['含み損のときは、増やさない。増やすなら、含み益があり、最初の計画に入っているときだけ。', '下がったら買い増すのではなく、下がったら切る場所を先に決める。'], terms: ['averaging_down', 'risk_reward'], mirai: 'ナンピンって、安心するために買ってしまうんですね…。' };
  if (rs.some(r => r.entry.chase)) return { points: ['急に動いたら、まずひと休みを待つ。待って来なければ縁がなかっただけ。', '指値を使うと、飛び乗りを機械的に防げる。'], terms: ['fomo', 'pullback'], mirai: '「置いていかれる！」と思ったときほど、深呼吸ですね。' };
  if (rs.some(r => r.exit.kind === 'gaveBack')) return { points: ['利益が十分に伸びたら、損切りを建値の近くへ動かすことを考える。早すぎると、ふつうの揺れで外れる。', '半分だけ利益確定すると、残りを落ち着いて伸ばせる。'], terms: ['trailing_stop', 'take_profit'], mirai: '利益を守るのも、立派な技術なんですね。' };
  if (rs.some(r => r.exit.kind === 'forced')) return { points: ['15:00を過ぎたら出口を探し始める。', '大引けの値段は選べない。自分で決めて手じまう。'], terms: ['closing_auction', 'scenario'], mirai: '最後の30分は、店じまいの時間ですね。' };
  if (s.entry < 55 && rs.length) return { points: ['入る前に、追い風と向かい風を3つずつ数えてみる。', '向かい風が多ければ見送る。機会は一日に何度も来る。'], terms: ['edge', 'patience'], mirai: '追い風と向かい風、指を折って数えてみます！' };
  return { points: ['良かった手順を、次も同じように繰り返す。', '結果が違っても、手順を変えない。変えるのは、まとまった回数を試してから。'], terms: ['expected_value', 'journal'], mirai: '同じことを、同じように。地味だけど一番むずかしいかも…。' };
}

/** 種明かし: 参加者別の売買を株数に直して返す（5分ごと、累積ではない） */
export function flowReveal(s: StockSim): { actor: Actor; name: string; bins: number[]; net: number }[] {
  return ACTORS.filter(a => a !== 'market').map(a => {
    const src = s.flowLog[a], bins: number[] = []; for (let i = 0; i < CONT; i += 5) { let q = 0; for (let k = i; k < Math.min(CONT, i + 5); k++) q += (src[k] ?? 0) * 4.2 * (s.spec.dayVolume / 20) * 0.6; bins.push(Math.round(q / 100) * 100); }
    return { actor: a, name: ACTOR_NAME[a], bins, net: bins.reduce((x, y) => x + y, 0) };
  });
}
export { yen };
