import { useState } from 'preact/hooks';
import { SECTORS } from '../../content/companies';
import { SEASONS, SEASON_YEARS, seasonOf } from '../../content/seasons';
import { today } from '../../game/store';
import { sfx } from '../lib/audio';

/** 月ごとの「クセ」。棒を押すと、ほかの月も読める */
export function SeasonCard() {
  const now = seasonOf(today()).month, [m, setM] = useState(now), S = SEASONS[m - 1]!, top = 24;
  return <div class="season"><h2 style={{ fontSize: 15 }}>季節のクセ（アノマリー）</h2>
    <div class="row" style={{ alignItems: 'baseline', gap: 8, marginTop: 4 }}><b class="gold" style={{ fontSize: 17 }}>{m}月「{S.name}」</b>{m === now && <span class="xs t3">いま</span>}</div><p class="sm">{S.saying}</p>
    <div class="xs t2" style={{ marginTop: 8 }}>日経平均が上がった年の数（1996〜2025年の{SEASON_YEARS}年）</div>
    <div class="sbars" role="group" aria-label="月ごとの、日経平均が上がった年の数">{SEASONS.map(x => <button type="button" key={x.month} aria-pressed={x.month === m} aria-label={`${x.month}月 ${SEASON_YEARS}年のうち${x.up}年で上昇`} onClick={() => { sfx('tab'); setM(x.month); }}><span class="bx">{x.month === m && <span class="num">{x.up}</span>}<i style={{ height: `${(x.up / top) * 100}%` }} /></span><span class="num mo">{x.month}</span></button>)}<span class="half" style={{ bottom: `calc(20px + (100% - 38px) * ${SEASON_YEARS / 2 / top})` }}><span class="num">{SEASON_YEARS / 2}</span></span></div>
    <p class="sm t2">{S.fact}<span style={{ whiteSpace: 'nowrap' }}>（平均 {S.avg > 0 ? '+' : '−'}{Math.abs(S.avg).toFixed(1)}%）</span></p><p class="xs t3" style={{ marginTop: 4 }}>話題になりやすい業種: {S.hot.map(k => SECTORS[k].short).join('・')}（ゲームの設定）。過去のクセは、これからの約束ではありません。</p></div>;
}
