import { useEffect, useState } from 'preact/hooks';
import { battleOf, STARE } from '../../content/battles';
import { sumPoints } from '../../engine/battle';
import { save } from '../../game/store';
import { Aura, preload, Puppet } from '../components/Puppet';
import { Icon } from '../components/ui';
import { buzz, sfx } from '../lib/audio';
import { signed } from '../lib/fmt';
import { Eyes } from './Cine';
import { Embers, Mist } from './Story';

/** ダニエレとの5日目。折り返しを過ぎた朝だけの、長いにらみ合い。時計 → 目元と、今の差を見たひとこと → いつもの場面。押すと次へ進む */
function Stare({ lead, then }: { lead: number; then: () => void }) {
  const [i, setI] = useState(0), next = () => (i ? then() : setI(1));
  useEffect(() => { preload(['dan_normal', 'dan_side', 'dan_watch']); sfx(i ? 'toll' : 'tick'); if (i) buzz([40]); const t = setTimeout(next, i ? 2900 : 2100); return () => clearTimeout(t); }, [i]);
  return <div class="screen cine daniele stare" onClick={next} role="group" aria-label="ダニエレとのにらみ合い">{i ? <><Mist /><Eyes n="dan_normal" x={0.515} y={0.45} k={1.8} /><p class="stareq" aria-live="polite">{STARE[lead > 0 ? 'ahead' : lead < 0 ? 'behind' : 'even']}</p></> : <><div class="ticking"><img src="./art/foe/dan_watch.webp" alt="" /></div><p class="say0" aria-live="polite">残り、三日。</p></>}</div>;
}
/** その日の勝負の前の、にらみ合い。ダニエレとの5日目だけは、特別な場面から入る */
export function Versus({ k, then }: { k: 'oni' | 'daniele'; then: () => void }) {
  const R = save.value.battle.cur, [stare, setStare] = useState(k === 'daniele' && R?.me.length === 4);
  return stare ? <Stare lead={sumPoints(R!.me) - sumPoints(R!.foe)} then={() => setStare(false)} /> : <Clash k={k} then={then} />;
}
/** 毎日の短い場面。2.4秒たつか、押すと始まる */
function Clash({ k, then }: { k: 'oni' | 'daniele'; then: () => void }) {
  const B = battleOf(k), R = save.value.battle.cur, me = R?.me ?? [], foe = R?.foe ?? [], n = me.length, a = sumPoints(me), b = sumPoints(foe), last = n >= B.days - 1, oni = k === 'oni', name = oni ? '鬼' : 'ダニエレ';
  useEffect(() => { preload([oni ? 'oni_side' : 'dan_side']); sfx('taiko'); const x = setTimeout(() => { sfx(last ? 'slam' : 'taiko'); buzz([30, 30, 60]); }, 480), t = setTimeout(then, 2400); return () => { clearTimeout(x); clearTimeout(t); }; }, []);
  return <div class={`screen versus ${k}`} onClick={then} role="group" aria-label={`${B.name}との${n + 1}日目`}>{oni ? <Embers n={12} /> : <Mist />}
    <div class="vsx foe"><div class="fig">{oni && <Aura />}<Puppet n={oni ? 'oni_side' : 'dan_side'} flip /></div><div class="t"><b>{name}</b>{n > 0 && <span class="num">{signed(b)}円</span>}</div></div>
    <div class="vsx me"><div class="paw"><Icon n="paw" /></div><div class="t"><b>君</b>{n > 0 && <span class="num">{signed(a)}円</span>}</div></div>
    <div class="slash" /><div class="d"><small class="num">全{B.days}日</small><b class="num">{last ? '最終日' : `${n + 1}日目`}</b><em>{!n ? 'ここから、始まる' : a === b ? 'ぴったり同点' : <>{a > b ? '君' : name}が <i class="num">{Math.abs(a - b).toLocaleString()}</i>円 前にいる</>}</em></div></div>;
}
