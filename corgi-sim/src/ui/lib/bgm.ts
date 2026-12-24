/**
 * BGM。音源ファイルは使わず、その場で演奏する。
 * 1小節を16に刻み、少し先の分だけを予約していく（画面が重くなっても途切れにくい）。
 */
export type Track = 'home' | 'talk' | 'trade' | 'result' | 'battle' | 'daniele';
type Inst = 'pad' | 'pluck' | 'bell' | 'bass' | 'lead' | 'piano';
const N = (n: number) => 440 * 2 ** ((n - 69) / 12);
interface Song { bpm: number; swing?: number; vol: number; play: (b: Band, bar: number, s: number, t: number, q: number) => void }

/** ctx と出力先だけを受け取るので、画面なしでも書き出して確かめられる */
export class Band {
  private noise: AudioBuffer; private lp: BiquadFilterNode; private echo: GainNode;
  constructor(readonly c: BaseAudioContext, readonly out: AudioNode) {
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noise.getChannelData(0); let x = 1; for (let i = 0; i < d.length; i++) { x = (x * 16807) % 2147483647; d[i] = (x / 1073741824) - 1; }
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 1500; this.lp.connect(out);
    this.echo = c.createGain(); this.echo.gain.value = 0.26; const dl = c.createDelay(1), fb = c.createGain(), hp = c.createBiquadFilter(); dl.delayTime.value = 0.33; fb.gain.value = 0.32; hp.type = 'lowpass'; hp.frequency.value = 2200; this.echo.connect(dl).connect(hp).connect(out); hp.connect(fb).connect(dl);
  }
  private osc(type: OscillatorType, f: number, t: number, len: number, env: (g: AudioParam) => void, dest: AudioNode, detune = 0, wet = false) { const o = this.c.createOscillator(), g = this.c.createGain(); o.type = type; o.frequency.value = f; o.detune.value = detune; g.gain.setValueAtTime(0, t); env(g.gain); o.connect(g).connect(dest); if (wet) g.connect(this.echo); o.start(t); o.stop(t + len + 0.05); }
  note(i: Inst, n: number, t: number, len: number, v: number) {
    const f = N(n), hit = (a: number, l: number, k: number) => (g: AudioParam) => { g.linearRampToValueAtTime(k, t + a); g.exponentialRampToValueAtTime(0.0002, t + l); g.linearRampToValueAtTime(0, t + l + 0.03); };
    if (i === 'pad') { const env = (g: AudioParam) => { g.linearRampToValueAtTime(v, t + Math.min(0.5, len * 0.35)); g.setValueAtTime(v, t + len * 0.7); g.linearRampToValueAtTime(0, t + len); }; this.osc('triangle', f, t, len, env, this.lp, -5); this.osc('sawtooth', f, t, len, g => { g.linearRampToValueAtTime(v * 0.16, t + Math.min(0.5, len * 0.35)); g.setValueAtTime(v * 0.16, t + len * 0.7); g.linearRampToValueAtTime(0, t + len); }, this.lp, 6); }
    else if (i === 'pluck') { this.osc('triangle', f, t, len, hit(0.006, len, v), this.out, 0, true); }
    else if (i === 'bell') { this.osc('sine', f, t, len, hit(0.004, len, v), this.out, 0, true); this.osc('sine', f * 2.76, t, len * 0.4, hit(0.003, len * 0.4, v * 0.22), this.out); }
    else if (i === 'piano') { this.osc('triangle', f, t, len, hit(0.005, len, v), this.lp, 0, true); this.osc('sine', f * 2, t, len * 0.5, hit(0.004, len * 0.5, v * 0.35), this.out); }
    else if (i === 'bass') { this.osc('triangle', f, t, len, hit(0.01, len, v), this.lp); this.osc('sine', f, t, len, hit(0.012, len, v * 0.7), this.out); }
    else { this.osc('square', f, t, len, hit(0.01, len, v * 0.5), this.lp, 4, true); this.osc('triangle', f, t, len, hit(0.01, len, v * 0.7), this.out, -3); }
  }
  hit(k: 'kick' | 'snare' | 'hat' | 'tick' | 'tom', t: number, v: number) {
    if (k === 'kick' || k === 'tom') { const o = this.c.createOscillator(), g = this.c.createGain(), a = k === 'kick' ? 120 : 98; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(a * 0.42, t + 0.12); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0002, t + 0.2); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.22); return; }
    const s = this.c.createBufferSource(), b = this.c.createBiquadFilter(), g = this.c.createGain(), l = { snare: 0.13, hat: 0.04, tick: 0.03 }[k]; s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = { snare: 1900, hat: 7600, tick: 3300 }[k]; b.Q.value = { snare: 0.7, hat: 1, tick: 7 }[k]; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0002, t + l); s.connect(b).connect(g).connect(this.out); s.start(t, (t * 7.3) % 0.8, l + 0.02);
  }
}

