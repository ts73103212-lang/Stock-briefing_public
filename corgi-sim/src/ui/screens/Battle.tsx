import { useState } from 'preact/hooks';
import { BATTLES, battleOf, type Battle as Def, type BattleKey } from '../../content/battles';
import type { Line } from '../../content/types';
import { sumPoints, type DayPoints } from '../../engine/battle';
import { DIFF_NAME } from '../../game/economy';
import { battleInit, battleState, quitBattle, save, startBattle, type BattleOut } from '../../game/store';
import { Face, Say } from '../components/Frank';
import { Btn, Confirm, Header, Icon, Pic, Sheet, type Ask } from '../components/ui';
import { guardStart, resumeSession, startSession } from '../game';
import { sfx } from '../lib/audio';
import { pct, pick, tone } from '../lib/fmt';
import { go } from '../nav';

const Me = ({ size }: { size: number }) => <span class="face" style={{ width: size, height: size, display: 'grid', placeItems: 'center' }}><Icon n="paw" /></span>;
/** 今日の分を始める。初日で初対面なら、先に前口上 */
export function playDay() { const i = battleInit(); if (i) startSession(i, null); else go({ n: 'battle' }); }
function begin(B: Def) { const w = save.value.battle, first = !w.win[B.key] && !w.lose[B.key]; startBattle(B.key); if (first) go({ n: 'story', title: `バトル: ${B.name}`, lines: B.intro, room: B.key === 'daniele' ? 'room_sky' : 'room_study_evening', then: playDay, back: () => go({ n: 'battle' }) }); else playDay(); }
/** 決着の会話。終わったらバトルの一覧へ */
export const finale = (b: BattleOut) => { const B = battleOf(b.key); go({ n: 'story', title: '勝負あり', lines: b.end !== 'win' ? B.lose : b.first ? B.win : (B.again ?? B.win.slice(0, 2)), room: B.key === 'daniele' ? 'room_sky' : 'room_study_evening', then: () => go({ n: 'battle' }), back: () => go({ n: 'battle' }) }); };

/** 日ごとの点を並べた表。右端が合計 */
export function Points({ me, foe, days, k, now }: { me: DayPoints[]; foe: DayPoints[]; days: number; k: BattleKey; now?: number }) {
  const B = battleOf(k), a = sumPoints(me), b = sumPoints(foe), row = (n: string, face: preact.ComponentChild, p: DayPoints[], q: DayPoints[], t: number, lead: boolean) => <tr class={lead ? 'win1' : ''}><th><span class="row" style={{ gap: 5 }}>{face}<span class="clip">{n}</span></span></th>{Array.from({ length: days }, (_, i) => <td key={i} class={`num ${i === now ? 'now' : ''}`}>{p[i] ? <><b class={p[i]!.total >= q[i]!.total ? 'hi' : ''}>{p[i]!.total}</b><small>{p[i]!.pnl}+{p[i]!.judge}</small></> : <span class="t3">―</span>}</td>)}<td class="num sum">{me.length ? t : '―'}</td></tr>;
  return <table class="pts"><thead><tr><th />{Array.from({ length: days }, (_, i) => <th key={i}>{i + 1}日目</th>)}<th>合計</th></tr></thead><tbody>{row('君', <Me size={26} />, me, foe, a, a >= b && !!me.length)}{row(B.name.replace(/先生「鬼」|先生|ちゃん|先輩|さん/, ''), <Face who={B.foe} size={26} />, foe, me, b, b > a)}</tbody></table>;
}
const TIE: Record<Def['foe'], Line> = { mirai: { who: 'mirai', mood: 'surprise', text: 'ぴったり同点です！ 次の日も、いつもどおりにいきます' }, daisuke: { who: 'daisuke', mood: 'hype', text: '同点！？ ここからが本番っしょ！' }, kuro: { who: 'kuro', mood: 'smile', text: '同点か。数字は、ときどきしゃれたことをするね' }, frank: { who: 'frank', mood: 'laugh', text: '同点だ。次の一日が、ますます楽しみだね' }, daniele: { who: 'daniele', mood: 'closed', text: '……並んだか。悪くない' } };
/** 成績画面のいちばん上に出す、今日の勝負の結果 */
export function BattleReport({ b, next }: { b: BattleOut; next: () => void }) {
  const B = battleOf(b.key), i = b.day, m = b.me[i]!, f = b.foe[i]!, a = sumPoints(b.me), c = sumPoints(b.foe), [line] = useState(() => (a === c ? TIE[B.foe] : pick(a > c ? B.ahead : B.behind)));
  return <div class={`card gilt bt-rep ${b.end ?? ''}`}><div class="row"><h2 class="grow" style={{ fontSize: 18 }}>{B.name}とのバトル</h2><span class="chip gold num">{i + 1}日目 / {b.days}日</span></div>
    {b.end && <div class="verdict"><Pic n={b.end === 'win' ? 'rankS' : 'pawCalm'} s={58} /><div><b>{b.end === 'win' ? '君の勝ち！' : `${B.name}の勝ち`}</b><span class="num">{a} 対 {c}</span>{a === c && <span class="xs t2" style={{ display: 'block' }}>同点は、挑んだ側の勝ち</span>}</div></div>}
    <div class="vs"><div><Me size={46} /><b class="num">{m.total}<small>点</small></b><span class={`num sm ${tone(m.pct)}`}>{pct(m.pct)}</span></div><i>対</i><div><Face who={B.foe} mood={B.foe === 'daisuke' ? (f.pct < 0 ? 'panic' : 'hype') : B.foe === 'mirai' ? (f.total >= m.total ? 'happy' : 'think') : undefined} size={46} /><b class="num">{f.total}<small>点</small></b><span class={`num sm ${tone(f.pct)}`}>{pct(f.pct)}</span></div></div>
    <Points me={b.me} foe={b.foe} days={b.days} k={b.key} now={i} /><p class="xs t3">小さい数字は「損益点＋判断点」。損益点は±0%で50点、1%ごとに20点動きます。</p>
    {!b.end && <Say who={line.who} mood={line.mood} text={line.text} size={48} />}
    <Btn wide icon={b.end ? 'next' : 'play'} onClick={next}>{b.end ? '決着の場面へ' : `${i + 2}日目へ進む`}</Btn></div>;
}

