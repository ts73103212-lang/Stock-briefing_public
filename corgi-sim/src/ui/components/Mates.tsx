import { useState } from 'preact/hooks';
import { battleOf, BATTLES, type BattleKey } from '../../content/battles';
import { brothers } from '../../content/runs';
import type { Broker } from '../../engine/broker';
import { SEATS, type SeatId } from '../../engine/rivals';
import { battleState, callMate, canCall, matesOf, save, setting } from '../../game/store';
import type { Game } from '../game';
import { sfx } from '../lib/audio';
import { CROP } from '../lib/avatar';
import { pct, price, tone } from '../lib/fmt';
import { go } from '../nav';
import { Confirm, Icon, Toggle, type Ask } from './ui';

/** 仲間の短い名前 */
export const SEAT_NAME: Record<SeatId, string> = { mirai: 'ミライ', daisuke: 'ダイスケ', kuro: 'クロ', frank: 'フランク', oni: '鬼', daniele: 'ダニエレ' };
/** 顔だけの小さな丸。チャートの印と同じ切り抜き */
export const Av = ({ k, size, cls = '' }: { k: SeatId; size: number; cls?: string }) => { const c = CROP[k], p = (n: number) => `${((n / c.s) * 100).toFixed(1)}%`; return <span class={`av ${k} ${cls}`} style={{ width: size, height: size }} aria-hidden="true"><img src={c.src} alt="" draggable={false} style={{ width: p(c.w), left: p(-c.x), top: p(-c.y) }} /></span>; };
/** 仲間の売り買いを、この相場の画面に出すか */
export const liveOn = (g: Game) => save.value.settings.live && !!g.s.init.seats?.length;

/** フリートレードに呼ぶ仲間をえらぶ。呼べるのは、バトルで一度でも勝った相手 */
export function MatePicker() {
  const s = save.value, on = matesOf(s), [ask, setAsk] = useState<Ask | null>(null), list = BATTLES.filter(b => battleState(s, b.key) !== 'hidden'), any = list.some(b => canCall(s, b.key));
  const why = (k: BattleKey) => { const dark = battleState(s, k) === 'hint', n = battleOf(k).name; setAsk({ title: dark ? '？？？' : n, text: dark ? 'まだ、だれだか分かりません。' : `バトルで${n}にはじめて勝つと、フリートレードに呼べるようになります。`, ok: 'バトルへ', cancel: '閉じる', on: () => go({ n: 'battle' }) }); };
  return <div><div class="head"><h2 style={{ fontSize: 15.5 }}>一緒に取引する仲間</h2><span class="xs t3 num">{on.length}/{SEATS}人</span></div>
    <div class="seats" role="group" aria-label="一緒に取引する仲間">{list.map(({ key: k }) => { const ok = canCall(s, k), me = on.includes(k), dark = battleState(s, k) === 'hint'; return <button type="button" key={k} class={`${ok ? '' : 'no'} ${dark && !ok ? 'dark' : ''} ${me ? 'on' : ''}`} aria-pressed={me} aria-label={ok ? `${battleOf(k).name}${me ? '。来ています' : 'を呼ぶ'}` : `${dark ? '？？？' : battleOf(k).name}（まだ呼べません）`} onClick={() => { sfx('tab'); if (!ok) why(k); else if (!callMate(k)) setAsk({ title: '席がいっぱいです', text: `一度に呼べるのは${SEATS}人までです。だれかを外してから、選んでください。`, ok: 'わかった', cancel: '閉じる', on: () => {} }); }}><span class="im">{dark && !ok ? <span class="av q" style={{ width: 42, height: 42 }} aria-hidden="true">？</span> : <Av k={k} size={42} />}{me ? <i class="ck"><Icon n="check" /></i> : !ok && <i class="ck lk"><Icon n="lock" /></i>}</span><span class="sn clip">{dark && !ok ? '？？？' : SEAT_NAME[k]}</span></button>; })}</div>
    <p class="xs t2">{brothers(on) ? `ダニエレ対フランク。君は一度も売買しなくても、2人の勝負を最後まで見られます。${on.includes('frank') ? 'ふだんの先生は、まだ兄にかないません。「鬼」の先生なら、もっといい勝負です。' : ''}` : on.length ? '同じ相場を、同じ元手で売買します。だれがいつ売り買いしたかを、取引しながら見られます（寄り付き前に切りかえられます）。' : canCall(s, 'daniele') ? 'バトルで勝った相手を、3人まで呼べます。ダニエレとフランク先生を呼ぶと、2人の対決が見られます。' : any ? 'バトルで勝った相手を、3人まで呼べます。だれも呼ばなくても始められます。' : 'バトルで勝った相手を、ここに呼んで一緒に取引できます。'}</p>{ask && <Confirm a={ask} close={() => setAsk(null)} />}</div>;
}
/** 表示の切りかえ。寄り付き前の画面と、取引中のメニューに置く */
export const LiveToggle = () => <div class="row opt"><div class="grow"><b>仲間の売り買いをその場で表示</b><div class="xs t3">仲間がいつ、いくらで売り買いしたかを、画面とチャートに出します</div></div><Toggle on={save.value.settings.live} label="仲間の売り買いをその場で表示" set={v => setting('live', v)} /></div>;
/** 寄り付き前の画面に出す、今日の仲間 */
export const MateCard = ({ seats }: { seats: SeatId[] }) => <div class="card mtc"><div class="row"><span class="avs">{seats.map(k => <Av key={k} k={k} size={34} />)}</span><div class="grow"><b>今日の仲間</b><div class="xs t2">{seats.map(k => SEAT_NAME[k]).join('・')}</div></div></div><LiveToggle /></div>;

