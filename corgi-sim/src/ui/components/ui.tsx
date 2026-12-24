import type { ComponentChildren, CSSProperties } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { GLOSSARY } from '../../content/glossary';
import { readTerm, save, setting } from '../../game/store';
import { buzz, setVolume, sfx, type Sfx } from '../lib/audio';
import { addSheet, goBack, isTopSheet, term } from '../nav';
import { ICONS, type IconName } from './icons';
import { PICTURES } from './pictures';

export const Icon = ({ n, cls = '', style }: { n: IconName; cls?: string; style?: CSSProperties }) => <svg class={`ico ${cls}`} style={style} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[n] }} />;
export const Pic = ({ n, s, cls = '', style }: { n: keyof typeof PICTURES; s?: number; cls?: string; style?: CSSProperties }) => <span class={`pic ${cls}`} style={{ display: 'inline-block', width: s, height: s, ...style }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: PICTURES[n] }} />;

export function Btn({ children, onClick, kind = '', wide, small, icon, disabled, sound = 'tap', cls = '', label }: { children?: ComponentChildren; onClick?: (e: MouseEvent) => void; kind?: '' | 'sub' | 'buy' | 'sell' | 'quiet'; wide?: boolean; small?: boolean; icon?: IconName; disabled?: boolean; sound?: Sfx | null; cls?: string; label?: string }) {
  return <button type="button" class={`btn ${kind} ${wide ? 'wide' : ''} ${small ? 'small' : ''} ${cls}`} disabled={disabled} aria-label={label} onClick={e => { if (sound) sfx(sound); buzz(8); onClick?.(e); }}>{icon && <Icon n={icon} />}{children}</button>;
}
export const IBtn = ({ n, label, onClick, cls = '', children }: { n: IconName; label: string; onClick: () => void; cls?: string; children?: ComponentChildren }) => <button type="button" class={`ibtn ${cls}`} aria-label={label} title={label} onClick={() => { sfx('tap'); onClick(); }}><Icon n={n} />{children}</button>;
export const Bones = ({ n }: { n?: number }) => <span class="purse" aria-label={`骨コイン ${n ?? save.value.bones}`}><Pic n="bone" /><Count v={n ?? save.value.bones} /></span>;

export function Header({ title, back = true, right }: { title: string; back?: boolean; right?: ComponentChildren }) { return <header class="bar">{back && <IBtn n="back" label="戻る" onClick={goBack} />}<h1 class="grow clip">{title}</h1>{right ?? <Bones />}</header>; }
export function Seg<T extends string | number>({ v, opts, on, label }: { v: T; opts: { v: T; name: ComponentChildren; disabled?: boolean }[]; on: (v: T) => void; label: string }) { return <div class="seg" role="group" aria-label={label}>{opts.map(o => <button type="button" key={o.v} aria-pressed={o.v === v} disabled={o.disabled} onClick={() => { sfx('tab'); on(o.v); }}>{o.name}</button>)}</div>; }
export const Meter = ({ v, style }: { v: number; style?: CSSProperties }) => <div class="meter" style={style}><i style={{ width: `${Math.max(0, Math.min(100, v))}%` }} /></div>;
export const Toggle = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => <button type="button" class="toggle" role="switch" aria-checked={on} aria-label={label} onClick={() => { sfx('tab'); set(!on); }} />;

/** BGMの音量。動かすとすぐに変わる */
export function Volume() { const v = save.value.settings.bgm; return <div class="vol row"><input type="range" min={0} max={100} step={5} value={v} aria-label="BGMの音量" style={{ '--v': `${v}%` }} onInput={e => { setting('bgm', Number(e.currentTarget.value)); setVolume(); }} /><span class="num sm">{v || '切'}</span></div>; }
/** 数字がなめらかに増える */
export function Count({ v, f = n => Math.round(n).toLocaleString('ja-JP'), ms = 700, from }: { v: number; f?: (n: number) => string; ms?: number; from?: number }) {
  const [n, setN] = useState(from ?? v), cur = useRef(from ?? v);
  useEffect(() => { const a = cur.current; if (a === v) return; const t0 = performance.now(); let r = 0; const step = (t: number) => { const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 3; cur.current = a + (v - a) * e; setN(cur.current); if (k < 1) r = requestAnimationFrame(step); }; r = requestAnimationFrame(step); return () => cancelAnimationFrame(r); }, [v]);
  return <span class="num">{f(n)}</span>;
}

