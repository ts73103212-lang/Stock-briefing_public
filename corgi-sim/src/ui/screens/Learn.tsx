import { useMemo, useState } from 'preact/hooks';
import { ACHIEVEMENTS } from '../../content/achievements';
import { GLOSSARY } from '../../content/glossary';
import { PATTERNS } from '../../content/patterns';
import { PROVERBS } from '../../content/proverbs';
import { chapterOf, CHAPTERS, PATH, STAGES } from '../../content/stages';
import { PATTERN_IDS, type GlossaryCategory, type PatternCategory, type PatternId, type Stage } from '../../content/types';
import { GRADUATE } from '../../content/stories';
import { courseOf, freeInit, newCode, nextStage, prepped, save, stageInit, stageOpen, starred, STORY_PRIZE } from '../../game/store';
import { FEATURE_NAME } from '../../game/store';
import { Rig, Say } from '../components/Frank';
import { Btn, Confirm, Count, Guilloche, Header, Icon, Meter, Pic, Sheet, Stars, type Ask } from '../components/ui';
import { dropText, guardStart, startSession } from '../game';
import { sfx } from '../lib/audio';
import { man, signed, tone } from '../lib/fmt';
import { go, term } from '../nav';

export function Learn() {
  const s = save.value, stars = Object.values(s.stages).reduce((a, x) => a + x.stars.filter(Boolean).length, 0), seen = PATTERN_IDS.filter(p => (s.patterns[p]?.tb ?? 0) + (s.patterns[p]?.bt ?? 0) > 0).length, dojo = s.features.includes('dojo');
  const hub = ({ n, t, d, on, v, lock }: { n: Parameters<typeof Pic>[0]['n']; t: string; d: string; on: () => void; v?: string; lock?: boolean }) => <button type="button" class="card hub" onClick={() => { sfx('tap'); on(); }} style={lock ? { opacity: 0.6 } : {}}><div class="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}><Pic n={n} />{lock ? <Icon n="lock" cls="t3" /> : v && <span class="num gold" style={{ fontWeight: 600 }}>{v}</span>}</div><h2>{t}</h2><span class="xs t2">{d}</span></button>;
  return <div class="screen"><Header title="学ぶ" back={false} /><div class="scroll"><div class="wrap">
    <button type="button" class="chap" style={{ textAlign: 'left' }} onClick={() => { sfx('tap'); go({ n: 'academy' }); }}><Guilloche size={210} style={{ right: -50, top: -50, color: '#d9b45b' }} /><span class="no">相場アカデミー</span><h2>準備運動と全6章・{STAGES.length}の授業</h2><p class="sm t2">物語を読みながら、30種類の値動きを1つずつ体験します。</p><div class="row" style={{ marginTop: 10 }}><Meter v={(stars / STAGES.length / 3) * 100} style={{ flex: 1 }} /><span class="num gold">★ {stars}/{STAGES.length * 3}</span></div></button>
    {!s.must && !prepped(s) && <button type="button" class="card row" onClick={() => { sfx('tap'); go({ n: 'academy', chapter: 0 }); }}><Pic n="ticket" s={44} /><div class="grow"><b>0章「準備運動」が増えました</b><div class="xs t2">画面の見方と注文の出し方を、手を動かしておさらいできます。必修ではありません</div></div><Icon n="next" cls="t3" /></button>}
    <div class="grid2">{hub({ n: 'swords', t: '先読み道場', d: dojo ? '分かれ道の見込みを当てる。苦手な型の復習にも' : 'アカデミー 2-5 で開きます', v: `${s.stats.drillHits ?? 0}問的中`, lock: !dojo, on: () => dojo && go({ n: 'dojo' }) })}{hub({ n: 'book', t: '相場図鑑', d: '値動きの型と、その裏にある理由', v: `${seen}/30`, on: () => go({ n: 'book' }) })}{hub({ n: 'scrollCard', t: '格言カード', d: '相場の知恵と、クロさんのひとこと', v: `${s.proverbs.length}/${PROVERBS.length}`, on: () => go({ n: 'proverbs' }) })}{hub({ n: 'target', t: '用語辞典', d: '困ったときに、すぐ引ける', v: `${s.terms.length}/${GLOSSARY.length}`, on: () => go({ n: 'terms' }) })}</div>
    <button type="button" class="card row" onClick={() => { sfx('tap'); go({ n: 'achievements' }); }}><Pic n="chest" s={44} /><div class="grow"><b>実績</b><div class="xs t2">{Object.keys(s.achievements).length}/{ACHIEVEMENTS.length} 達成</div></div><Icon n="next" cls="t3" /></button>
  </div></div></div>;
}

