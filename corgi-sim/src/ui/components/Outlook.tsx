import { MARKET_NAME } from '../../content/companies';
import type { Company } from '../../content/types';
import type { DaySim } from '../../engine/day';
import { windsOf } from '../../engine/macro';
import { dueIn, overLunch, reportMove } from '../../engine/scenarios/report';
import type { StockSim } from '../../engine/stock';
import { clock } from '../../engine/tse';
import { Icon, Term } from './ui';

/** プライムかグロースか */
export const MarketChip = ({ c }: { c: Company }) => <span class={`chip mktc ${c.market === 'growth' ? 'grow-m' : ''}`}>{MARKET_NAME(c)}</span>;
/** 今朝の為替・金利・原油・米国株が、この会社にとって追い風か向かい風か */
export function Winds({ c, sim }: { c: Company; sim: DaySim }) {
  const W = windsOf(c, sim.market.macro); if (!W.length) return null;
  return <div class="xs winds" role="group" aria-label="今朝の風">{([1, -1] as const).map(d => { const a = W.filter(w => w.dir === d); return a.length > 0 && <p key={d}><span class={`chip ${d > 0 ? 'good' : 'bad'}`}><Icon n={d > 0 ? 'up' : 'down'} />{d > 0 ? '追い風' : '向かい風'}</span>{a.map(w => w.name).join('、')}</p>; })}</div>;
}
/** 値幅の目安（%）。上と下で同じ */
export const moveOf = (s: StockSim) => (reportMove(s) * 100).toFixed(1);
/** 場中の決算。発表までは時刻と値幅の目安だけ、発表されたら結果を出す */
export function ReportLine({ st, small }: { st: StockSim; small?: boolean }) {
  const p = st.report, r = p?.res; if (!p) return null;
  if (r) return <p class="rpl sm"><Icon n="calendar" /><span><b>{clock(p.minute)}の決算は{r.good ? '良い数字' : '悪い数字'}</b>。{r.to === null ? '注文がかたよって、まだ値段が付いていません。' : <>株価は<b class={r.dir > 0 ? 'up' : 'down'}>{r.dir > 0 ? '上' : '下'}へ{Math.abs((r.to / r.from - 1) * 100).toFixed(1)}%</b>飛びました。</>}</span></p>;
  return <p class="rpl sm"><Icon n="calendar" /><span><b>今日 {clock(p.minute)} に決算の予定</b>{!small && <><br /><span class="xs t2">上へ飛ぶか下へ飛ぶかは五分五分。値幅の目安は約±{moveOf(st)}%。中身は、先生も相手も知りません<Term id="earnings_straddle" /></span></>}</span></p>;
}
/** チャートの上の札。30分を切ったら、残りの分数を出す */
export function DueChip({ st }: { st: StockSim }) {
  const d = dueIn(st); if (d === null) return null; const near = st.minute >= 0 && d <= 30;
  return <span class={`chip due ${near ? 'near' : ''} ${near && d <= 5 ? 'hot' : ''}`}><Icon n="calendar" />{near ? overLunch(st) ? '昼休みのあと決算' : <>決算まで<b class="num">{d}</b>分</> : <>決算 <b class="num">{clock(st.report!.minute)}</b></>}</span>;
}
/** 銘柄の切り替えに付ける小さな印 */
export const DueMark = ({ st, many }: { st: StockSim; many: boolean }) => (dueIn(st) === null ? null : <span class="dmk num" aria-label={`${clock(st.report!.minute)}に決算の予定`}><Icon n="calendar" />{!many && clock(st.report!.minute)}</span>);
