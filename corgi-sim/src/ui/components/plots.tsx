import { useEffect, useRef, useState } from 'preact/hooks';

export interface Pt { x: string; y: number; note?: string }
/** 1系列の折れ線。なぞると値が出る */
export function LineChart({ pts, f, H = 150, base, area = true, label, color = '#c08a1e' }: { pts: Pt[]; f: (n: number) => string; H?: number; base?: number; area?: boolean; label: string; color?: string }) {
  const [hi, setHi] = useState<number | null>(null), box = useRef<SVGSVGElement>(null), [W, setW] = useState(340);
  // 広い画面で文字ごと引き伸ばされないよう、実際の幅に合わせて描く
  useEffect(() => { const el = box.current; if (!el) return; const f = () => setW(Math.max(260, Math.round(el.clientWidth || 340))), o = new ResizeObserver(f); f(); o.observe(el); return () => o.disconnect(); }, [pts.length < 2]);
  if (pts.length < 2) return <p class="sm t3" style={{ padding: '18px 0', textAlign: 'center' }}>2日分たまると、ここにグラフが出ます。</p>;
  const L = 6, R = 8, T = 22, B = 18; let a = Math.min(...pts.map(p => p.y), base ?? Infinity), b = Math.max(...pts.map(p => p.y), base ?? -Infinity); const m = (b - a || Math.abs(b) || 1) * 0.12; a -= m; b += m; const X = (i: number) => L + ((W - L - R) * i) / (pts.length - 1), Y = (v: number) => T + ((b - v) / (b - a)) * (H - T - B), d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(''), last = pts.length - 1, k = hi ?? last, z = pts[k]!;
  const mv = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); setHi(Math.max(0, Math.min(last, Math.round((((e.clientX - r.left) / r.width) * W - L) / ((W - L - R) / last))))); };
  const anchor = X(k) > W * 0.72 ? 'end' : X(k) < W * 0.28 ? 'start' : 'middle';
  return <svg ref={box} viewBox={`0 0 ${W} ${H}`} width="100%" height={H} style={{ display: 'block', touchAction: 'pan-y' }} role="img" aria-label={label} onPointerMove={mv} onPointerDown={mv} onPointerLeave={() => setHi(null)}>
    {[0, 0.5, 1].map(q => { const v = a + m + (b - a - 2 * m) * q; return <g key={q}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="rgba(150,175,225,.12)" /></g>; })}{base !== undefined && <line x1={L} x2={W - R} y1={Y(base)} y2={Y(base)} stroke="rgba(169,184,216,.45)" stroke-dasharray="2 4" />}
    {area && <path d={`${d}L${X(last)} ${H - B}L${X(0)} ${H - B}Z`} fill={color} opacity=".13" />}<path d={d} fill="none" stroke={color} stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
    {hi !== null && <line x1={X(k)} x2={X(k)} y1={T} y2={H - B} stroke="rgba(241,244,251,.4)" />}<circle cx={X(k)} cy={Y(z.y)} r="4.5" fill={color} stroke="#0e1c37" stroke-width="2" /><text x={X(k)} y={Math.max(12, Y(z.y) - 11)} text-anchor={anchor} stroke="#0e1c37" stroke-width="4" paint-order="stroke" fill="#f1f4fb" font-size="13" font-weight="600" font-family="Corgi Num, sans-serif">{f(z.y)}{z.note ? ` ${z.note}` : ''}</text>
    <text x={L} y={H - 4} fill="#8294ba" font-size="10.5" font-family="Corgi Num, sans-serif">{hi === null ? pts[0]!.x : ''}</text><text x={hi === null ? W - R : X(k)} y={H - 4} text-anchor={hi === null ? 'end' : anchor} fill="#8294ba" font-size="10.5" font-family="Corgi Num, sans-serif">{z.x}</text></svg>;
}
/** 見込みの物差し。0〜100%のどこかに針を立てる */
export function Gauge({ p, you, l = '下がりそう', r = '上がりそう' }: { p: number; you?: number; l?: string; r?: string }) {
  return <div class="gauge"><div class="tr"><i style={{ left: '50%' }} class="mid" />{you !== undefined && <span class="you" style={{ left: `${you * 100}%` }}><b>君</b></span>}<span class="pin" style={{ left: `${p * 100}%` }}><b class="num">{Math.round(p * 100)}%</b></span></div><div class="row xs t3" style={{ justifyContent: 'space-between' }}><span>{l}</span><span>五分五分</span><span>{r}</span></div></div>;
}