/** 全話修了の賞金までの道のり。押すと、まだ★のない話がある章へ */
function Prize({ go: to }: { go: (ch: number) => void }) {
  const s = save.value, got = !!s.battle.paid?.story, n = STAGES.filter(x => starred(s, x.id)).length, left = courseOf(s).find(x => !starred(s, x.id) && stageOpen(s, x));
  if (got) return <p class="xs gold row" style={{ gap: 5 }}><Icon n="starFull" />全話修了の賞金{man(STORY_PRIZE)}は、受け取りずみです。</p>;
  return <button type="button" class="card row nmk" onClick={() => { sfx('tap'); if (left) { to(left.chapter); setTimeout(() => document.querySelector(`[data-st="${left.id}"]`)?.scrollIntoView({ block: 'center' }), 60); } }}><Icon n="trophy" cls="gold" /><span class="grow"><span class="row" style={{ justifyContent: 'space-between' }}><b>全話修了の賞金 <span class="num gold">{man(STORY_PRIZE)}</span></b><span class="num xs t2">{n}/{STAGES.length}話</span></span><Meter v={(n / STAGES.length) * 100} style={{ margin: '6px 0 4px' }} /><span class="xs t2">0〜6章の全話で★を1つ取ると、口座に入ります</span></span></button>;
}
/** 全話修了のお祝い */
export function GradSheet({ yen, next }: { yen: number; next: () => void }) {
  return <Sheet mid label="全話修了" onClose={next}><div class="cert mkc"><Guilloche size={320} lobes={16} rings={12} style={{ left: '50%', top: -10, transform: 'translateX(-50%)' }} /><p class="sm t2">相場アカデミー</p><h2 class="certt" style={{ fontSize: 23 }}>全話修了証書</h2><p class="sm">全{STAGES.length}話で、★を取りました</p><div class="fig"><Rig mood="laugh" hop={1} /></div><p class="xs t2">修了の賞金</p><div class="jp num y"><Count v={yen / 10_000} from={0} ms={1100} f={x => String(Math.round(x))} /><small>万円</small></div><p class="sm">運用口座に入りました</p></div>
    <div class="col mt" style={{ gap: 10 }}>{GRADUATE.map((l, i) => <Say key={i} who={l.who} mood={l.mood} text={l.text} size={44} />)}</div><Btn wide cls="mt" onClick={next}>ありがとう、みんな</Btn></Sheet>;
}
export function Academy({ chapter }: { chapter?: number }) {
  const s = save.value, [ch, setCh] = useState(chapter ?? nextStage.value?.chapter ?? 1), [ask, setAsk] = useState<Ask | null>(null), C = chapterOf(ch), L = PATH.filter(x => x.chapter === ch), next = nextStage.value;
  const shut = L.every(x => !stageOpen(s, x)), note = !ch ? (s.must ? '' : 'すでに遊んでいる人は、好きなときにどうぞ。') : s.must && !prepped(s) ? '0章の4話を終えると開きます。' : shut ? '1つ前の章を最後まで終えると開きます。' : s.must && ch <= s.openCh ? '飛ばした章です。好きな話から、いつでも読めます。' : '';
  const begin = (st: Stage) => { const f = () => go({ n: 'story', title: `${st.id} ${st.title}`, lines: st.intro, then: () => startSession(stageInit(st), () => stageInit(st)) }); if (s.active) setAsk({ title: '中断中の相場があります', text: dropText(), ok: '授業を始める', cancel: '戻る', on: f }); else f(); };
  return <div class="screen"><Header title="相場アカデミー" /><div class="slots">{CHAPTERS.map(c => <button type="button" key={c.no} aria-pressed={c.no === ch} onClick={() => { sfx('tab'); setCh(c.no); }}>{c.no}章</button>)}</div><div class="scroll"><div class="wrap" key={ch} style={{ animation: 'enter .25s var(--ease)' }}>
    <Prize go={setCh} /><div class="chap"><Guilloche size={230} lobes={8 + ch * 2} style={{ right: -60, top: -40, color: '#d9b45b' }} /><span class="no">第{ch}章</span><h2>{C.title}</h2><p class="gold sm">{C.subtitle}</p><p class="sm t2" style={{ marginTop: 6 }}>{C.synopsis}</p>{note && <p class="xs row" style={{ marginTop: 8, gap: 5, color: 'var(--gold-hi)' }}><Icon n={shut ? 'lock' : 'info'} />{note}</p>}</div>
    <div class="path">{L.map(st => { const r = s.stages[st.id], open = stageOpen(s, st), now = next?.id === st.id; return <button type="button" key={st.id} data-st={st.id} class={`stg ${now ? 'now' : ''} ${r ? 'did' : ''}`} disabled={!open} onClick={() => { sfx('tap'); begin(st); }}><span class="n">{open ? st.id : <Icon n="lock" />}</span><span class="grow"><b>{st.title}</b><span class="xs t2" style={{ display: 'block' }}>{st.teach}</span>{st.unlock && !r && <span class="chip gold" style={{ marginTop: 4 }}><Icon n="gift" />{FEATURE_NAME[st.unlock].name}</span>}</span><span class="col" style={{ alignItems: 'flex-end', gap: 2 }}><Stars s={r?.stars ?? [false, false, false]} />{r && <span class="num xs t3">最高 {r.best}</span>}</span></button>; })}</div>
  </div></div>{ask && <Confirm a={ask} close={() => setAsk(null)} />}</div>;
}

