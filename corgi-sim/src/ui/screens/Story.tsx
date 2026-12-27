import { useEffect, useState } from 'preact/hooks';
import type { CharId, DanieleMood, Line } from '../../content/types';
import { charName, Rig, Typed } from '../components/Frank';
import { Aura, preload, Puppet, type Act, type Pose } from '../components/Puppet';
import { Btn, Icon } from '../components/ui';
import { buzz, scene, sfx } from '../lib/audio';
import { motionOK, sparks } from '../lib/fx';

const SPOT: Record<Exclude<CharId, 'frank' | 'daniele'>, 'l' | 'r'> = { mirai: 'l', daisuke: 'r', kuro: 'r' };
export const poseOf = (m: DanieleMood): Pose => `dan_${m === 'closed' ? 'normal' : m}` as Pose;
export const actOf = (m: DanieleMood): Act => (m === 'laugh' || m === 'rage' || m === 'shock' ? m : 'calm');
const isOni = (l: Line) => l.skin === 'oni', hits = (l: Line) => l.pose === 'shout' || (l.who === 'daniele' && (l.mood === 'shout' || l.mood === 'rage'));
/** 舞い上がる火の粉（鬼）と、流れる霧（ダニエレ） */
export const Embers = ({ n = 14 }: { n?: number }) => <div class="embers" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} style={{ left: `${(i * 37 + 11) % 100}%`, animationDelay: `${-((i * 0.71) % 5)}s`, animationDuration: `${3.4 + (i % 4) * 0.7}s` }} />)}</div>;
export const Mist = () => <div class="mist" aria-hidden="true"><i /><i /><i /></div>;
/** 鬼の影が晴れるところ。煙がほどけ、光の中で、いつもの先生に戻る */
function Calm() {
  const [n, setN] = useState(motionOK() ? 0 : 2); useEffect(() => { if (n) return; const a = setTimeout(() => setN(1), 120), b = setTimeout(() => { setN(2); sfx('shine'); sparks(innerWidth / 2, innerHeight * 0.4, 22, '#ffe6a3'); }, 1250); return () => { clearTimeout(a); clearTimeout(b); }; }, []);
  return <><div class="foe on ease"><Aura power={n ? 0 : 1} open={n ? 0 : 1} rate={2.6} />{n < 2 && <Puppet n="oni_guard" shut={n > 0} />}</div><div class={`dawn d${n}`} />{n === 2 && <div class="fr on back"><Rig mood="worry" /></div>}</>;
}

/** 会話劇。話している人だけを明るく、直前の相手は少し暗く残す。「鬼」の先生とダニエレは、表情ごとの動く絵で、話すときは中央に大きく立つ。
 *  セリフに fx があると、明かりが消えたり（dark）、鬼の影が晴れたり（calm）、兄弟が向かい合ったり（face）する */
