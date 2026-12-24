import { useEffect, useRef, useState } from 'preact/hooks';
import { GREETINGS, HOME_TALK, PET_LINES } from '../../content/lines';
import { BOND_STORIES } from '../../content/stories';
import { titleForLevel } from '../../content/titles';
import type { CharId, FrankMood, Line } from '../../content/types';
import { VOL_LABEL } from '../../engine/env';
import { dailyOpen, env, grantItem, level, missions, needsRescue, nextStage, pet, rescue, save, today, update } from '../../game/store';
import { charName, Rig, Typed } from '../components/Frank';
import { Bones, Btn, Confirm, IBtn, Icon, Pic, Sheet, type Ask } from '../components/ui';
import { reopenLast, resumeSession } from '../game';
import { sfx, buzz } from '../lib/audio';
import { hearts } from '../lib/fx';
import { man, pick } from '../lib/fmt';
import { go } from '../nav';

const hour = () => new Date().getHours();
export const roomSrc = (id: string | null | undefined) => { const r = id ?? 'room_study', h = hour(); return `./art/rooms/${r === 'room_study' && h >= 6 && h < 16 ? 'room_study_day' : r === 'room_study' && h >= 16 && h < 19 ? 'room_study_evening' : r}.webp`; };
const greet = (gap: number): Line => { const h = hour(); return pick(gap >= 7 ? GREETINGS.back7 : gap >= 3 ? GREETINGS.back3 : gap >= 2 && Math.random() < 0.5 ? GREETINGS.back1 : h < 11 && h >= 4 ? GREETINGS.morning : h < 17 && h >= 11 ? GREETINGS.day : h < 22 && h >= 17 ? GREETINGS.evening : GREETINGS.night); };
export const homeGap = { v: 1 };
const BUD: Record<Exclude<CharId, 'frank'>, string> = { mirai: 'mirai_stand34', daisuke: 'daisuke_stand34', kuro: 'kuro_stand34' };

