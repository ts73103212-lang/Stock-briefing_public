import { save } from '../../game/store';
import { Band, Player, type Track } from './bgm';
/** 効果音はすべてその場で合成する（音源ファイルなし） */
let ctx: AudioContext | null = null, out: GainNode, noise: AudioBuffer;
function ac(): AudioContext | null {
  if (!save.value.settings.sound && !save.value.settings.bgm) return null;
  if (!ctx) { try { ctx = new AudioContext(); } catch { return null; } const c = ctx.createDynamicsCompressor(); out = ctx.createGain(); out.gain.value = 0.5; out.connect(c).connect(ctx.destination); noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  if (ctx.state !== 'running') void ctx.resume().catch(() => {}); return ctx;
}
function tone(f: number, at: number, len: number, vol: number, type: OscillatorType = 'sine', to?: number, dest?: AudioNode) { const c = ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(dest ?? out); o.start(t); o.stop(t + len + 0.05); }
function hiss(at: number, len: number, vol: number, f: number, q = 1) { const c = ctx!, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * 0.5, len + 0.05); }
const bell = (at: number, f: number, v: number) => { [1, 2.76, 5.4, 8.93].forEach((k, i) => tone(f * k, at, 2.6 / (i + 1), v / (i * 1.7 + 1))); };
/** 曲と同じ楽器を、効果音でも使う（音の高さは MIDI の番号） */
let fx: Band | null = null; const band = () => (fx ??= new Band(ctx!, out));
/** 下から迫り上がって、頂点でぷつりと切れる。f から to へ、len 秒 */
function swell(f: number, to: number, len: number, vol: number, src: OscillatorNode | AudioBufferSourceNode, q = 1) { const c = ctx!, t = c.currentTime, b = c.createBiquadFilter(), g = c.createGain(); b.type = 'buffer' in src ? 'bandpass' : 'lowpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(vol * 0.02, t); g.gain.exponentialRampToValueAtTime(vol, t + len - 0.04); g.gain.linearRampToValueAtTime(0, t + len); src.connect(b).connect(g).connect(out); src.start(t); src.stop(t + len + 0.02); }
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
  // 大一番の演出
  thunder: () => { hiss(0, 0.12, 1.6, 2600, 0.5); hiss(0.04, 0.45, 2.2, 800, 0.5); for (let i = 0; i < 10; i++) hiss(0.12 + i * 0.19 + Math.random() * 0.08, 0.5, 2.3 * 0.86 ** i, 380 - i * 22, 0.7); tone(82, 0.02, 1.6, 0.45, 'sine', 34); },
  slam: () => { tone(150, 0, 0.45, 0.6, 'sine', 42); tone(360, 0, 0.3, 0.8, 'triangle', 150); hiss(0, 0.08, 2, 1800, 0.6); hiss(0.01, 0.55, 3.6, 500, 0.7); },
  tick: () => { for (let i = 0; i < 4; i++) { hiss(i * 0.6, 0.018, 0.7, 5200, 3); tone(i % 2 ? 1500 : 1900, i * 0.6, 0.03, 0.07, 'square'); } },
  taiko: () => { band().hit('taiko', ctx!.currentTime, 0.8); tone(300, 0, 0.4, 0.7, 'triangle', 180); hiss(0, 0.06, 1.4, 900, 0.7); },
  rise: () => { const c = ctx!, n = c.createBufferSource(); n.buffer = noise; n.loop = true; swell(350, 5200, 1.6, 0.3, n); for (const d of [0, 7]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = d; o.frequency.setValueAtTime(98, c.currentTime); o.frequency.exponentialRampToValueAtTime(392, c.currentTime + 1.6); swell(300, 3200, 1.6, 0.13, o); } },
  fanfare: () => { const b = band(), t = ctx!.currentTime, play = (at: number, len: number, v: number, ...n: number[]) => n.forEach(x => b.note('horn', x, t + at, len, v)); for (const at of [0, 0.14, 0.28]) play(at, 0.12, 0.11, 67, 60); play(0.42, 0.4, 0.09, 60, 67, 72, 76); play(0.86, 0.3, 0.09, 60, 68, 75, 80); play(1.18, 0.3, 0.09, 62, 70, 77, 82); play(1.5, 1.5, 0.085, 60, 67, 76, 79, 84); b.hit('taiko', t + 0.42, 0.4); b.hit('taiko', t + 1.5, 0.6); b.hit('crash', t + 1.5, 0.16); },
  toll: () => { band().note('toll', 60, ctx!.currentTime, 8, 0.2); }, shine: () => { [2093, 2637, 3136, 3951, 4186, 5274].forEach((f, i) => tone(f, i * 0.055, 0.6 - i * 0.02, 0.07)); for (let i = 0; i < 7; i++) tone(4200 + Math.random() * 3200, 0.3 + i * 0.07, 0.12, 0.03); },
};
export type Sfx = keyof typeof SFX;
export function sfx(k: Sfx) { if (!save.value.settings.sound) return; if (ac()) try { SFX[k](); } catch { /* 音が出せない環境では無音 */ } }
export function buzz(p: number | number[]) { if (save.value.settings.haptics) try { navigator.vibrate?.(p); } catch { /* 非対応 */ } }

// ── BGM ──
let player: Player | null = null, want: Track | null = null;
/** いまの場面の曲を決める。最初に画面を押すまでは、ブラウザの決まりで音を出せない */
export function scene(k: Track | null) { want = k; sync(); }
let ready = false;
export const startMusic = () => { ready = true; sync(); };
function sync() { const v = save.value.settings.bgm; if (!ready || !want || !v) { player?.stop(); return; } const c = ac(); if (!c) return; player ??= new Player(c, c.destination); if (player.vol !== v) player.volume(v); player.play(want); }
export const setVolume = () => { if (player && save.value.settings.bgm) player.volume(save.value.settings.bgm); sync(); };
/** 値が大きく動いた直後だけ、緊張感のある音を重ねる */
export const heat = (ms = 9000) => player?.heat(ms);
document.addEventListener('visibilitychange', () => { if (document.hidden) { player?.halt(); void ctx?.suspend().catch(() => {}); } else if (ctx) { void ctx.resume().catch(() => {}); sync(); } });
