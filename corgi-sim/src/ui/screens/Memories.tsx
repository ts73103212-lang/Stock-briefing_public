import { useEffect, useRef } from 'preact/hooks';
import { photoOf, type Photo, type Shot } from '../../content/photos';
import { BOND_STORIES } from '../../content/stories';
import type { BondStory } from '../../content/types';
import { nextBond, readBond, save } from '../../game/store';
import { Rig, Say } from '../components/Frank';
import { Header, Icon, Meter } from '../components/ui';
import { sfx } from '../lib/audio';
import { go } from '../nav';

const LAST = BOND_STORIES[BOND_STORIES.length - 1]!.bond, OUTFIT = { hat: 'hat_top', neck: 'neck_tie', hand: null };
/** 直前に開いた写真。読み終えて戻ったときに、同じ所を見せる */
let seat = 0;
/** 物語を開く。読み終えると from に戻る。はじめての話なら、骨コインがもらえる */
export const openBond = (b: BondStory, from: 'home' | 'memories') => { seat = b.bond; const back = () => go({ n: from }); go({ n: 'story', title: b.title, lines: b.lines, room: save.value.equip.room ?? 'room_study', then: () => { readBond(b.bond); back(); }, ...(from === 'home' ? {} : { back }) }); };

const One = ({ x, wear }: { x: Shot; wear?: Photo['wear'] }) => (x.who === 'frank' ? <span class="who fr"><Rig mood={x.mood} live={false} equip={{ ...OUTFIT, ...wear }} /></span> : <span class={`who ${x.who}`}><img src={`./art/chars/${x.who}_${x.mood}.webp`} alt="" draggable={false} /></span>);
function Picture({ p, hide }: { p: Photo; /** まだ読めない話。人は影だけにする */ hide?: boolean }) {
  const [z, at] = p.zoom ?? [1, '50% 60%'];
  return <span class={`pic-in ${p.tone ?? ''} n${p.cast.length} ${hide ? 'hide' : ''}`} aria-hidden="true"><img class="bgi" src={`./art/rooms/${p.room}.webp`} alt="" draggable={false} style={{ objectPosition: at, scale: String(z), transformOrigin: at }} /><span class="cst">{p.cast.map(x => <One key={x.who} x={x} wear={p.wear} />)}</span>{(p.tone === 'rain' || p.tone === 'storm') && <i class="wet" />}</span>;
}

/** 記録の画面から開くための、小さな1行 */
export function MemoryRow() {
  const s = save.value, n = s.stories.length, nx = nextBond(s), now = !!nx && s.bond >= nx.bond;
  return <button type="button" class="card row nmk" onClick={() => { sfx('tap'); go({ n: 'memories' }); }}><Icon n="heart" style={{ color: '#ff8fa3' }} /><span class="grow"><b>先生との思い出 <span class="num gold">{n}/{BOND_STORIES.length}</span></b><span class="xs t2" style={{ display: 'block' }}>{now ? '新しい話を聞けます' : nx ? <>つぎの話まで、なつき度あと <span class="num">{nx.bond - s.bond}</span></> : 'いつでも、読み返せます'}</span></span><Icon n="next" cls="t3" /></button>;
}

export function Memories() {
  const s = save.value, nx = nextBond(s), at = nx ? BOND_STORIES.indexOf(nx) : BOND_STORIES.length, prev = at ? BOND_STORIES[at - 1]!.bond : 0, now = !!nx && s.bond >= nx.bond, all = s.stories.length >= BOND_STORIES.length, box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (seat) box.current?.querySelector(`[data-b="${seat}"]`)?.scrollIntoView({ block: 'center' }); seat = 0; }, []);
  return <div class="screen"><Header title="思い出" /><div class="scroll"><div class="wrap">
    <div class="card gilt"><div class="row" style={{ gap: 12 }}><Icon n="heart" style={{ color: '#ff8fa3', width: 30, height: 30, flex: 'none' }} /><div class="grow"><span class="xs t2">先生のなつき度</span><b class="num bondn">{s.bond}</b></div><span class="chip"><b class="num">{s.stories.length}/{BOND_STORIES.length}</b>話</span></div>
      {nx && <><Meter v={now ? 100 : ((s.bond - prev) / (nx.bond - prev)) * 100} style={{ margin: '8px 0 6px' }} /><p class="sm">{now ? <b class="gold">先生が、話したそうにしています</b> : <>つぎの話まで、あと <b class="num gold">{nx.bond - s.bond}</b></>}</p></>}
      <p class="xs t3" style={{ marginTop: 6 }}>{s.bond >= LAST ? 'なつき度は、このあとも上がります。' : '先生をなでる（1日1回）、取引を終える、着せ替えを買う、で1ずつ。1日のミッションをすべて終えると2上がります。'}</p></div>
    <div class="album" ref={box}>{BOND_STORIES.map((b, i) => {
      const p = photoOf(b.bond)!, did = s.stories.includes(b.bond), open = did || (i === at && now), wait = !open && s.bond >= b.bond;
      return <button type="button" key={b.bond} data-b={b.bond} class={`photo ${did ? 'did' : open ? 'new' : 'shut'}`} disabled={!open} onClick={() => { sfx('tap'); openBond(b, 'memories'); }} aria-label={open ? `${b.title}${did ? '' : '（新しい話）'}` : wait ? 'まだ読めない話。前の話のあとで読めます' : `まだ読めない話。なつき度${b.bond}で読めます`}>
        <Picture p={p} hide={!open} />{!open && <Icon n="lock" />}{open && !did && <span class="chip rib">新しい話</span>}<span class="cap"><b>{open ? b.title : '？？？'}</b><span class="xs">{open ? <>なつき度 <span class="num">{b.bond}</span></> : wait ? '前の話のあとで' : <>なつき度 <span class="num">{b.bond}</span> で</>}</span></span></button>; })}</div>
    <Say who="frank" mood={all ? 'laugh' : 'smile'} text={all ? 'ぜんぶ聞いてくれて、ありがとう。話したいことは、またきっと増えるよ。君と過ごしているからね' : s.stories.length ? '写真を押すと、その日の話をもう一度するよ。同じ話でも、何度でもね' : 'まだ、まっさらなアルバムだね。君と過ごすうちに、少しずつ増えていくよ'} size={46} />
  </div></div></div>;
}
