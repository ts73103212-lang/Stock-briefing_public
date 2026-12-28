import { useEffect, useState } from 'preact/hooks';
import { battleOf } from '../../content/battles';
import { KING } from '../../content/titles';
import { save } from '../../game/store';
import { Rig } from '../components/Frank';
import { OniFig, preload, Puppet, type Pose } from '../components/Puppet';
import { Btn, Guilloche, Icon } from '../components/ui';
import { buzz, scene, sfx, type Sfx } from '../lib/audio';
import { confetti, motionOK, sparks } from '../lib/fx';
import { man, signed } from '../lib/fmt';
import type { CineKey } from '../nav';
import { Embers, Mist } from './Story';

/** 王冠。ホームや記録の小さな印とは別に、戴冠の場面で大きく見せる */
export const Crown = ({ size = 160 }: { size?: number }) => <svg class="crownart" width={size} height={size * 0.74} viewBox="0 0 200 148" aria-hidden="true"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6cf" /><stop offset=".45" stop-color="#f0c75c" /><stop offset="1" stop-color="#9a6a1c" /></linearGradient><radialGradient id="cr" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ff9aa8" /><stop offset=".5" stop-color="#c81f3e" /><stop offset="1" stop-color="#5c0819" /></radialGradient><radialGradient id="cb" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#d7ecff" /><stop offset=".5" stop-color="#4f8fe0" /><stop offset="1" stop-color="#14305f" /></radialGradient></defs>
  <path d="M22 116 8 42l44 34L74 22l26 48 26-48 22 54 44-34-14 74Z" fill="url(#cg)" stroke="#6b4610" stroke-width="2.5" stroke-linejoin="round" /><path d="M30 104 22 60l34 26 19-45 25 46 25-46 19 45 34-26-8 44Z" fill="#fff8" opacity=".35" /><rect x="18" y="110" width="164" height="28" rx="8" fill="url(#cg)" stroke="#6b4610" stroke-width="2.5" /><path d="M24 117h152" stroke="#fff6cf" stroke-width="2" opacity=".8" />
  {([[8, 40], [74, 20], [126, 20], [192, 40]] as const).map(([x, y]) => <circle key={x} cx={x} cy={y} r="8" fill="url(#cg)" stroke="#6b4610" stroke-width="2" />)}<circle cx="100" cy="124" r="10" fill="url(#cr)" stroke="#6b4610" stroke-width="2" />{[52, 148].map(x => <circle key={x} cx={x} cy="124" r="7.5" fill="url(#cb)" stroke="#6b4610" stroke-width="2" />)}</svg>;

/** 場面の区切り。ms がたつか、押すと次へ。最後の区切りは、押すまで待つ */
interface Beat { ms: number; s?: Sfx[]; bgm?: Track; /** 曲を始めるまでの間。効果音と重ねないため */ after?: number; shake?: boolean; party?: boolean }
type Track = Parameters<typeof scene>[0];
const BEATS: Record<CineKey, Beat[]> = {
  frank: [{ ms: 1500, s: ['paper'] }, { ms: 5200, s: ['paper'] }, { ms: 1600, s: ['rise'] }, { ms: 0, s: ['fanfare'], bgm: 'frank', after: 3200, party: true }],
  oni: [{ ms: 2700 }, { ms: 1000, s: ['taiko'] }, { ms: 1100, s: ['taiko'] }, { ms: 1300, s: ['taiko'] }, { ms: 0, s: ['slam', 'thunder'], bgm: 'oni', shake: true }],
  daniele: [{ ms: 3000, s: ['toll'] }, { ms: 3000, s: ['toll'] }, { ms: 1900, s: ['thunder'], shake: true }, { ms: 2300, s: ['tick'] }, { ms: 1400, s: ['toll'] }, { ms: 0, s: ['slam', 'thunder'], bgm: 'daniele', shake: true }],
  crown: [{ ms: 3400, s: ['toll'] }, { ms: 1800, s: ['rise'] }, { ms: 2600, s: ['shine'] }, { ms: 7500, bgm: 'crown', party: true }, { ms: 0, s: ['shine'] }],
};
const P = (n: string) => `./art/${n}.webp`;
/** 目元だけを映す、横長の帯。閉じた目が、ひらく */
export function Eyes({ n, x, y, k }: { n: Pose; /** 目の中心と、帯の幅に対する絵の幅 */ x: number; y: number; k: number }) { const [shut, set] = useState(motionOK()); useEffect(() => { const t = setTimeout(() => set(false), 420); return () => clearTimeout(t); }, []); return <div class="eyes"><div style={{ width: `${k * 100}%`, left: `${50 - x * k * 100}%`, top: '50%', transform: `translateY(${-y * 100}%)` }}><Puppet n={n} shut={shut} /></div></div>; }
/** 名札。称号・名前・勝負の中身 */
const Plate = ({ k, tag }: { k: 'frank' | 'oni' | 'daniele'; tag?: string }) => { const B = battleOf(k); return <div class="plate"><span class="t">{B.title}</span><h1>{k === 'oni' ? <>フランク先生<b>「鬼」</b></> : B.name}</h1><span class="d num">{B.days}日勝負<i />{B.stocks}銘柄<i />持ち金{man(B.money!.capital)}{B.leverage > 1 && <><i />信用2倍</>}</span>{tag && <p>{tag}</p>}</div>; };