/** 損益の割合。連続トレードでは、初日の元手に対する、ここまでの合計 */
export const gain = (g: Game, B: Broker) => { const b = g.s.init.run?.base ?? B.capital; return (B.equity - b) / b; };
const DID = { buy: '買った', sell: '売った', short: '空売り', cover: '買い戻し' } as const;
/** 取引中の札。いまの損益と持ち高。売り買いした瞬間は、札が光って値段に変わる */
export function MateBar({ g, open }: { g: Game; open: (i: number) => void }) {
  g.frame.value; const s = g.s, cur = g.cur.value, H = g.hits.value, pre = s.sim.minute < 0;
  return <div class={`mates n${s.init.seats!.length}`} role="group" aria-label="仲間の売り買い">{s.init.seats!.map((k, i) => {
    const B = s.rivals[i]!.broker, p = B.pos.get(cur), more = B.pos.size - (p ? 1 : 0), v = gain(g, B) * 100, h = H[i]?.f, up = h && (h.act === 'buy' || h.act === 'cover');
    const now = pre ? '寄り付き待ち' : p ? `${p.side > 0 ? '買い' : '空売り'} ${price(Math.round(p.avg * 10) / 10)}` : more ? `ほか${more}銘柄` : '様子見';
    return <button type="button" key={k} class={h ? `hit ${up ? 'b' : 's'}` : ''} onClick={() => { sfx('tap'); open(i); }} aria-label={`${battleOf(k).name}。${h ? `${h.stock === cur ? '' : `${s.sim.stocks[h.stock]!.spec.company.name}を`}${DID[h.act]} ${price(h.price)}円` : `${pct(v)}、${now}`}。押すと、今日の売り買いの一覧`}>{h && <i class="fl" key={H[i]!.id} />}<Av k={k} size={28} />{h ? <span class="tx"><b>{DID[h.act]}</b><span class="num clip">{h.stock === cur ? `${price(h.price)}円` : s.sim.stocks[h.stock]!.spec.company.name}</span></span> : <span class="tx"><span class="r1"><i class="sn">{SEAT_NAME[k]}</i><b class={`num ${tone(v)}`}>{pct(v)}</b></span><span class={`clip st ${p ? (p.side > 0 ? 'up' : 'down') : ''}`}>{now}{p && more > 0 && <i class="num mo">+{more}</i>}</span></span>}</button>;
  })}</div>;
}
/** 銘柄のタブに付ける、そこに建玉を持っている仲間の顔 */
export const MateDots = ({ g, i }: { g: Game; i: number }) => { const a = g.s.init.seats!.flatMap((k, j) => { const p = g.s.rivals[j]!.broker.pos.get(i); return p ? [{ k, up: p.side > 0 }] : []; }); return a.length ? <span class="mdots">{a.map(x => <Av key={x.k} k={x.k} size={15} cls={x.up ? 'b' : 's'} />)}</span> : null; };
