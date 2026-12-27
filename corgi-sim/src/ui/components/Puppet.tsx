import { useEffect, useRef } from 'preact/hooks';
import foe from '../../content/foe.json';
import { motionOK } from '../lib/fx';

/**
 * 「鬼」のフランク先生とダニエレの、動く絵。
 * 1枚の絵を横の細い帯に分け、帯ごとに横ずれと縦の伸びを少しずつ変えて描く。首から上がゆれ、胸が息をし、笑うと肩が上下する。
 * まばたきと口は、描き分けた小さな絵を上に重ねる。絵の作り方は tools/art/build_foe.py。「演出」を切っているときは、動かない1枚になる
 */
interface Def { w: number; h: number; parts?: Partial<Record<'b' | '1' | '2', number[]>>; watch?: number[]; eye?: number[][] }
const META = foe as Record<string, Def>;
export type Pose = keyof typeof foe;
/** 動き方。calm=ふだん、laugh=高笑い、rage=怒りにふるえる、shock=おどろく */
export type Act = 'calm' | 'laugh' | 'rage' | 'shock';

const pics = new Map<string, HTMLImageElement>(), wake = new Set<() => void>();
const pic = (n: string) => { let i = pics.get(n); if (!i) { i = new Image(); i.onload = () => wake.forEach(f => f()); i.src = `./art/foe/${n}.webp`; pics.set(n, i); } return i; };
const ok = (i: HTMLImageElement) => i.complete && i.naturalWidth > 0;
/** 出てくる前に読んでおく絵 */
export const preload = (ns: string[]) => { for (const n of new Set(ns)) { pic(n); const d = META[n]; if (d) { for (const k of Object.keys(d.parts ?? {})) pic(`${n}_${k}`); if (d.watch) pic(`${n}_w`); } if (n === 'oni_aura') pic('oni_eyes'); } };

/** 動く絵は全部、同じ時計で毎秒30コマほど描く */
const subs = new Set<(t: number) => void>(); let raf = 0, last = 0, prev = 0, avg = 16, gap = 30;
const beat = (n: number) => { raf = requestAnimationFrame(beat); avg += (Math.min(200, n - prev) - avg) * 0.04; prev = n; if (avg > 45) gap = 64; /* 遅い端末では、描く回数を半分にする */ if (n - last < gap) return; last = n; subs.forEach(f => f(n / 1000)); };
function run(f: (t: number) => void) { subs.add(f); if (!raf) { prev = performance.now(); avg = 16; gap = 30; raf = requestAnimationFrame(beat); } return () => { subs.delete(f); if (!subs.size) { cancelAnimationFrame(raf); raf = 0; } }; }
const sin = Math.sin, clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), soft = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); };

/** 絵 S を (x,y,w,h) に、帯に分けて描く。src は「上から何割の所に、絵のどこを写すか」、dx は横ずれ、sx は横幅の倍率 */
function ribbon(c: CanvasRenderingContext2D, S: HTMLCanvasElement | HTMLImageElement, x: number, y: number, w: number, h: number, step: number, src: (v: number) => number, dx: (v: number) => number, sx: (v: number) => number, top = 0) {
  const W = S.width, H = S.height; for (let i = -Math.ceil(top / step) * step; i < h; i += step) { const u0 = src(i / h), u1 = src((i + step) / h), a = Math.max(0, u0), b = Math.min(1, u1); if (b <= a) continue; const f = step / (u1 - u0), k = sx(i / h), ww = w * k; c.drawImage(S, 0, a * H, W, (b - a) * H, x + (w - ww) / 2 + dx(i / h), y + i + (a - u0) * f, ww, (b - a) * f); }
}
/** 画面の大きさに合わせて canvas の画素数を決め、変わったら描き直す */
function useCanvas(draw: () => void, max = 2) {
  const el = useRef<HTMLCanvasElement>(null), size = useRef({ w: 0, h: 0 }), d = useRef(draw); d.current = draw;
  useEffect(() => { const c = el.current!, fit = () => { const r = Math.min(max, devicePixelRatio || 1), w = Math.round(c.clientWidth * r), h = Math.round(c.clientHeight * r); if (!w || (w === c.width && h === c.height)) return; c.width = w; c.height = h; size.current = { w, h }; d.current(); }, o = new ResizeObserver(fit), re = () => d.current(); o.observe(c); fit(); wake.add(re); return () => { o.disconnect(); wake.delete(re); }; }, []);
  return [el, size] as const;
}

