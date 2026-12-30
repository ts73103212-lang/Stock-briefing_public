import { useRef, useState } from 'preact/hooks';
import { STAGES } from '../../content/stages';
import { embed, keepNote, offer, PLACE_NAME, places, readCode, type Place } from '../../game/keep';
import { miniCode } from '../../game/mini';
import { exportCode, storageOk, type SaveData } from '../../game/save';
import { levelOf } from '../../game/economy';
import { replaceSave, save, setting, today, update, visit } from '../../game/store';
import { setVolume, sfx } from '../lib/audio';
import { canFull, deviceName, full, homeSteps, inApp, installer, OS, setFull, standalone } from '../lib/device';
import { man } from '../lib/fmt';
import { go } from '../nav';
import { Btn, Confirm, Icon, Seg, Sheet, Toggle, type Ask } from './ui';

const when = (t: number) => new Date(t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
/** iPhone の、別サイトの枠の中。ブラウザを閉じると端末の記録が消えることがある */
export const fragile = embed && OS === 'ios';

/** 文章を写す。だめなら false */
const copyText = async (t: string, box?: HTMLTextAreaElement | null) => { try { await navigator.clipboard.writeText(t); return true; } catch { box?.focus(); box?.select(); try { return document.execCommand('copy'); } catch { return false; } } };
export function CopyBtn({ text, name, kind = '', box }: { text: () => string; name: string; kind?: '' | 'sub'; box?: { current: HTMLTextAreaElement | null } }) {
  const [m, setM] = useState(''); return <><Btn wide kind={kind} icon="copy" sound={null} onClick={async () => { const ok = await copyText(text(), box?.current); sfx(ok ? 'coin' : 'warn'); setM(ok ? 'コピーしました。メモアプリや、LINEの自分だけのトークに貼り付けて取っておけます。' : 'コピーできませんでした。コードを長押しして、選んでコピーしてください。'); }}>{name}</Btn><p class="sm gold" role="status" style={{ minHeight: 22, marginTop: 6 }}>{m}</p></>;
}

/** 控えを取る。ふだんは短いコード、日誌まで残したいときは全部入り */
export function BackupSheet({ close }: { close: () => void }) {
  const [k, setK] = useState<'mini' | 'full'>('mini'), box = useRef<HTMLTextAreaElement>(null), s = save.value, code = k === 'mini' ? miniCode(s) : exportCode(s);
  const file = () => { const b = new Blob([exportCode(save.value)], { type: 'text/plain' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `corgi-sensei-${today()}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  return <Sheet label="控えを取る" onClose={close}><h2>控えを取る</h2><Seg label="控えの種類" v={k} opts={[{ v: 'mini', name: '短いコード' }, { v: 'full', name: '全部入り' }]} on={setK} /><p class="sm t2" style={{ margin: '8px 0' }}>{k === 'mini' ? 'レベル、口座、骨コイン、授業の★、図鑑、実績、衣装、バトルの勝敗が入ります。日誌と資産グラフ、途中の勝負と連続トレードは入りません（払った挑戦料は口座に戻し、途中の今日の相場は、いまの損益で手じまいした形にします）。' : '日誌と資産グラフも、すべて入ります。中断中の相場だけは入りません（今日の相場は、いまの損益で手じまいした形にします）。遊ぶほど長くなるので、メモアプリなどに。'}</p>
    <textarea ref={box} class="inp num" readOnly rows={4} value={code} aria-label="控えのコード" onFocus={e => e.currentTarget.select()} /><div class="mt"><CopyBtn key={k} text={() => (k === 'mini' ? miniCode(save.value) : exportCode(save.value))} name="コードをコピー" box={box} /></div>{k === 'full' && !embed && <Btn wide kind="sub" icon="save" onClick={file}>ファイルに保存</Btn>}<Btn wide kind="quiet" onClick={close}>閉じる</Btn></Sheet>;
}
/** 控えから戻す。まだ遊んでいなければ、確かめずにそのまま始める */
export function RestoreSheet({ close }: { close: () => void }) {
  const [t, setT] = useState(''), [m, setM] = useState(''), [ask, setAsk] = useState<Ask | null>(null), f = useRef<HTMLInputElement>(null);
  const use = (x: SaveData) => { replaceSave(x); visit(); setVolume(); sfx('level'); close(); go({ n: 'home' }); };
  const run = (v: string) => { const r = readCode(v), c = save.value; if (!r) { setM('読み込めませんでした。コードが途中で切れていないか、確かめてください。'); sfx('warn'); return; } if (!c.onboarded) { use(r.s); return; } setAsk({ title: 'この記録に置き換えますか？', text: `控えの内容（${when(r.s.updated)}・レベル${levelOf(r.s.xp).level}・${r.full ? `日誌${r.s.records.length}件` : '日誌なし'}）に変わります。いまの記録（レベル${levelOf(c.xp).level}・日誌${c.records.length}件）は消えます。`, ok: '復元する', kind: 'sell', on: () => use(r.s) }); };
  return <Sheet label="続きのコードで再開" onClose={close}><h2>続きのコードで再開</h2><p class="sm t2">取っておいた控えのコードを貼り付けてください。短いコードも、全部入りのコードも使えます。</p><textarea class="inp num" rows={4} value={t} placeholder="k2… か CORGI1.…" aria-label="続きのコード" onInput={e => { setT(e.currentTarget.value); setM(''); }} /><input ref={f} type="file" accept=".txt,text/plain" hidden onChange={async e => { const x = e.currentTarget.files?.[0]; if (x) run(await x.text()); }} />
    <div class="row mt"><Btn cls="grow" disabled={!t.trim()} onClick={() => run(t)}>再開する</Btn><Btn cls="grow" kind="sub" icon="upload" onClick={() => f.current?.click()}>ファイル</Btn></div><p class="sm" role="status" style={{ minHeight: 24, marginTop: 8, color: 'var(--bad)' }}>{m}</p><Btn wide kind="quiet" onClick={close}>閉じる</Btn>{ask && <Confirm a={ask} close={() => setAsk(null)} />}</Sheet>;
}
/** アドレスに入っていた記録で続けるか、本人に確かめる */
export function OfferSheet() {
  const x = offer.value; if (!x) return null; const L = levelOf(x.xp).level, use = () => { offer.value = null; replaceSave(x); visit(); setVolume(); sfx('level'); go({ n: 'home' }); };
  return <Sheet mid label="続きの記録があります"><h2 style={{ fontSize: 20 }}>続きの記録があります</h2><p class="sm t2" style={{ margin: '4px 0 12px' }}>開いたページのアドレスに、遊んだ記録の控えが入っていました。</p>
    <div class="offer"><div><span class="xs t3">レベル</span><b class="num">{L}</b></div><div><span class="xs t3">口座</span><b class="num">{man(x.account)}</b></div><div><span class="xs t3">授業</span><b class="num">{Object.keys(x.stages).length}<small> / {STAGES.length}</small></b></div><div><span class="xs t3">最後に遊んだ日</span><b class="num">{when(x.updated)}</b></div></div>
    <Btn wide cls="mt" onClick={use}>この続きから遊ぶ</Btn><Btn wide kind="quiet" onClick={() => { offer.value = null; }}>自分の記録ではない（はじめから）</Btn></Sheet>;
}

/** ホーム画面に置く案内 */
export function HomeGuide({ close }: { close: () => void }) {
  const [done, setDone] = useState(''), s = save.value, bye = () => { if (s.onboarded && !s.guided) update(z => { z.guided = true; }, true); close(); }, add = installer.value;
  return <Sheet label="ホーム画面に置く" onClose={bye}><h2>{OS === 'pc' ? 'すぐ開けるようにする' : 'ホーム画面に置く'}</h2><p class="sm t2">{OS === 'pc' ? 'ブックマークに入れておくと、続きからすぐに遊べます。' : 'アイコンから、アプリのように開けます。アドレスバーが消えて、画面も広く使えます。'}</p>
    {add && !inApp ? <Btn wide cls="mt" icon="download" onClick={async () => { if (await add()) { setDone('ホーム画面に置きました。次からは、アイコンから開いてください。'); sfx('level'); } }}>ホーム画面に置く</Btn> : <ol class="howto">{homeSteps().map((t, i) => <li key={i}><b class="num">{i + 1}</b><span>{t}</span></li>)}</ol>}
    {done && <p class="sm gold" role="status">{done}</p>}
    {embed && !inApp && s.onboarded && <div class="card" style={{ marginTop: 12 }}><b class="row" style={{ gap: 6 }}><Icon n="shield" cls="gold" />記録を守るために</b><p class="sm t2" style={{ margin: '4px 0 10px' }}>{OS === 'ios' ? `${deviceName}では、ブラウザを閉じると記録が消えることがあります。遊んだあとは、このページを閉じずに置いておくのがいちばん確実です。アイコンには、置いた時点の記録が入ります。` : 'ブラウザの掃除をすると、記録も消えます。ときどき控えを取っておくと安心です。'}続きのコードを控えておけば、いつでも戻せます。</p><CopyBtn kind="sub" text={() => miniCode(save.value)} name="続きのコードをコピー" /></div>}
    <Btn wide kind="quiet" cls="mt" onClick={bye}>閉じる</Btn></Sheet>;
}

/** 全画面の切り替え。次に始めるときも同じ状態にする */
export const flipFull = async () => { const on = !full.value; if (await setFull(on)) setting('full', on); };
export const FullRow = () => (canFull ? <div class="row opt"><div class="grow"><b>全画面で遊ぶ</b><div class="xs t3">次からは、始めるときに自動で切り替わります</div></div><Toggle label="全画面で遊ぶ" on={full.value} set={() => void flipFull()} /></div> : null);

const LIST: Place[] = ['main', 'spare', 'cookie', 'url'];
/** 設定の「記録の保存」 */
export function KeepCard() {
  const [w, setW] = useState<'' | 'out' | 'in' | 'home'>(''), p = places.value, ok = (k: Place) => (k === 'main' ? storageOk.value : p[k]);
  return <div class="card"><h2 style={{ fontSize: 17 }}>記録の保存</h2><p class="sm t2">記録は、この端末の中にあります。消えにくいよう、いくつかの場所に分けて残しています。機種変更やブラウザの掃除の前には、控えを取ってください。</p>
    <div class="row places" aria-label="保存の状態">{LIST.filter(k => ok(k) !== undefined).map(k => <span key={k} class={`chip ${ok(k) ? 'good' : 'bad'}`}><Icon n={ok(k) ? 'check' : 'close'} />{PLACE_NAME[k]}</span>)}</div>
    {!storageOk.value && <p class="sm" style={{ color: 'var(--bad)', marginTop: 8 }}>このブラウザでは、記録を端末に残せません。閉じる前に、控えを取ってください。</p>}{fragile && storageOk.value && <p class="sm" style={{ color: '#ffd08a', marginTop: 8 }}>{deviceName}では、ブラウザを閉じると端末の中の記録が消えることがあります。同じページを開き直せば、アドレスの控えから戻ります。</p>}
    <div class="row mt"><Btn kind="sub" cls="grow" icon="download" onClick={() => setW('out')}>控えを取る</Btn><Btn kind="sub" cls="grow" icon="upload" onClick={() => setW('in')}>復元する</Btn></div>{!standalone() && <Btn wide kind="sub" cls="mt" icon={OS === 'pc' ? 'star' : 'home'} onClick={() => setW('home')}>{OS === 'pc' ? 'ブックマークに入れる手順' : 'ホーム画面に置く'}</Btn>}
    {w === 'out' && <BackupSheet close={() => setW('')} />}{w === 'in' && <RestoreSheet close={() => setW('')} />}{w === 'home' && <HomeGuide close={() => setW('')} />}</div>;
}
export { keepNote };