const PC: Record<PatternCategory, string> = { trend: '流れ', shape: 'かたち', time: '時間帯', news: '材料', crowd: '群衆', market: '地合い' };
export function Book({ open }: { open?: string }) {
  const s = save.value, [c, setC] = useState<PatternCategory | 'all'>('all'), [o, setO] = useState<PatternId | null>((open as PatternId) ?? null), known = (p: PatternId) => (s.patterns[p]?.tb ?? 0) + (s.patterns[p]?.bt ?? 0) > 0 || (s.patterns[p]?.drills ?? 0) > 0, P = o ? PATTERNS[o] : null, S = o ? s.patterns[o] : undefined;
  return <div class="screen"><Header title="相場図鑑" /><div class="slots">{(['all', ...Object.keys(PC)] as (PatternCategory | 'all')[]).map(k => <button type="button" key={k} aria-pressed={c === k} onClick={() => { sfx('tab'); setC(k); }}>{k === 'all' ? 'すべて' : PC[k]}</button>)}</div><div class="scroll"><div class="wrap"><p class="sm t2">同じ型でも、教科書どおりの日と、裏切る日があります。両方に出会うとページが完成します。</p>
    <div class="grid2">{PATTERN_IDS.filter(p => c === 'all' || PATTERNS[p].category === c).map(p => { const k = known(p), r = s.patterns[p]; return <button type="button" key={p} class={`card pat ${k ? '' : 'un'}`} onClick={() => { sfx('paper'); if (k) setO(p); }}><span class="xs t3">{PC[PATTERNS[p].category]}　{'★'.repeat(PATTERNS[p].stars)}</span><b style={{ display: 'block', fontSize: 16 }}>{k ? PATTERNS[p].name : '？？？'}</b><div class="st"><span class={`stampm ${r?.tb ? 'on' : ''}`}>教科書</span><span class={`stampm ${r?.bt ? 'on' : ''}`}>裏切り</span></div></button>; })}</div></div></div>
    {P && o && <Sheet label={P.name} onClose={() => setO(null)}><span class="xs t3">{PC[P.category]}・見極めの難しさ {'★'.repeat(P.stars)}</span><h2 style={{ fontSize: 24, color: 'var(--gold-hi)' }}>{P.name}</h2><p style={{ fontWeight: 700 }}>{P.summary}</p>{S && <div class="kv" style={{ margin: '10px 0' }}><div><span class="xs t3">出会った回数</span><b>{S.n}</b></div><div><span class="xs t3">平均の判断点</span><b>{S.n ? Math.round(S.sumJ / S.n) : '―'}</b></div><div><span class="xs t3">損益の合計</span><b class={tone(S.pnl)}>{signed(S.pnl)}</b></div></div>}
      <h2 class="h">なぜ起きる？</h2><p class="t2">{P.why}</p><h2 class="h">見分ける手がかり</h2><ul class="ul">{P.signs.map(x => <li key={x}>{x}</li>)}</ul><h2 class="h">付き合い方</h2><ul class="ul">{P.tactics.map(x => <li key={x}>{x}</li>)}</ul><h2 class="h">はまりやすい失敗</h2><ul class="ul">{P.pitfalls.map(x => <li key={x}>{x}</li>)}</ul><h2 class="h">裏切られるとき</h2><p class="t2">{P.betrayal}</p><div class="col" style={{ gap: 10, margin: '14px 0' }}><Say who="frank" mood="teach" text={P.frank} /><Say who="kuro" mood="normal" text={P.kuro} /></div>
      <Btn wide icon="replay" onClick={() => { const i = () => freeInit(newCode(), P.stars >= 4 ? 3 : 2, 1, o); setO(null); guardStart(() => startSession(i(), i)); }}>この型を練習する</Btn><p class="xs t3" style={{ textAlign: 'center', marginTop: 6 }}>型が分かっている練習なので、ごほうびは少なめです。</p></Sheet>}</div>;
}

