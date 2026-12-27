import { useMemo, useState } from 'preact/hooks';
import type { Trade } from '../../engine/broker';
import { factText } from '../../engine/debrief';
import { beforeReport } from '../../engine/judge';
import { factors } from '../../engine/tape';
import { CONT, clock } from '../../engine/tse';
import { Chart } from '../chart/Chart';
import { sfx } from '../lib/audio';
import { price, signed, tone } from '../lib/fmt';
import { play } from '../nav';
import { ReportLine } from './Outlook';
import { Btn, Seg, Sheet } from './ui';

const WHY = { manual: '', stop: '損切り', target: '利確', close: '引け' } as const;
const sum = (T: Trade[]) => T.reduce((a, t) => a + t.pnl, 0);
/** その時刻までに確定した損益を、階段の線にする */
const steps = (T: Trade[]) => { const X = T.flatMap(t => t.exits.map(x => ({ m: x.m, v: x.pnl }))).sort((a, b) => a.m - b.m); let v = 0; return [{ m: 0, v: 0 }, ...X.map(x => ({ m: x.m, v: (v += x.v) })), { m: CONT, v }]; };
/** 一日のもうけの積み上がり。君と相手を重ねる */
function Climb({ me, foe, name }: { me: Trade[]; foe: Trade[]; name: string }) {
  const A = steps(me), B = steps(foe), all = [...A, ...B].map(p => p.v), hi = Math.max(1, ...all), lo = Math.min(0, ...all), W = 300, H = 84, Y = (v: number) => 6 + ((hi - v) / (hi - lo || 1)) * (H - 12), P = (a: typeof A) => a.map((p, i) => `${i ? `H${((p.m / CONT) * W).toFixed(1)}V${Y(p.v).toFixed(1)}` : `M0 ${Y(0).toFixed(1)}`}`).join('');
  return <figure class="climb"><svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`もうけの積み上がり。君${signed(sum(me))}円、${name}${signed(sum(foe))}円`}><line x1="0" x2={W} y1={Y(0)} y2={Y(0)} class="z" /><path d={P(B)} class="f" /><path d={P(A)} class="m" /></svg><figcaption class="xs"><span class="f"><i />{name} <b class="num">{signed(sum(foe))}円</b></span><span class="m"><i />君 <b class="num">{signed(sum(me))}円</b></span></figcaption></figure>;
}
/** その売買に入った理由。そのとき画面に出ていた手がかりと、相乗りしたときはその訳 */
function Why({ t, foe, name }: { t: Trade; foe: boolean; name: string }) {
  const e = t.entries[0]!, R = foe ? play.s!.rivals[0]!.rides.get(t.id) : undefined, F = factors(e.feat, t.side).filter(f => f.push > 0).slice(0, 2).map(factText), up = t.side > 0;
  return <div class="card why" aria-live="polite"><b class="sm">{clock(e.m)} に{up ? '買った' : '空売りした'}理由</b>
    {R?.report ? <p class="sm">決算の前に、君が大きく{up ? '買って' : '空売りして'}いるのを見て、差を広げられないように、<b>{clock(R.m)}</b>から同じ側に乗った（君の<b class="num">{R.k.toFixed(1)}</b>倍）。発表の中身は、相手も知らない。君と同じ五分五分のくじを、いっしょに引いただけ。</p> : R && <p class="sm">君の大きな{up ? '買い' : '空売り'}を見て、差を広げられないように、<b>{clock(R.m)}</b>から同じ側に乗った（君の<b class="num">{R.k.toFixed(1)}</b>倍）。結果を知っていたのではなく、自分の読みも同じ側だったから。</p>}
    {F.length ? <ul class="ul sm">{F.map(f => <li key={f.text}>{f.text}</li>)}</ul> : !R && <p class="sm t2">はっきりした手がかりのない売買でした。</p>}
    <p class="xs t3">どれも、{clock(e.m)}の画面に出ていたことだけです。{foe ? `${name}も、この先の値動きは知りません。` : ''}</p></div>;
}
/** 勝負の一日を、相手の側から見る。どこで売り買いして、いくらもうけたか */
export function FoeBook({ name, close }: { name: string; close: () => void }) {
  const s = play.s!, foe = s.rivals[0]!.broker.trades, me = s.broker.trades, S = s.sim.stocks, most = useMemo(() => S.map(x => x.idx).sort((a, b) => Math.abs(sum(foe.filter(t => t.stock === b))) - Math.abs(sum(foe.filter(t => t.stock === a))))[0]!, []);
  const [who, setWho] = useState<'foe' | 'me'>('foe'), [i, setI] = useState(most), [on, setOn] = useState<number | null>(null), all = who === 'foe' ? foe : me, T = all.filter(t => t.stock === i), pick = T.find(t => t.id === on), won = foe.filter(t => t.pnl > 0).length, best = [...foe].sort((a, b) => b.pnl - a.pnl)[0], end = (t: Trade) => t.exits[t.exits.length - 1];
  return <Sheet label={`${name}の売り買い`} onClose={close}><h2>{name}の売り買い</h2>
    <p class="xs t2" style={{ margin: '2px 0 8px' }}>相手も、先の値動きは知りません。君と同じチャートだけを見て売買しました。</p>
    <Climb me={me} foe={foe} name={name} />
    <p class="sm t2">{foe.length ? <>一日に<b class="num">{foe.length}</b>回売買して、<b class="num">{won}</b>勝<b class="num">{foe.length - won}</b>敗。{best && best.pnl > 0 && <>いちばんもうけたのは、{S[best.stock]!.spec.company.name}の<b class="num up">{signed(best.pnl)}円</b>。</>}</> : 'この日は、一度も売買しませんでした。'}</p>
    <div class="row" style={{ margin: '10px 0 6px' }}><Seg label="だれの売り買いか" v={who} opts={[{ v: 'foe', name }, { v: 'me', name: '君' }]} on={v => { setWho(v); setOn(null); }} /></div>
    {S.length > 1 && <div class={`stabs ${S.length > 3 ? 'many' : ''}`} role="group" aria-label="銘柄" style={{ padding: '4px 0' }}>{S.map(x => { const t = all.filter(z => z.stock === x.idx), p = sum(t); return <button type="button" key={x.idx} aria-pressed={x.idx === i} onClick={() => { sfx('tab'); setI(x.idx); setOn(null); }}><span class="clip">{x.spec.company.name}</span><span class={`num ${tone(p)}`}>{t.length ? signed(p) : '―'}</span></button>; })}</div>}
    <div class="cbox fbox"><Chart key={i} label={`${S[i]!.spec.company.name}のチャートと${who === 'foe' ? name : '君'}の売り買い`} state={{ stock: S[i]!, tf: '1', ind: { ma: false, vwap: true, bb: false, profile: false, rsi: false, levels: false }, trades: pick ? [pick] : T, pending: [], range: pick ? [pick.entries[0]!.m, end(pick)?.m ?? CONT] : null, hideNames: false, review: true }} /></div>
    <ReportLine st={S[i]!} small />
    <p class="xs t3" style={{ margin: '4px 0' }}>上向きの印が買い、下向きが売り。下の行を押すと、その1回と、入った理由を見られます。</p>{pick && <Why t={pick} foe={who === 'foe'} name={name} />}
    {T.length ? <table class="log fb-log"><tbody>{T.map(t => { const x = end(t), q = t.entries.reduce((a, e) => a + e.qty, 0), avg = t.entries.reduce((a, e) => a + e.price * e.qty, 0) / q; return <tr key={t.id} class={t.id === on ? 'on' : ''} onClick={() => { sfx('tap'); setOn(t.id === on ? null : t.id); }}><td class="num t3">{clock(t.entries[0]!.m)}<br />{x ? clock(x.m) : ''}</td><td class={t.side > 0 ? 'up' : 'down'}>{t.side > 0 ? '買い' : '空売り'}<span class="xs t3 num" style={{ display: 'block' }}>{q.toLocaleString()}株</span>{who === 'foe' && s.rivals[0]!.rides.has(t.id) && <span class="xs gold" style={{ display: 'block' }}>相乗り</span>}</td><td class="num">{price(Math.round(avg * 10) / 10)}<br />{x ? price(x.price) : ''}</td><td class="xs t2">{x ? (x.why === 'stop' && t.pnl > 0 ? '守りで利確' : beforeReport(x, S[t.stock]!) ? '決算の前に手じまい' : WHY[x.why]) : ''}</td><td class={`num ${tone(t.pnl)}`}><button type="button" aria-pressed={t.id === on} aria-label={`${clock(t.entries[0]!.m)}の売買 ${signed(t.pnl)}円`}>{signed(t.pnl)}</button></td></tr>; })}</tbody></table> : <p class="sm t3" style={{ padding: '8px 0' }}>この銘柄は、売買していません。</p>}
    <Btn wide kind="sub" cls="mt" onClick={close}>閉じる</Btn></Sheet>;
}
