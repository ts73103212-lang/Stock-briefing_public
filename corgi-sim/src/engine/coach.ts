import type { Difficulty } from '../content/types';
import { dueIn, overLunch } from './scenarios/report';
import type { StockSim } from './stock';
import { AM, clock, CONT } from './tse';

export type CoachMood = 'smile' | 'teach' | 'worry' | 'wonder' | 'laugh';
export interface CoachSay { mood: CoachMood; text: string; term?: string }

/**
 * 取引中の先生のひとこと。過去と現在の事実と「考え方」だけを話し、この先どう動くかは言わない。
 * 難易度が上がるほど口数が減る（熟練以上は時間と地合いのみ、相場師以上は無言）。
 */
export class Coach {
  private next = 6; private said = new Map<string, number>(); private wasAbove: boolean | null = null; private lastIx = 0;
  constructor(readonly s: StockSim, readonly diff: Difficulty) {}
  private can(k: string, m: number, gap: number) { return m - (this.said.get(k) ?? -999) >= gap; }
  onMinute(holding: 0 | 1 | -1): CoachSay | null {
    const s = this.s, m = s.minute; if (this.diff >= 4 || m < s.openAt) return null;
    const f = s.features(), vw = s.vwap[m]!, above = s.last > vw, c = (k: string, gap: number, say: CoachSay, wait = 9): CoachSay | null => { if (!this.can(k, m, gap)) return null; this.said.set(k, m); this.next = m + wait; return say; };
    // 決算の予定。先生も中身は知らない。時刻と、またぐときの考え方だけを話す
    const d = dueIn(s), r = s.report?.res, soon = overLunch(s) ? '昼休みが明けたら' : `あと${d}分で`;
    if (d !== null && m <= s.openAt + 3 && this.can('rp0', m, 999)) return c('rp0', 999, { mood: 'teach', text: `今日は${clock(s.report!.minute)}に決算が出る銘柄だよ。中身は、ぼくにも分からない。`, term: 'earnings_straddle' });
    if (d !== null && d <= 12 && this.can('rp1', m, 999)) return c('rp1', 999, holding ? { mood: 'worry', text: `${soon}決算。上と下は五分五分。飛んでも困らない株数かな？`, term: 'earnings_straddle' } : { mood: 'teach', text: `${soon}決算。値が飛ぶと、損切りは決めた値段では約定しないよ。`, term: 'earnings_straddle' }, 14);
    if (r && m >= r.open + 2 && this.can('rp2', m, 999)) return c('rp2', 999, { mood: r.good === r.dir > 0 ? 'teach' : 'wonder', text: r.good === r.dir > 0 ? '決算が出たね。読んで当てられる人はいない。落ち着いてから考えよう。' : r.good ? '良い数字なのに売られた。市場は、もっと上を期待していたんだね。' : '悪い数字なのに買われた。もっと悪い話を心配していたんだね。', term: r.good === r.dir > 0 ? 'consensus' : 'sell_the_news' }, 12);
    const crossed = this.wasAbove !== null && above !== this.wasAbove; if (m > 10) this.wasAbove = above;
    if (m === CONT - 25) return c('end', 999, { mood: 'teach', text: '15時だよ。自分で売れるのは15時25分まで。持ち越せない決まりだから、出口を考え始めよう。', term: 'closing_auction' });
    if (m === AM - 5 && this.diff <= 2) return c('lunch', 999, { mood: 'smile', text: 'もうすぐ昼休み。後場は空気が変わることもあるよ。', term: 'lunch_break' });
    const ix = f.market; const turn = Math.abs(ix - this.lastIx) > 0.75 && Math.abs(ix) > 0.45; if (m % 10 === 0) this.lastIx = ix;
    if (turn) { const r = c('mk', 40, { mood: 'wonder', text: ix > 0 ? '指数の勢いが上向きに変わったね。個別株にも影響しやすい。' : '指数が弱くなってきた。個別に理由がなくても引っぱられることがあるよ。', term: 'market_mood' }); if (r) return r; }
    if (this.diff >= 3 || m < this.next) return null;
    if (f.ext < -0.45) { const r = c('hot', 40, { mood: 'worry', text: 'VWAPからずいぶん離れた。いま買うと、誰から買うことになるかな？', term: 'fomo' }); if (r) return r; }
    if (f.ext > 0.45) { const r = c('cold', 40, { mood: 'teach', text: '売られすぎに見えるね。でも「安い」と「下げ止まった」は別のこと。', term: 'capitulation' }); if (r) return r; }
    if (Math.abs(f.levelBreak) > 0.35 && this.can('brk', m, 25)) {
      const up = f.levelBreak > 0, strong = f.rvol > 0.25;
      return c('brk', 25, { mood: strong ? 'wonder' : 'teach', text: up ? (strong ? '節目を上に抜けた。出来高もついてきているね。' : '節目を抜けたけれど、出来高は少なめ。後に続く人はいるかな。') : strong ? '節目を割った。出来高も増えている。持っている人は計画を確かめて。' : '節目を少し割った。出来高は少なめだね。', term: 'breakout' });
    }
    if (f.rvolX > 2.4 && m > 15) { const r = c('vol', 45, { mood: 'wonder', text: `出来高がふだんの${f.rvolX.toFixed(1)}倍。誰かが本気で動いている。`, term: 'rvol' }); if (r) return r; }
    if (crossed && m > 20) { const r = c('vw' + above, 35, { mood: 'teach', text: above ? 'VWAPの上に出た。今日買った人が、ならすと含み益になる位置だよ。' : 'VWAPを下回った。今日買った人は、ならすと含み損になるところ。', term: 'vwap' }); if (r) return r; }
    if (this.diff === 1) {
      if (m > 6 && m < 20) { const r = c('open', 999, { mood: 'teach', text: '寄り付き直後は荒れやすい。最初の15分は、見ているだけでも勉強になるよ。', term: 'opening_auction' }); if (r) return r; }
      if (holding && this.can('hold', m, 60)) return c('hold', 60, { mood: 'smile', text: '持っている間は、値段より「入った理由がまだ生きているか」を見よう。', term: 'scenario' }, 20);
      if (!holding && Math.abs(f.vwap) < 0.25 && f.rvol < -0.1) { const r = c('quiet', 70, { mood: 'smile', text: '方向がはっきりしないね。こういう時間は、お茶でも飲んで待とう。', term: 'patience' }, 16); if (r) return r; }
      if (f.slope > 0.6 && f.vwap > 0.3) { const r = c('up', 80, { mood: 'teach', text: 'VWAPが右肩上がり。追いかけるより、押したところを待つのが基本だよ。', term: 'pullback' }); if (r) return r; }
      if (f.slope < -0.6 && f.vwap < -0.3) { const r = c('dn', 80, { mood: 'teach', text: 'VWAPが右肩下がり。戻りを売りたい人が多い場面だね。', term: 'trend' }); if (r) return r; }
    }
    return null;
  }
}
