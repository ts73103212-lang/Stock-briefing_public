import { useEffect, useRef, useState } from 'preact/hooks';
import { GUIDE, TUTORIAL } from '../../content/stories';
import type { DraftOrder, Game } from '../game';
import { Say } from '../components/Frank';
import { Btn } from '../components/ui';

type Seen = DraftOrder | null;
/** el=光らせる場所。until があるときは、自分で操作してもらい、できたら次へ進む。draft=注文票が開いていないと進めない（閉じたら最初の手順に戻る） */
interface Step { text: string; el: string; until?: (g: Game, was: Seen) => boolean; draft?: boolean }
/** at=案内を始める時刻（分）。-1 は寄り付きの前 */
export interface Tour { at: number; steps: Step[] }
const own = (g: Game) => g.s.broker.pos.size > 0, opened = (g: Game) => !!g.draft.value;
const T = TUTORIAL, LOOK: Step[] = [{ text: T.chart, el: 'chart' }, { text: T.price, el: 'price' }, { text: T.vwap, el: 'vwap' }, { text: T.calm, el: 'calm' }, { text: T.speed, el: 'speed' }];
const A = GUIDE.trade, B = GUIDE.lines, C = GUIDE.pre;
export const TOURS: Partial<Record<string, Tour>> = {
  '0-1': { at: 3, steps: [...LOOK, { text: GUIDE.purse, el: 'purse' }, { text: GUIDE.skip, el: 'speed' }] },
  '0-2': { at: 5, steps: [{ text: A[0], el: 'order', until: g => opened(g) || own(g) }, { text: A[1], el: 'cash', draft: true }, { text: A[2], el: 'submit', until: own, draft: true }, { text: A[3], el: 'hold' }, { text: A[4], el: 'order' }] },
  '0-3': { at: 5, steps: [{ text: B[0], el: 'order', until: g => opened(g) || own(g) }, { text: B[1], el: 'stop', until: (g, w) => own(g) || (!!w && !!g.draft.value && g.draft.value.stop !== w.stop), draft: true }, { text: B[2], el: 'tp', until: (g, w) => own(g) || (!!w && !!g.draft.value && (g.draft.value.tp !== w.tp || g.draft.value.rr !== w.rr)), draft: true }, { text: B[3], el: 'submit', until: own, draft: true }, { text: B[4], el: 'lines' }] },
  '1-1': { at: -1, steps: [...LOOK, { text: T.order, el: 'order' }] },
};
/** 0-4: 作戦会議から「チャートと気配」を開いたとき */
export const PRE_TOUR: Tour = { at: -1, steps: [{ text: C[0], el: 'preboard' }, { text: C[1], el: 'price' }, { text: C[2], el: 'order', until: g => opened(g) || g.s.broker.pending.length > 0 }, { text: C[3], el: 'submit', until: g => g.s.broker.pending.length > 0, draft: true }, { text: C[4], el: 'pend' }] };

const box = (el: string) => { const r = document.querySelector(el === 'submit' ? '.order > .btn.wide' : `[data-tut=${el}]`)?.getBoundingClientRect(); return r && r.width ? { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } : null; };
export function Guide({ tour, i, g, to, end }: { tour: Tour; i: number; g: Game; to: (i: number) => void; end: () => void }) {
  const t = tour.steps[i]!, last = i === tour.steps.length - 1, was = useRef<{ i: number; d: Seen }>({ i: -1, d: null }), [r, setR] = useState<ReturnType<typeof box>>(null), miss = useRef(0), next = () => (last ? end() : to(i + 1));
  if (was.current.i !== i) { was.current = { i, d: g.draft.value }; miss.current = 0; }
  // 注文票が開いたり閉じたりすると場所が変わるので、光らせる枠は追いかけ続ける
  useEffect(() => { const f = () => { const b = box(t.el); setR(o => (JSON.stringify(o) === JSON.stringify(b) ? o : b)); if (b || t.draft) miss.current = 0; else if (++miss.current > 12) next(); }; f(); const k = setInterval(f, 90); return () => clearInterval(k); }, [i]);
  useEffect(() => { if (t.until?.(g, was.current.d)) next(); else if (t.draft && !g.draft.value) { if (own(g) || g.s.broker.pending.length) next(); else to(tour.steps.findIndex(x => x.until)); } });
  if (!r) return null;
  // 横に広い画面で、光らせる所が右の列にあるときは、その左に出す
  const side = innerWidth >= 620 && r.x > innerWidth * 0.42, below = r.y + r.h / 2 < innerHeight * 0.45, tip = side ? { top: Math.max(8, Math.min(innerHeight - 180, r.y + r.h / 2 - 80)), right: innerWidth - r.x + 14, left: Math.max(8, r.x - 474), margin: 0 } : below ? { top: Math.min(innerHeight - 200, r.y + r.h + 16) } : { bottom: Math.max(8, Math.min(innerHeight - 200, innerHeight - r.y + 16)) };
  return <div class={`tut ${t.until ? 'free' : ''}`} onClick={() => { if (!t.until) next(); }}><div class="hole" style={{ left: r.x - 5, top: r.y - 5, width: r.w + 10, height: r.h + 10 }} /><div class="tip" style={tip}><Say who="frank" mood="teach" text={t.text} size={64} /><div class="row tipr"><span class="xs t2 num">{i + 1} / {tour.steps.length}</span>{!last && <Btn small kind="quiet" onClick={e => { e.stopPropagation(); end(); }}>案内をとばす</Btn>}{!t.until && <Btn small onClick={e => { e.stopPropagation(); next(); }}>{last ? 'わかった' : '次へ'}</Btn>}</div></div></div>;
}
