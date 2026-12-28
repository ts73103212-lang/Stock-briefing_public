import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { FEATURE_NAME, fetchEnv, notify, save, syncSave, toasts, today, update, visit, type Toast } from '../game/store';
import { titleForLevel } from '../content/titles';
import { Btn, Confirm, Guilloche, Icon, Pic, Sheet, TermSheet } from './components/ui';
import { askStart, dropText } from './game';
import { Rig } from './components/Frank';
import { mountFx, confetti } from './lib/fx';
import { scene, sfx } from './lib/audio';
import type { Track } from './lib/bgm';
import { go, hold, play, route, term, type Route, type Tab } from './nav';
import type { IconName } from './components/icons';
import { Battle } from './screens/Battle';
import { Dojo } from './screens/Dojo';
import { Dress } from './screens/Dress';
import { Home, homeGap } from './screens/Home';
import { Academy, Achievements, Book, GradSheet, Learn, Proverbs, Terms } from './screens/Learn';
import { Market } from './screens/Market';
import { Marks, MarkSheet } from './screens/Marks';
import { Memories } from './screens/Memories';
import { Records } from './screens/Records';
import { Result } from './screens/Result';
import { Settings } from './screens/Settings';
import { Story } from './screens/Story';
import { Onboard, Title } from './screens/Title';
import { Trade } from './screens/Trade';
import { LabButton } from './lab/Lab';
import { Cine } from './screens/Cine';
import { Versus } from './screens/Versus';