const chord = (b: Band, i: Inst, a: number[], t: number, len: number, v: number, roll = 0) => a.forEach((n, k) => b.note(i, n, t + k * roll, len, v));
/** 「16分の位置: 音の高さ」で書いた旋律を、その場所に来たら鳴らす */
const tune = (b: Band, i: Inst, m: Record<number, number>, s: number, t: number, len: number, v: number) => { const n = m[s]; if (n !== undefined) b.note(i, n, t, len, v); };

const HOME_C = [[53, 57, 60, 64], [52, 55, 60, 64], [50, 53, 57, 60], [46, 53, 57, 62], [53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 58, 62]], HOME_B = [41, 45, 38, 46, 41, 40, 43, 36];
const HOME_M: Record<number, number>[] = [{ 0: 72, 4: 76, 7: 74, 10: 72 }, { 2: 71, 6: 72, 10: 67 }, { 0: 69, 4: 72, 7: 74, 12: 77 }, { 4: 76, 8: 74 }, { 0: 72, 4: 76, 7: 79, 10: 81 }, { 2: 79, 6: 76, 10: 74 }, { 0: 77, 4: 76, 8: 74, 12: 72 }, { 4: 70, 8: 72 }];
const TALK_C = [[60, 64, 67], [59, 62, 67], [57, 60, 64], [57, 60, 65], [60, 64, 67], [55, 60, 64], [57, 62, 65], [55, 59, 65]], TALK_B = [48, 43, 45, 41, 48, 40, 38, 43];
const TRADE_C = [[62, 65, 69, 72], [62, 65, 69, 72], [60, 64, 67, 71], [60, 64, 67, 69], [58, 62, 65, 69], [58, 62, 65, 69], [57, 60, 64, 67], [57, 61, 64, 67]], TRADE_B = [38, 38, 36, 36, 34, 34, 33, 33];
const RES_C = [[55, 59, 62, 66], [52, 55, 59, 62], [48, 52, 55, 59], [50, 54, 57, 60]], RES_B = [43, 40, 36, 38], RES_M: Record<number, number>[] = [{ 0: 74, 6: 78, 8: 79 }, { 0: 78, 6: 74, 8: 71 }, { 0: 72, 6: 74, 8: 76 }, { 0: 74, 8: 69, 12: 72 }];
const BAT_C = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59], [57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]], BAT_B = [45, 41, 43, 40, 45, 41, 38, 40];
const BAT_M: Record<number, number>[] = [{ 0: 76, 3: 74, 6: 72, 8: 74, 12: 76 }, { 0: 77, 3: 76, 6: 72, 10: 69 }, { 0: 74, 3: 76, 6: 79, 8: 77, 12: 74 }, { 0: 76, 6: 71, 8: 68 }, { 0: 81, 3: 79, 6: 76, 8: 74, 12: 76 }, { 0: 77, 3: 79, 6: 81, 10: 84 }, { 0: 81, 3: 77, 6: 74, 8: 77 }, { 0: 76, 4: 80, 8: 83 }];
const DAN_C = [[60, 63, 67], [59, 63, 67], [58, 62, 67], [57, 62, 65], [56, 60, 63], [55, 60, 63], [53, 56, 60], [55, 59, 62]], DAN_B = [36, 35, 34, 33, 32, 31, 29, 31];
const DAN_M: Record<number, number>[] = [{ 0: 79, 10: 75 }, { 0: 74 }, { 0: 77, 10: 74 }, { 0: 72 }, { 0: 75, 6: 74, 10: 72 }, { 0: 79 }, { 0: 80, 6: 79, 10: 75 }, { 0: 74, 12: 71 }];

