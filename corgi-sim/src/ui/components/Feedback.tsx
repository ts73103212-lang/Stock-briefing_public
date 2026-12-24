import { useRef, useState } from 'preact/hooks';
import { battleOf } from '../../content/battles';
import { level, save, update } from '../../game/store';
import { sfx } from '../lib/audio';
import { Btn, Icon, Sheet } from './ui';
declare const __APP_VERSION__: string;

const Q = [['fun', 'おもしろさ'], ['easy', '分かりやすさ'], ['see', '画面の見やすさ'], ['len', 'ちょうどいい長さ']] as const;
/** 名前や細かい機種は入れない。直すのに要る、おおまかな環境だけ */
const device = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(u) ? 'Android' : 'パソコン'; };
/** 感想を文章にまとめる。送るのは本人（LINEなどに貼り付ける） */
export function Feedback({ close }: { close: () => void }) {
  const [star, setStar] = useState<Record<string, number>>({}), [good, setGood] = useState(''), [bad, setBad] = useState(''), [msg, setMsg] = useState(''), box = useRef<HTMLTextAreaElement>(null), s = save.value;
  const bt = Object.keys(s.battle.win).map(k => battleOf(k as never)?.name).filter(Boolean), text = ['【コーギー先生の株取引シミュレーター 感想】', ...Q.map(([k, n]) => `${n}: ${star[k] ? '★'.repeat(star[k]!) + '☆'.repeat(5 - star[k]!) : '―'}`), `よかった所: ${good.trim() || '―'}`, `直してほしい所: ${bad.trim() || '―'}`, `（版${__APP_VERSION__}・レベル${level.value.level}・${s.records.length}日プレイ${bt.length ? `・バトル勝利: ${bt.join('、')}` : ''}・${device()} ${innerWidth}×${innerHeight}）`].join('\n');
  const copy = () => { const ok = () => { sfx('coin'); setMsg('コピーしました。LINEなどに貼り付けて送ってください。'); update(z => { z.asked = true; }, true); }, ng = () => { const b = box.current!; (b.closest('details') as HTMLDetailsElement).open = true; b.focus(); b.select(); let y = false; try { y = document.execCommand('copy'); } catch { /* 下の案内で、手で選んでもらう */ } if (y) ok(); else setMsg('コピーできませんでした。下の文章を長押しして、選んでコピーしてください。'); }; try { navigator.clipboard.writeText(text).then(ok, ng); } catch { ng(); } };
  return <Sheet label="感想を送る" onClose={close}><h2>感想を送る</h2><p class="sm t2">書いた内容を文章にまとめてコピーします。勝手に送られることはありません。LINEなどに貼り付けて、作った人に送ってください。</p>
    <div class="fb">{Q.map(([k, n]) => <div class="row" key={k}><span class="grow sm">{n}</span><div class="row stars" role="group" aria-label={n}>{[1, 2, 3, 4, 5].map(v => <button type="button" key={v} aria-label={`${v}点`} aria-pressed={(star[k] ?? 0) >= v} onClick={() => { sfx('tab'); setStar({ ...star, [k]: v }); setMsg(''); }}><Icon n={(star[k] ?? 0) >= v ? 'starFull' : 'star'} /></button>)}</div></div>)}</div>
    <textarea class="inp" rows={2} maxLength={300} placeholder="よかった所（書かなくてもOK）" aria-label="よかった所" value={good} onInput={e => { setGood(e.currentTarget.value); setMsg(''); }} /><textarea class="inp" rows={2} maxLength={300} placeholder="分かりにくい所・直してほしい所" aria-label="直してほしい所" value={bad} onInput={e => { setBad(e.currentTarget.value); setMsg(''); }} />
    <p class="sm gold" role="status" style={{ minHeight: 24, marginTop: 6 }}>{msg}</p><Btn wide icon="copy" sound={null} onClick={copy}>文章をコピーする</Btn>
    <details class="sm t2" style={{ marginTop: 8 }}><summary>コピーされる文章を見る</summary><textarea ref={box} class="inp" readOnly rows={7} value={text} aria-label="コピーされる文章" onFocus={e => e.currentTarget.select()} /></details><Btn wide kind="quiet" onClick={close}>閉じる</Btn></Sheet>;
}