/** 絵の外に、ゆれの分だけ広く取る余白（絵の高さに対する割合）。左右と上 */
const PX = 0.07, PT = 0.05;
interface Props {
  n: Pose; label?: string; /** 話している */ talk?: boolean; act?: Act; /** 0=明るい 1=話していない側の暗さ */ dim?: number; /** 1=まっ黒な影 */ veil?: number; /** 暗がりで目だけを光らせる（0〜1） */ gleam?: number;
  /** 目を閉じたまま */ shut?: boolean; flip?: boolean; cls?: string; /** 影や暗さが変わる速さ（1秒あたり） */ rate?: number;
}
export function Puppet(p: Props) {
  const P = useRef(p); P.current = p; const D = META[p.n]!, full = D.w < D.h * 0.62, neck = full ? 0.36 : 0.74;
  const S = useRef({ off: null as HTMLCanvasElement | null, key: '', at: 0, blink: 0, next: 0, mouth: 0, mt: 0, dim: p.dim ?? 0, veil: p.veil ?? 0, gleam: p.gleam ?? 0, t: 0, seed: Math.random() * 9, flick: 0, talk: 0 });
  const paint = (now: number, live: boolean) => {
    const c = el.current?.getContext('2d'), { w: CW, h: CH } = size.current, q = P.current, s = S.current, d = META[q.n]!, base = pic(q.n); if (!c || !CW || !ok(base)) return;
    const h = CH / (1 + PT), w = (h * d.w) / d.h, x = (CW - w) / 2, y = CH - h, k = h / d.h, dt = Math.min(0.1, now - s.t); s.t = now;
    // まばたきと口
    let eye = q.shut, m = 0; if (live) {
      if (now > s.next) { s.blink = now; s.next = now + (Math.random() < 0.2 ? 0.28 : 2.2 + Math.random() * 3.4); if (Math.random() < 0.5) s.flick = now; } if (now - s.blink < 0.12) eye = true;
      if (q.talk) { if (now > s.mt) { s.mt = now + 0.075 + Math.random() * 0.07; s.mouth = s.mouth === 1 ? (Math.random() < 0.62 ? 2 : 0) : 1; } m = s.mouth; }
      const g = 1 - Math.exp(-dt * (q.rate ?? 9)); s.dim += ((q.dim ?? 0) - s.dim) * g; s.veil += ((q.veil ?? 0) - s.veil) * g; s.gleam += ((q.gleam ?? 0) - s.gleam) * g; s.talk += ((q.talk ? 1 : 0) - s.talk) * (1 - Math.exp(-dt * 8));
    } else { s.dim = q.dim ?? 0; s.veil = q.veil ?? 0; s.gleam = q.gleam ?? 0; s.talk = 0; }
    // 1枚に重ねておく。同じ組み合わせの間は使い回す
    const swing = d.watch && live ? sin(now * 2.5) * 0.13 : 0, key = `${q.n}|${CW}x${CH}|${eye ? 1 : 0}${m}|${swing.toFixed(3)}`; const O = (s.off ??= document.createElement('canvas'));
    if (key !== s.key) {
      const W = Math.round(w), H = Math.round(h); if (O.width !== W || O.height !== H) { O.width = W; O.height = H; } const o = O.getContext('2d')!; o.imageSmoothingQuality = 'high'; o.clearRect(0, 0, W, H); o.drawImage(base, 0, 0, W, H); let whole = true;
      for (const f of [eye ? 'b' : '', m ? String(m) : ''] as const) { const r = f && d.parts?.[f as 'b']; if (!r) continue; const i = pic(`${q.n}_${f}`); if (ok(i)) o.drawImage(i, r[0]! * k, r[1]! * k, r[2]! * k, r[3]! * k); else whole = false; }
      if (d.watch) { const i = pic(`${q.n}_w`), [a, b, ww, hh, px, py] = d.watch as [number, number, number, number, number, number]; if (ok(i)) { o.save(); o.translate(px * k, py * k); o.rotate(swing); o.drawImage(i, (a - px) * k, (b - py) * k, ww * k, hh * k); o.restore(); } else whole = false; }
      s.key = whole ? key : '';
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, CW, CH);
    if (!live) c.drawImage(O, x, y);
    else {
      const T = now + s.seed, act = q.act ?? 'calm', e = now - s.at, spring = Math.exp(-e * 8) * Math.cos(e * 22), burst = act === 'laugh' ? soft(sin(T * 2.1) * 1.6 + 0.9) : 0, ha = burst * Math.abs(sin(T * 9.5));
      const breath = act === 'rage' ? 0.011 * sin(T * 3.4) : 0.0065 * sin(T * 1.55), puff = breath - spring * (act === 'shock' ? 0.06 : 0.026) + ha * 0.013, nod = s.talk * 0.0065 * (sin(T * 7.4) + 0.6 * sin(T * 4.1)) + 0.0022 * sin(T * 1.55 + 1) - ha * 0.006 - (act === 'shock' ? spring * 0.03 : 0), tilt = h * ((act === 'laugh' ? 0.011 : 0.0085) * sin(T * 0.83) + 0.0045 * sin(T * 1.9 + 2) + s.talk * 0.0055 * sin(T * 2.9)), tr = act === 'rage' ? h * 0.0018 * sin(T * 47) : act === 'shock' ? h * 0.0011 * sin(T * 40) * Math.exp(-e * 0.5) : 0, fl = now - s.flick, ear = fl < 0.5 ? h * 0.007 * Math.exp(-fl * 7) * sin(fl * 34) : 0, bend = full ? h * 0.004 * sin(T * 0.83) : 0;
      const head = (v: number) => soft((neck - v) / neck * 1.25), src = (v: number) => 1 - (1 - v) / (1 + puff) - nod * head(v) * 0.6, dx = (v: number) => tilt * Math.pow(Math.max(0, neck + 0.08 - v) / neck, 1.3) + tr + (v < 0.2 ? ear * (1 - v / 0.2) : 0) + bend * (1 - v), sx = (v: number) => 1 + breath * 0.9 * Math.exp(-(((v - neck - 0.1) / 0.16) ** 2));
      ribbon(c, O, x, y, w, h, Math.max(2, Math.round(CH / 260)), src, dx, sx, y);
      if (s.veil > 0.01 && s.gleam > 0.01) c.translate(dx(0.42), 0);
    }
    if (s.dim > 0.01 || s.veil > 0.01) { const t = c.getTransform(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; if (s.dim > 0.01) { c.fillStyle = `rgba(6,12,30,${0.52 * s.dim})`; c.fillRect(0, 0, CW, CH); } if (s.veil > 0.01) { c.fillStyle = `rgba(3,4,11,${Math.min(1, s.veil)})`; c.fillRect(0, 0, CW, CH); } c.globalCompositeOperation = 'source-over'; c.setTransform(t); }
    if (s.gleam > 0.01 && d.eye) { c.save(); c.beginPath(); for (const e of d.eye) { let cy = 0; for (let i = 1; i < e.length; i += 2) cy += e[i]!; cy /= e.length / 2; for (let i = 0; i < e.length; i += 2) { const X = x + e[i]! * k, Y = y + (cy + (e[i + 1]! - cy) * clamp(s.gleam)) * k; if (i) c.lineTo(X, Y); else c.moveTo(X, Y); } c.closePath(); } c.save(); c.shadowColor = q.n.startsWith('oni') ? '#ff6a3a' : '#8fd0ff'; c.shadowBlur = 26 * k * (1.6 + 0.5 * sin(now * 2)); c.fillStyle = c.shadowColor; c.globalAlpha = 0.9 * clamp(s.gleam); c.fill(); c.restore(); c.clip(); c.globalAlpha = 1; c.drawImage(O, x, y); c.restore(); }
  };
  const [el, size] = useCanvas(() => paint(performance.now() / 1000, motionOK()));
  useEffect(() => { S.current.at = S.current.t = performance.now() / 1000; S.current.next = S.current.at + 0.9 + Math.random() * 2; S.current.mouth = 0; }, [p.n]);
  useEffect(() => { if (motionOK()) return run(t => paint(t, true)); paint(performance.now() / 1000, false); return undefined; });
  return <div class={`pup ${p.n} ${p.cls ?? ''}`} style={{ aspectRatio: `${D.w} / ${D.h}` }}><canvas ref={el} {...(p.label ? { role: 'img', 'aria-label': p.label } : { 'aria-hidden': true })} style={{ left: `${(-PX * D.h * 100) / D.w}%`, width: `${100 + (2 * PX * D.h * 100) / D.w}%`, top: `${-PT * 100}%`, height: `${100 + PT * 100}%`, ...(p.flip ? { transform: 'scaleX(-1)' } : {}) }} /></div>;
}

/** 「鬼」が背負う影。煙が下から上へゆらめき、光る目がひらく。power=濃さ、open=目のひらき（どちらも0〜1） */
export function Aura({ power = 1, open = 1, rate = 3, cls = '' }: { power?: number; open?: number; rate?: number; cls?: string }) {
  const P = useRef({ power, open, rate }); P.current = { power, open, rate }; const S = useRef({ p: motionOK() ? 0 : power, o: motionOK() ? 0 : open, t: 0 });
  const paint = (now: number, live: boolean) => {
    const c = el.current?.getContext('2d'), { w: CW, h: CH } = size.current, q = P.current, s = S.current, A = pic('oni_aura'), E = pic('oni_eyes'); if (!c || !CW || !ok(A)) return; const g = live ? 1 - Math.exp(-Math.min(0.1, now - s.t) * q.rate) : 1; s.t = now; s.p += (q.power - s.p) * g; s.o += (q.open - s.o) * g;
    c.clearRect(0, 0, CW, CH); if (s.p < 0.01) return; const w = CW / 1.16, x = (CW - w) / 2, h = CH, gone = 1 - s.p, dx = (v: number) => (live ? w * Math.pow(1.02 - v, 0.75) * (0.02 * sin(v * 9 + now * 1.5) + 0.011 * sin(v * 23 + now * 2.7) + gone * 0.07 * sin(v * 14 + now * 4)) : 0);
    c.globalAlpha = Math.min(1, s.p * 1.15); if (live) ribbon(c, A, x, 0, w, h, Math.max(2, Math.round(CH / 240)), v => v + gone * 0.24 * (1 - v) + 0.004 * sin(v * 17 + now * 2.1), dx, v => 1 + gone * 0.3 * (1 - v)); else c.drawImage(A, x, 0, w, h);
    if (ok(E) && s.o > 0.01) { const v = 428 / 1900, eh = (h * 144) / 1900; c.globalAlpha = s.p * (live ? 0.86 + 0.14 * sin(now * 2.6) : 1); c.drawImage(E, x + (w * 352) / 1000 + dx(v), h * v - (eh / 2) * s.o, (w * 332) / 1000, eh * s.o); } c.globalAlpha = 1;
  };
  const [el, size] = useCanvas(() => paint(performance.now() / 1000, motionOK()), 1.25); // 煙はぼけた絵なので、粗くてよい。その分、軽い
  useEffect(() => { if (motionOK()) return run(t => paint(t, true)); paint(0, false); return undefined; });
  return <div class={`aura ${cls}`} aria-hidden="true"><canvas ref={el} /></div>;
}
/** 影を背負って立つ、「鬼」の全身。体は影の絵の中の決まった場所に立つ */
export const OniFig = ({ power = 1, open = 1, rate, cls = '', ...q }: Omit<Props, 'n'> & { power?: number; open?: number }) => <div class={`onifig ${cls}`}><Aura power={power} open={open} {...(rate ? { rate } : {})} /><Puppet n="oni_front" {...(rate ? { rate } : {})} {...q} /></div>;