export const updateReady = signal<(() => void) | null>(null);
const TABS: { n: Tab; t: string; i: IconName }[] = [{ n: 'home', t: 'ホーム', i: 'home' }, { n: 'market', t: '相場', i: 'chart' }, { n: 'learn', t: '学ぶ', i: 'book' }, { n: 'dress', t: '着せ替え', i: 'hanger' }, { n: 'records', t: '記録', i: 'trophy' }];
const BODY: Record<Exclude<Toast['t'], 'level' | 'feature' | 'mark' | 'grad'>, (x: never) => { pic: Parameters<typeof Pic>[0]['n']; a: string; b: string }> = {
  ach: (x: Extract<Toast, { t: 'ach' }>) => ({ pic: 'rankA', a: `実績「${x.a.name.replace(/「/g, '『').replace(/」/g, '』')}」`, b: `${x.a.desc}　骨コイン+${x.a.bones}` }), mission: (x: Extract<Toast, { t: 'mission' }>) => ({ pic: 'ticket', a: 'ミッション達成', b: `${x.m.text}　骨コイン+${x.m.bones}` }), item: (x: Extract<Toast, { t: 'item' }>) => ({ pic: 'chest', a: `「${x.i.name}」をもらった`, b: '着せ替えで身につけられます' }), proverb: (x: Extract<Toast, { t: 'proverb' }>) => ({ pic: 'scrollCard', a: x.p.text, b: x.p.meaning }), info: (x: Extract<Toast, { t: 'info' }>) => ({ pic: 'bone', a: x.text, b: '' }),
};
/** お知らせを1件ずつ出す。取引中と結果画面の前半では、邪魔をしないよう待つ */
function Toasts() {
  const q = toasts.value, x = q[0], n = route.value.n, busy = n === 'trade' || n === 'story' || n === 'cine' || n === 'versus' || n === 'title' || hold.value; const next = () => { toasts.value = toasts.value.slice(1); if (!toasts.value.length && save.value.last?.t?.length) update(s => { s.last = s.last && { ...s.last, t: [] }; }); };
  useEffect(() => { if (!x || busy) return; if (x.t === 'level' || x.t === 'mark' || x.t === 'grad') { sfx('level'); confetti(x.t === 'grad' ? 160 : 80); return; } if (x.t === 'feature') { sfx('level'); return; } sfx('coin'); const t = setTimeout(next, 2900); return () => clearTimeout(t); }, [x, busy]);
  if (!x || busy) return null;
  if (x.t === 'level') { const a = titleForLevel(x.from), b = titleForLevel(x.to); return <Sheet mid label="レベルアップ" onClose={next}><div class="cert" style={{ textAlign: 'center' }}><Guilloche size={300} lobes={16} rings={12} style={{ left: '50%', top: -4, transform: 'translateX(-50%)' }} /><h2 class="certt" style={{ fontSize: 21 }}>昇級証書</h2><div class="jp num" style={{ fontSize: 58 }}><small>Lv </small>{x.to}</div>{a.title !== b.title ? <><p class="sm t2">新しい称号</p><h2 style={{ fontSize: 25 }}>{b.title}</h2><p class="sm">{b.note}</p></> : <p class="sm t2">{b.title}</p>}<div style={{ height: 150, width: 120, margin: '4px auto 0' }}><Rig mood="laugh" hop={1} /></div><p class="sm">骨コイン <b class="num">+{60 * (x.to - x.from)}</b></p></div><Btn wide cls="mt" onClick={next}>ありがとう、先生</Btn></Sheet>; }
  if (x.t === 'mark') return <MarkSheet key={x.m.yen} x={x} next={next} />; if (x.t === 'grad') return <GradSheet yen={x.yen} next={next} />;
  if (x.t === 'feature') { const F = FEATURE_NAME[x.f]; return <Sheet mid label="新しい機能" onClose={next}><div style={{ textAlign: 'center' }}><Pic n="chest" s={92} /><p class="sm gold">新しい機能が開きました</p><h2 style={{ fontSize: 24 }}>{F.name}</h2><p class="t2" style={{ margin: '4px 0 16px' }}>{F.desc}</p><Btn wide onClick={next}>わかった</Btn></div></Sheet>; }
  const z = BODY[x.t](x as never); return <button type="button" class="toast" key={`${z.a}${q.length}`} onClick={next} aria-live="polite"><Pic n={z.pic} /><span class="grow" style={{ lineHeight: 1.45 }}><b style={{ display: 'block' }}>{z.a}</b>{z.b && <span class="xs t2">{z.b}</span>}</span></button>;
}
/** 場面ごとの曲 */
const TRACK: Partial<Record<string, Track>> = { kuro: 'kuro', frank: 'frank', oni: 'oni', daniele: 'daniele' };
const trackOf = (r: Route): Track | null => { const foe = play.s?.init.battle?.key; return r.n === 'title' || r.n === 'cine' ? null : r.n === 'versus' ? r.k : r.n === 'story' ? (r.bgm === undefined ? 'talk' : r.bgm) : r.n === 'trade' ? (foe ? TRACK[foe] ?? 'battle' : 'trade') : r.n === 'result' ? 'result' : r.n === 'dojo' ? 'trade' : 'home'; };
export function App() {
  const r = route.value, tab = TABS.some(t => t.n === r.n); const [, tick] = useState(0);
  useEffect(() => {
    let day = today(); const f = () => { if (document.hidden) return; syncSave(); const v = visit(); if (v) { homeGap.v = v.days; notify({ t: 'info', text: `おかえりなさい！ 来訪ボーナス 骨コイン+${v.bonus}` }); } if (day !== today()) { day = today(); void fetchEnv(); } tick(Date.now()); };
    // 開いたまま日付が変わったときも、ミッションと地合いを入れ替える
    const mid = setInterval(() => { if (day !== today()) f(); }, 30000), other = (e: StorageEvent) => { if (e.key === null || e.key.startsWith('corgi-sim/')) syncSave(); };
    document.addEventListener('visibilitychange', f); addEventListener('storage', other); return () => { clearInterval(mid); document.removeEventListener('visibilitychange', f); removeEventListener('storage', other); };
  }, []);
  useEffect(() => { if (r.n !== 'cine') scene(trackOf(r)); }, [r]); // 特別な場面は、場面の中で曲を切り替える
  const c = save.value.settings; useEffect(() => { document.documentElement.dataset.colors = c.colors; document.documentElement.dataset.motion = c.motion ? 'on' : 'off'; }, [c.colors, c.motion]);
  const page = r.n === 'title' ? <Title /> : r.n === 'onboard' ? <Onboard /> : r.n === 'home' ? <Home /> : r.n === 'market' ? <Market /> : r.n === 'learn' ? <Learn /> : r.n === 'dress' ? <Dress /> : r.n === 'records' ? <Records /> : r.n === 'settings' ? <Settings /> : r.n === 'academy' ? <Academy chapter={r.chapter} key={r.chapter} /> : r.n === 'battle' ? <Battle /> : r.n === 'dojo' ? <Dojo /> : r.n === 'book' ? <Book open={r.open} /> : r.n === 'terms' ? <Terms /> : r.n === 'proverbs' ? <Proverbs /> : r.n === 'achievements' ? <Achievements /> : r.n === 'marks' ? <Marks /> : r.n === 'memories' ? <Memories /> : r.n === 'versus' ? <Versus k={r.k} then={r.then} /> : r.n === 'cine' ? <Cine key={r.k} k={r.k} then={r.then} cta={r.cta} /> : r.n === 'story' ? <Story key={r.title} title={r.title} lines={r.lines} room={r.room} then={r.then} /> : r.n === 'trade' ? <Trade /> : <Result />;
  const newItem = false, mis = save.value.missions; const dots: Partial<Record<Tab, boolean>> = { home: !!mis.ids.length && mis.claimed.length < mis.ids.length && !save.value.records.length, dress: newItem };
  return <>{page}{/* ほかのボタンに重ならないよう、画面とメニューの間に置く */}{updateReady.value && tab && <button type="button" class="upd" onClick={() => updateReady.value?.()}><Icon n="download" cls="gold" /><span class="grow"><b>新しい版があります</b><span class="xs t2">押すと更新します。記録はそのままです</span></span><Icon n="next" /></button>}{tab && <nav class="tabs" aria-label="メニュー">{TABS.map(t => <button type="button" key={t.n} aria-current={r.n === t.n ? 'page' : undefined} onClick={() => { if (r.n !== t.n) { sfx('tab'); go({ n: t.n }); } }}><Icon n={t.i} />{t.t}{dots[t.n] && <i class="dot" />}</button>)}</nav>}
    {/* 確認用の版だけ。ふつうの版では、組み立てのときに消える */}{import.meta.env.MODE === 'lab' && <LabButton />}<Toasts />{askStart.value && <Confirm a={{ title: '中断中の相場があります', text: dropText(), ok: '新しく始める', cancel: '戻る', on: askStart.value }} close={() => (askStart.value = null)} />}{term.value && <div style={{ position: 'fixed', inset: 0, zIndex: 70 }}><TermSheet /></div>}<canvas class="fx" ref={mountFx} aria-hidden="true" /></>;
}
