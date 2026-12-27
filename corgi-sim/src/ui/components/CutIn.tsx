import { Puppet, type Act, type Pose } from './Puppet';

/** 売買の途中の割り込み。チャートの上に帯を1本だけ出し、押す操作はじゃましない */
export function CutIn({ pose, text }: { pose: string; text: string }) {
  const act = pose.split('_')[1]!, oni = pose.startsWith('oni'); return <div class={`cutin ${oni ? 'oni' : 'dan'}`} role="status"><div class="band"><div class="who"><Puppet n={pose as Pose} act={(act === 'laugh' || act === 'rage' ? act : 'calm') as Act} talk /></div><p>{text.split(/(?<=[。、])/).map(t => <span class="nb" key={t}>{t}</span>)}</p></div></div>;
}
