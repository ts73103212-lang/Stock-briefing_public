import { save } from '../../game/store';
/** 効果音はすべてその場で合成する（音源ファイルなし） */
let ctx: AudioContext | null = null, out: GainNode, noise: AudioBuffer;
function ac(): AudioContext | null {
  if (!save.value.settings.sound && !save.value.settings.music) return null;
  if (!ctx) { try { ctx = new AudioContext(); } catch { return null; } const c = ctx.createDynamicsCompressor(); out = ctx.createGain(); out.gain.value = 0.5; out.connect(c).connect(ctx.destination); noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  if (ctx.state !== 'running') void ctx.resume().catch(() => {}); return ctx;
}
function tone(f: number, at: number, len: number, vol: number, type: OscillatorType = 'sine', to?: number, dest?: AudioNode) { const c = ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(dest ?? out); o.start(t); o.stop(t + len + 0.05); }
function hiss(at: number, len: number, vol: number, f: number, q = 1) { const c = ctx!, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * 0.5, len + 0.05); }
const bell = (at: number, f: number, v: number) => { [1, 2.76, 5.4, 8.93].forEach((k, i) => tone(f * k, at, 2.6 / (i + 1), v / (i * 1.7 + 1))); };
const SFX = {
  tap: () => { tone(900, 0, 0.05, 0.07, 'triangle'); }, tab: () => { tone(620, 0, 0.06, 0.08, 'triangle'); tone(930, 0.03, 0.07, 0.05, 'triangle'); },
  buy: () => { tone(523, 0, 0.12, 0.16, 'triangle'); tone(784, 0.07, 0.18, 0.16, 'triangle'); hiss(0, 0.05, 0.12, 3000); }, sell: () => { tone(784, 0, 0.12, 0.16, 'triangle'); tone(523, 0.07, 0.18, 0.16, 'triangle'); hiss(0, 0.05, 0.12, 2400); },
  win: () => { [659, 784, 988, 1319].forEach((f, i) => tone(f, i * 0.07, 0.3, 0.14, 'triangle')); for (let i = 0; i < 6; i++) tone(2200 + Math.random() * 1600, 0.2 + i * 0.05, 0.1, 0.05); },
  lose: () => { tone(330, 0, 0.22, 0.12, 'triangle', 294); tone(262, 0.14, 0.34, 0.12, 'triangle', 247); }, stop: () => { hiss(0, 0.06, 0.25, 1400, 2); tone(392, 0.02, 0.2, 0.13, 'triangle'); tone(494, 0.16, 0.26, 0.1, 'triangle'); },
  bell: () => { bell(0, 740, 0.16); bell(0.5, 740, 0.14); }, gong: () => { bell(0, 330, 0.2); bell(0.8, 330, 0.17); bell(1.6, 330, 0.15); },
  coin: () => { tone(1568, 0, 0.07, 0.1, 'square'); tone(2093, 0.06, 0.24, 0.08, 'square'); }, news: () => { tone(880, 0, 0.09, 0.1); tone(880, 0.13, 0.09, 0.1); tone(1175, 0.26, 0.2, 0.1); },
  level: () => { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => { tone(f, i * 0.09, 0.5, 0.12, 'triangle'); }); bell(0.55, 1047, 0.08); }, stamp: () => { tone(120, 0, 0.18, 0.5, 'sine', 50); hiss(0, 0.09, 0.4, 700); },
  paper: () => { hiss(0, 0.13, 0.12, 4200, 0.6); }, warn: () => { tone(311, 0, 0.13, 0.12, 'square'); tone(277, 0.14, 0.2, 0.1, 'square'); }, calm: () => { tone(698, 0, 0.2, 0.07); tone(1047, 0.09, 0.3, 0.06); }, down: () => { tone(466, 0, 0.2, 0.08, 'sine', 370); },
  woof: () => { const c = ctx!; for (const at of [0, 0.19]) { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(900, c.currentTime + at); f.frequency.exponentialRampToValueAtTime(420, c.currentTime + at + 0.12); f.Q.value = 2.2; f.connect(out); tone(430, at, 0.13, 0.6, 'sawtooth', 210, f); hiss(at, 0.05, 0.12, 1100); } },
};
export type Sfx = keyof typeof SFX;
export function sfx(k: Sfx) { if (!save.value.settings.sound) return; if (ac()) try { SFX[k](); } catch { /* 音が出せない環境では無音 */ } }
export function buzz(p: number | number[]) { if (save.value.settings.haptics) try { navigator.vibrate?.(p); } catch { /* 非対応 */ } }

// ── BGM: 兜町の夜っぽい、ゆっくりした和音を自動でつないでいく ──
let mt = 0, bar = 0; const CH = [[146.8, 349.2, 440, 523.3, 659.3], [98, 349.2, 440, 493.9, 659.3], [130.8, 329.6, 392, 493.9, 587.3], [110, 329.6, 392, 523.3, 587.3]], SC = [523.3, 587.3, 659.3, 784, 880, 987.8];
function measure() { if (!ctx || document.hidden) return; const c = CH[bar++ % 4]!; tone(c[0]!, 0, 2.6, 0.13, 'triangle'); tone(c[0]! * 1.5, 1.6, 1.2, 0.06, 'triangle'); for (const at of [0.05, 1.45]) c.slice(1).forEach((f, i) => tone(f, at + i * 0.012, at < 1 ? 1.7 : 1.3, 0.026)); for (let i = 0; i < 8; i++) hiss(i * 0.4 + (i % 2 ? 0.07 : 0), 0.05, i % 2 ? 0.009 : 0.016, 7000); if (Math.random() < 0.65) { let k = Math.floor(Math.random() * 6), at = 0.4; for (let i = 0; i < 4; i++) { tone(SC[k]!, at, 0.55, 0.03); at += Math.random() < 0.5 ? 0.4 : 0.47; k = Math.max(0, Math.min(5, k + Math.floor(Math.random() * 3) - 1)); } } }
export function music(on: boolean) { clearInterval(mt); mt = 0; if (on && ac()) { measure(); mt = setInterval(measure, 3200) as unknown as number; } }
