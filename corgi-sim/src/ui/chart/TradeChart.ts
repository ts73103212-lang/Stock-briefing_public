import type { Pending, Position, Trade } from '../../engine/broker';
import type { SeatId } from '../../engine/rivals';
import { avatar } from '../lib/avatar';
import type { StockSim } from '../../engine/stock';
import { AM, BARS, clock, roundTick } from '../../engine/tse';
import type { History } from '../../engine/history';
import type { Bars } from '../../engine/types';
import { price as P, pct } from '../lib/fmt';

export type TF = '1' | '5' | '10' | 'D';
export const TFS: { v: TF; name: string; short: string }[] = [{ v: '1', name: '1分', short: '1分' }, { v: '5', name: '5分', short: '5分' }, { v: '10', name: '10分', short: '10分' }, { v: 'D', name: '日足', short: '日' }];
/** 1本が何分か / 今日より前を何日分つなげるか（10分足は、75本線が今日の頭から正しく引ける日数） */
const MIN = { '1': 1, '5': 5, '10': 10, D: 0 } as const, BACK = { '1': 1, '5': 2, '10': 5, D: 0 } as const, BW = { '1': 7, '5': 9, '10': 9, D: 6 } as const;
const AGO = ['今日', '前日', '前々日']; const ago = (k: number) => AGO[k] ?? `${k}日前`;
export interface Ind { ma: boolean; vwap: boolean; bb: boolean; profile: boolean; rsi: boolean; levels: boolean }
export interface Pin { m: number; price: number; n: number; on: boolean; tone: -1 | 0 | 1 }
export interface Draft { side: 1 | -1; price: number; stop: number | null; target: number | null }
export interface ChartState {
  stock: StockSim; tf: TF; ind: Ind; pos?: Position | null; trades: Trade[]; pending: Pending[]; draft?: Draft | null; pins?: Pin[]; range?: [number, number] | null;
  /** 仲間の売買。顔の印で、買いは足の下、売りは足の上に出す */ mates?: { k: SeatId; trades: Trade[] }[] | undefined;
  hideNames: boolean;           // 熟練以上では脚本由来の線の名前を伏せる
  review?: boolean;             // 解説用（1日全体を表示）
  drag?: (k: 'stop' | 'target', p: number, done: boolean) => void;
  /** 札を動かさずに押したとき */
  tapLine?: ((k: 'stop' | 'target') => void) | undefined;
  tap?: (pin: number) => void;
}
/** 線の色は色覚の違いでも見分けられる組み合わせ（検証済み） */
export const LINE = { vwap: '#c08a1e', ma5: '#2aa39a', ma25: '#8d7bf0', ma75: '#d9608f' } as const;
const T1 = '#f1f4fb', T2 = '#a9b8d8', T3 = '#7185ad', GRID = 'rgba(150,175,225,.09)', SURF = '#0d1a33', GOLD = '#e8c871';
interface Series { o: number[]; h: number[]; l: number[]; c: number[]; v: number[]; prevN: number; days: number[]; vwap: (number | null)[]; label: (i: number) => string; ofMinute: (m: number) => number }

const agg = (b: Bars, n: number): Bars => { const r: Bars = { o: [], h: [], l: [], c: [], v: [] }; for (let i = 0; i < b.c.length; i += n) { const e = Math.min(b.c.length, i + n); r.o.push(b.o[i]!); r.c.push(b.c[e - 1]!); let h = -Infinity, l = Infinity, v = 0; for (let k = i; k < e; k++) { h = Math.max(h, b.h[k]!); l = Math.min(l, b.l[k]!); v += b.v[k]!; } r.h.push(h); r.l.push(l); r.v.push(v); } return r; };
const join = (a: Bars, b: Bars): Bars => ({ o: a.o.concat(b.o), h: a.h.concat(b.h), l: a.l.concat(b.l), c: a.c.concat(b.c), v: a.v.concat(b.v) });
const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

export class TradeChart {
  private g: CanvasRenderingContext2D; private ro: ResizeObserver; private raf = 0; private W = 0; private H = 0; private st: ChartState | null = null;
  private bw = 7; private off = 0; private lo = 0; private hi = 0; private snap = true; private cross: { x: number; y: number } | null = null; private pts = new Map<number, { x: number; y: number }>();
  private mode: '' | 'pan' | 'pinch' | 'cross' | 'stop' | 'target' = ''; private dragP = 0; private grabOut = false; private start = { x: 0, y: 0, off: 0, bw: 0, d: 0, t: 0 }; private hold = 0; private cache: { h: History | null; tf: TF; bars: Bars; days: number[] } | null = null;
  private up = '#ef5a6b'; private down = '#3c97ee'; private tags: { k: 'stop' | 'target'; y: number; ly: number; out: boolean }[] = []; private tapK: 'stop' | 'target' | null = null; private seenN = 0; private pinHit: { n: number; x: number; y: number }[] = [];
  /** 過去を見ているかどうかが変わったとき */
  onView: ((past: boolean) => void) | null = null; private past = false;

