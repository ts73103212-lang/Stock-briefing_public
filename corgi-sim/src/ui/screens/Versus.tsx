import { useEffect } from 'preact/hooks';
import { battleOf } from '../../content/battles';
import { sumPoints } from '../../engine/battle';
import { save } from '../../game/store';
import { Aura, preload, Puppet } from '../components/Puppet';
import { Icon } from '../components/ui';
import { buzz, sfx } from '../lib/audio';
import { signed } from '../lib/fmt';
import { Embers, Mist } from './Story';

/** その日の勝負の前の、短いにらみ合い。2.4秒たつか、押すと始まる */
export function Versus({ k, then }: { k: 'oni' | 'daniele'; then: () => void }) {
  const B = battleOf(k), R = save.value.battle.cur, me = R?.me ?? [], foe = R?.foe ?? [], n = me.length, a = sumPoints(me), b = sumPoints(foe), last = n >= B.days - 1, oni = k === 'oni', name = oni ? '鬼' : 'ダニエレ';
  useEffect(() => { preload([oni ? 'oni_side' : 'dan_side']); sfx('taiko'); const x = setTimeout(() => { sfx(last ? 'slam' : 'taiko'); buzz([30, 30, 60]); }, 480), t = setTimeout(then, 2400); return () => { clearTimeout(x); clearTimeout(t); }; }, []);
  return <div class={`screen versus ${k}`} onClick={then} role="group" aria-label={`${B.name}との${n + 1}日目`}>{oni ? <Embers n={12} /> : <Mist />}
    <div class="vsx foe"><div class="fig">{oni && <Aura />}<Puppet n={oni ? 'oni_side' : 'dan_side'} flip /></div><div class="t"><b>{name}</b>{n > 0 && <span class="num">{signed(b)}円</span>}</div></div>
    <div class="vsx me"><div class="paw"><Icon n="paw" /></div><div class="t"><b>君</b>{n > 0 && <span class="num">{signed(a)}円</span>}</div></div>
    <div class="slash" /><div class="d"><small class="num">全{B.days}日</small><b class="num">{last ? '最終日' : `${n + 1}日目`}</b><em>{!n ? 'ここから、始まる' : a === b ? 'ぴったり同点' : <>{a > b ? '君' : name}が <i class="num">{Math.abs(a - b).toLocaleString()}</i>円 前にいる</>}</em></div></div>;
}
