import { useState } from 'preact/hooks';
import type { CharId, Line } from '../../content/types';
import { charName, Rig, Typed } from '../components/Frank';
import { Btn, Icon } from '../components/ui';
import { sfx } from '../lib/audio';

const SPOT: Record<Exclude<CharId, 'frank'>, 'l' | 'r'> = { mirai: 'l', daisuke: 'r', kuro: 'r', daniele: 'r' };
/** 会話劇。話している人だけを明るく、直前の相手は少し暗く残す */
export function Story({ title, lines, room = 'room_study', then }: { title: string; lines: Line[]; room?: string; then: () => void }) {
  const [i, setI] = useState(0), [done, setDone] = useState(false), [skip, setSkip] = useState(0); const l = lines[i]!, end = i >= lines.length - 1;
  const next = () => { if (!done) { setSkip(skip + 1); return; } sfx('tap'); if (end) then(); else { setDone(false); setSkip(0); setI(i + 1); } };
  type Guest = Exclude<Line, { who: 'frank' }>; const seen = lines.slice(0, i + 1).reverse(), guest = seen.find((x): x is Guest => x.who !== 'frank'), fr = seen.find(x => x.who === 'frank');
  return <div class="screen story" onClick={next}>
    <img class="bg" src={`./art/rooms/${room}.webp`} alt="" /><div class="shade" />
    <div class="cast"><div class={`fr ${l.who === 'frank' ? 'on' : 'off'}`}><Rig mood={fr?.who === 'frank' ? fr.mood : 'smile'} talk={l.who === 'frank' && !done} /></div>{guest && <img key={guest.who} class={`gu ${SPOT[guest.who]} ${l.who === guest.who ? 'on' : 'off'}`} src={`./art/chars/${guest.who}_${guest.mood}.webp`} alt={charName(guest.who)} />}</div>
    <div class="st-top"><h1>{title}</h1><Btn small kind="quiet" sound="tap" onClick={e => { e.stopPropagation(); then(); }}>とばす<Icon n="fast" /></Btn></div>
    <div class="box" role="button" tabIndex={0} aria-label="次へ" onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next(); } }}><div class={`nm ${l.who}`}>{charName(l.who)}</div><p aria-live="polite"><Typed key={i} text={l.text} onDone={() => setDone(true)} skip={skip} /></p><div class="pg xs num">{i + 1}/{lines.length}{done && <Icon n={end ? 'check' : 'next'} />}</div></div>
  </div>;
}
