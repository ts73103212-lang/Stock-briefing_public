import { BROTHERS, brothers, RUN_END } from '../../content/runs';
import type { SeatId } from '../../engine/rivals';
import { quitRun, runInit, save, type RunOut } from '../../game/store';
import { guardStart, resumeSession, startSession } from '../game';
import { yen, signed } from '../lib/fmt';
import { go, play } from '../nav';
import { manS } from '../screens/Battle';
import { Av, SEAT_NAME } from './Mates';
import { Say } from './Frank';
import { Btn, Icon, Pic, type Ask } from './ui';

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
/** 仲間がいれば「3日勝負」、ひとりなら「3日連続」 */
export const runName = (days: number, seats: SeatId[]) => `${days}日${seats.length ? '勝負' : '連続'}`;
/** 今日の分を始める。続きがなければ、相場の画面へ */
export const playRun = () => { const i = runInit(); if (i) startSession(i, null); else go({ n: 'market' }); };

/** 成績画面のボタン。この日の続きがまだ残っているときだけ、次の日へ進む */
export function runStep(r: RunOut) { const R = save.value.run, on = !r.end && !!R && R.id === play.s?.init.run?.id && R.me.length === r.day + 1; return { gone: !r.end && !on, name: on ? `${r.day + 2}日目へ進む` : 'フリートレードに戻る', go: on ? playRun : () => go({ n: 'market' }) }; }

/** 日ごとの損益（万円）と合計。合計の多い順に並べる */
export function RunTable({ me, foe, seats, days, now }: { me: number[]; foe: number[][]; seats: SeatId[]; days: number; now?: number }) {
  const R = [{ k: null as SeatId | null, p: me }, ...seats.map((k, i) => ({ k: k as SeatId | null, p: foe[i]! }))].map(r => ({ ...r, t: sum(r.p) })).sort((a, b) => b.t - a.t || (a.k === null ? -1 : b.k === null ? 1 : 0)), best = (i: number) => Math.max(...R.map(r => r.p[i] ?? -Infinity));
  return <table class={`pts yen rt ${days > 5 ? 'd7' : days > 3 ? 'd5' : ''}`}><thead><tr><th>万円</th>{Array.from({ length: days }, (_, i) => <th key={i}>{i + 1}日{days > 5 ? '' : '目'}</th>)}<th>合計</th></tr></thead><tbody>{R.map((r, j) => <tr key={r.k ?? 'you'} class={`${j === 0 && me.length ? 'win1' : ''} ${r.k ? '' : 'you'}`}><th><span class="row" style={{ gap: 5 }}>{r.k ? <Av k={r.k} size={26} /> : <span class="face" style={{ width: 26, height: 26, display: 'grid', placeItems: 'center' }}><Icon n="paw" /></span>}<span class="clip">{r.k ? SEAT_NAME[r.k] : '君'}</span></span></th>{Array.from({ length: days }, (_, i) => <td key={i} class={`num ${i === now ? 'now' : ''}`}>{r.p[i] !== undefined ? <b class={seats.length && r.p[i] === best(i) ? 'hi' : ''}>{manS(r.p[i]!)}</b> : <span class="t3">―</span>}</td>)}<td class="num sum">{r.p.length ? manS(r.t) : '―'}</td></tr>)}</tbody></table>;
}

/** 相場の画面に出す、途中の連続トレード */
export function RunCard({ ask }: { ask: (a: Ask) => void }) {
  const s = save.value, R = s.run; if (!R) return null; const on = !!s.active?.init.run, name = runName(R.days, R.seats);
  return <div class="card gilt pick"><div class="row"><div class="grow"><span class="xs gold">連続トレードの途中</span><h2 style={{ fontSize: 18 }}>{name}・{R.me.length + 1}日目</h2></div><span class="chip num">{R.n}銘柄</span></div><RunTable me={R.me} foe={R.foe} seats={R.seats} days={R.days} now={R.me.length} /><Btn wide icon="play" onClick={() => (on ? resumeSession(s.active!) : guardStart(playRun))}>{on ? '続きから' : `${R.me.length + 1}日目を始める`}</Btn><Btn wide kind="quiet" onClick={() => ask({ title: 'ここで終わりにしますか？', text: `${name}の残りの日は遊べなくなります。口座のお金は動きません。`, ok: '終わりにする', cancel: '戻る', kind: 'sell', on: quitRun })}>終わりにする</Btn></div>;
}

/** 成績画面のいちばん上に出す、連続トレードのここまで */
export function RunReport({ r }: { r: RunOut }) {
  const to = runStep(r), mine = sum(r.me), T = r.foe.map(sum), solo = !r.seats.length, top = solo ? null : r.seats[T.indexOf(Math.max(...T))]!, name = runName(r.days, r.seats), l = r.end && top ? RUN_END[top][r.place === 1 ? 'beaten' : 'top'] : null, /** 兄弟だけの話は、どちらかが勝ったときに。君が1位なら、君への言葉が先 */ twin = r.end && r.place > 1 && brothers(r.seats), at = (k: SeatId[]) => T[r.seats.findIndex(x => k.includes(x))]!;
  return <div class={`card gilt bt-rep ${r.end && r.place === 1 && !solo ? 'win' : ''}`}><div class="row"><h2 class="grow" style={{ fontSize: 18 }}>{name}</h2><span class="chip gold num">{r.day + 1}日目 / {r.days}日</span></div>
    {r.end && <div class="verdict"><Pic n={solo ? (mine > 0 ? 'rankA' : 'pawCalm') : r.place === 1 ? 'rankS' : 'pawCalm'} s={58} /><div><b>{solo ? `${r.days}日、やりきった！` : r.place === 1 ? '君が1位！' : `君は${r.place}位`}</b><span class="num">合計 {signed(mine)}円</span></div></div>}
    <RunTable me={r.me} foe={r.foe} seats={r.seats} days={r.days} now={r.day} /><p class="xs t3">{r.end ? `初日の元手は${yen(r.base)}。${solo ? '' : `${r.days}日分の損益の合計で、順位が決まりました。`}口座のお金は動きません。` : `もうけも損も、次の日の持ち金に持ち越します。${solo ? '' : '最後の日の合計で、順位が決まります。'}`}</p>
    {twin ? BROTHERS[at(['daniele']) >= at(['frank', 'oni']) ? 'elder' : 'younger'].map((x, i) => <Say key={i} who={x.who} mood={x.mood} text={x.text} size={48} />) : l && <Say who={l.who} mood={l.mood} text={l.text} size={48} oni={l.pose ?? !!l.skin} />}
    {to.gone && <p class="sm t2">この連続トレードは終わりにしたか、もう先の日へ進んでいます。</p>}<Btn wide icon={r.end || to.gone ? 'next' : 'play'} onClick={to.go}>{to.name}</Btn></div>;
}
