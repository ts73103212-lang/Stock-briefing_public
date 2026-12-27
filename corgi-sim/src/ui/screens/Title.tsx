import { useState } from 'preact/hooks';
import { OPENING, SEATED } from '../../content/stories';
import type { Experience } from '../../game/save';
import { onboard, save, visit } from '../../game/store';
import { offer } from '../../game/keep';
import { Rig, Say } from '../components/Frank';
import { flipFull, HomeGuide, OfferSheet, RestoreSheet } from '../components/Keep';
import { Btn, Icon } from '../components/ui';
import { sfx, startMusic } from '../lib/audio';
import { canFull, full, OS, setFull, standalone } from '../lib/device';
import { go } from '../nav';
import type { IconName } from '../components/icons';

export function Title() {
  const s = save.value, [w, setW] = useState<'' | 'in' | 'home'>(''), side = (f: () => void) => (e: MouseEvent) => { e.stopPropagation(); sfx('tap'); f(); };
  const start = () => { sfx('woof'); startMusic(); if (s.settings.full && !full.value) void setFull(true); if (s.onboarded) { visit(); go({ n: 'home' }); } else go({ n: 'story', title: '相場アカデミーへ', lines: OPENING, room: 'room_study_evening', then: () => go({ n: 'onboard' }) }); };
  return <><div class="screen titlepg" onClick={start}><img class="bg" src="./art/rooms/title.webp" alt="" /><div class="shade" /><div class="logo"><img class="em" src="./art/emblem.svg" alt="" /><h1>コーギー先生の<br />株取引シミュレーター</h1><p>遊んでいるうちに、相場が見えてくる</p></div>
    <div class="troupe"><img class="side k" src="./art/chars/kuro_stand34.webp" alt="クロさん" /><img class="side mi" src="./art/chars/mirai_stand34.webp" alt="ミライちゃん" /><Rig mood="laugh" /><img class="side d" src="./art/chars/daisuke_stand34.webp" alt="ダイスケ先輩" /></div>
    <div class="start"><Btn wide sound={null}>{s.onboarded ? '相場アカデミーに入る' : 'はじめる'}</Btn>
      <div class="sidebtn">{canFull && !standalone() && <button type="button" onClick={side(() => void flipFull())}><Icon n="expand" />{full.value ? '全画面をやめる' : '全画面'}</button>}{OS !== 'pc' && !standalone() && <button type="button" onClick={side(() => setW('home'))}><Icon n="home" />ホーム画面に置く</button>}{!s.onboarded && <button type="button" onClick={side(() => setW('in'))}><Icon n="replay" />続きのコード</button>}</div>
      <p class="xs t2" style={{ textAlign: 'center' }}>仮想のお金と架空の会社で遊ぶゲームです。<br />投資の勧誘や助言ではありません。</p></div></div>
    {w === 'home' && <HomeGuide close={() => setW('')} />}{w === 'in' && <RestoreSheet close={() => setW('')} />}{!w && !s.onboarded && offer.value && <OfferSheet />}</>;
}
const OPT: { v: Experience; icon: IconName; t: string; d: string }[] = [{ v: 'new', icon: 'paw', t: '株は初めて', d: 'ローソク足の読み方から、一歩ずつ。使える機能も少しずつ増えます。' }, { v: 'some', icon: 'candles', t: '少しやったことがある', d: 'フリートレード、指値、分析ツールを最初から使えます。' }, { v: 'pro', icon: 'crown', t: 'ふだんから取引している', d: '空売りや信用2倍、板、3銘柄同時も最初から使えます。' }];
export function Onboard() {
  const [v, setV] = useState<Experience>('new');
  return <div class="screen"><img class="bg" src="./art/rooms/room_study_evening.webp" alt="" style={{ opacity: 0.28 }} /><div class="scroll" style={{ position: 'relative' }}><div class="wrap onb"><div class="onbrig"><div style={{ height: '100%', aspectRatio: '4/5' }}><Rig mood="wonder" /></div></div><Say who="frank" mood="wonder" text="君に合わせた席を用意するよ。株の経験はどのくらい？" />
    <div class="opts">{OPT.map(o => <button type="button" key={o.v} class={`card ${v === o.v ? 'gilt' : ''}`} style={v === o.v ? { boxShadow: '0 0 0 2px var(--gold)' } : {}} aria-pressed={v === o.v} onClick={() => { sfx('tab'); setV(o.v); }}><div class="row" style={{ gap: 14 }}><span class="gold" style={{ fontSize: 24 }}><Icon n={o.icon} /></span><div class="grow"><b style={{ fontSize: 17 }}>{o.t}</b><div class="sm t2">{o.d}</div></div>{v === o.v && <Icon n="check" cls="gold" />}</div></button>)}</div>
    <p class="xs t3">あとから設定で変えることもできます。どれを選んでも、はじめに短い準備運動（0章）があります。</p></div></div>
    {/* 小さい画面でも必ず見えるよう、決定は下に固定する */}<div class="foot"><Btn wide onClick={() => { onboard(v); go({ n: 'story', title: '君の席', lines: SEATED[v], room: 'room_study_evening', then: () => go({ n: 'home' }), back: () => go({ n: 'home' }) }); }}>この席にすわる</Btn></div></div>;
}
