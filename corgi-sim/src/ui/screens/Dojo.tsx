import { useEffect, useMemo, useState } from 'preact/hooks';
import { PATTERNS } from '../../content/patterns';
import type { Difficulty, PatternId } from '../../content/types';
import { DaySim } from '../../engine/day';
import { forkSpec, type ParallelSpec } from '../../engine/parallel';
import { clock } from '../../engine/tse';
import { ANSWERS, drillFacts, drillScore, drillSet, makeDrill, recordDrill } from '../../game/drill';
import { bump, checkAch, save, update, weakPatterns } from '../../game/store';
import { Chart } from '../chart/Chart';
import { TFS, type TF } from '../chart/TradeChart';
import { Fan } from '../components/Parallel';
import { Say } from '../components/Frank';
import { Gauge } from '../components/plots';
import { Btn, Count, Guilloche, Header, Icon, Pic, Seg } from '../components/ui';
import { sfx } from '../lib/audio';
import { confetti } from '../lib/fx';
import { price } from '../lib/fmt';
import { hold, setOnBack } from '../nav';

/** 先読み道場: 分かれ道で時間を止め、「どのくらいうまくいきそうか」を答える。当てるのは結果ではなく見込み */
export function Dojo() {
  const s = save.value, weak = weakPatterns(s).slice(0, 5), [run, setRun] = useState<{ seed: string; set: (PatternId | undefined)[]; d: Difficulty; weak: boolean } | null>(null), [d, setD] = useState<Difficulty>(s.exp === 'pro' ? 3 : 2);
  const go1 = (w: boolean) => { const seed = `${Date.now()}`; setRun({ seed, set: drillSet(seed, d, w), d, weak: w }); };
  if (run) return <Run key={run.seed} {...run} quit={() => setRun(null)} again={() => go1(run.weak)} />;
  return <div class="screen"><Header title="先読み道場" /><div class="scroll"><div class="wrap"><div class="chap"><Guilloche size={220} lobes={10} style={{ right: -50, top: -40, color: '#d9b45b' }} /><div class="row" style={{ gap: 14 }}><Pic n="swords" s={72} /><div class="grow"><h2>分かれ道の見込みを読む</h2><p class="sm t2">時間が止まった相場を見て、うまくいく見込みを5段階で答えます。5問で1セット、2分ほど。</p></div></div></div>
    <Say who="frank" mood="teach" text="当てるのは結果じゃなくて、見込み。60%の場面でも、10回に4回は外れるからね。" /><div class="head"><h2>難しさ</h2></div><Seg label="難しさ" v={d} opts={([1, 2, 3, 4] as Difficulty[]).map(v => ({ v, name: ['見習い', '一人前', '熟練', '相場師'][v - 1] }))} on={setD} /><Btn wide icon="sword" onClick={() => go1(false)}>5問に挑戦する</Btn>
    <div class="card"><h2 style={{ fontSize: 17 }}>苦手な型の特訓</h2>{weak.length < 3 ? <p class="sm t2" style={{ marginTop: 4 }}>取引や道場で3種類以上の型に出会うと、点の低い型から出題できます。</p> : <><ul style={{ margin: '6px 0 10px' }}>{weak.map(w => <li class="row sm" key={w.id} style={{ padding: '5px 0' }}><span class="grow">{PATTERNS[w.id].name}</span><span class="num t2">{Math.round(w.score)}点</span></li>)}</ul><Btn wide kind="sub" icon="target" onClick={() => go1(true)}>苦手な型だけで5問</Btn></>}</div>
    <div class="kv"><div><span class="xs t3">解いた数</span><b>{s.stats.drills ?? 0}</b></div><div><span class="xs t3">見込みが近かった数</span><b>{s.stats.drillHits ?? 0}</b></div></div></div></div></div>;
}
function Run({ seed, set, d, quit, again }: { seed: string; set: (PatternId | undefined)[]; d: Difficulty; quit: () => void; again: () => void }) {
  const [i, setI] = useState(0), [a, setA] = useState<number | null>(null), [pts, setPts] = useState<number[]>([]), [tf, setTf] = useState<TF>('1'), [fin, setFin] = useState(false), q = useMemo(() => makeDrill(`${seed}-${i}`, d, set[i]), [i]), st = q.sim.stocks[0]!, D = q.decision;
  useEffect(() => { setOnBack(() => { quit(); return true; }, 1); return () => setOnBack(null); }, []); useEffect(() => { hold.value = !fin; return () => { hold.value = false; }; }, [fin]);
  const ans = (k: number) => { if (a !== null) return; const r = drillScore(k, D.p); setA(k); setPts([...pts, r.pts]); recordDrill(q.pattern, r.hit, r.pts); sfx(r.hit ? 'win' : 'down'); };
  const next = () => { if (i === set.length - 1) { const avg = pts.reduce((x, y) => x + y, 0) / pts.length; sfx('level'); if (avg >= 80) confetti(70); setFin(true); } else { setA(null); setTf('1'); setI(i + 1); } };
  if (fin) { const avg = Math.round(pts.reduce((x, y) => x + y, 0) / pts.length); return <div class="screen"><Header title="道場の成績" back={false} /><div class="scroll"><div class="wrap"><div class="cert" style={{ textAlign: 'center' }}><Guilloche size={300} style={{ left: '50%', top: -10, transform: 'translateX(-50%)' }} /><span class="sm t2">見込みを読む力</span><div class="jp num"><Count v={avg} from={0} /><small>点</small></div><div class="row" style={{ justifyContent: 'center', gap: 8, marginTop: 10 }}>{pts.map((p, k) => <span key={k} class="num" style={{ width: 42, padding: '4px 0', borderRadius: 8, background: '#a8823a26', fontWeight: 600 }}>{p}</span>)}</div></div><Say who="frank" mood={avg >= 70 ? 'laugh' : 'teach'} text={avg >= 80 ? 'お見事。手がかりの重さを、ちゃんと量れているね。' : avg >= 60 ? 'いい線だよ。自信のある時ほど、反対側の材料も数えてみよう。' : '大丈夫、ここは外していい場所。追い風と向かい風を、声に出して数えてみよう。'} /><Btn wide icon="replay" onClick={again}>もう5問</Btn><Btn wide kind="sub" onClick={quit}>道場に戻る</Btn></div></div></div>; }
  const facts = a !== null ? drillFacts(D) : [], P = st.last, spec = forkSpec(q.sim.cfg, st, q.m, D.dir), r = a !== null ? drillScore(a, D.p) : null;
  return <div class="screen"><header class="bar"><button type="button" class="ibtn" aria-label="やめる" onClick={() => { sfx('tap'); quit(); }}><Icon n="close" /></button><h1 class="grow">{i + 1}問目 <span class="t3 num sm">/ {set.length}</span></h1><div class="row" style={{ gap: 4 }}>{set.map((_, k) => <i key={k} style={{ width: 16, height: 6, borderRadius: 6, background: k < pts.length ? (pts[k]! >= 70 ? 'var(--gold)' : 'var(--n500)') : k === i ? 'var(--t2)' : 'var(--n700)' }} />)}</div></header>
    <div class="ctool"><div class="seg tiny" role="group" aria-label="足の種類">{TFS.map(x => <button type="button" key={x.v} aria-label={x.name} aria-pressed={tf === x.v} onClick={() => { sfx('tab'); setTf(x.v); }}>{innerWidth <= 480 ? x.short : x.name}</button>)}</div><span class="grow" /><span class="num gold" style={{ fontWeight: 600 }}>{clock(q.m)}　{price(P)}円</span></div>
    <div class="cbox" style={{ flex: 'none', height: a === null ? (innerHeight < 640 ? '38%' : '44%') : '27%', transition: 'height .3s var(--ease)' }}><Chart key={`${i}${tf}`} label="問題のチャート" state={{ stock: st, tf, ind: { ma: true, vwap: true, bb: false, profile: false, rsi: false, levels: true }, trades: [], pending: [], hideNames: false }} /></div>
    <div class="dbody"><div class="wrap" key={`${i}${a}`} style={{ animation: 'enter .25s var(--ease)' }}>{a === null ? <><h2 class="ct">{D.question}</h2><p class="sm t2">うまくいく見込みは、どのくらいだと思う？　出来高、VWAP、日足も見てみよう。{st.news[0] && <><br />ニュース「{st.news[0].title}」</>}</p><div class="ansb">{ANSWERS.map((x, k) => <button type="button" key={k} onClick={() => ans(k)}><span class="num">{Math.round(x.p * 100)}%</span>{x.name}</button>)}</div></> : <>
      <div class="row"><h2 class="ct grow">{r!.hit ? '読みが近い！' : r!.pts >= 40 ? '惜しい' : '見落としがありそう'}</h2><b class="num gold" style={{ fontSize: 26 }}>{r!.pts}点</b></div><p class="sm t2">問題: {D.question}</p><Gauge p={D.p} you={ANSWERS[a]!.p} l="うまくいかない" r="うまくいく" /><div class="facts" style={{ marginTop: 10 }}><div><h3 class="g"><Icon n="up" />追い風</h3><ul>{facts.filter(f => f.good).map((f, k) => <li key={k}>{f.text}</li>)}{!facts.some(f => f.good) && <li class="t3">目立つものはなし</li>}</ul></div><div><h3 class="b"><Icon n="down" />向かい風</h3><ul>{facts.filter(f => !f.good).map((f, k) => <li key={k}>{f.text}</li>)}{!facts.some(f => !f.good) && <li class="t3">目立つものはなし</li>}</ul></div></div><h2 style={{ fontSize: 16 }}>この先を48回やり直すと</h2><DrillFan spec={spec} /><p class="sm t2">型の名前は「<b class="gold">{PATTERNS[q.pattern].name}</b>」。この問題では、{D.dir > 0 ? '上がる' : '下がる'}と「うまくいった」です。実際は<b class={D.ok ? 'gold' : ''}>{D.ok ? 'うまくいきました' : 'うまくいきませんでした'}</b>。</p><Btn wide onClick={next}>{i === set.length - 1 ? '成績を見る' : '次の問題へ'}</Btn></>}</div></div></div>;
}
/** 実際の続き（金の線）も、同じ乱数の1本として重ねる */
function DrillFan({ spec }: { spec: ParallelSpec }) { const actual = useMemo(() => { const x = makeActual(spec); return x; }, []); return <Fan spec={spec} actual={actual} onDone={() => update(s => { bump(s, 'parallels'); checkAch(s); })} />; }
function makeActual(p: ParallelSpec) { const s = new DaySim(p.cfg); s.runTo(9999); const k = s.stocks[p.stock]!, b = k.bars.c; return b.slice(p.m).map(x => k.toU(x) - k.toU(b[p.m]!)); }