export function Home() {
  const s = save.value, L = level.value, T = titleForLevel(L.level), st = nextStage.value, E = env.value, ms = missions.value, doneN = ms.filter(m => m.done).length, dd = s.daily.date === today();
  const [line, setLine] = useState<Line>(() => greet(homeGap.v)), last = useRef<Exclude<CharId, 'frank'>>((['mirai', 'daisuke', 'kuro'] as const)[(new Date().getDate() + s.records.length) % 3]!); if (line.who !== 'frank') last.current = line.who; const buddy = last.current; const [talk, setTalk] = useState(true), [hop, setHop] = useState(0), [mis, setMis] = useState(false), [ask, setAsk] = useState<Ask | null>(null), box = useRef<HTMLDivElement>(null);
  const story = BOND_STORIES.find(b => s.bond >= b.bond && !s.stories.includes(b.bond));
  const say = (l: Line) => { setTalk(true); setLine(l); }; const chat = (who?: CharId) => { const p = HOME_TALK.filter(l => (!who || l.who === who) && l.text !== line.text); if (p.length) say(pick(p)); };
  const stroke = (e: MouseEvent) => { const first = pet(); setHop(hop + 1); buzz([10, 40, 10]); sfx(Math.random() < 0.3 || first ? 'woof' : 'calm'); hearts(e.clientX || innerWidth / 2, e.clientY || innerHeight / 2, first ? 14 : 6); say(pick(PET_LINES)); };
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) chat(); }, 16000); return () => clearInterval(t); }, []);
  const main = s.active ? { t: '続きから', h: '中断した相場に戻る', d: `${s.active.init.cfg.code}`, on: () => resumeSession(s.active!) } : s.last ? { t: '前回の相場', h: '解説の続きを読む', d: '先生が、まだ話し足りないみたいです', on: reopenLast } : st && (s.exp === 'new' || dd || st.chapter <= 1) ? { t: '今日の授業', h: `${st.id} ${st.title}`, d: st.teach, on: () => go({ n: 'academy', chapter: st.chapter }) } : dailyOpen() && s.features.includes('daily') ? { t: '今日の相場', h: '日替わりの相場に挑む', d: '同じ日付なら、いつ始めても同じ相場です', on: () => go({ n: 'market' }) } : { t: '相場に出る', h: 'フリートレード', d: '好きな銘柄と難易度で', on: () => go({ n: 'market' }) };
  return <div class="screen home"><img class="bg" src={roomSrc(s.equip.room)} alt="" /><div class="shade" />
    <header class="bar"><button type="button" class="lv" onClick={() => go({ n: 'records' })} aria-label={`レベル${L.level} ${T.title}`}><span class="rk"><svg viewBox="0 0 42 42"><circle cx="21" cy="21" r="18.5" fill="none" stroke="#24407a" stroke-width="3.5" /><circle cx="21" cy="21" r="18.5" fill="none" stroke="#e8c871" stroke-width="3.5" stroke-linecap="round" pathLength="100" stroke-dasharray={`${(L.into / L.need) * 100} 100`} transform="rotate(-90 21 21)" /></svg>{L.level}</span><span style={{ minWidth: 0 }}><b class="clip">{T.title}</b><span class="xs t2 num">{man(s.account)}</span></span></button><span class="grow" /><Bones /><IBtn n="settings" label="設定" onClick={() => go({ n: 'settings' })} /></header>
    <div class="stagebox" ref={box}><div class="bub"><button type="button" class="say tail-b" style={{ width: '100%', '--tx': line.who === 'frank' ? '45%' : '82%' }} onClick={() => chat()} aria-live="polite"><b class="who">{charName(line.who)}</b><Typed key={line.text} text={line.text} onDone={() => setTalk(false)} /></button></div>
      <button type="button" class="hero" onClick={stroke} aria-label="フランク先生をなでる"><Rig mood={line.who === 'frank' ? (line.mood as FrankMood) : 'smile'} talk={talk && line.who === 'frank'} hop={hop} /></button><img class={`buddy ${buddy}`} key={buddy} src={`./art/chars/${BUD[buddy]}.webp`} alt={charName(buddy)} onClick={() => { sfx('tap'); chat(buddy); }} style={line.who === buddy ? { translate: '0 -3%' } : {}} /></div>
    <div class="dock"><div class="wrap">
      {needsRescue.value && !s.active && <button type="button" class="mini" style={{ borderColor: 'var(--gold)' }} onClick={() => setAsk({ title: '再起プログラム', text: '口座が90万円を下回りました。フランク先生の奨学金で、元手を300万円に戻せます。成長の記録や図鑑はそのままです。だれでも一度は通る道。大事なのは、小さく負けて、長く続けること。', ok: '再起する', on: () => { rescue(); sfx('level'); } })}><Pic n="chest" s={38} /><div class="grow"><b>再起プログラムが使えます</b><span class="xs t2">先生の奨学金で、もう一度300万円から</span></div><Icon n="next" /></button>}
      {story && <button type="button" class="mini" style={{ borderColor: '#ff8fa3aa' }} onClick={() => go({ n: 'story', title: story.title, lines: story.lines, room: (s.equip.room ?? 'room_study'), then: () => { update(z => { z.stories = [...z.stories, story.bond]; if (story.bond === 30) grantItem(z, 'neck_scarf'); z.bones += 30; }, true); go({ n: 'home' }); } })}><Icon n="heart" style={{ color: '#ff8fa3', width: 30, height: 30 }} /><div class="grow"><b>先生が話したそうにしている</b><span class="xs t2">「{story.title}」</span></div><Icon n="next" /></button>}
      <div class="top"><button type="button" class="cta" onClick={() => { sfx('tap'); main.on(); }}><div class="grow"><span class="xs gold">{main.t}</span><h2 class="clip">{main.h}</h2><div class="sm t2 clip">{main.d}</div></div><span class="go"><Icon n="play" /></span></button></div>
      <div class="duo"><button type="button" class="mini" onClick={() => { sfx('tap'); setMis(true); }}><Pic n="ticket" s={36} /><div class="grow"><b>ミッション <span class="num gold">{doneN}/{ms.length}</span></b><span class="xs t2">{doneN === ms.length ? 'すべて達成！' : '達成で骨コイン'}</span></div></button><button type="button" class="mini" onClick={() => { sfx('tap'); go({ n: 'market' }); }}><Icon n={E.trend > 0 ? 'sun' : E.trend < 0 ? 'rain' : 'cloud'} style={{ width: 32, height: 32, color: 'var(--gold-hi)' }} /><div class="grow"><b class="clip">地合い: {E.label}</b><span class="xs t2">荒さは{VOL_LABEL[E.vol]}</span></div></button></div></div></div>
    {mis && <Sheet label="今日のミッション" onClose={() => setMis(false)}><div class="row"><h2 class="grow">今日のミッション</h2><span class="chip gold">全部で +100</span></div><ul class="mis" style={{ margin: '8px 0 4px' }}>{ms.map(({ m, n, done }) => <li key={m.id} class={done ? 'ok' : ''}><span class="pw"><Icon n="paw" /></span><span class="grow">{m.text}{m.need > 1 && <span class="num t3">　{n}/{m.need}</span>}</span><span class="row num gold" style={{ gap: 3 }}><Pic n="bone" s={20} />{m.bones}</span></li>)}</ul><p class="xs t3">ミッションは毎日0時に入れ替わります。どれも、上手な人がいつもやっていることです。</p><Btn wide kind="sub" onClick={() => setMis(false)}>閉じる</Btn></Sheet>}{ask && <Confirm a={ask} close={() => setAsk(null)} />}</div>;
}
