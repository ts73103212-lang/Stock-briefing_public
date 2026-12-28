import { useState } from 'preact/hooks';
import { itemById } from '../../content/items';
import { GUARD_NAME, guardOf, MARKS, nextMark, type Mark } from '../../content/marks';
import { titlesOf } from '../../content/titles';
import { START_ACCOUNT } from '../../game/save';
import { equip, level, pickTitle, save, toasts, type Toast } from '../../game/store';
import { Rig, Say } from '../components/Frank';
import { Btn, Count, Guilloche, Header, Icon, Meter, Sheet } from '../components/ui';
import { sfx } from '../lib/audio';
import { man, yen } from '../lib/fmt';
import { go } from '../nav';
import { Thumb } from './Dress';
import { roomSrc } from './Home';

/** 割合の表示。減りを小さく見せないよう切り上げる */
const down = (x: number) => (x > 0 ? `−${(Math.ceil(x * 1000 - 1e-6) / 10).toFixed(1)}%` : '0%');
const Medal = ({ g }: { g: 0 | 1 | 2 }) => (g ? <span class={`chip mdl g${g}`}><Icon n="shield" />{GUARD_NAME[g]}</span> : null);
const Thing = ({ id, shade }: { id: string; shade?: boolean }) => { const i = itemById(id); return i ? <span class={`mkt ${i.slot === 'room' ? 'rm' : ''} ${shade ? 'shade-i' : ''}`}><Thumb i={i} /></span> : null; };
/** 次の節目までの、いまの進み具合（%） */
const reachOf = (m: Mark, account: number) => { const i = MARKS.indexOf(m), a = i ? MARKS[i - 1]!.yen : START_ACCOUNT; return ((account - a) / (m.yen - a)) * 100; };

/** 次の節目を、口座の横に小さく出す。押すと「口座の節目」が開く */
export function NextMark() {
  const s = save.value, m = nextMark(s.marks);
  return <button type="button" class="card row nmk" onClick={() => { sfx('tap'); go({ n: 'marks' }); }}>{m ? <Thing id={m.items[0]!} /> : <Icon n="medal" cls="gold" />}<span class="grow">{m ? <><span class="row" style={{ justifyContent: 'space-between' }}><b>つぎの節目 <span class="num gold">{man(m.yen)}</span></b><span class="xs t2">あと <span class="num">{man(Math.max(0, m.yen - s.account))}</span></span></span><Meter v={reachOf(m, s.account)} style={{ marginTop: 6 }} /></> : <><b>口座の節目</b><span class="xs t2" style={{ display: 'block' }}>9つ、すべて届きました</span></>}</span><Icon n="next" cls="t3" /></button>;
}

const PRAISE = ['大きく減ったときは、株数を半分に。次の節目で、また金をねらえるよ', '揺れはあったけれど、ちゃんと立て直せているね。それも腕のうちだよ', '増やすより、減らさないほうがむずかしい。よく守っているね'] as const;
export function Marks() {
  const s = save.value, m = nextMark(s.marks), at = m ? MARKS.indexOf(m) : MARKS.length, G = s.guard, g = guardOf(G.dd), now = Math.max(0, 1 - s.account / Math.max(1, G.hi)), [pick, setPick] = useState(false), won = MARKS.filter(x => s.marks[x.yen]), gold = won.filter(x => s.marks[x.yen]!.g === 2).length, silver = won.filter(x => s.marks[x.yen]!.g === 1).length;
  return <div class="screen"><Header title="口座の節目" /><div class="scroll"><div class="wrap">
    <div class="card gilt"><span class="xs t2">運用口座</span><b class="num mk-yen">{yen(s.account)}</b>{m ? <><Meter v={reachOf(m, s.account)} style={{ margin: '8px 0 6px' }} /><div class="row sm" style={{ justifyContent: 'space-between' }}><span>つぎは <b class="num gold">{man(m.yen)}</b></span><span class="t2">あと <b class="num">{man(Math.max(0, m.yen - s.account))}</b></span></div></> : <p class="sm gold" style={{ marginTop: 6 }}>9つの節目に、すべて届きました</p>}<p class="xs t3" style={{ marginTop: 8 }}>1日1回の「今日の相場」と、バトルの賞金で育つ口座です。やり直しはききません。節目に届くと、称号と着せ替えがもらえます。あとで減っても、もらった物はなくなりません。</p></div>
    <div class="card"><div class="head"><h2 style={{ fontSize: 17 }}>守りの成績</h2>{(gold > 0 || silver > 0) && <span class="row" style={{ gap: 6 }}>{gold > 0 && <span class="chip mdl g2"><Icon n="shield" />金 <b class="num">{gold}</b></span>}{silver > 0 && <span class="chip mdl g1"><Icon n="shield" />銀 <b class="num">{silver}</b></span>}</span>}</div>
      <div class="kv k3" style={{ margin: '8px 0' }}><div><span class="xs t3">いちばん高い時から</span><b>{down(now)}</b></div><div><span class="xs t3">この区間の最大の減り</span><b>{down(G.dd)}</b></div><div><span class="xs t3">これまでの最大の減り</span><b>{down(G.worst)}</b></div></div>
      <p class="sm t2">節目から次の節目までに、口座の減りを<b class="num">5%</b>以内におさめると「金の守り」、<b class="num">10%</b>以内で「銀の守り」が付きます。{m && (g ? <>いまのところ<b class="gold">「{GUARD_NAME[g]}」</b>です。</> : 'この区間では、もう付きません。次の節目から、また数え直します。')}</p>{s.records.length > 0 && <div style={{ marginTop: 10 }}><Say who="frank" mood={g === 2 ? 'laugh' : 'smile'} text={PRAISE[g]} size={44} /></div>}</div>
    <div class="head"><h2>節目と称号</h2><button type="button" class="xs t2 more" onClick={() => { sfx('tap'); setPick(true); }}>称号を選ぶ</button></div>
    <div class="mks">{MARKS.map((x, i) => { const r = s.marks[x.yen], near = i === at, far = i > at + 2; return <div key={x.yen} class={`mk card ${r ? 'ok' : near ? 'near' : 'far'}`}><span class="pin">{r ? <Icon n="check" /> : <i />}</span>{!far && <span class="ths">{x.items.map(id => <Thing key={id} id={id} shade={!r && !near} />)}</span>}<div class="grow"><b class="num y">{far && x.yen >= 5e7 ? '？？？' : man(x.yen)}</b><b class="tt">{r || near ? `「${x.title}」` : '称号 ？？？'}</b><span class="xs t2">{r ? <>{x.items.map(id => itemById(id)?.name).join('・')}{r.d && <span class="num t3">　{r.d.replace(/-/g, '/')}</span>}</> : near ? `${x.items.map(id => itemById(id)?.name).join('・')}がもらえます` : far ? '近づくと、影が見えてきます' : 'まだ、影しか見えません'}</span>{r && r.g > 0 && <div style={{ marginTop: 4 }}><Medal g={r.g} /></div>}</div></div>; })}</div>
  </div></div>{pick && <TitlePicker close={() => setPick(false)} />}</div>;
}