  constructor(readonly el: HTMLCanvasElement) {
    this.g = el.getContext('2d')!; this.ro = new ResizeObserver(() => { this.size(); }); this.ro.observe(el); this.size(); el.style.touchAction = 'none';
    el.addEventListener('pointerdown', this.pd); el.addEventListener('pointermove', this.pm); el.addEventListener('pointerup', this.pu); el.addEventListener('pointercancel', this.pu); el.addEventListener('pointerleave', this.pl); el.addEventListener('wheel', this.wh, { passive: false }); el.addEventListener('dblclick', this.reset); el.addEventListener('click', this.fire);
  }
  destroy() { this.ro.disconnect(); cancelAnimationFrame(this.raf); clearTimeout(this.hold); }
  private size() { const r = this.el.getBoundingClientRect(), D = Math.min(3, devicePixelRatio || 1); this.W = r.width; this.H = r.height; AX = r.width < 480 ? 62 : 56; this.el.width = Math.round(r.width * D); this.el.height = Math.round(r.height * D); this.g.setTransform(D, 0, 0, D, 0, 0); this.snap = true; if (this.st) { this.draw(); } }
  set(s: ChartState) { if (!this.st || this.st.stock !== s.stock || this.st.tf !== s.tf || this.st.review !== s.review) { this.snap = true; this.off = 0; this.seenN = 0; this.bw = this.baseBw(s); this.cache = null; this.up = css('--up') || this.up; this.down = css('--down') || this.down; } this.st = s; this.dirty(); }
  dirty() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }
  private baseBw(s: ChartState) { return s.review && s.tf !== 'D' ? (this.W - AX - 10) / Math.ceil(BARS / MIN[s.tf]) : BW[s.tf]; }
  reset = () => { this.off = 0; if (this.st) this.bw = this.baseBw(this.st); this.cross = null; this.dirty(); };
  zoom(k: number) { this.bw = Math.max(1, Math.min(30, this.bw * k)); this.dirty(); }

  private series(): Series {
    const s = this.st!.stock, tf = this.st!.tf;
    if (tf === 'D') { const live = s.bars.c.length ? agg(s.bars, 9999) : { o: [], h: [], l: [], c: [], v: [] }; const j = join(s.hist.daily, live), n = s.hist.daily.c.length; return { ...j, prevN: n, days: [n], vwap: [], label: i => (i >= n ? '今日' : `${n - i}日前`), ofMinute: () => n }; }
    const k = MIN[tf], cut = (b: Bars) => (k === 1 ? b : agg(b, k));
    if (this.cache?.h !== s.hist || this.cache.tf !== tf) { let bars: Bars = { o: [], h: [], l: [], c: [], v: [] }; const days: number[] = []; if (!this.st!.review) for (let d = BACK[tf]; d >= 1; d--) { days.push(bars.c.length); bars = join(bars, cut(s.hist.back(d))); } this.cache = { h: s.hist, tf, bars, days }; }
    const prev = this.cache.bars, today = cut(s.bars), j = join(prev, today), n = prev.c.length, days = [...this.cache.days, n];
    const vw: (number | null)[] = Array(n).fill(null); for (let i = 0; i < today.c.length; i++) vw.push(s.vwap[Math.min(s.vwap.length - 1, i * k + k - 1)]!);
    return { ...j, prevN: n, days, vwap: vw, label: i => { let d = days.length - 1; while (d > 0 && i < days[d]!) d--; const t = clock((i - days[d]!) * k); return i >= n ? t : `${ago(days.length - 1 - d)} ${t}`; }, ofMinute: m => n + Math.floor(m / k) };
  }

  private draw() {
    const S = this.st; if (!S || this.W < 20 || this.H < 40) return; const g = this.g, W = this.W, H = this.H, s = S.stock, D = this.series(), N = D.c.length, rsiH = S.ind.rsi ? Math.min(64, H * 0.15) : 0, timeH = 18, volH = Math.max(30, (H - rsiH) * 0.15), pH = H - timeH - rsiH - volH - 6, pw = W - AX, bw = this.bw;
    const pad = S.review ? 1 : Math.max(3, Math.min(9, Math.round(pw / bw / 9))); const vis = Math.ceil(pw / bw) + 1; const maxOff = Math.max(0, S.review ? N - 12 : N + pad - Math.floor(pw / bw)); /* いちばん古い足が左端に来たら止める */ if (!S.review && this.off > 0 && this.seenN && N > this.seenN) this.off += N - this.seenN; /* 過去を見ている間は、足が増えても同じ場所にとどまる */ this.seenN = N; this.off = Math.max(0, Math.min(maxOff, this.off)); const past = !S.review && this.off > 2; if (past !== this.past) { this.past = past; this.onView?.(past); }
    const right = N - 1 - this.off + pad, X = (i: number) => (S.review ? 4 + (i + 0.5) * bw - this.off * bw : pw - (right - i + 0.5) * bw), i1 = Math.min(N - 1, Math.ceil(S.review ? this.off + pw / bw : right)), i0 = Math.max(0, S.review ? Math.floor(this.off) : Math.floor(right - vis));
    // 値幅
    let hi = -Infinity, lo = Infinity, vm = 1; for (let i = i0; i <= i1; i++) { hi = Math.max(hi, D.h[i]!); lo = Math.min(lo, D.l[i]!); vm = Math.max(vm, D.v[i]!); }
    if (hi < lo) { hi = s.last * 1.01; lo = s.last * 0.99; }
    const extra: number[] = []; if (S.pos) { extra.push(S.pos.avg); if (S.pos.stop !== null) extra.push(S.pos.stop); if (S.pos.target !== null) extra.push(S.pos.target); } if (S.draft) { extra.push(S.draft.price); if (S.draft.stop !== null) extra.push(S.draft.stop); if (S.draft.target !== null) extra.push(S.draft.target); } for (const o of S.pending) if (o.stock >= 0 && o.price !== null) extra.push(o.price);
    const sp = Math.max(hi - lo, s.spec.prevClose * s.spec.sigma * 0.35); if (S.tf !== 'D') for (const e of extra) if (e < hi + sp * 1.1 && e > lo - sp * 1.1) { hi = Math.max(hi, e); lo = Math.min(lo, e); }
    if (hi - lo < sp) { const c = (hi + lo) / 2; hi = c + sp / 2; lo = c - sp / 2; } const m = (hi - lo) * 0.08; hi += m; lo -= m;
    if (this.snap || !this.hi) { this.hi = hi; this.lo = lo; this.snap = false; } else { this.hi += (hi - this.hi) * 0.22; this.lo += (lo - this.lo) * 0.22; if (Math.abs(hi - this.hi) + Math.abs(lo - this.lo) > (hi - lo) * 0.004) this.dirty(); else { this.hi = hi; this.lo = lo; } }
    const top = 6, Y = (p: number) => top + ((this.hi - p) / (this.hi - this.lo)) * (pH - top), PY = (y: number) => this.hi - ((y - top) / (pH - top)) * (this.hi - this.lo);
    g.clearRect(0, 0, W, H); g.font = `500 11px 'Corgi Num', sans-serif`; g.textBaseline = 'middle';
    // 目盛り
    const raw = (this.hi - this.lo) / Math.max(3, pH / 56), mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(x => x * mag).find(x => x >= raw)!; g.textAlign = 'left';
    for (let p = Math.ceil(this.lo / step) * step; p < this.hi; p += step) { const y = Math.round(Y(p)) + 0.5; g.strokeStyle = GRID; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y); g.lineTo(pw, y); g.stroke(); g.fillStyle = T3; if (y > 8 && y < pH - 4 && Math.abs(y - Y(s.last)) > 15 && !(W < 480 && !S.review && extra.some(e => Math.abs(Y(e) - y) < 17))) g.fillText(P(Math.round(p * 10) / 10), pw + 6, y); }
    // 解説で注目している時間帯
    if (S.range && S.tf !== 'D') { const a = X(D.ofMinute(S.range[0])) - bw / 2 - 2, b = X(D.ofMinute(S.range[1])) + bw / 2 + 2, gr = g.createLinearGradient(0, 0, 0, pH); gr.addColorStop(0, 'rgba(232,200,113,.26)'); gr.addColorStop(1, 'rgba(232,200,113,.05)'); g.fillStyle = gr; g.fillRect(a, 0, Math.max(5, b - a), pH + volH + 6); }
    // 前日・昼休みの区切り
    const sepAt = (i: number, t: string) => { if (i <= i0 || i > i1 + 1) return; const x = Math.round(X(i) - bw / 2) + 0.5; g.strokeStyle = 'rgba(150,175,225,.22)'; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, pH + volH + 6); g.stroke(); g.setLineDash([]); if (t) { g.fillStyle = T3; g.textAlign = 'left'; g.fillText(t, x + 4, pH - 8); } };
    if (S.tf !== 'D') { D.days.forEach((i, x) => { if (i) sepAt(i, x === D.days.length - 1 || (BARS / MIN[S.tf]) * bw > 60 ? ago(D.days.length - 1 - x) : ''); }); sepAt(D.ofMinute(AM), bw > 0.8 ? '後場' : ''); /* 日の境目が見えないとき、いつの日かを左下に出す */ if (!S.review && i0 < D.prevN && !D.days.some(b => b > i0 && b <= i1 + 1)) { let d = D.days.length - 1; while (d > 0 && i0 < D.days[d]!) d--; g.fillStyle = T3; g.textAlign = 'left'; g.fillText(ago(D.days.length - 1 - d), 4, pH - 8); } }
    // 前日終値
    if (S.tf !== 'D') { const y = Y(s.spec.prevClose); if (y > 0 && y < pH) { g.strokeStyle = 'rgba(169,184,216,.5)'; g.setLineDash([1, 3]); g.lineWidth = 1; g.beginPath(); g.moveTo(0, y); g.lineTo(pw, y); g.stroke(); g.setLineDash([]); g.fillStyle = 'rgba(13,26,51,.78)'; const ly = y < 34 ? y + 9 : y - 7; if (W < 480) { if (!S.draft) { g.font = `500 10px 'Corgi Gothic', sans-serif`; g.fillStyle = 'rgba(169,184,216,.6)'; g.textAlign = 'left'; g.fillText('前日終値', 4, ly); g.font = `500 11px 'Corgi Num', sans-serif`; } } else if (ly > 22) { g.fillRect(2, ly - 8, 48, 15); g.fillStyle = T3; g.textAlign = 'left'; g.fillText('前日終値', 4, ly); } } }
    // 価格帯別出来高
    if (S.ind.profile && S.tf !== 'D' && s.bars.c.length > 3) { const n = 26, bins = Array(n).fill(0) as number[], h0 = Math.max(...s.bars.h), l0 = Math.min(...s.bars.l); for (let i = 0; i < s.bars.c.length; i++) { const a = Math.floor(((s.bars.l[i]! - l0) / (h0 - l0 + 1e-9)) * (n - 1)), b = Math.floor(((s.bars.h[i]! - l0) / (h0 - l0 + 1e-9)) * (n - 1)); for (let k = a; k <= b; k++) bins[k]! += s.bars.v[i]! / (b - a + 1); } const mx = Math.max(...bins); g.fillStyle = 'rgba(132,160,220,.2)'; bins.forEach((v, k) => { const a = Y(l0 + ((h0 - l0) * k) / n), b = Y(l0 + ((h0 - l0) * (k + 1)) / n), w = (v / mx) * pw * 0.26; g.fillRect(pw - w, b + 1, w, Math.max(1, a - b - 2)); }); }
    // 節目
    if (S.ind.levels && S.tf !== 'D') { const pc = Y(s.spec.prevClose), used: number[] = [pc < 34 ? pc + 9 : pc - 7, 10]; for (const l of [...s.levels].sort((a, b) => b.strength - a.strength)) { if (l.from > s.minute || (l.from >= 0 && S.hideNames)) continue; const y = Y(l.price); if (y < 4 || y > pH - 4) continue; g.strokeStyle = `rgba(169,184,216,${l.broken ? 0.18 : 0.4})`; g.setLineDash([7, 5]); g.lineWidth = 1; g.beginPath(); g.moveTo(0, y); g.lineTo(pw, y); g.stroke(); g.setLineDash([]); const at = W < 480 ? y - 7 : y; if (used.some(u => Math.abs(u - at) < 15)) continue; used.push(at); g.font = `500 11px 'Corgi Gothic', sans-serif`; const w = g.measureText(l.label).width; if (W < 480) { if (S.draft) continue; g.font = `500 10px 'Corgi Gothic', sans-serif`; g.fillStyle = 'rgba(169,184,216,.6)'; g.textAlign = 'left'; g.fillText(l.label, 4, y - 7); g.font = `500 11px 'Corgi Num', sans-serif`; continue; } g.fillStyle = 'rgba(13,26,51,.82)'; g.fillRect(3, y - 8, w + 8, 16); g.fillStyle = l.broken ? T3 : T2; g.textAlign = 'left'; g.fillText(l.label, 7, y + 0.5); g.font = `500 11px 'Corgi Num', sans-serif`; } }
    const clipPlot = () => { g.save(); g.beginPath(); g.rect(0, 0, pw, H); g.clip(); };
    // 出来高
    clipPlot(); const vy = pH + 6 + volH; const body = Math.max(1, bw * 0.72);
    for (let i = i0; i <= i1; i++) { const u = D.c[i]! >= D.o[i]!, h = Math.max(1, (Math.min(D.v[i]!, vm) / vm) * (volH - 4)); g.globalAlpha = i < D.prevN && S.tf !== 'D' ? 0.22 : 0.55; g.fillStyle = u ? this.up : this.down; g.fillRect(X(i) - body / 2, vy - h, body, h); }
    g.globalAlpha = 1;
    // ボリンジャーバンド（20本・±2σ）
    const sma = (n: number, i: number) => { const a = Math.max(0, i - n + 1); let t = 0; for (let k = a; k <= i; k++) t += D.c[k]!; return t / (i - a + 1); };
    if (S.ind.bb) { const A: [number, number, number][] = []; for (let i = Math.max(i0, 5); i <= i1; i++) { const m0 = sma(20, i), a = Math.max(0, i - 19); let v = 0; for (let k = a; k <= i; k++) v += (D.c[k]! - m0) ** 2; const sd = Math.sqrt(v / (i - a + 1)); A.push([X(i), Y(m0 + 2 * sd), Y(m0 - 2 * sd)]); } if (A.length > 1) { g.beginPath(); A.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); for (let k = A.length - 1; k >= 0; k--) g.lineTo(A[k]![0], A[k]![2]); g.closePath(); g.fillStyle = 'rgba(132,160,220,.08)'; g.fill(); g.strokeStyle = 'rgba(132,160,220,.42)'; g.lineWidth = 1; for (const q of [1, 2] as const) { g.beginPath(); A.forEach((z, k) => (k ? g.lineTo(z[0], z[q]) : g.moveTo(z[0], z[q]))); g.stroke(); } } }
    // ローソク足
    for (let i = i0; i <= i1; i++) {
      const x = X(i), o = D.o[i]!, c = D.c[i]!, u = c >= o, col = u ? this.up : this.down; g.globalAlpha = i < D.prevN && S.tf !== 'D' ? 0.38 : 1; g.fillStyle = col; const hy = Y(D.h[i]!), ly = Y(D.l[i]!), wk = bw > 4 ? 1.4 : 1; g.fillRect(x - wk / 2, hy, wk, Math.max(1, ly - hy)); const a = Y(Math.max(o, c)), b = Y(Math.min(o, c));
      if (bw > 2.2) { const r = bw > 6 ? 1.2 : 0, hh = Math.max(1.5, b - a); g.beginPath(); if (g.roundRect) g.roundRect(x - body / 2, a, body, hh, r); else g.rect(x - body / 2, a, body, hh); g.fill(); } else g.fillRect(x - body / 2, a, body, Math.max(1, b - a));
    }
    g.globalAlpha = 1;
    // 線
    const path = (f: (i: number) => number | null, col: string, w: number, dash: number[] = []) => { g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; g.setLineDash(dash); g.beginPath(); let on = false; for (let i = i0; i <= i1; i++) { const v = f(i); if (v === null) { on = false; continue; } const x = X(i), y = Y(v); if (on) g.lineTo(x, y); else g.moveTo(x, y); on = true; } g.stroke(); g.setLineDash([]); };
    if (S.ind.ma) { path(i => (i >= 74 ? sma(75, i) : null), LINE.ma75, 1.5, [6, 3]); path(i => (i >= 24 ? sma(25, i) : null), LINE.ma25, 1.6); path(i => (i >= 4 ? sma(5, i) : null), LINE.ma5, 1.3); }
    if (S.ind.vwap && S.tf !== 'D') path(i => D.vwap[i] ?? null, LINE.vwap, 2.4);
    // 仲間の売買
    if (S.mates && S.tf !== 'D') { const R = W < 480 ? 8.5 : 10, put: { x: number; y: number }[] = [], back = () => this.dirty(); for (const q of S.mates) { const im = avatar(q.k, back), did = new Set<string>(); for (const t of q.trades) { if (t.stock !== s.idx) continue; for (const [m, up] of [...t.entries.map(e => [e.m, t.side > 0] as const), ...t.exits.map(e => [e.m, t.side < 0] as const)]) {
      const i = D.ofMinute(m), id = `${i}${up}`; if (i < i0 || i > i1 || did.has(id)) continue; did.add(id); const x = X(i), z = up ? 1 : -1, tip = up ? Y(D.l[i]!) + 3 : Y(D.h[i]!) - 3; let y = tip + z * (R + 5); for (let k = 0; k < 4 && put.some(o => Math.hypot(o.x - x, o.y - y) < R * 1.7); k++) y += z * R * 1.7; y = Math.max(R + 2, Math.min(pH - R - 2, y)); put.push({ x, y });
      const col = up ? this.up : this.down; g.fillStyle = col; g.beginPath(); g.moveTo(x, tip); g.lineTo(x - 4, tip + z * 6); g.lineTo(x + 4, tip + z * 6); g.closePath(); if (Math.abs(y - tip) < R + 8) g.fill(); g.beginPath(); g.arc(x, y, R + 1.5, 0, 7); g.fill(); if (im) g.drawImage(im, x - R, y - R, R * 2, R * 2); } } } }
    // 自分の売買
    if (S.tf !== 'D') for (const t of S.trades) {
      if (t.stock !== s.idx) continue; const E = t.entries.map(e => ({ m: e.m, p: e.price, side: t.side })), Q = t.exits.map(e => ({ m: e.m, p: e.price, side: -t.side as 1 | -1 }));
      if (Q.length) { const a = E[0]!, b = Q[Q.length - 1]!; g.strokeStyle = t.pnl > 0 ? 'rgba(246,226,168,.85)' : 'rgba(180,195,225,.6)'; g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(D.ofMinute(a.m)), Y(a.p)); g.lineTo(X(D.ofMinute(b.m)), Y(b.p)); g.stroke(); g.setLineDash([]); }
      for (const z of [...E, ...Q]) { const x = X(D.ofMinute(z.m)), y0 = Y(z.p), y = y0 + z.side * 17; if (x < -10) continue; if (W < 480 && !S.review) { g.fillStyle = z.side > 0 ? this.up : this.down; g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath(); const b = y0 + z.side * 5; g.moveTo(x, b); g.lineTo(x - 5.5, b + z.side * 9); g.lineTo(x + 5.5, b + z.side * 9); g.closePath(); g.fill(); g.stroke(); continue; } g.fillStyle = SURF; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); g.fillStyle = z.side > 0 ? this.up : this.down; g.beginPath(); g.arc(x, y, 8.5, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 4, y - z.side * 7.5); g.lineTo(x + 4, y - z.side * 7.5); g.lineTo(x, y0 + z.side * 3); g.fill(); g.fillStyle = '#fff'; g.font = `700 10px 'Corgi Gothic', sans-serif`; g.textAlign = 'center'; g.fillText(z.side > 0 ? '買' : '売', x, y + 0.5); }
    }
    // 解説の番号
    this.pinHit = []; if (S.pins) for (const p of [...S.pins].sort((a, b) => Number(a.on) - Number(b.on))) { const x = X(D.ofMinute(p.m)); let above = Y(p.price) > 40, y = Y(p.price) + (above ? -24 : 24); const hit = (v: number) => this.pinHit.some(o => Math.abs(o.x - x) < 17 && Math.abs(o.y - v) < 17); if (hit(y)) for (const q of [Y(p.price) + (above ? 26 : -26), y - 19, y + 19, y - 38, y + 44, y + 63]) if (q > 12 && q < pH - 12 && !hit(q)) { y = q; break; } this.pinHit.push({ n: p.n, x, y }); g.strokeStyle = p.on ? GOLD : 'rgba(169,184,216,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x, Y(p.price)); g.stroke(); const r = p.on ? 11 : 8.5; g.fillStyle = SURF; g.beginPath(); g.arc(x, y, r + 1.5, 0, 7); g.fill(); g.fillStyle = p.on ? GOLD : '#2a467f'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = p.on ? '#2c1f06' : T1; g.font = `600 ${p.on ? 13 : 11}px 'Corgi Num', sans-serif`; g.textAlign = 'center'; g.fillText(String(p.n), x, y + 0.5); }
    g.restore();
    // RSI
    if (rsiH) { const y0 = vy + 4, ry = (v: number) => y0 + (1 - v / 100) * (rsiH - 6); g.strokeStyle = GRID; for (const v of [30, 70]) { g.beginPath(); g.moveTo(0, ry(v)); g.lineTo(pw, ry(v)); g.stroke(); g.fillStyle = T3; g.textAlign = 'left'; g.fillText(String(v), pw + 6, ry(v)); } let au = 0, ad = 0; const from = Math.max(1, i0 - 60); clipPlot(); g.beginPath(); g.strokeStyle = '#9fb4e6'; g.lineWidth = 1.5; let on = false; for (let i = from; i <= i1; i++) { const d = D.c[i]! - D.c[i - 1]!; au += (Math.max(0, d) - au) / 14; ad += (Math.max(0, -d) - ad) / 14; if (i < i0) continue; const v = au + ad ? (100 * au) / (au + ad) : 50, x = X(i); if (on) g.lineTo(x, ry(v)); else g.moveTo(x, ry(v)); on = true; } g.stroke(); g.restore(); g.fillStyle = T3; g.font = `500 11px 'Corgi Num', sans-serif`; g.textAlign = 'left'; g.fillText('RSI 14', 4, y0 + 6); }
    // 時刻
    g.font = `500 11px 'Corgi Num', sans-serif`; g.fillStyle = T3; g.textAlign = 'center'; const ty = H - timeH / 2; let lastX = -99;
    if (S.tf === 'D') { for (let i = i1; i >= i0; i -= Math.max(5, Math.round(70 / bw))) g.fillText(D.label(i), Math.max(18, X(i)), ty); }
    else { const k = MIN[S.tf] || 1, gap = [30, 60, 90, 120, 150].find(v => (v / k) * bw >= 52) ?? 999; D.days.forEach((base, x) => { const end = D.days[x + 1] ?? Infinity; for (let mm = 0; mm < BARS; mm += gap) { const i = base + Math.floor(mm / k); if (i >= end || i < i0 || i > i1 + pad) continue; const px = X(i); if (px < 14 || px > pw - 10 || px - lastX < 52) continue; lastX = px; g.fillText(clock(mm), px, ty); } }); }
    // 注文線
    // スマホ: チャートの上には何も置かず、値札はすべて右の目盛りに寄せる。重なる値札はずらして並べる
    const slim = W < 480 && !S.review, slots: { p: number; y: number; at: number; bg: string; fg: string; ch: string; k?: 'stop' | 'target' }[] = [];
    this.tags = []; const line = (p: number, col: string, txt: string, k?: 'stop' | 'target', dash: number[] = [6, 4]) => {
      if (slim) { const y = Y(p), yy = Math.max(9, Math.min(pH - 9, y)); if (y === yy) { const gr = g.createLinearGradient(0, 0, pw, 0); gr.addColorStop(0, col + '30'); gr.addColorStop(0.6, col + '70'); gr.addColorStop(1, col); g.strokeStyle = gr; g.lineWidth = 1; g.setLineDash(dash); g.beginPath(); g.moveTo(0, y); g.lineTo(pw, y); g.stroke(); g.setLineDash([]); } slots.push({ p, y: yy, at: yy, bg: col, fg: '#0a1428', ch: k === 'stop' ? '損' : k === 'target' ? '利' : txt.includes('指値') ? '待' : txt.startsWith('ここで') ? '入' : '建', ...(k ? { k } : {}) }); return; } const y = Y(p); if (y < -20 || y > pH + 20) return; const yy = Math.max(9, Math.min(pH - 9, y)); g.strokeStyle = col; g.lineWidth = 1.4; g.setLineDash(dash); g.beginPath(); g.moveTo(0, y); g.lineTo(pw, y); g.stroke(); g.setLineDash([]); g.font = `700 11px 'Corgi Gothic', sans-serif`; const w = g.measureText(txt).width + (k ? 24 : 12); g.fillStyle = col; rr(g, pw - w - 4, yy - 10, w, 20, 6); g.fill(); g.fillStyle = '#0a1428'; g.textAlign = 'left'; g.fillText(txt, pw - w + (k ? 14 : 2), yy + 0.5); if (k) { g.fillRect(pw - w + 3, yy - 4, 7, 1.6); g.fillRect(pw - w + 3, yy - 0.6, 7, 1.6); g.fillRect(pw - w + 3, yy + 2.8, 7, 1.6); this.tags.push({ k, y: yy, ly: y, out: Math.abs(y - yy) > 1 }); } priceTag(p, yy, col, '#0a1428'); };
    const priceTag = (p: number, y: number, bg: string, fg: string) => { g.fillStyle = bg; rr(g, pw + 1, y - 9.5, AX - 2, 19, 4); g.fill(); g.fillStyle = fg; g.font = `600 12px 'Corgi Num', sans-serif`; g.textAlign = 'left'; g.fillText(P(p), pw + 6, y + 0.5); };
    if (S.tf !== 'D') {
      for (const o of S.pending) if (o.price !== null) line(o.price, '#c9d4ee', `${o.side > 0 ? '買' : '売'}指値 ${o.qty}`);
      if (S.pos) { const q = S.pos, stop = S.draft ? null : this.mode === 'stop' ? this.dragP : q.stop, tg = S.draft ? null : this.mode === 'target' ? this.dragP : q.target; line(q.avg, '#f1f4fb', `${q.side > 0 ? '買' : '売'} ${q.qty.toLocaleString()}株`, undefined, [2, 3]); if (tg !== null) line(tg, '#6fd9b0', `利確 ${pct(((tg - q.avg) / q.avg) * 100 * q.side)}`, 'target'); if (stop !== null) line(stop, '#ffb35c', `損切 ${pct(((stop - q.avg) / q.avg) * 100 * q.side)}`, 'stop'); }
      if (S.draft) { const q = S.draft, stop = this.mode === 'stop' ? this.dragP : q.stop, tg = this.mode === 'target' ? this.dragP : q.target; if (stop !== null) { g.fillStyle = 'rgba(255,179,92,.1)'; g.fillRect(0, Math.min(Y(q.price), Y(stop)), pw, Math.abs(Y(q.price) - Y(stop))); } if (tg !== null) { g.fillStyle = 'rgba(111,217,176,.1)'; g.fillRect(0, Math.min(Y(q.price), Y(tg)), pw, Math.abs(Y(q.price) - Y(tg))); } line(q.price, '#f1f4fb', q.side > 0 ? 'ここで買う' : 'ここで売る', undefined, [2, 3]); if (tg !== null) line(tg, '#6fd9b0', '利確', 'target'); if (stop !== null) line(stop, '#ffb35c', '損切り', 'stop'); }
    }
    // 現在値
    if (!S.review || s.bars.c.length) { const y = Math.max(9, Math.min(pH - 9, Y(s.last))), u = s.last >= s.spec.prevClose; if (!S.review) { g.strokeStyle = u ? this.up : this.down; g.globalAlpha = 0.6; g.setLineDash([2, 2]); g.beginPath(); g.moveTo(0, y); g.lineTo(pw, y); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; } const bg = s.last === s.spec.prevClose ? T3 : u ? this.up : this.down; if (!slim) priceTag(s.last, y, bg, '#fff'); else {
      const cur = { p: s.last, y, at: y, bg, fg: '#fff', ch: '' }, A = [cur, ...slots].sort((a, b) => a.y - b.y || (a === cur ? -1 : 1)), GAP = 19, c = A.indexOf(cur);
      for (let i = c + 1; i < A.length; i++) A[i]!.at = Math.max(A[i]!.y, A[i - 1]!.at + GAP); for (let i = c - 1; i >= 0; i--) A[i]!.at = Math.min(A[i]!.y, A[i + 1]!.at - GAP);
      const over = A[A.length - 1]!.at - (pH + 14), under = 9 - A[0]!.at; if (over > 0) for (const t of A) t.at -= over; else if (under > 0) for (const t of A) t.at += under;
      for (const t of A) { const now = t === cur; if (Math.abs(t.at - t.y) > 2) { g.strokeStyle = t.bg; g.lineWidth = 1; g.beginPath(); g.moveTo(pw - 6, t.y); g.lineTo(pw + 1, t.at); g.stroke(); }
        g.fillStyle = now ? t.bg : SURF; rr(g, pw + 1, t.at - 9, AX - 2, 18, 4); g.fill(); if (!now) { g.strokeStyle = t.bg; g.lineWidth = 1.2; g.stroke(); g.fillStyle = t.bg; rr(g, pw + 1, t.at - 9, 14, 18, 4); g.fill(); g.fillStyle = '#0a1428'; g.font = `700 10px 'Corgi Gothic', sans-serif`; g.textAlign = 'center'; g.fillText(t.ch, pw + 8, t.at + 0.5); }
        g.fillStyle = now ? '#fff' : t.bg; g.font = `600 ${now ? 12.5 : 11.5}px 'Corgi Num', sans-serif`; g.textAlign = 'right'; g.fillText(P(t.p), pw + AX - 5, t.at + 0.5); if ('k' in t && t.k) { this.tags.push({ k: t.k as 'stop' | 'target', y: t.at, ly: t.y, out: Math.abs(Y(t.p) - t.y) > 1 }); g.fillStyle = t.bg; g.beginPath(); g.arc(pw - 5, t.y, 3.4, 0, 7); g.fill(); } }
      // 動かしている間だけ、幅を大きく出す
      if (this.mode === 'stop' || this.mode === 'target') { const e = S.draft?.price ?? S.pos?.avg ?? s.last, sd = S.draft?.side ?? S.pos?.side ?? 1, t = `${this.mode === 'stop' ? '損切り' : '利確'} ${P(this.dragP)}　${pct(((this.dragP - e) / e) * 100 * sd)}`; g.font = `700 13px 'Corgi Gothic', sans-serif`; const w = g.measureText(t).width + 20; g.fillStyle = this.mode === 'stop' ? '#ffb35c' : '#6fd9b0'; rr(g, 8, 6, w, 24, 7); g.fill(); g.fillStyle = '#0a1428'; g.textAlign = 'left'; g.fillText(t, 18, 18.5); }
    } }
    // 十字線
    if (this.cross && !this.mode.match(/stop|target/)) { const cx = this.cross.x, i = Math.max(i0, Math.min(i1, Math.round(S.review ? (cx - 4) / bw - 0.5 + this.off : right - (pw - cx) / bw + 0.5))), x = X(i), cy = Math.min(pH, this.cross.y); g.strokeStyle = 'rgba(241,244,251,.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, vy); g.moveTo(0, cy); g.lineTo(pw, cy); g.stroke(); priceTag(roundTick(PY(cy), s.spec.large), cy, '#dfe6f7', '#0a1428');
      const rows: [string, string][] = [['始', P(D.o[i]!)], ['高', P(D.h[i]!)], ['安', P(D.l[i]!)], ['終', P(D.c[i]!)], ['出来高', D.v[i]!.toLocaleString()]]; if (D.vwap[i]) rows.push(['VWAP', P(Math.round(D.vwap[i]! * 10) / 10)]); const bx = x > pw / 2 ? 6 : pw - 126, by = W < 480 && !S.review ? 24 : 6, bh = 24 + rows.length * 16; g.fillStyle = 'rgba(5,11,24,.92)'; rr(g, bx, by, 120, bh, 8); g.fill(); g.strokeStyle = 'rgba(217,180,91,.5)'; g.stroke(); g.fillStyle = GOLD; g.font = `600 12px 'Corgi Num','Corgi Gothic', sans-serif`; g.textAlign = 'left'; g.fillText(D.label(i), bx + 10, by + 12); rows.forEach(([a, b], k) => { g.fillStyle = T2; g.font = `500 11px 'Corgi Gothic', sans-serif`; g.textAlign = 'left'; g.fillText(a, bx + 10, by + 29 + k * 16); g.fillStyle = T1; g.font = `600 12px 'Corgi Num', sans-serif`; g.textAlign = 'right'; g.fillText(b, bx + 111, by + 29 + k * 16); }); }
  }

  private pos(e: PointerEvent | WheelEvent) { const r = this.el.getBoundingClientRect(); return { x: ((e.clientX - r.left) * this.W) / r.width, y: ((e.clientY - r.top) * this.H) / r.height }; }
  private priceAt(y: number) { const H = this.H, rsiH = this.st!.ind.rsi ? Math.min(64, H * 0.15) : 0, volH = Math.max(30, (H - rsiH) * 0.15), pH = H - 18 - rsiH - volH - 6; return roundTick(this.hi - ((y - 6) / (pH - 6)) * (this.hi - this.lo), this.st!.stock.spec.large); }
  private pd = (e: PointerEvent) => {
    const p = this.pos(e); this.pts.set(e.pointerId, p); try { this.el.setPointerCapture(e.pointerId); } catch { /* 合成イベントでは失敗してよい */ }
    if (this.pts.size === 2) { clearTimeout(this.hold); const [a, b] = [...this.pts.values()]; this.mode = 'pinch'; this.start = { ...this.start, bw: this.bw, d: Math.max(30, Math.hypot(a!.x - b!.x, a!.y - b!.y)) }; return; }
    const tag = this.st?.drag && this.tags.map(t => ({ t, d: Math.min(Math.abs(t.y - p.y), Math.abs(t.ly - p.y)) })).sort((a, b) => a.d - b.d)[0];
    if (tag && tag.d < 18 && p.x > this.W * 0.6) { this.mode = tag.t.k; this.grabOut = tag.t.out; this.start = { x: p.x, y: p.y, off: this.off, bw: this.bw, d: 0, t: Date.now() }; this.dragP = this.priceAt(tag.t.y); this.dirty(); return; }
    const pin = this.pinHit.find(q => Math.hypot(q.x - p.x, q.y - p.y) < 20); if (pin && this.st?.tap) { this.st.tap(pin.n); return; }
    this.mode = 'pan'; this.start = { x: p.x, y: p.y, off: this.off, bw: this.bw, d: 0, t: Date.now() }; if (e.pointerType !== 'mouse') this.hold = setTimeout(() => { this.mode = 'cross'; this.cross = p; this.dirty(); }, 260) as unknown as number;
  };
  private pm = (e: PointerEvent) => {
    const p = this.pos(e); if (this.pts.has(e.pointerId)) this.pts.set(e.pointerId, p);
    if (this.mode === 'pinch' && this.pts.size === 2) { const [a, b] = [...this.pts.values()]; this.bw = Math.max(1, Math.min(30, (this.start.bw * Math.hypot(a!.x - b!.x, a!.y - b!.y)) / this.start.d)); this.dirty(); return; }
    if (this.mode === 'stop' || this.mode === 'target') { const dx = Math.abs(p.x - this.start.x), dy = Math.abs(p.y - this.start.y); if (!this.start.d) { if (Math.max(dx, dy) < 6) return; /* 横になぞったときは、線ではなくチャートを動かす。画面の外にある値段も、なぞっては動かさない */ if (dx >= dy || this.grabOut) { this.mode = 'pan'; this.pm(e); return; } } this.start.d = 1; this.dragP = this.priceAt(p.y); this.st?.drag?.(this.mode, this.dragP, false); this.dirty(); return; }
    if (this.mode === 'cross' || (!this.mode && e.pointerType === 'mouse')) { this.cross = p; this.dirty(); return; }
    if (this.mode === 'pan') { if (Math.hypot(p.x - this.start.x, p.y - this.start.y) > 6) clearTimeout(this.hold); if (Math.abs(p.x - this.start.x) > 4) { this.cross = null; this.off = this.start.off + ((p.x - this.start.x) / this.bw) * (this.st?.review ? -1 : 1); this.dirty(); } }
  };
  private pu = (e: PointerEvent) => { this.pts.delete(e.pointerId); clearTimeout(this.hold); if (this.mode === 'stop' || this.mode === 'target') { const k = this.mode; if (this.start.d) this.st?.drag?.(k, this.dragP, true); else if (e.type === 'pointerup') { this.tapK = k; setTimeout(this.fire, 320); } } if (this.mode === 'cross') this.cross = null; this.mode = ''; this.dirty(); };
  /** 札を押したときの小窓は、click が届いてから開く（先に開くと、その click で閉じてしまう） */
  private fire = () => { const k = this.tapK; this.tapK = null; if (k) this.st?.tapLine?.(k); };
  private pl = () => { if (!this.mode) { this.cross = null; this.dirty(); } };
  private wh = (e: WheelEvent) => { e.preventDefault(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) this.off += ((e.deltaX || e.deltaY) / this.bw) * (this.st?.review ? 1 : -1); else this.bw = Math.max(1, Math.min(30, this.bw * (e.deltaY < 0 ? 1.12 : 0.89))); this.dirty(); };
}
let AX = 56;
function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