export const SONGS: Record<Track, Song> = {
  /** 先生の書斎。ゆったりした和音と、鉄琴のような旋律 */
  home: { bpm: 82, swing: 0.16, vol: 1, play: (b, bar, s, t, q) => { const k = bar % 8, c = HOME_C[k]!; if (s === 0) { chord(b, 'pad', c, t, q * 15.5, 0.03); b.note('bass', HOME_B[k]!, t, q * 7, 0.15); } if (s === 10) b.note('bass', HOME_B[k]! + (k % 2 ? 0 : 7), t, q * 5, 0.1); if (s === 4 || s === 12) chord(b, 'pluck', c.slice(1), t, 0.5, 0.032, 0.012); if (bar % 16 > 3) tune(b, 'bell', HOME_M[k]!, s, t, 1.1, 0.062); if (s % 4 === 2) b.hit('hat', t, 0.018); if (s === 4 || s === 12) b.hit('hat', t, 0.03); } },
  /** 会話。はずむように、すき間を多く */
  talk: { bpm: 92, vol: 1, play: (b, bar, s, t, q) => { const k = bar % 8, c = TALK_C[k]!; if (s === 0) { b.note('bass', TALK_B[k]!, t, q * 5, 0.14); chord(b, 'pad', c, t, q * 15, 0.016); } if (s === 8) b.note('bass', TALK_B[k]! + 7, t, q * 4, 0.1); const a: Record<number, number> = { 0: c[0]! + 12, 4: c[1]! + 12, 6: c[2]! + 12, 10: c[1]! + 12, 12: c[2]! + 12 }; tune(b, 'pluck', a, s, t, 0.42, 0.07); if (bar % 4 === 3 && s === 14) b.note('bell', c[2]! + 24, t, 0.7, 0.03); } },
  /** 取引中。考えごとの邪魔をしない、低い脈と小さな音型 */
  trade: { bpm: 100, vol: 0.92, play: (b, bar, s, t, q) => { const k = bar % 8, c = TRADE_C[k]!; if (s === 0 && k % 2 === 0) chord(b, 'pad', c, t, q * 31, 0.02); if (s === 0 || s === 6 || s === 10) b.note('bass', TRADE_B[k]! + (s === 10 ? 12 : 0), t, q * 3, s ? 0.09 : 0.14); if (bar % 16 > 1 && [2, 5, 8, 13].includes(s)) b.note('pluck', c[(s + bar) % 4]!, t, 0.34, 0.034); if (bar % 16 > 7 && s === 0 && k % 2) b.note('bell', c[3]! + 12, t, 1.4, 0.026); if (s % 4 === 0) b.hit('hat', t, s % 8 ? 0.026 : 0.014); if (s % 4 === 2) b.hit('hat', t, 0.01); } },
  /** 成績と解説。ほっとする長調 */
  result: { bpm: 78, vol: 1, play: (b, bar, s, t, q) => { const k = bar % 4, c = RES_C[k]!; if (s === 0) { chord(b, 'pad', c, t, q * 15.5, 0.028); b.note('bass', RES_B[k]!, t, q * 8, 0.14); } if (s % 2 === 0) b.note('piano', c[[0, 1, 2, 3, 2, 1, 2, 3][s / 2]!]! + 12, t, 0.7, 0.036); if (bar % 8 > 3) tune(b, 'bell', RES_M[k]!, s, t, 1.3, 0.05); } },
  /** バトル。前へ進む低音と、はっきりした旋律 */
  battle: { bpm: 128, vol: 0.9, play: (b, bar, s, t, q) => { const k = bar % 8, c = BAT_C[k]!; if (s % 2 === 0) b.note('bass', BAT_B[k]! + (s % 8 === 6 ? 12 : 0), t, q * 1.8, 0.13); if (s === 0) chord(b, 'pad', c, t, q * 15.5, 0.022); if (s % 2 === 1 || s % 4 === 0) b.note('pluck', c[s % 3]! + 12, t, 0.2, 0.026); if (bar % 16 > 3) tune(b, 'lead', BAT_M[k]!, s, t, 0.34, 0.052); if (s % 8 === 0 || s === 10) b.hit('kick', t, 0.2); if (s % 8 === 4) b.hit('snare', t, 0.075); if (s % 2 === 0) b.hit('hat', t, 0.018); } },
  /** ダニエレ。懐中時計の音と、一音ずつ落ちていく低音 */
  daniele: { bpm: 104, vol: 1, play: (b, bar, s, t, q) => { const k = bar % 8, c = DAN_C[k]!; if (s === 0) { chord(b, 'pad', c, t, q * 15.5, 0.03); b.note('bass', DAN_B[k]! + 12, t, q * 12, 0.17); } if (s % 4 === 0) b.hit('tick', t, s % 8 ? 0.07 : 0.12); if (bar % 16 > 1) tune(b, 'piano', DAN_M[k]!, s, t, 2, 0.1); if (bar % 16 > 7) { if (s % 2 === 0) b.note('pluck', c[(s / 2) % 3]!, t, 0.24, 0.032); if (s === 0 || s === 7) b.hit('tom', t, 0.15); if (s === 12) b.hit('snare', t, 0.03); } } },
};
/** 急変のときだけ重ねる層。曲はそのままに、鼓動と半音のゆらぎを足す */
export const tension = (b: Band, s: number, t: number, q: number) => { if (s % 8 === 0 || s % 8 === 2) b.hit('tom', t, s % 8 ? 0.13 : 0.2); if (s === 0) { b.note('pad', 50, t, q * 15, 0.03); b.note('pad', 51, t + q * 8, q * 7, 0.022); } if (s % 2 === 1) b.hit('hat', t, 0.02); };