/** 名のる称号を選ぶ */
export function TitlePicker({ close }: { close: () => void }) {
  const s = save.value, L = titlesOf(level.value.level, s.battle.win, s.marks), auto = !L.some(t => t.pick === s.title); const Row = ({ p, t, n, on, gold }: { p: string; t: string; n: string; on: boolean; gold?: boolean }) => <button type="button" class="jr tpk" role="radio" aria-checked={on} onClick={() => { sfx('tab'); pickTitle(p); }}><span class={`rd ${on ? 'on' : ''}`}>{on && <Icon n="check" />}</span><span class="grow"><b class={gold ? 'gold' : ''}>{t}</b><span class="xs t2" style={{ display: 'block' }}>{n}</span></span></button>;
  return <Sheet label="称号を選ぶ" onClose={close}><h2>名のる称号</h2><p class="sm t2">ホームの左上に出ます。</p><div role="radiogroup" aria-label="称号"><Row p="" t="おまかせ" n={s.battle.win.daniele ? 'いちばん上の称号を名のる' : 'レベルが上がるたびに、新しい称号に変わる'} on={auto} />{L.map(t => <Row key={t.pick} p={t.pick} t={t.title} n={`${t.from}　${t.note}`} on={s.title === t.pick} gold={t.king || t.gold} />)}</div><Btn wide cls="mt" onClick={close}>決まり</Btn></Sheet>;
}

/** 節目に届いた日のお祝い */
export function MarkSheet({ x, next }: { x: Extract<Toast, { t: 'mark' }>; next: () => void }) {
  const m = MARKS.find(z => z.yen === x.m.yen) ?? x.m, I = m.items.map(id => itemById(id)!), wear = I.filter(i => i.slot !== 'room'), room = I.find(i => i.slot === 'room'), E = { ...save.value.equip, ...Object.fromEntries(I.map(i => [i.slot, i.id])) }, more = toasts.value.length;
  const put = () => { pickTitle(`M${m.yen / 10_000}`); for (const i of I) equip(i.slot, i.id); sfx('stamp'); next(); };
  return <Sheet mid label="口座の節目" onClose={next}><div class="cert mkc" key={more}><Guilloche size={320} lobes={18} rings={12} style={{ left: '50%', top: -10, transform: 'translateX(-50%)' }} /><p class="sm t2">運用口座が、節目に届きました</p><div class="jp num y"><Count v={m.yen / 10_000} from={0} ms={1100} f={n => (n >= 9999.5 && m.yen >= 1e8 ? '1' : Math.round(n).toLocaleString('ja-JP'))} /><small>{m.yen >= 1e8 ? '億円' : '万円'}</small></div>
    <div class={`fig ${room ? 'has' : ''}`}>{room && <img src={roomSrc(room.id)} alt="" />}<Rig mood="laugh" hop={1} equip={E} /></div><p class="xs t2">新しい称号</p><h2>{m.title}</h2><p class="sm">{m.note}</p><p class="sm gift"><Icon n="gift" />{I.map(i => `「${i.name}」`).join('')}</p>{x.g > 0 && <Medal g={x.g} />}</div>
    <div class="mt"><Say who={m.say.who} mood={m.say.mood} text={m.say.text} size={46} /></div><Btn wide cls="mt" sound={null} onClick={put}>{wear.length ? '名のって、身につける' : '名のって、部屋を替える'}</Btn><Btn wide kind="quiet" onClick={next}>あとで決める</Btn></Sheet>;
}