/**
 * 特別な場面。フランク先生・鬼・ダニエレとの最初の対戦の幕開けと、ダニエレに勝ったあとの戴冠。
 * 光の点滅は1秒に3回を超えないようにしている。「演出」を切っているときは、動きも光もなく、絵だけが切り替わる。
 */
export function Cine({ k, then, cta }: { k: CineKey; then: () => void; cta?: string }) {
  const B = BEATS[k], [i, setI] = useState(0), b = B[i]!, last = i >= B.length - 1, next = () => { if (!last) setI(i + 1); };
  useEffect(() => preload(k === 'oni' ? ['oni_front', 'oni_aura', 'oni_glare'] : k === 'daniele' ? ['dan_front', 'dan_q34', 'dan_normal', 'dan_watch'] : []), []);
  useEffect(() => { b.s?.forEach(sfx); if (i === 0) scene(null); const mu = b.bgm && setTimeout(() => scene(b.bgm!), b.after ?? 0); if (b.shake) buzz([40, 30, 90]); if (b.party) { confetti(k === 'crown' ? 160 : 70); sparks(innerWidth / 2, innerHeight * 0.4, 26); } const t = b.ms ? setTimeout(next, b.ms) : 0; return () => { clearTimeout(t); if (mu) clearTimeout(mu); }; }, [i]);
  const C = save.value.battle.crown, at = (n: number) => i >= n, only = (n: number) => i === n;
  return <div class={`screen cine ${k} b${i} ${b.shake ? 'shake' : ''}`} onClick={next} role="group" aria-label={{ frank: '先生からの手紙', oni: '「鬼」があらわれる', daniele: 'ダニエレがあらわれる', crown: '戴冠' }[k]}>
    {k === 'frank' && <><img class="bg" src={P('rooms/room_study_evening')} alt="" /><div class="cveil" />{at(3) && <><div class="rays" /><div class="halo" /><img class="hero-in" src={P('frank/stand34')} alt="フランク先生" /><Plate k="frank" /></>}
      {!at(3) && <div class={`letter ${at(1) ? 'open' : ''} ${at(2) ? 'gone' : ''}`}><div class="seal-w"><Icon n="paw" /></div>{at(1) && <div class="ink" aria-live="polite">{['きみへ。', '授業は、もうおしまい。', '今日は先生ではなく、', 'ひとりの相手として、', '君を待っています。'].map((t, n) => <p key={t} style={{ animationDelay: `${0.35 + n * 0.7}s` }}>{t}</p>)}<p class="sig" style={{ animationDelay: '4s' }}>フランク</p></div>}</div>}</>}
    {k === 'oni' && <>{only(0) && <><div class="lastsmile"><Rig mood="smile" /></div><p class="say0" aria-live="polite">先生が、<br />笑うのをやめた。</p></>}{(only(1) || only(2)) && <div class="loom"><OniFig veil={1} open={i - 1} rate={4} /></div>}{only(3) && <Eyes n="oni_glare" x={0.623} y={0.4} k={1.9} />}
      {at(4) && <><div class="big-k" aria-hidden="true">鬼</div><Embers /><div class="hero-in"><OniFig label="フランク先生「鬼」" rate={5} /></div><div class="bolt" /><Plate k="oni" tag="君が前に出るほど、強くなる。" /></>}</>}
    {k === 'daniele' && <><img class="bg" src={P('rooms/room_sky')} alt="" /><div class="cveil" />{only(0) && <p class="say0" aria-live="polite">頂に、椅子がひとつ。</p>}{only(1) && <p class="say0" aria-live="polite">座りつづけた者は、<br />ただひとり。</p>}{only(2) && <><div class="loom dan"><Puppet n="dan_q34" veil={1} /></div><div class="bolt" /></>}{only(3) && <div class="ticking"><img src={P('foe/dan_watch')} alt="" /></div>}{only(4) && <Eyes n="dan_normal" x={0.515} y={0.45} k={1.8} />}
      {at(5) && <><div class="pillars">{Array.from({ length: 5 }, (_, n) => <i key={n} style={{ animationDelay: `${n * 0.12}s` }} />)}</div><Mist /><div class="hero-in"><Puppet n="dan_front" label="ダニエレ" /></div><div class="bolt" /><Plate k="daniele" tag="「ひざまずく準備は、できたか」" /></>}</>}
    {k === 'crown' && <><img class="bg" src={P('rooms/room_sky')} alt="" /><div class="cveil" />{only(0) && <p class="say0" aria-live="polite">その日、頂の椅子が、<br />はじめて空いた。</p>}{at(1) && !at(4) && <><div class="shaft" /><div class={`paw0 ${at(3) ? 'lit' : ''}`}><Icon n="paw" /></div></>}{at(2) && !at(4) && <div class={`fall ${at(3) ? 'on' : ''}`}><Crown size={170} /></div>}
      {only(3) && <><div class="rays" /><div class="crowned"><span>このゲームで、ただ一つの称号</span><h1>{KING.title}</h1></div><div class="crowd" aria-hidden="true">{['chars/mirai_stand34', 'chars/daisuke_stand34', 'frank/stand34', 'chars/kuro_stand34', 'foe/dan_q34'].map((n, x) => <img key={n} src={P(n)} alt="" style={{ animationDelay: `${x * 0.13}s` }} />)}</div></>}
      {at(4) && <div class="diploma"><div class="cert"><Guilloche size={330} lobes={18} rings={12} style={{ left: '50%', top: 0, transform: 'translateX(-50%)' }} /><Crown size={104} /><h2 class="certt">戴冠の証</h2><p class="who0">この者を</p><h1>{KING.title}</h1><p class="who0">と認める</p>{C && <><div class="tot num"><span>君<b>{signed(C.me)}円</b></span><span>ダニエレ<b>{signed(C.foe)}円</b></span></div><p class="xs t2 num">{C.d.replace(/-/g, '.')}　{C.days ?? 5}日間・5銘柄</p></>}<p class="sm q">「{KING.note}」<br /><span class="xs t2">ダニエレ・フランク</span></p></div><Btn wide icon="crown" cls="mt" onClick={e => { e.stopPropagation(); then(); }}>王冠を受けとる</Btn></div>}</>}
    <div class="st-top"><span /><Btn small kind="quiet" onClick={e => { e.stopPropagation(); then(); }}>{last ? '閉じる' : 'とばす'}<Icon n="fast" /></Btn></div>
    {last && k !== 'crown' && <div class="cine-go"><Btn wide icon="next" onClick={e => { e.stopPropagation(); then(); }}>{cta ?? (k === 'daniele' ? '席につく' : k === 'oni' ? '向かい合う' : '返事をする')}</Btn></div>}
  </div>;
}
/** 記録の画面に飾る、最高の称号 */
export function CrownCard({ again }: { again: () => void }) { const C = save.value.battle.crown; return <div class="card gilt kingc"><Crown size={92} /><div class="grow"><span class="xs">このゲームで最高の称号</span><h2 class="king">{KING.title}</h2>{C ? <span class="xs t2 num">{C.d.replace(/-/g, '.')}　{signed(C.me)}円 対 {signed(C.foe)}円</span> : <span class="xs t2">{KING.note}</span>}<button type="button" class="xs more" onClick={again}>戴冠の場面をもう一度<Icon n="next" /></button></div></div>; }
