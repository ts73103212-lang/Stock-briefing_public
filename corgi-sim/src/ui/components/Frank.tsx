import { memo } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Slot } from '../../content/items';
import type { CharId, FrankMood, OniPose } from '../../content/types';
import { save } from '../../game/store';
import rig from '../../../public/art/frank/rig.json';
import items from '../../../public/art/items/index.json';

type Equip = Partial<Record<Slot, string | null>>;
interface Place { x: number; y: number; rot: number; scale: number; sx?: number }
interface HeadDef { hat: Place; face: Place; tuck?: string }
const HEADS = rig.heads as unknown as Record<string, HeadDef>, INFO = items as unknown as Record<string, { back?: boolean; front?: boolean; tuck?: boolean }>;
const [CW, CH] = rig.canvas as [number, number]; const pc = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;
const at = (p: Place, o: number[]) => ({ transform: `translate(${pc(p.x, CW)}, ${pc(p.y, CH)}) rotate(${p.rot}deg) scale(${p.scale * (p.sx ?? 1)}, ${p.scale})`, transformOrigin: `${pc(o[0]!, CW)} ${pc(o[1]!, CH)}` });
const src = (f: string) => `./art/${f}`;

const It = ({ id, at: l }: { id?: string | null; at?: 'back' | 'front' }) => (id && (!l || INFO[id]?.[l]) ? <img src={src(`items/${id}${l ? '_' + l : ''}.svg`)} alt="" draggable={false} /> : null);

/** フランク先生の着せ替え人形。下から順に: 背中側の小物 → 持ち物 → 体 → 服 → 首元 → 腕 → 袖・指先 → 頭(顔・帽子) */
export const Rig = memo(function Rig({ mood = 'smile', equip, live = true, talk = false, hop = 0 }: { mood?: FrankMood; equip?: Equip; live?: boolean; talk?: boolean; hop?: number }) {
  const E = equip ?? save.value.equip, H = HEADS[mood] ?? HEADS.smile!, tuck = !!(E.hat && INFO[E.hat]?.tuck && H.tuck); const [h, setH] = useState(false);
  useEffect(() => { if (!hop) return; setH(true); const t = setTimeout(() => setH(false), 520); return () => clearTimeout(t); }, [hop]);
  return (
    <div class={`rig ${live ? 'live' : ''} ${talk ? 'talk' : ''} ${h ? 'hop' : ''}`} style={{ '--px': pc(rig.neckPivot[0]!, CW), '--py': pc(rig.neckPivot[1]!, CH), '--ax': '64%', '--ay': '57%' }}>
      <div class="g breath">
        <It id={E.body} at="back" /><It id={E.neck} at="back" />
        <div class="g arm"><It id={E.hand} at="back" /><It id={E.hand} /></div>
        <img src={src('frank/body.webp')} alt="フランク先生" draggable={false} />
        <It id={E.body} /><It id={E.neck} />
        <img class="arm" src={src('frank/arm.webp')} alt="" draggable={false} />
        <div class="g arm"><It id={E.body} at="front" /><It id={E.hand} at="front" /></div>
        <div class="g head">
          {E.hat && INFO[E.hat]?.back && <div class="g" style={at(H.hat, rig.hatOrigin)}><It id={E.hat} at="back" /></div>}
          <img src={src(`frank/${tuck ? H.tuck : `head_${mood}.webp`}`)} alt="" draggable={false} />
          {E.face && <div class="g" style={at(H.face, rig.faceOrigin)}><It id={E.face} /></div>}
          {E.hat && <div class="g" style={at(H.hat, rig.hatOrigin)}><It id={E.hat} /></div>}
        </div>
      </div>
    </div>
  );
});

const NAMES: Record<CharId, string> = { frank: 'フランク先生', mirai: 'ミライちゃん', daisuke: 'ダイスケ先輩', kuro: 'クロさん', daniele: 'ダニエレ' };
/** 鬼の構えで話すときの名前 */
export const ONI_NAME = 'フランク先生「鬼」';
export const charName = (id: CharId) => NAMES[id];
/** 敬称を外した短い名前 */
export const shortName = (id: CharId) => NAMES[id].replace(/先生|ちゃん|先輩|さん/, '');
export const MODE_NAME: Record<string, string> = { free: 'フリー', daily: '今日の相場', replay: '復習', battle: 'バトル', stage: '授業' };
/** ふだんの表情を、「鬼」の構えに読みかえる */
const ONI: Record<string, OniPose> = { smile: 'guard', laugh: 'guard', teach: 'glare', worry: 'glare', wonder: 'shout' };
/** 丸い顔アイコン。先生は着せ替えがそのまま反映される */
export function Face({ who, mood, size = 52, talk, oni }: { who: CharId; mood?: string; size?: number; talk?: boolean; /** 「鬼」の先生。構えも選べる */ oni?: boolean | OniPose }) {
  return (
    <div class={`face ${who === 'frank' && oni ? 'oni' : ''}`} style={{ width: size, height: size }} role="img" aria-label={who === 'frank' && oni ? ONI_NAME : NAMES[who]}>
      {who === 'frank' && oni ? <img src={src(`chars/oni_${typeof oni === 'string' ? oni : ONI[mood ?? ''] ?? 'glare'}.webp`)} alt="" /> : who === 'frank' ? <div style={{ position: 'absolute', width: '152%', left: '-29%', top: '5%' }}><Rig mood={(mood ?? 'smile') as FrankMood} live={false} talk={talk} /></div> : <img src={src(`chars/${who}_${mood ?? 'normal'}.webp`)} alt="" />}
    </div>
  );
}
/** 1文字ずつ出るセリフ */
export function Typed({ text, speed = 26, onDone, skip }: { text: string; speed?: number; onDone?: () => void; skip?: number }) {
  const [n, setN] = useState(0), done = useRef(false);
  useEffect(() => { done.current = false; setN(0); let k = 0; const t = setInterval(() => { k++; setN(k); if (k >= text.length) { clearInterval(t); if (!done.current) { done.current = true; onDone?.(); } } }, speed); return () => clearInterval(t); }, [text]);
  useEffect(() => { if (skip) { setN(999); if (!done.current) { done.current = true; onDone?.(); } } }, [skip]);
  return <span aria-label={text}><span aria-hidden="true">{text.slice(0, n)}<span style={{ opacity: 0 }}>{text.slice(n)}</span></span></span>;
}
export function Say({ who, mood, text, size = 48, me, oni }: { who: CharId; mood?: string; text: string; size?: number; me?: boolean; oni?: boolean | OniPose }) {
  return <div class={`talk ${me ? 'me' : ''}`}><Face who={who} mood={mood} size={size} oni={oni} /><div class={`say grow ${me ? '' : 'tail-l'}`}><b class="who">{who === 'frank' && oni ? ONI_NAME : NAMES[who]}</b>{text}</div></div>;
}