export function Story({ title, lines, room = 'room_study', then }: { title: string; lines: Line[]; room?: string; then: () => void }) {
  const [i, setI] = useState(0), [done, setDone] = useState(false), [skip, setSkip] = useState(0), [woke, setWoke] = useState(false); const l = lines[i]!, end = i >= lines.length - 1, hit = hits(l);
  const next = () => { if (!done) { setSkip(skip + 1); return; } sfx('tap'); if (end) then(); else { setDone(false); setSkip(0); setI(i + 1); } };
  useEffect(() => preload(lines.flatMap(x => (isOni(x) ? [`oni_${x.pose ?? 'glare'}`, 'oni_aura'] : x.who === 'daniele' ? [poseOf(x.mood)] : []).concat(x.fx === 'face' ? ['dan_side'] : x.fx === 'calm' ? ['oni_guard', 'oni_aura'] : []))), []);
  useEffect(() => {
    if (l.fx === 'dark') { scene(null); sfx('toll'); } else if (l.fx === 'bolt') { sfx('thunder'); sfx('slam'); buzz([60, 40, 120]); scene('daniele'); } else if (l.fx === 'calm') scene('talk'); else if (hit) { sfx('taiko'); buzz([30, 30, 60]); }
    setWoke(false); const t = setTimeout(() => setWoke(true), 500); return () => clearTimeout(t);
  }, [i]);
  type Guest = Exclude<Line, { who: 'frank' | 'daniele' }>; type Dan = Extract<Line, { who: 'daniele' }>; const past = lines.slice(0, i + 1), seen = [...past].reverse(), guest = seen.find((x): x is Guest => x.who !== 'frank' && x.who !== 'daniele'), fr = seen.find(x => x.who === 'frank'), dark = l.fx === 'dark', oni = !!fr && isOni(fr), dan = dark ? null : seen.find((x): x is Dan => x.who === 'daniele' && x.fx !== 'dark') ?? null, talk = !done, solo = l.who === 'daniele' || isOni(l), side = !!dan && l.who !== 'frank' && !solo; // ダニエレがいる席で、ほかの人が話している
  return <div class={`screen story ${dark ? 'dark' : ''} ${oni ? 'onis' : ''} ${dan ? 'dans' : ''} ${solo ? 'solo' : ''} ${hit ? 'hit' : ''} ${l.fx === 'bolt' ? 'bolted' : ''}`} onClick={next}>
    <img class="bg" src={`./art/rooms/${room}.webp`} alt="" /><div class="shade" />{oni && <Embers n={10} />}{dan && <Mist />}{hit && <div class="focus" key={i} />}
    <div class="cast">{dark ? <div class="foe on" aria-hidden="true"><Puppet n="dan_normal" veil={1} gleam={woke ? 1 : 0} rate={3} /></div>
      : l.fx === 'calm' ? <Calm key={i} />
      : l.fx === 'face' ? <><img class="prof l" src="./art/frank/profile.webp" alt="フランク先生" /><div class="prof r"><Puppet n="dan_side" flip label="ダニエレ" /></div><div class="spark" /></>
      : <>{oni ? <div class={`foe ${isOni(l) ? 'on' : 'off l'}`}><Aura power={isOni(l) ? 1 : 0.85} /><Puppet n={`oni_${fr.pose ?? 'glare'}` as Pose} label="フランク先生「鬼」" talk={isOni(l) && talk} dim={isOni(l) ? 0 : 1} /></div> : (fr || !dan) && !side && <div class={`fr ${l.who === 'frank' ? 'on' : 'off'}`}><Rig mood={fr?.who === 'frank' ? fr.mood : 'smile'} talk={l.who === 'frank' && talk} /></div>}
        {dan ? <div class={`foe dan ${l.who === 'daniele' ? 'on' : side ? 'off c' : 'off r'}`} key="dan"><Puppet n={poseOf(dan.mood)} label="ダニエレ" act={actOf(dan.mood)} shut={dan.mood === 'closed'} talk={l.who === 'daniele' && talk && dan.mood !== 'closed'} dim={l.who === 'daniele' ? 0 : 1} /></div> : null}{guest && (!dan || side) && <img key={guest.who} class={`gu ${SPOT[guest.who]} ${l.who === guest.who ? 'on' : 'off'}`} src={`./art/chars/${guest.who}_${guest.mood}.webp`} alt={charName(guest.who)} />}</>}</div>
    {l.fx === 'bolt' && <div class="bolt" />}
    <div class="st-top"><h1>{title}</h1><Btn small kind="quiet" sound="tap" onClick={e => { e.stopPropagation(); then(); }}>とばす<Icon n="fast" /></Btn></div>
    <div class="box" role="button" tabIndex={0} aria-label="次へ" onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next(); } }}><div class={`nm ${l.as ? 'veiled' : l.skin ?? l.who}`}>{l.as ?? `${charName(l.who)}${l.skin ? '「鬼」' : ''}`}</div><p aria-live="polite"><Typed key={i} text={l.text} onDone={() => setDone(true)} skip={skip} /></p><div class="pg xs num">{i + 1}/{lines.length}{done && <Icon n={end ? 'check' : 'next'} />}</div></div>
  </div>;
}