const GC: Record<GlossaryCategory, string> = { basic: '基本', order: '注文', chart: 'チャート', indicator: '指標', supply: '需給', news: '材料', risk: '守り', mind: '心' };
export function Terms() {
  const [c, setC] = useState<GlossaryCategory | 'all'>('all'), [q, setQ] = useState(''); const L = useMemo(() => GLOSSARY.filter(t => (c === 'all' || t.category === c) && (!q || `${t.term}${t.reading}${t.short}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => a.reading.localeCompare(b.reading, 'ja')), [c, q]);
  return <div class="screen"><Header title="用語辞典" /><div class="slots">{(['all', ...Object.keys(GC)] as (GlossaryCategory | 'all')[]).map(k => <button type="button" key={k} aria-pressed={c === k} onClick={() => { sfx('tab'); setC(k); }}>{k === 'all' ? 'すべて' : GC[k]}</button>)}</div><div class="scroll"><div class="wrap" style={{ gap: 6 }}><input class="inp" placeholder="ことばを探す" aria-label="用語を検索" value={q} onInput={e => setQ(e.currentTarget.value)} />{L.map(t => <button type="button" class="jr" key={t.id} onClick={() => { sfx('paper'); term.value = t.id; }}><div class="grow"><b>{t.term}</b><div class="sm t2">{t.short}</div></div>{save.value.terms.includes(t.id) && <Icon n="check" cls="gold" />}</button>)}{!L.length && <p class="t3" style={{ textAlign: 'center', padding: 24 }}>見つかりませんでした。</p>}</div></div></div>;
}
export function Proverbs() {
  const s = save.value, [o, setO] = useState<string | null>(null), p = PROVERBS.find(x => x.id === o);
  return <div class="screen"><Header title="格言カード" /><div class="scroll"><div class="wrap"><p class="sm t2">取引を終えると、ときどき1枚もらえます。</p><div class="grid2">{PROVERBS.map(x => { const k = s.proverbs.includes(x.id); return <button type="button" key={x.id} class={`card pat ${k ? (x.rarity > 1 ? 'gilt' : '') : 'un'}`} style={{ minHeight: 92 }} onClick={() => { if (k) { sfx('paper'); setO(x.id); } }}><span class="xs gold">{'★'.repeat(x.rarity)}</span><b style={{ display: 'block', fontFamily: 'var(--mincho)', fontSize: 15.5, lineHeight: 1.5 }}>{k ? x.text : '？'}</b></button>; })}</div></div></div>
    {p && <Sheet mid label={p.text} onClose={() => setO(null)}><div class="cert slim" style={{ textAlign: 'center' }}><Guilloche size={220} style={{ left: '50%', top: -30, transform: 'translateX(-50%)' }} /><span class="xs t2">{'★'.repeat(p.rarity)}{p.id.startsWith('frank') ? '　先生の創作' : ''}</span><h2 style={{ fontSize: 24, margin: '8px 0' }}>{p.text}</h2><p class="sm">{p.meaning}</p></div><div style={{ margin: '12px 0' }}><Say who="kuro" mood="smile" text={p.kuro} /></div><Btn wide kind="sub" onClick={() => setO(null)}>閉じる</Btn></Sheet>}</div>;
}
const TIER = ['', '#c58a5a', '#c3cde0', '#e8c871', '#d8f0ff'];
export function Achievements() {
  const s = save.value, L = [...ACHIEVEMENTS].sort((a, b) => Number(!!s.achievements[a.id]) - Number(!!s.achievements[b.id]) || (s.stats[b.stat] ?? 0) / b.need - (s.stats[a.stat] ?? 0) / a.need);
  return <div class="screen"><Header title="実績" /><div class="scroll"><div class="wrap" style={{ gap: 0 }}>{L.map(a => { const d = !!s.achievements[a.id], n = Math.min(a.need, s.stats[a.stat] ?? 0); return <div class="jr" key={a.id} style={d ? {} : { opacity: 0.85 }}><span class="rkb" style={{ color: d ? TIER[a.tier] : 'var(--n500)', borderColor: d ? TIER[a.tier] : 'var(--n600)' }}><Icon n={d ? 'medal' : 'lock'} /></span><div class="grow"><b>{a.name}</b><div class="xs t2">{a.desc}{a.item && '　衣装つき'}</div>{!d && <Meter v={(n / a.need) * 100} style={{ height: 5, marginTop: 4 }} />}</div><span class="num sm" style={{ textAlign: 'right' }}>{d ? <span class="gold">達成</span> : `${n.toLocaleString()}/${a.need.toLocaleString()}`}<br /><span class="t3 xs">骨 {a.bones}</span></span></div>; })}</div></div></div>;
}
