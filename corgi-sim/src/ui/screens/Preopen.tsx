import type { StockSim } from '../../engine/stock';
import { preBoard } from '../../engine/preopen';
import type { TF } from '../chart/TradeChart';
import { Btn, Icon } from '../components/ui';
import { price, tone } from '../lib/fmt';

/** 寄り付き前の気配の板。左が売り、右が買い。注文票を開いているときに値段を押すと、指値になる */
export function PreBoard({ st, onPick }: { st: StockSim; onPick?: ((p: number) => void) | undefined }) {
  const b = preBoard(st), mx = Math.max(b.sell, b.buy, ...b.rows.flatMap(r => [r.sell, r.buy]));
  const cell = (n: number, buy: boolean) => <td class="num">{n > 0 && <><i class={buy ? 'r' : ''} style={{ width: `${(n / mx) * 100}%`, background: `var(--${buy ? 'up' : 'down'})` }} />{n.toLocaleString()}</>}</td>;
  return <div class="board preb" data-tut="preboard"><table aria-label="寄り付き前の気配の板"><thead><tr><th>売りたい</th><th>値段</th><th>買いたい</th></tr></thead><tbody><tr class="mkt">{cell(b.sell, false)}<td>成行</td>{cell(b.buy, true)}</tr>{b.rows.map(r => <tr key={r.price} class={r.at ? 'cur' : ''} onClick={() => onPick?.(r.price)}>{cell(r.sell, false)}<td class={`num ${tone(r.price - st.spec.prevClose)}`}>{r.at && <em>気配</em>}{price(r.price)}</td>{cell(r.buy, true)}</tr>)}</tbody></table></div>;
}
/** 分足は、まだ今日の分がない。いつの値動きかを書いておく */
export const preAgo = (tf: TF) => (tf === 'D' ? '前日までの日足' : tf === '1' ? '前日の1分足' : `前日までの${tf}分足`);
/** 寄り付き前の操作。概要に戻る・取引を始める・注文を出す */
export function PreControls({ act, onBack, onStart, short }: { act: (s: 1 | -1) => void; onBack: () => void; onStart: () => void; short: boolean }) {
  return <div class="ctl prectl"><div class="row"><Btn kind="sub" icon="back" onClick={onBack}>概要</Btn><Btn cls="grow" icon="bell" sound={null} onClick={onStart}>取引を始める（9:00）</Btn></div><div class="trio" data-tut="order"><Btn kind="sell" sound={null} cls={short ? '' : 'dim'} onClick={() => act(-1)}>{short ? '空売り注文' : <><Icon n="lock" />売り注文</>}</Btn><Btn kind="buy" sound={null} onClick={() => act(1)}>買い注文</Btn></div></div>;
}
