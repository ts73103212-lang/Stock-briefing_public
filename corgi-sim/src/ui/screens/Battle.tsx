import { useState } from 'preact/hooks';
import { BATTLES, battleOf, type Battle as Def, type BattleKey } from '../../content/battles';
import type { Line } from '../../content/types';
import { sumPoints, type DayPoints } from '../../engine/battle';
import { DIFF_NAME } from '../../game/economy';
import { battleInit, battleNeed, battleOpen, battleState, canPay, feeOf, notify, quitBattle, save, startBattle, update, winsLeft, type BattleOut } from '../../game/store';
import { START_ACCOUNT } from '../../game/save';
import { Face, Say } from '../components/Frank';
import { Btn, Confirm, Header, Icon, Pic, Sheet, type Ask } from '../components/ui';
import { dropText, guardStart, resumeSession, startSession } from '../game';
import { sfx } from '../lib/audio';
import { man, pct, pick, tone, yen, signed, manNow } from '../lib/fmt';
import { motionOK } from '../lib/fx';
import { FoeBook } from '../components/FoeBook';
import { go, play, type CineKey } from '../nav';

const Me = ({ size }: { size: number }) => <span class="face" style={{ width: size, height: size, display: 'grid', placeItems: 'center' }}><Icon n="paw" /></span>;
/** 今日の分を始める。「鬼」とダニエレとは、にらみ合いの短い場面をはさむ */
export function playDay() { const i = battleInit(), k = i?.battle?.key; if (!i) go({ n: 'battle' }); else if ((k === 'oni' || k === 'daniele') && motionOK()) go({ n: 'versus', k, then: () => startSession(i, null) }); else startSession(i, null); }
const HALL = (k: BattleKey) => (k === 'daniele' ? 'room_sky' : k === 'oni' ? 'room_oni' : 'room_study_evening');
/** この3人との最初の対戦には、特別な幕開けがつく */
const debut = (k: BattleKey): CineKey | null => (k === 'frank' || k === 'oni' ? k : k === 'daniele' && !save.value.battle.met ? k : null);
const meet = (tell = false) => { if (save.value.battle.met) return; update(s => { s.battle = { ...s.battle, met: true }; }, true); if (tell) notify({ t: 'info', text: 'フリートレードで「元手1億円」が選べるようになりました' }); };
/** 鬼に勝った会話が終わると、そのままダニエレがあらわれる。一覧から挑むときは、会話だけになる */
const arrive = (then: () => void) => { const B = battleOf('oni'); meet(true); go({ n: 'cine', k: 'daniele', then: () => go({ n: 'story', title: 'バトル', lines: B.after!, room: HALL('oni'), bgm: 'daniele', then, back: then }), back: then, cta: '顔を上げる' }); };
const list = () => go({ n: 'battle' });
/** はじめて挑むときの前口上。フランク先生から上は、その前に幕開けの場面 */
export function overture(k: BattleKey, then: () => void, back = list) {
  const B = battleOf(k), c = debut(k), talk = () => go({ n: 'story', title: `バトル: ${B.name}`, lines: B.intro, room: HALL(k), bgm: B.money || k === 'kuro' ? k as 'kuro' : 'talk', then, back }); if (c === 'daniele') meet(); if (c) go({ n: 'cine', k: c, then: talk, back }); else talk();
}
function begin(B: Def) { const w = save.value.battle, first = !w.win[B.key] && !w.lose[B.key]; if (!startBattle(B.key)) return; if (first) overture(B.key, playDay); else playDay(); }
/** 決着の会話。終わったらバトルの一覧へ。鬼をはじめて越えたときは、続けてダニエレの登場。ダニエレをはじめて越えたときは、戴冠の場面が続く */
export const finale = (b: BattleOut, home = list) => { const B = battleOf(b.key), then = b.key === 'oni' && b.end === 'win' && b.first ? () => arrive(home) : home; go({ n: 'story', title: '勝負あり', lines: b.end !== 'win' ? B.lose : b.first || b.crown ? B.win : (B.again ?? B.win.slice(0, 2)), room: HALL(B.key), bgm: B.key === 'daniele' ? 'daniele' : 'talk', then: b.crown ? () => go({ n: 'cine', k: 'crown', then, back: then }) : then, back: then }); };

