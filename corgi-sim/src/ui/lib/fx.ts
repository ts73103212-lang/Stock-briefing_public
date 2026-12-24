import { save } from '../../game/store';
/** 画面全体に重ねる粒子の演出 */
interface P { x: number; y: number; vx: number; vy: number; g: number; r: number; vr: number; s: number; life: number; max: number; k: 'coin' | 'paper' | 'spark' | 'paw' | 'heart' | 'text'; c: string; t?: string }
let cv: HTMLCanvasElement | null = null, g: CanvasRenderingContext2D, ps: P[] = [], raf = 0, last = 0;
export function mountFx(c: HTMLCanvasElement | null) { cv = c; if (c) g = c.getContext('2d')!; }
export const motionOK = () => save.value.settings.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
function loop(now: number) {
  if (!cv) return; const dt = Math.min(0.05, (now - last) / 1000), D = Math.min(2, devicePixelRatio), W = innerWidth, H = innerHeight; last = now; if (cv.width !== W * D || cv.height !== H * D) { cv.width = W * D; cv.height = H * D; } g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H);
  ps = ps.filter(p => (p.life += dt) < p.max && p.y < H + 60);
  for (const p of ps) {
    p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; const a = Math.min(1, (p.max - p.life) / 0.35); g.save(); g.globalAlpha = a; g.translate(p.x, p.y);
    if (p.k === 'coin') { g.rotate(0.3); g.scale(Math.cos(p.r) || 0.05, 1); g.fillStyle = '#8f6a24'; g.beginPath(); g.arc(0, 1.5, p.s, 0, 7); g.fill(); g.fillStyle = '#e8c871'; g.beginPath(); g.arc(0, 0, p.s, 0, 7); g.fill(); g.strokeStyle = '#fff3cc'; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, p.s * 0.68, 0, 7); g.stroke(); }
    else if (p.k === 'paper') { g.rotate(p.r); g.scale(1, Math.cos(p.r * 1.7)); g.fillStyle = p.c; g.fillRect(-p.s, -p.s * 0.55, p.s * 2, p.s * 1.1); }
    else if (p.k === 'spark') { g.fillStyle = p.c; g.beginPath(); const s = p.s * a; g.moveTo(0, -s); g.quadraticCurveTo(0, 0, s, 0); g.quadraticCurveTo(0, 0, 0, s); g.quadraticCurveTo(0, 0, -s, 0); g.quadraticCurveTo(0, 0, 0, -s); g.fill(); }
    else if (p.k === 'paw') { g.rotate(p.r); g.fillStyle = p.c; for (const [x, y, r] of [[0, 3, 5], [-6, -3, 2.6], [-2.2, -6.4, 2.7], [2.2, -6.4, 2.7], [6, -3, 2.6]]) { g.beginPath(); g.arc((x! * p.s) / 8, (y! * p.s) / 8, (r! * p.s) / 8, 0, 7); g.fill(); } }
    else if (p.k === 'heart') { g.rotate(Math.sin(p.r) * 0.3); g.scale(p.s / 10, p.s / 10); g.fillStyle = p.c; g.beginPath(); g.moveTo(0, 8); g.bezierCurveTo(-14, -2, -7, -12, 0, -4); g.bezierCurveTo(7, -12, 14, -2, 0, 8); g.fill(); }
    else { g.font = `600 ${p.s}px 'Corgi Num', sans-serif`; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#050b18'; g.lineJoin = 'round'; g.strokeText(p.t!, 0, 0); g.fillStyle = p.c; g.fillText(p.t!, 0, 0); }
    g.restore();
  }
  raf = ps.length ? requestAnimationFrame(loop) : 0; if (!raf) g.clearRect(0, 0, W, H);
}
const add = (p: P[]) => { ps.push(...p); if (ps.length > 400) ps = ps.slice(-400); if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
const R = (a: number, b: number) => a + Math.random() * (b - a);
export function coins(x: number, y: number, n = 16) { if (motionOK()) add(Array.from({ length: n }, () => ({ x, y, vx: R(-170, 170), vy: R(-460, -180), g: 980, r: R(0, 6), vr: R(6, 14), s: R(6, 9), life: 0, max: 1.6, k: 'coin' as const, c: '' }))); }
export function confetti(n = 90) { if (motionOK()) add(Array.from({ length: n }, () => ({ x: R(0, innerWidth), y: R(-160, -10), vx: R(-30, 30), vy: R(80, 220), g: 60, r: R(0, 6), vr: R(-5, 5), s: R(4, 7), life: 0, max: R(2.6, 4.2), k: 'paper' as const, c: ['#d9b45b', '#f6e2a8', '#3c97ee', '#ef5a6b', '#f7efdc'][Math.floor(R(0, 5))]! }))); }
export function sparks(x: number, y: number, n = 12, c = '#f6e2a8') { if (motionOK()) add(Array.from({ length: n }, () => { const a = R(0, 6.28), v = R(40, 190); return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 40, r: 0, vr: 0, s: R(4, 10), life: 0, max: R(0.5, 1), k: 'spark' as const, c }; })); }
export function hearts(x: number, y: number, n = 7) { if (motionOK()) add(Array.from({ length: n }, () => ({ x: x + R(-26, 26), y: y + R(-10, 10), vx: R(-34, 34), vy: R(-150, -80), g: 30, r: R(0, 6), vr: R(3, 6), s: R(7, 13), life: 0, max: R(0.9, 1.5), k: 'heart' as const, c: ['#ff8fa3', '#ef5a6b', '#ffc2cc'][Math.floor(R(0, 3))]! }))); }
export function pop(x: number, y: number, t: string, c: string, s = 22) { add([{ x, y, vx: 0, vy: -62, g: 40, r: 0, vr: 0, s, life: 0, max: 1.5, k: 'text', c, t }]); }