export function Sheet({ children, onClose, mid, label }: { children: ComponentChildren; onClose?: () => void; mid?: boolean; label: string }) {
  const ref = useRef<HTMLDivElement>(null), cl = useRef(onClose), dn = useRef(false); cl.current = onClose;
  useLayoutEffect(() => {
    const me = () => { if (!cl.current) return false; cl.current(); return true; }, off = addSheet(me), old = document.activeElement as HTMLElement | null; ref.current?.focus();
    // 重なった小窓では、いちばん上だけがキーを受け取る。Tab は小窓の中を回る
    const k = (e: KeyboardEvent) => {
      if (!isTopSheet(me)) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); me(); }
      else if (e.key === 'Tab') { const a = [...ref.current!.querySelectorAll<HTMLElement>('button, a[href], input, textarea, select, [tabindex="0"]')].filter(x => !(x as HTMLButtonElement).disabled && x.offsetParent), f = a[0], l = a[a.length - 1], c = document.activeElement; if (!f || !l) e.preventDefault(); else if (e.shiftKey ? c === f || c === ref.current : c === l) { e.preventDefault(); (e.shiftKey ? l : f).focus(); } else if (!ref.current!.contains(c)) { e.preventDefault(); f.focus(); } }
    };
    addEventListener('keydown', k, true); return () => { removeEventListener('keydown', k, true); off(); old?.focus?.(); };
  }, []);
  return <div class={`veil ${mid ? 'mid' : ''}`} onPointerDown={e => { dn.current = e.target === e.currentTarget; }} onClick={e => { if (e.target === e.currentTarget && dn.current) onClose?.(); dn.current = false; }}><div class="sheet" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} ref={ref} style={{ outline: 'none' }}>{children}</div></div>;
}
export interface Ask { title: string; text?: ComponentChildren; ok: string; cancel?: string; kind?: '' | 'sell'; on: () => void }
export const Confirm = ({ a, close }: { a: Ask; close: () => void }) => <Sheet mid label={a.title} onClose={close}><h2 style={{ fontSize: 19, margin: '4px 0 8px' }}>{a.title}</h2>{a.text && <div class="t2" style={{ marginBottom: 16 }}>{a.text}</div>}<div class="row"><Btn kind="sub" cls="grow" onClick={close}>{a.cancel ?? 'やめる'}</Btn><Btn kind={a.kind ?? ''} cls="grow" onClick={() => { close(); a.on(); }}>{a.ok}</Btn></div></Sheet>;

/** 用語リンク。押すと、いまの画面のまま説明が開く */
export const Term = ({ id, children }: { id: string; children?: ComponentChildren }) => { const t = GLOSSARY.find(x => x.id === id); return t ? <button type="button" class="chip gold" style={{ cursor: 'help' }} onClick={() => { sfx('paper'); term.value = id; }}><Icon n="book" />{children ?? t.term}</button> : null; };
export function TermSheet() {
  const id = term.value, t = GLOSSARY.find(x => x.id === id); useEffect(() => { if (id) readTerm(id); }, [id]); if (!t) return null;
  return <Sheet label={t.term} onClose={() => (term.value = null)}><div class="xs t3">{t.reading}</div><h2 style={{ fontSize: 22, color: 'var(--gold-hi)' }}>{t.term}</h2><p style={{ fontWeight: 700, margin: '4px 0 8px' }}>{t.short}</p><p class="t2">{t.long}</p><div class="row" style={{ flexWrap: 'wrap', marginTop: 12 }}>{t.related.map(r => <Term id={r} key={r} />)}</div><Btn wide kind="sub" cls="" onClick={() => (term.value = null)}>閉じる</Btn></Sheet>;
}

/** 株券の地紋（彩紋）。円の波を少しずつずらして重ねる */
export function Guilloche({ size, lobes = 12, rings = 9, amp = 0.16, style, color }: { size: number; lobes?: number; rings?: number; amp?: number; style?: CSSProperties; color?: string }) {
  const d: string[] = []; for (let k = 0; k < rings; k++) { const ph = (k / rings) * Math.PI * 2, R = 34 + k * 0.7; let s = ''; for (let i = 0; i <= 240; i++) { const a = (i / 240) * Math.PI * 2, r = R * (1 + amp * Math.sin(lobes * a + ph)) + 7 * Math.sin(lobes * 0.5 * a - ph) * amp; s += `${i ? 'L' : 'M'}${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`; } d.push(s); }
  return <svg class="guil" width={size} height={size} viewBox="0 0 100 100" style={{ color, ...style }} aria-hidden="true">{d.map((p, i) => <path key={i} d={p} fill="none" stroke="currentColor" stroke-width=".32" />)}</svg>;
}
export const Stars = ({ s, size = 18 }: { s: readonly boolean[]; size?: number }) => <span class="row" style={{ gap: 2 }} aria-label={`星${s.filter(Boolean).length}つ`}>{s.map((x, i) => <Icon key={i} n={x ? 'starFull' : 'star'} style={{ width: size, height: size, color: x ? 'var(--gold-hi)' : 'var(--n500)' }} />)}</span>;
