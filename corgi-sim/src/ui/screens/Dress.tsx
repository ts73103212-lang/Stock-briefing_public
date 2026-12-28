import { useState } from 'preact/hooks';
import { battleOf } from '../../content/battles';
import { nextMark } from '../../content/marks';
import { itemById, ITEMS, type Item, type Slot } from '../../content/items';
import { itemState } from '../../game/entitlements';
import { battleState, buy, equip, level, save } from '../../game/store';
import thumbs from '../../../public/art/items/index.json';
import { Rig } from '../components/Frank';
import { Btn, Header, Icon, Pic, Sheet } from '../components/ui';
import { sfx } from '../lib/audio';
import { coins } from '../lib/fx';
import { roomSrc } from './Home';

const SL: { v: Slot; n: string }[] = [{ v: 'hat', n: '帽子' }, { v: 'face', n: '顔' }, { v: 'neck', n: '首元' }, { v: 'body', n: '服' }, { v: 'hand', n: '持ち物' }, { v: 'room', n: '部屋' }]; const RN = ['', 'ブロンズ', 'シルバー', 'ゴールド', 'プラチナ'];
const T = thumbs as unknown as Record<string, { thumb?: [number, number, number, number]; back?: boolean; front?: boolean }>;
export function Thumb({ i }: { i: Item }) { if (i.slot === 'room') return <img src={`./art/rooms/${i.id}.webp`} alt="" loading="lazy" />; const t = T[i.id], [x, y, w, h] = t?.thumb ?? [0, 0, 800, 1000]; return <svg viewBox={`${x} ${y} ${w} ${h}`} aria-hidden="true">{[t?.back && '_back', '', t?.front && '_front'].map(l => (typeof l === 'string' ? <image key={l} href={`./art/items/${i.id}${l}.svg`} width="800" height="1000" /> : null))}</svg>; }
export function Dress() {
  const s = save.value, L = level.value.level, month = new Date().getMonth() + 1, [sl, setSl] = useState<Slot>('hat'), [tryOn, setTry] = useState<string | null>(null), [hop, setHop] = useState(0), [ask, setAsk] = useState<Item | null>(null); const t = tryOn ? itemById(tryOn) : undefined, eq = t ? { ...s.equip, [t.slot]: t.id } : s.equip;
  const nx = s.features.includes('free') ? nextMark(s.marks) : null, list = ITEMS.filter(i => i.slot === sl && (!i.secret || s.owned.includes(i.id) || (['hat_silver', ...(battleOf('oni').gifts ?? [])].includes(i.id) && battleState(s, 'oni') === 'open') || !!nx?.items.includes(i.id))).sort((a, b) => Number(!s.owned.includes(a.id)) - Number(!s.owned.includes(b.id)));
  const tap = (i: Item) => { const st = itemState(s, i, L, month).state; sfx('tap'); if (st === 'owned') { setTry(null); const off = s.equip[i.slot] === i.id; equip(i.slot, off && i.slot !== 'room' ? null : i.id); setHop(hop + 1); } else setTry(i.id); };
  const st = t ? itemState(s, t, L, month).state : null; const why = t && st !== 'owned' ? { buy: '', level: `レベル${t.level}で買えます`, reward: t.how ?? '', season: `${t.season?.join('・')}月だけ店に並びます`, premium: '有料アイテム（準備中）' }[st as 'buy'] : '';
  return <div class="screen dress"><Header title="着せ替え" back={false} /><div class="fit"><img class="bg" src={roomSrc(eq.room)} alt="" /><div class="shade" style={{ background: 'linear-gradient(#0000 55%, #0a1428)' }} /><Rig mood={t ? 'wonder' : 'laugh'} equip={eq} hop={hop} /></div>
    <div class="slots">{SL.map(x => <button type="button" key={x.v} aria-pressed={sl === x.v} onClick={() => { sfx('tab'); setSl(x.v); setTry(null); }}>{x.n}</button>)}</div>
    <div class="scroll"><div class="wrap"><div class="grid3">{list.map(i => { const q = itemState(s, i, L, month).state, on = s.equip[i.slot] === i.id; return <button type="button" key={i.id} class={`itm r${i.rarity} ${tryOn === i.id ? 'sel' : ''} ${q === 'owned' || q === 'buy' ? '' : 'no'}`} aria-pressed={on} onClick={() => tap(i)}>{on && <Icon n="check" cls="ck" />}<span class="th"><Thumb i={i} /></span><b style={{ fontSize: 12.5 }}>{i.name}</b>{q === 'owned' ? <span class="t3">{on ? '着用中' : '持っている'}</span> : q === 'buy' ? <span class="row num gold" style={{ gap: 3, fontWeight: 600 }}><Pic n="bone" s={16} />{i.price}</span> : <span class="row t3" style={{ gap: 2 }}><Icon n="lock" />{q === 'level' ? `Lv ${i.level}` : q === 'season' ? '季節限定' : q === 'premium' ? '準備中' : '特別'}</span>}</button>; })}</div><p class="xs t3">持っているものは、もう一度押すと外せます。骨コインは判断点やミッションで増えます。</p></div></div>
    {t && <div class="card gilt row try"><div class="grow"><span class="xs gold">試着中・{RN[t.rarity]}</span><b style={{ display: 'block' }}>{t.name}</b><span class="xs t2">{why || t.desc}</span></div>{st === 'buy' ? <Btn small disabled={s.bones < t.price} onClick={() => setAsk(t)}><Pic n="bone" s={20} />{t.price}</Btn> : <Icon n="lock" cls="t3" />}<button type="button" class="ibtn" aria-label="試着をやめる" onClick={() => setTry(null)}><Icon n="close" /></button></div>}
    {ask && <Sheet mid label="購入の確認" onClose={() => setAsk(null)}><div style={{ textAlign: 'center' }}><div style={{ width: 130, height: 116, margin: '0 auto' }}><Thumb i={ask} /></div><h2 style={{ marginTop: 6 }}>{ask.name}</h2><p class="sm t2" style={{ margin: '4px 0 14px' }}>{ask.desc}</p><div class="row"><Btn kind="sub" cls="grow" onClick={() => setAsk(null)}>やめる</Btn><Btn cls="grow" sound={null} onClick={() => { if (buy(ask)) { sfx('coin'); coins(innerWidth / 2, innerHeight * 0.4); setHop(hop + 1); setTry(null); } setAsk(null); }}><Pic n="bone" s={22} />{ask.price}で買う</Btn></div></div></Sheet>}</div>;
}