export function Battle() {
  const s = save.value, R = s.battle.cur, act = !!s.active?.init.battle, [ask, setAsk] = useState<Ask | null>(null), [help, setHelp] = useState(false), cur = R && battleOf(R.key);
  const start = (B: Def) => { const f = () => begin(B); if (R) setAsk({ title: '勝負の途中です', text: `${battleOf(R.key).name}とのバトルは棄権になり、負けとして記録されます。${s.active && !act ? '中断しているほかの相場も消えます。' : ''}`, ok: '棄権する', cancel: '戻る', kind: 'sell', on: f }); else guardStart(f); };
  return <div class="screen"><Header title="バトル" right={<button type="button" class="ibtn" aria-label="ルール" onClick={() => { sfx('tap'); setHelp(true); }}><b style={{ fontSize: 19 }}>？</b></button>} /><div class="scroll"><div class="wrap">
    {R && cur && <div class="card gilt pick"><div class="row"><Face who={cur.foe} size={48} /><div class="grow"><span class="xs gold">勝負の途中</span><h2 style={{ fontSize: 18 }}>{cur.name}・{R.me.length + 1}日目</h2></div><span class="chip num">{cur.days}日勝負</span></div><Points me={R.me} foe={R.foe} days={cur.days} k={R.key} /><Btn wide icon="play" onClick={() => (act ? resumeSession(s.active!) : guardStart(playDay))}>{act ? '続きから' : `${R.me.length + 1}日目を始める`}</Btn><Btn wide kind="quiet" onClick={() => setAsk({ title: '棄権しますか？', text: 'この勝負は負けとして記録されます。', ok: '棄権する', cancel: '戻る', kind: 'sell', on: quitBattle })}>棄権する</Btn></div>}
    {!R && <p class="sm t2">同じ相場、同じ300万円で勝負。日ごとの<b>損益点</b>と<b>判断点</b>を足して、合計が高いほうの勝ちです。君の口座のお金は動きません。</p>}
    <div class="ladder">{BATTLES.map(B => { const st = battleState(s, B.key), w = s.battle.win[B.key] ?? 0, l = s.battle.lose[B.key] ?? 0; if (st === 'hidden') return null;
      if (st === 'hint' && B.key === 'oni') return <div class="bcard card shade-q oni-q" key={B.key}><div class="fig"><img src="./art/frank/profile.webp" alt="" /></div><div class="grow"><span class="xs" style={{ color: '#ffb0a6' }}>鬼：本気モード</span><h2>？？？</h2><p class="sm t2">いつも笑っている先生の、だれも見たことのない顔。フランク先生に勝つと、姿をあらわす。</p><p class="sm t3 row" style={{ gap: 5, marginTop: 6 }}><Icon n="lock" />3銘柄・難易度「鬼」</p></div></div>;
      if (st === 'hint') return <div class="bcard card shade-q" key={B.key}><div class="fig"><img src="./art/chars/daniele_stand34.webp" alt="" /></div><div class="grow"><span class="xs t3">？？？</span><h2>？？？</h2><p class="sm t2">銀の片眼鏡の持ち主らしい。「鬼」になった先生を越えた人の前に、あらわれるという。</p></div></div>;
      const lk = st === 'lock', p = BATTLES[BATTLES.indexOf(B) - 1]; return <div class={`bcard card ${w ? 'done' : ''} ${lk ? 'lk' : ''} ${B.key}`} key={B.key}><div class="fig">{B.foe === 'frank' ? <img src={B.key === 'oni' ? './art/frank/profile.webp' : './art/frank/stand34.webp'} alt={B.name} /> : <img src={`./art/chars/${B.foe}_stand34.webp`} alt={B.name} />}</div>
        <div class="grow"><div class="row" style={{ gap: 6 }}><span class="xs gold clip">{B.title}</span>{w > 0 && <Icon n="crown" cls="gold" />}</div><h2>{B.name}</h2><p class="xs t2">{B.style}</p><div class="row" style={{ flexWrap: 'wrap', gap: 5, margin: '6px 0' }}><span class="chip num">{B.days}日</span>{B.stocks > 1 && <span class="chip gold num">{B.stocks}銘柄</span>}<span class="chip">{DIFF_NAME[B.d - 1]}</span>{!B.short && <span class="chip">現物だけ</span>}{B.leverage > 1 && <span class="chip">信用2倍</span>}{(w > 0 || l > 0) && <span class="chip num">{w}勝{l}敗</span>}</div>
          {lk ? <p class="sm t3 row" style={{ gap: 5 }}><Icon n="lock" />{p!.name}に勝つと挑めます</p> : R?.key === B.key ? <p class="sm gold">勝負の途中です</p> : <Btn wide kind={w ? 'sub' : ''} onClick={() => start(B)}>{w ? 'もう一度勝負する' : '挑戦する'}</Btn>}{!w && !lk && <p class="xs t2 row" style={{ gap: 4, marginTop: 6 }}><Pic n="bone" s={18} />はじめて勝つと <b class="num">{B.bones}</b>{B.item && '＋特別な品'}</p>}</div></div>; })}</div>
  </div></div>
    {help && <Sheet label="バトルのルール" onClose={() => setHelp(false)}><h2>バトルのルール</h2><ul class="ul sm" style={{ margin: '8px 0 12px' }}><li>二人とも同じ銘柄・同じ値動き・同じ300万円から始めます。日が変わると、銘柄も地合いも変わります。</li><li>クロさんからは3銘柄を同時に見て戦います。300万円を、どの銘柄に、いつ回すかが勝負です。</li><li>相手も、先の値動きは知りません。君と同じチャートだけを見て売買します。</li><li><b>損益点</b>は、±0%で50点。1%もうけるごとに20点増え、1%へるごとに20点へります（0〜200点）。</li><li><b>判断点</b>は、いつもの採点です（0〜100点）。一度も売買しなかった日は、50点までになります。</li><li>全部の日の合計が高いほうの勝ち。同点なら、挑んだ君の勝ちです。</li><li>途中で中断しても、続きから遊べます。やめると棄権で、負けになります。</li><li>ミライちゃんとは、おたがい現物の買いだけです。その日に売ったお金は、同じ銘柄にはもう使えません（差金決済の禁止）。</li><li>信用2倍の相手とは、君も2倍まで使えます。空売りをする相手とは、君も空売りを使えます。</li></ul><Btn wide kind="sub" onClick={() => setHelp(false)}>閉じる</Btn></Sheet>}
    {ask && <Confirm a={ask} close={() => setAsk(null)} />}</div>;
}