/** 損益だけの勝負の、短い書き方（万円）。+123,400 → +12.3 */
export const manS = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n) >= 1e6 ? Math.round(Math.abs(n) / 1e4).toLocaleString() : (Math.abs(n) / 1e4).toFixed(1)}`;
/** 合計の書き方。点の勝負は「312」、損益の勝負は「+123,400円」 */
export const tally = (k: BattleKey, v: number) => (battleOf(k).money ? `${signed(v)}円` : String(v));

/** 日ごとの点を並べた表。右端が合計 */
export function Points({ me, foe, days, k, now }: { me: DayPoints[]; foe: DayPoints[]; days: number; k: BattleKey; now?: number }) {
  const B = battleOf(k), $ = !!B.money, a = sumPoints(me), b = sumPoints(foe), row = (n: string, face: preact.ComponentChild, p: DayPoints[], q: DayPoints[], t: number, lead: boolean) => <tr class={lead ? 'win1' : ''}><th><span class="row" style={{ gap: 5 }}>{face}<span class="clip">{n}</span></span></th>{Array.from({ length: days }, (_, i) => <td key={i} class={`num ${i === now ? 'now' : ''}`}>{p[i] ? $ ? <b class={p[i]!.total >= q[i]!.total ? 'hi' : ''}>{manS(p[i]!.total)}</b> : <><b class={p[i]!.total >= q[i]!.total ? 'hi' : ''}>{p[i]!.total}</b><small>{p[i]!.pnl}+{p[i]!.judge}</small></> : <span class="t3">―</span>}</td>)}<td class="num sum">{me.length ? ($ ? manS(t) : t) : '―'}</td></tr>;
  return <table class={`pts ${$ ? 'yen' : ''} ${days > 5 ? 'd7' : ''}`}><thead><tr><th>{$ && '万円'}</th>{Array.from({ length: days }, (_, i) => <th key={i}>{i + 1}日{days > 5 ? '' : '目'}</th>)}<th>合計</th></tr></thead><tbody>{row('君', <Me size={26} />, me, foe, a, a >= b && !!me.length)}{row(k === 'oni' ? '鬼' : B.name.replace(/先生|ちゃん|先輩|さん/, ''), <Face who={B.foe} size={26} oni={k === 'oni'} />, foe, me, b, b > a)}</tbody></table>;
}
const TIE: Record<Def['foe'], Line> = { mirai: { who: 'mirai', mood: 'surprise', text: 'ぴったり同点です！ 次の日も、いつもどおりにいきます' }, daisuke: { who: 'daisuke', mood: 'hype', text: '同点！？ ここからが本番っしょ！' }, kuro: { who: 'kuro', mood: 'smile', text: '同点か。数字は、ときどきしゃれたことをするね' }, frank: { who: 'frank', mood: 'laugh', text: '同点だ。次の一日が、ますます楽しみだね' }, daniele: { who: 'daniele', mood: 'shock', text: '私と並んだだと…？ ……気に入らんな' } };
/** 成績画面のいちばん上に出す、今日の勝負の結果 */
export function BattleReport({ b, next }: { b: BattleOut; next: () => void }) {
  const B = battleOf(b.key), i = b.day, m = b.me[i]!, f = b.foe[i]!, a = sumPoints(b.me), c = sumPoints(b.foe), [line] = useState(() => (a === c ? TIE[B.foe] : pick(a > c ? B.ahead : B.behind))), [book, setBook] = useState(false), $ = !!B.money, foe = B.name.replace(/先生「鬼」/, '（鬼）'), side = (p: DayPoints) => ($ ? <><b class={`num yen ${tone(p.pnl)}`}>{manS(p.pnl)}<small>万円</small></b><span class="num xs t2">{yen(p.pnl)}</span></> : <><b class="num">{p.total}<small>点</small></b><span class={`num sm ${tone(p.pct)}`}>{pct(p.pct)}</span></>);
  return <div class={`card gilt bt-rep ${b.end ?? ''}`}><div class="row"><h2 class="grow" style={{ fontSize: 18 }}>{B.name}とのバトル</h2><span class="chip gold num">{i + 1}日目 / {b.days}日</span></div>
    {b.end && <div class="verdict"><Pic n={b.end === 'win' ? 'rankS' : 'pawCalm'} s={58} /><div><b>{b.end === 'win' ? '君の勝ち！' : `${B.name}の勝ち`}</b><span class="num">{tally(b.key, a)} 対 {tally(b.key, c)}</span>{a === c && <span class="xs t2" style={{ display: 'block' }}>同点は、挑んだ側の勝ち</span>}{b.prize && <span class="sm gold" style={{ display: 'block' }}>賞金 <b class="num">{man(b.prize)}</b>が口座に入りました</span>}</div></div>}
    <div class="vs"><div><Me size={46} />{side(m)}</div><i>対</i><div><Face who={B.foe} mood={B.foe === 'daisuke' ? (f.pct < 0 ? 'panic' : 'hype') : B.foe === 'mirai' ? (f.total >= m.total ? 'happy' : 'think') : B.foe === 'daniele' ? (f.total >= m.total ? 'sneer' : 'rage') : undefined} size={46} oni={b.key === 'oni'} />{side(f)}</div></div>
    <Points me={b.me} foe={b.foe} days={b.days} k={b.key} now={i} /><p class="xs t3">{$ ? `もうけた金額だけの勝負です。${b.days}日分の合計で決まり、下の「判断点」は勝敗に入りません。` : '小さい数字は「損益点＋判断点」。損益点は±0%で50点、1%ごとに20点動きます。'}</p>
    {play.s?.init.battle && <Btn wide kind="sub" cls="see" icon="eye" onClick={() => setBook(true)}>{foe}の売り買いを見る</Btn>}
    {!b.end && <Say who={line.who} mood={line.mood} text={line.text} size={48} oni={line.pose ?? !!line.skin} />}
    <Btn wide icon={b.end ? 'next' : 'play'} onClick={next}>{b.end ? '決着の場面へ' : `${i + 2}日目へ進む`}</Btn>{book && <FoeBook name={foe} close={() => setBook(false)} />}</div>;
}

export function Battle() {
  const s = save.value, oniSeen = battleState(s, 'oni') === 'open', oni = !!s.battle.win.oni, R = s.battle.cur, act = !!s.active?.init.battle, [ask, setAsk] = useState<Ask | null>(null), [help, setHelp] = useState(false), cur = R && battleOf(R.key);
  const start = (B: Def) => {
    if (!battleOpen(s)) { const zero = battleNeed(s) === '0章'; setAsk({ title: 'バトル', text: zero ? 'アカデミーの0章「準備運動」を終えると挑めます。4話だけの、短い授業です。' : 'アカデミー 1-3 を修了すると挑めます。', ok: zero ? '0章へ' : 'アカデミーへ', cancel: '閉じる', on: () => go(zero ? { n: 'academy', chapter: 0 } : { n: 'academy' }) }); return; }
    const f = () => begin(B), fee = feeOf(B.key), pay = fee ? `口座から挑戦料${man(fee)}を払います（いま${manNow(s.account)}）。勝っても、途中でやめても戻りません。` : '';
    if (R) setAsk({ title: '勝負の途中です', text: `${battleOf(R.key).name}とのバトルは棄権になり、負けとして記録されます。${s.active && !act ? dropText() : ''}${pay}`, ok: pay ? '棄権して払う' : '棄権する', cancel: '戻る', kind: 'sell', on: f });
    else if (pay) setAsk({ title: `${B.name}への挑戦権`, text: pay, ok: `${man(fee)}を払って挑む`, cancel: '戻る', on: () => guardStart(f) }); else guardStart(f);
  };
  return <div class="screen"><Header title="バトル" right={<button type="button" class="ibtn" aria-label="ルール" onClick={() => { sfx('tap'); setHelp(true); }}><b style={{ fontSize: 19 }}>？</b></button>} /><div class="scroll"><div class="wrap">
    {R && cur && <div class="card gilt pick"><div class="row"><Face who={cur.foe} size={48} oni={R.key === 'oni'} /><div class="grow"><span class="xs gold">勝負の途中</span><h2 style={{ fontSize: 18 }}>{cur.name}・{R.me.length + 1}日目</h2></div><span class="chip num">{cur.days}日勝負</span></div><Points me={R.me} foe={R.foe} days={cur.days} k={R.key} /><Btn wide icon="play" onClick={() => (act ? resumeSession(s.active!) : guardStart(playDay))}>{act ? '続きから' : `${R.me.length + 1}日目を始める`}</Btn><Btn wide kind="quiet" onClick={() => setAsk({ title: '棄権しますか？', text: 'この勝負は負けとして記録されます。', ok: '棄権する', cancel: '戻る', kind: 'sell', on: quitBattle })}>棄権する</Btn></div>}
    {!R && <p class="sm t2">同じ相場、同じお金で勝負。クロさんまでは<b>損益点と判断点</b>の合計、フランク先生からは<b>もうけた金額</b>だけで決まります。勝負の損益は、君の口座には入りません。はじめて勝った相手は、<b>フリートレードに呼べる</b>ようになります。</p>}
    <div class="ladder">{BATTLES.map(B => { const st = battleState(s, B.key), w = s.battle.win[B.key] ?? 0, l = s.battle.lose[B.key] ?? 0; if (st === 'hidden') return null;
      if (st === 'hint') return <div class="bcard card shade-q oni-q" key={B.key}><div class="fig"><img src="./art/foe/oni_q34.webp" alt="" /></div><div class="grow"><h2>？？？</h2><p class="sm t3">笑わない影が、こちらを見ている。</p></div></div>;
      const lk = st === 'lock', p = BATTLES[BATTLES.indexOf(B) - 1]; return <div class={`bcard card ${w ? 'done' : ''} ${lk ? 'lk' : ''} ${B.key}`} key={B.key}><div class="fig">{B.key === 'oni' && <img class="aur" src="./art/foe/oni_aura.webp" alt="" />}<img src={`./art/${B.key === 'oni' ? 'foe/oni_q34' : B.key === 'daniele' ? 'foe/dan_front' : B.key === 'frank' ? 'frank/stand34' : `chars/${B.foe}_stand34`}.webp`} alt={B.name} /></div>
        <div class="grow"><div class="row" style={{ gap: 6 }}><span class="xs gold clip">{B.title}</span>{w > 0 && <Icon n="crown" cls="gold" />}</div><h2>{B.name}</h2><p class="xs t2">{B.style}</p><div class="row" style={{ flexWrap: 'wrap', gap: 5, margin: '6px 0' }}><span class="chip num">{B.days}日</span>{B.stocks > 1 && <span class="chip gold num">{B.stocks}銘柄</span>}<span class="chip">{DIFF_NAME[B.d - 1]}</span>{!B.short && <span class="chip">現物だけ</span>}{B.leverage > 1 && <span class="chip">信用2倍</span>}{B.money && <span class="chip gold">損益だけで勝負</span>}{B.money?.carry && <span class="chip gold">持ち金を持ち越し</span>}{(w > 0 || l > 0) && <span class="chip num">{w}勝{l}敗</span>}</div>
          {lk ? <p class="sm t3 row" style={{ gap: 5 }}><Icon n="lock" /><span>{p!.name}に{B.need ? <>あと<b class="num">{winsLeft(s, B.key)}</b>勝すると</> : '勝つと'}挑めます</span></p> : R?.key === B.key ? <p class="sm gold">勝負の途中です</p> : <><Btn wide kind={w ? 'sub' : ''} disabled={!canPay(s, B.key)} onClick={() => start(B)}>{w ? 'もう一度勝負する' : '挑戦する'}</Btn>{!!feeOf(B.key) && <p class="xs t2" style={{ marginTop: 6 }}>挑戦料 <b class="num">{man(feeOf(B.key))}</b>{!canPay(s, B.key) && <>。口座が<b class="num">{man(START_ACCOUNT + feeOf(B.key))}</b>になると挑めます（いま<b class="num">{manNow(s.account)}</b>）</>}</p>}</>}{!w && !lk && <p class="xs t2 row bn" style={{ gap: 4, marginTop: 6 }}><Pic n="bone" s={18} /><span>はじめて勝つと <b class="num">{B.bones}</b>{B.gifts ? '＋特別な装いと部屋' : B.item && '＋特別な品'}{B.prize && <>＋<b class="gold">賞金<span class="num">{man(B.prize)}</span></b></>}。フリートレードにも呼べます</span></p>}</div></div>; })}</div>
  </div></div>
    {help && <Sheet label="バトルのルール" onClose={() => setHelp(false)}><h2>バトルのルール</h2><div class="sm">
      <h3 class="rl">どの勝負も同じこと</h3><ul class="ul"><li>二人とも、同じ銘柄・同じ値動き・同じ持ち金で始めます。日が変わると、銘柄も地合いも変わります。</li><li>15:30の大引けで、持ったままの株（空売りも）は自動で清算され、その日の結果に入ります。</li><li>相手も、先の値動きは知りません。君と同じチャートだけを見て売買します。</li><li>全部の日の合計が高いほうの勝ち。同じなら、挑んだ君の勝ちです。</li><li>途中で中断しても、続きから遊べます。やめたり、別の相手や1日目からやり直したりすると、負けになります。</li><li>空売りや信用2倍を使う相手とは、君も同じものを使えます。ミライちゃんとは、おたがい現物の買いだけです。</li><li>一日が終わると、相手がどこで売り買いしたかを見られます。</li><li>はじめて勝った相手は、フリートレードに呼んで、一緒に取引できるようになります。</li><li>勝負の損益は、君の口座には入りません。口座に入るのは、はじめて勝ったときの賞金だけです。フランク先生は<b>50万円</b>{oniSeen && <>、「鬼」の先生は<b>100万円</b></>}。</li></ul>
      <h3 class="rl">クロさんまで（持ち金300万円）</h3><ul class="ul"><li>日ごとの<b>損益点</b>と<b>判断点</b>を足して競います。</li><li><b>損益点</b>は±0%で50点。1%もうけるごとに20点増え、1%へるごとに20点へります（0〜200点）。</li><li><b>判断点</b>は、いつもの採点です（0〜100点）。一度も売買しなかった日は、50点までになります。</li></ul>
      <h3 class="rl">フランク先生から上（持ち金1000万円{oni && '、ダニエレとは1億円'}）</h3><ul class="ul"><li>もうけた<b>金額だけ</b>の勝負です。判断の点は、もう付きません。</li><li>1つの銘柄に使えるのは、持ち金の<b>半分</b>までです。</li><li>相手が使えるお金の枠は、君とまったく同じです。そのかわり、見込みの強い銘柄だけに、上限近くまで張ってきます。</li>{oniSeen && <><li>{oni ? '「鬼」とダニエレ' : '「鬼」の先生'}との勝負は、その日のもうけも損も、次の日の持ち金に<b>持ち越し</b>ます。</li><li>{oni ? '「鬼」やダニエレ' : '「鬼」の先生'}とは、おたがい信用2倍。持ち金の2倍まで使えます（1つの銘柄は、持ち金の半分まで）。君が前に出ると、手を変えて追ってきます。</li>{oni && <li>1億円では、大きな注文を出すと自分で値段を動かしてしまいます。株数を決めるのも、腕のうちです。</li>}<li>挑むたびに、口座から挑戦料を払います。口座が300万円を超えている分からだけ払えて、勝っても戻りません。</li></>}</ul></div><Btn wide kind="sub" onClick={() => setHelp(false)}>閉じる</Btn></Sheet>}
    {ask && <Confirm a={ask} close={() => setAsk(null)} />}</div>;
}
