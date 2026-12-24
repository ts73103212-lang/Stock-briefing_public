import { useEffect, useRef } from 'preact/hooks';
import { TradeChart, type ChartState } from './TradeChart';
/** TradeChart を画面に貼る薄い部品。親が描き直すたびに状態を渡す */
export function Chart({ state, label, api, cls = '' }: { state: ChartState; label: string; api?: (c: TradeChart) => void; cls?: string }) {
  const el = useRef<HTMLCanvasElement>(null), ch = useRef<TradeChart | null>(null);
  useEffect(() => { const c = new TradeChart(el.current!); ch.current = c; api?.(c); c.set(state); return () => c.destroy(); }, []);
  useEffect(() => { ch.current?.set(state); });
  return <canvas ref={el} class={`chart ${cls}`} role="img" aria-label={label} data-tut="chart" />;
}
/** 小さな日足。相場選びと寄り付き前の確認に使う */
export function MiniDaily({ c, o, h, l, n = 60, H = 72 }: { c: number[]; o: number[]; h: number[]; l: number[]; n?: number; H?: number }) {
  const a = Math.max(0, c.length - n), W = 240, hi = Math.max(...h.slice(a)), lo = Math.min(...l.slice(a)), Y = (p: number) => 3 + ((hi - p) / (hi - lo || 1)) * (H - 6), w = W / (c.length - a);
  const ma: string[] = []; for (let i = a; i < c.length; i++) { let t = 0, k = 0; for (let j = Math.max(0, i - 24); j <= i; j++) { t += c[j]!; k++; } ma.push(`${((i - a + 0.5) * w).toFixed(1)},${Y(t / k).toFixed(1)}`); }
  return <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" role="img" aria-label={`直近${c.length - a}日の日足`}>{c.slice(a).map((x, k) => { const i = a + k, u = x >= o[i]!, X = (k + 0.5) * w, y1 = Y(Math.max(x, o[i]!)), y2 = Y(Math.min(x, o[i]!)); return <g key={i} fill={u ? 'var(--up)' : 'var(--down)'}><rect x={X - 0.35} y={Y(h[i]!)} width=".7" height={Math.max(0.6, Y(l[i]!) - Y(h[i]!))} /><rect x={X - w * 0.36} y={y1} width={w * 0.72} height={Math.max(0.9, y2 - y1)} /></g>; })}<polyline points={ma.join(' ')} fill="none" stroke="#8d7bf0" stroke-width="1.5" vector-effect="non-scaling-stroke" /></svg>;
}