/** 曲の流れを管理する。場面が変わったら、前の曲を下げながら次の曲を始める */
export class Player {
  private master: GainNode; private cur: { k: Track; g: GainNode; b: Band; step: number; at: number } | null = null; private id = 0; private hot = 0; vol = 0;
  constructor(private c: AudioContext, out: AudioNode) { this.master = c.createGain(); this.master.gain.value = 0; this.master.connect(out); }
  /** 0〜100。耳に合わせて、小さい側を細かくする */
  volume(v: number) { this.vol = v; this.master.gain.cancelScheduledValues(this.c.currentTime); this.master.gain.setTargetAtTime((v / 100) ** 1.5 * 1.5, this.c.currentTime, 0.08); if (!v) this.stop(); }
  play(k: Track) { if (this.cur?.k === k) { if (!this.id) this.run(); return; } this.fade(); const g = this.c.createGain(), t = this.c.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(SONGS[k].vol, t + 0.9); g.connect(this.master); this.cur = { k, g, b: new Band(this.c, g), step: 0, at: t + 0.12 }; this.run(); }
  heat(ms: number) { this.hot = Math.max(this.hot, performance.now() + ms); }
  stop() { this.fade(); this.halt(); }
  halt() { clearInterval(this.id); this.id = 0; }
  private run() { this.halt(); this.pump(); this.id = setInterval(this.pump, 90) as unknown as number; }
  private fade() { const o = this.cur; if (!o) return; const t = this.c.currentTime; o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.linearRampToValueAtTime(0, t + 0.7); setTimeout(() => o.g.disconnect(), 1200); this.cur = null; }
  private pump = () => { const o = this.cur; if (!o || document.hidden) return; const now = this.c.currentTime, S = SONGS[o.k], q = 15 / S.bpm; if (o.at < now - 0.1) o.at = now + 0.06; while (o.at < now + 0.45) { const s = o.step % 16, t = o.at + (s % 4 === 2 ? (S.swing ?? 0) * q : 0); S.play(o.b, Math.floor(o.step / 16), s, t, q); if (performance.now() < this.hot) tension(o.b, s, t, q); o.step++; o.at += q; } };
}
