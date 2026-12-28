import { useEffect, useRef, useState } from 'preact/hooks';
import { Btn, Sheet } from './ui';

import { sfx } from '../lib/audio';

export interface Pad { title: string; /** 小窓を開いている間も値段は動くので、文は描くたびに作る */ hint: () => string; /** 相手の注文票や株がまだあるか。なくなったら小窓は閉じる */ live?: () => boolean; v: number | null; unit: string; dec?: boolean; /** 使えない値なら理由を返す。fix があれば、その数字に直して見せる */ ok: (v: number) => { why: string; fix?: number } | null; none?: { name: string; on: () => void } }
/** 数字を直接入れる小窓。最初のひと押しで、表示中の数字を置き換える */
export function Keypad({ p, close }: { p: Pad; close: () => void }) {
  const [d, setD] = useState({ t: p.v === null ? '' : String(Math.round(p.v * 10) / 10), fresh: true }), [err, setErr] = useState(''), { t, fresh } = d;
  /* 描き直しの前に次のキーが来ても、いま入っている数字に続けられるよう、最新の値を別に持つ */ const now = useRef(d), put = (n: typeof d) => { now.current = n; setD(n); };
  const push = (c: string) => { sfx('tap'); setErr(''); const { t: o, fresh: f } = now.current, next = () => { const a = f ? '' : o; if (c === 'x') return a.slice(0, -1); if (c === '.') return a.includes('.') ? a : (a || '0') + '.'; const n = a === '0' ? c : a + c; return n.replace('.', '').length > 7 || /\.\d\d/.test(n) ? a : n === '00' ? '0' : n; }; put({ t: next(), fresh: false }); };
  const done = () => { const { t } = now.current, v = Number(t); if (!t || !Number.isFinite(v) || v <= 0) { sfx('warn'); setErr('数字を入れてください'); return; } const r = p.ok(v); if (r) { sfx('warn'); setErr(r.why); if (r.fix !== undefined) put({ t: String(r.fix), fresh: true }); return; } sfx('tab'); close(); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (/^\d$/.test(e.key)) push(e.key); else if (e.key === '.' && p.dec) push('.'); else if (e.key === 'Backspace') push('x'); else if (e.key === 'Enter') { if ((e.target as HTMLElement).closest?.('.pad-sub')) return; done(); } else return; e.preventDefault(); e.stopPropagation(); }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true); });
  const K = (c: string, l: preact.ComponentChild = c, a?: string) => <button type="button" key={c} aria-label={a} onClick={() => push(c)}>{l}</button>;
  return <Sheet mid={innerWidth >= 960} label={p.title} onClose={close}><div class="pad"><div class="row"><h2 class="grow">{p.title}</h2><span class="xs t2">{p.hint()}</span></div>
    <div class={`disp num ${fresh ? 'sel' : ''}`} role="status"><span>{t ? (t.split('.')[0] ? Number(t.split('.')[0]).toLocaleString() : '0') + (t.includes('.') ? '.' + (t.split('.')[1] ?? '') : '') : '―'}</span><small>{p.unit}</small></div>
    <p class="err sm" role="alert">{err}</p>
    <div class="keys">{['7', '8', '9', '4', '5', '6', '1', '2', '3'].map(c => K(c))}{p.dec ? K('.', '.', '小数点') : K('00')}{K('0')}{K('x', <span style={{ font: '600 16px var(--gothic)' }}>消す</span>, '1文字消す')}</div>
    <div class="row pad-sub">{p.none && <Btn kind="sub" onClick={() => { p.none!.on(); close(); }}>{p.none.name}</Btn>}<Btn cls="grow" sound={null} onClick={done}>決定</Btn></div></div></Sheet>;
}
