/**
 * BGM。音源ファイルは使わず、その場で演奏する。
 * 1小節を16に刻み、少し先の分だけを予約していく（画面が重くなっても途切れにくい）。
 */
export type Track = 'home' | 'talk' | 'trade' | 'result' | 'battle' | 'kuro' | 'frank' | 'oni' | 'daniele' | 'crown';
type Inst = 'pad' | 'pluck' | 'bell' | 'bass' | 'lead' | 'piano' | 'vibes' | 'pizz' | 'reed' | 'bow' | 'brass' | 'horn' | 'organ' | 'choir' | 'toll';
type Drum = 'kick' | 'snare' | 'hat' | 'tick' | 'tom' | 'taiko' | 'shime' | 'ride' | 'snap' | 'crash' | 'tock';
/** 倍音の強さ。発振器ひとつで太い音になる（スマホで軽く、小さいスピーカーでも低音の形が残る） */
const WAVE = { organ: [1, 0.85, 0.4, 0.6, 0.08, 0.3, 0.04, 0.24, 0, 0, 0, 0.1], wood: [1, 0.8, 0.55, 0.32, 0.18, 0.1, 0.05], reed: [1, 0.05, 0.5, 0.04, 0.26, 0.04, 0.13, 0, 0.06] };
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
  private waves: Partial<Record<keyof typeof WAVE, PeriodicWave>> = {}; private room?: AudioNode; private throat?: AudioNode;
  private wave(k: keyof typeof WAVE) { return this.waves[k] ??= this.c.createPeriodicWave(new Float32Array(WAVE[k].length + 1), new Float32Array([0, ...WAVE[k]])); }
  /** 石造りの広間の響き。長さの違う4つのこだまを左右に分けて回す（畳み込みの5分の1の重さ）。使う曲でだけ作る */
  private hall() { if (this.room) return this.room; const c = this.c, i = c.createGain(), m = c.createChannelMerger(2), o = c.createGain(); o.gain.value = 0.3; m.connect(o).connect(this.out); [0.0437, 0.0571, 0.0713, 0.0893].forEach((d, n) => { const x = c.createDelay(0.2), f = c.createBiquadFilter(), g = c.createGain(); x.delayTime.value = d; f.type = 'lowpass'; f.frequency.value = 2600; f.Q.value = -3; g.gain.value = 10 ** (-3 * d / 1.9); i.connect(x).connect(f).connect(g).connect(x); f.connect(m, 0, n % 2); }); return (this.room = i); }
  /** 「アー」の口の形。のこぎり波を通すと、合唱のように聞こえる */
  private vox() { if (this.throat) return this.throat; const c = this.c, i = c.createGain(); for (const [f, q, v] of [[480, 1.1, 1], [950, 2.4, 0.8], [2700, 3, 0.16]] as const) { const b = c.createBiquadFilter(), g = c.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = v; i.connect(b).connect(g).connect(this.out); g.connect(this.hall()); } return (this.throat = i); }
  private osc(type: OscillatorType | PeriodicWave, f: number, t: number, len: number, env: (g: AudioParam) => void, dest: AudioNode, detune = 0, wet: boolean | AudioNode = false) { const o = this.c.createOscillator(), g = this.c.createGain(); if (type instanceof PeriodicWave) o.setPeriodicWave(type); else o.type = type; o.frequency.value = f; o.detune.value = detune; g.gain.setValueAtTime(0, t); env(g.gain); o.connect(g).connect(dest); if (wet) g.connect(wet === true ? this.echo : wet); o.start(t); o.stop(t + len + 0.05); return o; }
  note(i: Inst, n: number, t: number, len: number, v: number) {
    const f = N(n), hit = (a: number, l: number, k: number) => (g: AudioParam) => { g.linearRampToValueAtTime(k, t + a); g.exponentialRampToValueAtTime(0.0002, t + l); g.linearRampToValueAtTime(0, t + l + 0.03); };
    /** 押している間だけ鳴る音: 立ち上がり a、切れぎわ r */
    const hold = (a: number, r: number, k: number) => (g: AudioParam) => { g.linearRampToValueAtTime(k, t + Math.min(a, len * 0.4)); g.setValueAtTime(k, t + Math.max(len - r, len * 0.5)); g.linearRampToValueAtTime(0, t + len); };
    if (i === 'pad') { const env = (g: AudioParam) => { g.linearRampToValueAtTime(v, t + Math.min(0.5, len * 0.35)); g.setValueAtTime(v, t + len * 0.7); g.linearRampToValueAtTime(0, t + len); }; this.osc('triangle', f, t, len, env, this.lp, -5); this.osc('sawtooth', f, t, len, g => { g.linearRampToValueAtTime(v * 0.16, t + Math.min(0.5, len * 0.35)); g.setValueAtTime(v * 0.16, t + len * 0.7); g.linearRampToValueAtTime(0, t + len); }, this.lp, 6); }
    else if (i === 'pluck') { this.osc('triangle', f, t, len, hit(0.006, len, v), this.out, 0, true); }
    else if (i === 'bell') { this.osc('sine', f, t, len, hit(0.004, len, v), this.out, 0, true); this.osc('sine', f * 2.76, t, len * 0.4, hit(0.003, len * 0.4, v * 0.22), this.out); }
    else if (i === 'piano') { this.osc('triangle', f, t, len, hit(0.005, len, v), this.lp, 0, true); this.osc('sine', f * 2, t, len * 0.5, hit(0.004, len * 0.5, v * 0.35), this.out); }
    else if (i === 'bass') { this.osc('triangle', f, t, len, hit(0.01, len, v), this.lp); this.osc('sine', f, t, len, hit(0.012, len, v * 0.7), this.out); }
    else if (i === 'vibes') { this.osc('sine', f, t, len, hit(0.004, len, v), this.out, 0, true); this.osc('sine', f * 1.0035, t, len, hit(0.004, len, v * 0.4), this.out); this.osc('sine', f * 4, t, len * 0.35, hit(0.003, len * 0.35, v * 0.2), this.out); }
    else if (i === 'pizz') this.osc(this.wave('wood'), f, t, len, hit(0.006, len, v), this.lp);
    else if (i === 'reed') this.osc(this.wave('reed'), f, t, len, hold(0.05, 0.07, v), this.lp, 0, true);
    else if (i === 'bow') this.osc('sawtooth', f, t, len, hit(0.014, len, v), this.lp);
    else if (i === 'brass' || i === 'horn') { const h = i === 'horn', b = this.c.createBiquadFilter(), top = Math.min(5200, f * (h ? 4.2 : 5.5)); b.type = 'lowpass'; b.Q.value = 0.8; b.frequency.automationRate = 'k-rate'; b.frequency.setValueAtTime(f * 1.4, t); b.frequency.linearRampToValueAtTime(top, t + (h ? 0.12 : 0.05)); b.frequency.exponentialRampToValueAtTime(Math.max(f * 1.6, top * 0.55), t + Math.max(len, 0.2)); b.connect(this.out); b.connect(h ? this.hall() : this.echo); for (const d of [-6, 6]) this.osc('sawtooth', f, t, len, hold(h ? 0.06 : 0.025, h ? 0.12 : 0.05, v * 0.5), b, d).onended = () => b.disconnect(); }
    else if (i === 'organ') { this.osc(this.wave('organ'), f, t, len, hold(0.06, 0.12, v), this.out, -3, this.hall()); this.osc(this.wave('organ'), f * 2, t, len, hold(0.09, 0.12, v * 0.3), this.out, 4); }
    else if (i === 'choir') for (const d of [-9, 8]) this.osc('sawtooth', f, t, len, hold(0.55, 0.5, d < 0 ? v : v * 0.6), this.vox(), d);
    else if (i === 'toll') [[0.5, 0.5, 1], [1, 1, 0.8], [1.19, 0.6, 0.55], [1.5, 0.3, 0.4], [2, 0.7, 0.45], [2.66, 0.25, 0.25], [4.1, 0.15, 0.12]].forEach(([k, a, l]) => this.osc('sine', f * k!, t, len * l!, hit(0.005, len * l!, v * a!), this.out, 0, this.hall()));
    else { this.osc('square', f, t, len, hit(0.01, len, v * 0.5), this.lp, 4, true); this.osc('triangle', f, t, len, hit(0.01, len, v * 0.7), this.out, -3); }
  }
  /** 皮の音。高さが a から z へ落ちる */
  private skin(type: OscillatorType, a: number, z: number, fall: number, len: number, t: number, v: number) { const o = this.c.createOscillator(), g = this.c.createGain(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(z, t + fall); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0002, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.02); }
  hit(k: Drum, t: number, v: number) {
    if (k === 'taiko') { this.skin('sine', 135, 58, 0.16, 0.6, t, v); this.skin('triangle', 300, 180, 0.07, 0.22, t, v * 0.55); } if (k === 'shime') this.skin('triangle', 590, 480, 0.03, 0.08, t, v * 0.6);
    if (k === 'kick' || k === 'tom') { const o = this.c.createOscillator(), g = this.c.createGain(), a = k === 'kick' ? 120 : 98; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(a * 0.42, t + 0.12); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0002, t + 0.2); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.22); return; }
    const s = this.c.createBufferSource(), b = this.c.createBiquadFilter(), g = this.c.createGain(), l = { snare: 0.13, hat: 0.04, tick: 0.03, taiko: 0.08, shime: 0.05, ride: 0.2, snap: 0.07, crash: 1.6, tock: 0.04 }[k]; s.buffer = this.noise; s.loop = true; b.type = 'bandpass'; b.frequency.value = { snare: 1900, hat: 7600, tick: 3300, taiko: 380, shime: 1500, ride: 6600, snap: 2100, crash: 5200, tock: 2300 }[k]; b.Q.value = { snare: 0.7, hat: 1, tick: 7, taiko: 0.6, shime: 1.6, ride: 1.4, snap: 2.6, crash: 0.5, tock: 7 }[k]; g.gain.setValueAtTime(k === 'taiko' ? v * 3 : v, t); g.gain.exponentialRampToValueAtTime(0.0002, t + l); s.connect(b).connect(g).connect(this.out); s.start(t, (t * 7.3) % 0.8, l + 0.02);
  }
}

const chord = (b: Band, i: Inst, a: number[], t: number, len: number, v: number, roll = 0) => a.forEach((n, k) => b.note(i, n, t + k * roll, len, v));
/** 「16分の位置: 音の高さ」で書いた旋律を、その場所に来たら鳴らす */
const tune = (b: Band, i: Inst, m: Record<number, number>, s: number, t: number, len: number, v: number) => { const n = m[s]; if (n !== undefined) b.note(i, n, t, len, v); };
/** tune と同じ書き方で、次の音が来るまで伸ばす（息や弓の楽器）。tail は余韻の秒数 */
const sing = (b: Band, i: Inst, m: Record<number, number>, s: number, t: number, q: number, v: number, tail = 0) => { const n = m[s]; if (n === undefined) return; let e = s + 1; while (e < 16 && m[e] === undefined) e++; b.note(i, n, t, (e - s) * q * 0.94 + tail, v); };
type Notes = Record<number, number>;
const shift = (m: Notes[], d: number): Notes[] => m.map(r => Object.fromEntries(Object.entries(r).map(([k, n]) => [k, n + d])));

const HOME_C = [[53, 57, 60, 64], [52, 55, 60, 64], [50, 53, 57, 60], [46, 53, 57, 62], [53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 58, 62]], HOME_B = [41, 45, 38, 46, 41, 40, 43, 36];
const HOME_M: Record<number, number>[] = [{ 0: 72, 4: 76, 7: 74, 10: 72 }, { 2: 71, 6: 72, 10: 67 }, { 0: 69, 4: 72, 7: 74, 12: 77 }, { 4: 76, 8: 74 }, { 0: 72, 4: 76, 7: 79, 10: 81 }, { 2: 79, 6: 76, 10: 74 }, { 0: 77, 4: 76, 8: 74, 12: 72 }, { 4: 70, 8: 72 }];
const TALK_C = [[60, 64, 67], [59, 62, 67], [57, 60, 64], [57, 60, 65], [60, 64, 67], [55, 60, 64], [57, 62, 65], [55, 59, 65]], TALK_B = [48, 43, 45, 41, 48, 40, 38, 43];
const TRADE_C = [[62, 65, 69, 72], [62, 65, 69, 72], [60, 64, 67, 71], [60, 64, 67, 69], [58, 62, 65, 69], [58, 62, 65, 69], [57, 60, 64, 67], [57, 61, 64, 67]], TRADE_B = [38, 38, 36, 36, 34, 34, 33, 33];
const RES_C = [[55, 59, 62, 66], [52, 55, 59, 62], [48, 52, 55, 59], [50, 54, 57, 60]], RES_B = [43, 40, 36, 38], RES_M: Record<number, number>[] = [{ 0: 74, 6: 78, 8: 79 }, { 0: 78, 6: 74, 8: 71 }, { 0: 72, 6: 74, 8: 76 }, { 0: 74, 8: 69, 12: 72 }];
const BAT_C = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59], [57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]], BAT_B = [45, 41, 43, 40, 45, 41, 38, 40];
const BAT_M: Record<number, number>[] = [{ 0: 76, 3: 74, 6: 72, 8: 74, 12: 76 }, { 0: 77, 3: 76, 6: 72, 10: 69 }, { 0: 74, 3: 76, 6: 79, 8: 77, 12: 74 }, { 0: 76, 6: 71, 8: 68 }, { 0: 81, 3: 79, 6: 76, 8: 74, 12: 76 }, { 0: 77, 3: 79, 6: 81, 10: 84 }, { 0: 81, 3: 77, 6: 74, 8: 77 }, { 0: 76, 4: 80, 8: 83 }];
/** 低音が動くときの5度。和音に5度がなければ1オクターブ上 */
const fifth = (c: number[], r: number) => c.some(n => (n - r + 120) % 12 === 7) ? 7 : 12;
/** クロさん: Dm の内側を D→C#→C→B と半音で下りる。A(0-7) B(8-15) C(16-23) */
const KUR_C = [[53, 57, 62], [53, 57, 61], [53, 57, 60], [53, 57, 59], [53, 58, 62], [55, 61, 64], [53, 57, 59], [55, 58, 62], [56, 62, 65], [55, 61, 64], [56, 62, 65], [55, 61, 64], [53, 58, 62], [52, 58, 62], [52, 57, 60], [55, 61, 64], [53, 57, 59], [55, 58, 61], [53, 57, 59], [55, 58, 62], [53, 58, 62], [53, 57, 62], [55, 58, 62], [53, 57, 59]];
const KUR_B = [[38, 40, 41, 44], [45, 43, 41, 40], [38, 41, 45, 48], [47, 45, 41, 42], [43, 46, 50, 46], [45, 43, 40, 39], [38, 45, 41, 39], [40, 46, 45, 37], [46, 53, 50, 46], [45, 49, 52, 47], [46, 50, 53, 46], [45, 49, 45, 42], [43, 46, 50, 47], [48, 46, 43, 40], [41, 45, 48, 46], [45, 43, 40, 37], [38], [39], [38], [40], [43, 46, 50, 46], [45, 50, 53, 50], [40, 43, 45, 37], [38, 45, 38]];
const KUR_M: Notes[] = [{ 4: 69, 6: 68, 8: 69, 14: 74 }, { 0: 73 }, { 4: 69, 6: 68, 8: 69, 14: 72 }, { 0: 71 }, { 4: 70, 6: 74, 8: 77, 14: 76 }, { 4: 76, 6: 75, 8: 76, 12: 73 }, { 0: 74, 8: 69 }, { 8: 79, 10: 76, 12: 73, 14: 70 }, { 0: 74, 6: 77, 8: 80 }, { 0: 79, 6: 76, 8: 73 }, { 0: 74, 6: 77, 8: 80, 14: 82 }, { 0: 81, 8: 76, 10: 75, 12: 73 }, { 4: 77, 8: 74, 10: 70 }, { 0: 76, 6: 74, 8: 70 }, { 0: 72, 6: 69, 8: 72, 14: 76 }, { 0: 76, 6: 73, 8: 70 }, { 8: 69, 10: 68, 12: 67, 14: 66 }, { 8: 70, 10: 69, 12: 68, 14: 67 }, { 8: 69, 10: 68, 12: 67, 14: 66 }, { 8: 67, 10: 70, 12: 73, 14: 76 }, { 0: 77, 8: 74, 14: 70 }, { 0: 69, 6: 68, 8: 69, 14: 74 }, { 0: 73, 8: 70, 12: 67 }, { 0: 74 }];
const KUR_R: Notes[] = [{}, { 6: 65, 8: 64, 10: 62, 12: 61 }, {}, { 6: 62, 10: 60, 12: 59 }, {}, {}, { 8: 62, 10: 64, 12: 65, 14: 68 }, { 0: 70, 4: 67, 6: 64 }];
/** フランク先生: ホームの旋律（ソ シ ラ ソ の形）を1音上げて、前へ進む主題に。A(0-7) B(8-15) */
const FRA_C = [[55, 59, 62], [54, 57, 62], [55, 59, 64], [55, 60, 64], [55, 59, 62], [54, 59, 62], [52, 57, 60], [54, 57, 60], [55, 60, 64], [54, 57, 62], [54, 59, 62], [55, 59, 64], [52, 57, 60], [54, 59, 62], [55, 60, 64], [54, 57, 62]], FRA_B = [43, 42, 40, 36, 43, 47, 45, 38, 36, 38, 35, 40, 45, 47, 36, 38];
const FRA_M: Notes[] = [{ 0: 74, 4: 78, 7: 76, 10: 74 }, { 2: 73, 4: 74, 10: 69, 14: 69 }, { 0: 71, 4: 74, 7: 76, 12: 79, 14: 81 }, { 0: 79, 4: 78, 8: 76, 14: 74 }, { 0: 74, 4: 78, 7: 81, 10: 83, 14: 81 }, { 2: 81, 6: 78, 10: 76 }, { 0: 79, 4: 78, 8: 76, 12: 74 }, { 0: 72, 4: 74, 8: 78, 12: 81 }, { 0: 79, 6: 76, 8: 79, 12: 81 }, { 0: 81, 6: 78, 10: 74, 14: 76 }, { 0: 78, 6: 74, 8: 78, 12: 81 }, { 0: 83, 8: 79, 14: 78 }, { 0: 76, 6: 72, 8: 76, 12: 79 }, { 0: 78, 6: 74, 8: 78, 12: 81 }, { 0: 83, 4: 81, 8: 79, 12: 76 }, { 0: 81, 6: 78, 8: 81, 12: 86 }], FRA_H = shift(HOME_M, 2);
/** 鬼: 同じ主題を短く暗く。ソの低音の上で、半音上のラ♭がにらむ */
const ONI_C = [[55, 58, 62], [54, 60, 63], [55, 58, 63], [56, 60, 63], [56, 58, 62], [56, 60, 65], [55, 60, 63], [54, 57, 62], [55, 58, 62], [56, 60, 63], [56, 58, 62], [54, 57, 62], [55, 60, 63], [56, 61, 65], [55, 58, 63], [54, 57, 60]], ONI_B = [43, 44, 39, 44, 46, 41, 48, 38, 43, 44, 46, 42, 48, 49, 51, 50];
const ONI_M: Notes[] = [{ 0: 74, 4: 77, 7: 75, 10: 74 }, { 2: 73, 4: 74, 10: 68 }, { 0: 70, 4: 74, 7: 75, 12: 79 }, { 4: 77, 8: 75 }, { 0: 74, 4: 77, 7: 80, 10: 82 }, { 2: 80, 6: 77, 10: 75 }, { 0: 79, 4: 77, 8: 75, 12: 74 }, { 4: 72, 8: 74, 12: 78 }, { 0: 79 }, { 0: 80, 12: 79 }, { 0: 82, 8: 80 }, { 0: 78, 8: 81 }, { 0: 84 }, { 0: 85, 12: 84 }, { 0: 87, 8: 85 }, { 0: 86, 8: 84, 12: 78 }];
/** ダニエレ: ハ短調の低音が半音ずつ沈む。A(0-7) と、ソの低音の上を和音が這い上がる終わり(8-15) */
const DAN_C = [[55, 60, 63], [55, 59, 62], [55, 58, 63], [57, 60, 63], [56, 60, 63], [55, 60, 63], [53, 56, 62], [55, 59, 62], [55, 59, 62], [56, 60, 63], [57, 60, 63], [59, 62, 65], [60, 63, 67], [61, 65, 68], [62, 65, 68], [59, 62, 65]], DAN_B = [48, 47, 46, 45, 44, 43, 41, 43];
const DAN_M: Notes[] = [{ 0: 79, 8: 80, 12: 79 }, { 0: 74, 8: 71, 12: 74 }, { 0: 75, 8: 77, 12: 75 }, { 0: 72, 8: 69, 12: 72 }, { 0: 80, 8: 79, 12: 77 }, { 0: 75, 8: 79, 12: 72 }, { 0: 74, 8: 77, 12: 80 }, { 0: 79, 8: 71 }], DAN_L: Notes[] = [{}, {}, { 8: 67, 12: 65 }, { 0: 63 }, {}, {}, { 8: 68, 12: 65 }, { 0: 62, 8: 59 }];
/** 懐中時計のオルゴール。弟（フランク先生）の主題が、短調でゆっくり聞こえる */
const DAN_O: Notes[] = [{ 0: 79, 4: 82, 7: 80, 10: 79 }, { 0: 78, 4: 79, 10: 75 }, { 0: 75, 4: 79, 7: 80, 12: 84 }, { 0: 84, 8: 81 }, { 0: 80, 4: 84, 8: 77 }, { 0: 77, 6: 80, 8: 85 }, { 0: 83, 8: 79 }, { 0: 74 }], DAN_V = [[48, 55, 60], [48, 55, 60], [48, 56, 60], [48, 54, 57], [48, 53, 56], [49, 53, 56], [43, 55, 59], [43, 55, 59]];
/** 戴冠: ダニエレのハ短調が、ハ長調に明ける。ファンファーレ(0-3) 先生の主題の行進(4-19) 余韻(20-31) */
const CRO_C = [[60, 64, 67], [60, 63, 68], [60, 64, 67], [59, 62, 67], [55, 60, 64], [55, 59, 62], [57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 64], [57, 60, 65], [55, 59, 65], [57, 60, 65], [55, 59, 62], [55, 59, 64], [57, 60, 64], [57, 62, 65], [55, 59, 65], [55, 60, 64], [58, 60, 64], [57, 60, 65], [56, 60, 65], [55, 60, 64], [55, 59, 62]], CRO_B = [48, 44, 48, 43, 48, 47, 45, 41, 40, 40, 38, 43, 41, 41, 40, 45, 38, 43, 48, 46, 41, 41, 43, 43];
const CRO_F: Notes[] = [{ 0: 72, 4: 67, 6: 72, 8: 76, 12: 79 }, { 0: 80, 4: 75, 6: 80, 8: 82, 12: 77, 14: 82 }, { 0: 84 }, { 0: 83, 8: 81, 12: 79 }], CRO_T = shift(FRA_M, 5).slice(0, 8), CRO_E: Notes[] = [{ 0: 72, 4: 76, 7: 77, 10: 81 }, { 2: 79, 6: 77, 10: 74 }, { 0: 71, 4: 74, 7: 76, 12: 79 }, { 4: 76, 8: 72 }, { 0: 74, 4: 77, 7: 81, 10: 84 }, { 2: 83, 6: 79, 10: 77 }, { 0: 76, 8: 79 }, { 4: 82, 8: 79 }, { 0: 81, 4: 79, 8: 77, 12: 72 }, { 0: 80, 8: 74 }, { 0: 79, 4: 76, 8: 72 }, { 0: 74, 8: 71 }];
/** 主題の頭（ソ シ ラ ソ / ソ シ レ ミ）は、低音が逆向きに下りる和音で支える */
const CRO_W: Record<number, number[]>[] = [{ 0: [48, 55, 60, 64], 4: [47, 55, 59, 62], 7: [45, 57, 60, 65], 10: [43, 55, 60, 64] }, { 0: [48, 55, 60, 64], 4: [47, 55, 59, 62], 7: [43, 55, 59, 62], 10: [45, 57, 60, 64] }];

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
  /** クロさん。忍び足のジャズ。歩く低音と裏拍のハイハット、鉄琴のひとりごと。3つ目の場面で足が止まる */
  kuro: { bpm: 112, swing: 0.64, vol: 0.8, play: (b, bar, s, t, q) => { const p = bar % 32, k = p < 16 ? p % 8 : p - 8, c = KUR_C[k]!, w = KUR_B[k]!, stop = p > 23 && p < 28;
    if (stop) { if (s === 0 || s === 6) b.note('pizz', w[0]!, t, q * 3, 0.2); if (s === 6) chord(b, 'piano', c, t, 0.2, 0.024); } else if (s % 4 === 0 && w[s / 4]) b.note('pizz', w[s / 4]!, t, q * 4.4, s % 8 ? 0.17 : 0.2);
    if (stop) { tune(b, 'pizz', KUR_M[k]!, s, t, 0.3, 0.15); if (s === 4 || s === 12) b.hit('snap', t, 0.13); } else sing(b, 'vibes', KUR_M[k]!, s, t, q, 0.085, 0.3);
    if (p > 7 && p < 16) sing(b, 'reed', KUR_R[k]!, s, t, q, 0.05); if (((p > 7 && p < 16) || p > 27) && (s === 6 || (s === 14 && k % 2))) chord(b, 'piano', c, t, 0.24, 0.026);
    if (p > 15 && p < 24) { if (s === 0) chord(b, 'pad', c, t, q * 15.5, 0.018); if (s === 6 || s === 12) chord(b, 'piano', c, t, 0.22, 0.02); if (s % 8 === 0 || s % 8 === 4 || s % 8 === 6) b.hit('ride', t, s % 8 === 4 ? 0.022 : 0.013); }
    if (!stop && s % 4 === 2) b.hit('hat', t, 0.026); if (!stop && s % 8 === 4) b.hit('hat', t, 0.045); if (p % 8 === 7 && s === 12) b.hit('snap', t, 0.06); } },
  /** フランク先生との手合わせ。ホームの旋律が、金管の主題になって走り出す。最後の8小節で、ふだんの先生が顔を出す */
  frank: { bpm: 128, vol: 0.66, play: (b, bar, s, t, q) => { const p = bar % 32, k = p < 16 ? p % 8 : p < 24 ? p - 8 : p % 8, end = p === 15, c = FRA_C[end ? 0 : k]!, r = FRA_B[end ? 0 : k]!, calm = p > 23;
    if (calm) { if (s === 0) { chord(b, 'pad', c, t, q * 15.5, 0.028); b.note('bass', r, t, q * 7, 0.15); } if (s === 8) b.note('bass', r + 12, t, q * 6, 0.09); if (s % 4 === 2) chord(b, 'pluck', c, t, 0.3, 0.02); tune(b, 'bell', FRA_H[k]!, s, t, 1, 0.075); if (s % 4 === 0) b.hit('hat', t, 0.022); if (p > 29 && (p > 30 || s > 7) && s % 2 === 0) b.hit('snare', t, 0.02 + (p === 31 ? 0.003 * s : 0)); if (s === 0) b.hit('kick', t, 0.16); return; }
    const d = ({ 0: 0, 3: 0, 6: 12, 8: 0, 11: fifth(c, r), 14: 12 } as Notes)[s]; if (d !== undefined) b.note('bass', (end && s > 7 ? 38 : r) + d, t, q * 2.4, 0.14); if (s === 0) chord(b, 'pad', c, t, q * 15.5, 0.02);
    if (s % 8 === 0 || s % 8 === 3 || s % 8 === 6) chord(b, 'piano', c, t, 0.26, 0.026); if (s % 2 === 1) b.note('pluck', c[(s >> 1) % 3]! + 12, t, 0.18, 0.024);
    const m: Notes = end ? { 0: 79 } : FRA_M[k]!, n = m[s]; sing(b, 'brass', m, s, t, q, 0.075); if (p > 7) { if (p > 15 && n !== undefined) b.note('bell', n + 12, t, 0.6, 0.022); else if (n !== undefined && !end) b.note('horn', c.map(x => x + 12).filter(x => x < n - 2).pop() ?? n - 12, t, q * 2.6, 0.035); }
    if (s === 0 || s === 6 || s === 10) b.hit('kick', t, 0.2); if (s % 8 === 4) b.hit('snare', t, 0.08); if (k % 8 === 7 && s > 11) b.hit(s % 2 ? 'snare' : 'tom', t, 0.07 + 0.01 * (s - 12)); if (s % 2 === 0) b.hit('hat', t, s % 4 ? 0.024 : 0.014); if (p % 8 === 0 && s === 0) b.hit('crash', t, 0.05); } },
  /** 鬼。先生の主題が、暗い調と和太鼓で迫る。低い持続音の上で刻みが止まらない。最後の8小節は太鼓だけの間 */
  oni: { bpm: 138, vol: 0.66, play: (b, bar, s, t, q) => { const p = bar % 32, k = Math.min(Math.max(p - 8, 0), 15), c = ONI_C[k]!, r = ONI_B[k]!, solo = p > 23;
    if (s === 0 && (p < 8 || solo) && p % 2 === 0) { b.note('organ', 43, t, q * 31.5, 0.045); b.note('organ', 50, t, q * 31.5, 0.022); } if (p > 7 && !solo && s % 4 !== 1) b.note('pizz', r + (s === 14 ? 12 : 0), t, q * 1.6, s % 4 ? 0.09 : 0.15);
    if (!solo) { const o = p < 8 ? ([55, 55, 62, 55, 55, 62, 55, 56][s % 8]!) : c[[0, 1, 2, 1][s % 4]!]!; if (p > 1) b.note('bow', o, t, q * 1.5, s % 4 ? 0.03 : 0.05); }
    if (p < 16) sing(b, p < 8 ? 'horn' : 'brass', ONI_M[p % 8]!, s, t, q, 0.075); else if (!solo) { sing(b, 'brass', ONI_M[p - 8]!, s, t, q, 0.07); if (s === 0) chord(b, 'choir', c, t, q * 16, 0.02); }
    if (solo) { if (p > 27) tune(b, 'bell', ONI_M[p % 4]!, s, t, 1.1, 0.05); if (p % 4 === 3 && s === 8) chord(b, 'horn', [55, 56, 62], t, q * 7, 0.03); }
    const big = solo ? [[0, 3, 6, 10], [0, 4, 6, 12], [0, 3, 6, 10], [0, 2, 4, 8]][p % 4]! : [[0, 6], [0, 10, 14]][p % 2]!; if (big.includes(s)) b.hit('taiko', t, s ? 0.2 : 0.3);
    if (p > 27 ? (p > 29 || s % 2 === 0) : p > 7 && !solo ? s % 2 === 0 || s === 7 || s === 15 : s === 4 || s === 12 || s === 13) b.hit('shime', t, (s % 4 ? 0.045 : 0.08) * (p > 27 ? 0.5 + (p - 28 + s / 16) * 0.2 : 1)); if (p % 8 === 0 && s === 0 && p) b.hit('crash', t, 0.05); } },
  /** ダニエレ。教会の鐘、オルガン、葬送の足取り。時計が1秒を刻む。後半は音を減らし、時計だけが細かくなっていく */
  daniele: { bpm: 60, vol: 0.5, play: (b, bar, s, t, q) => { const p = bar % 32, k = p % 8, box = p > 15 && p < 24, end = p > 23, c = box ? DAN_V[k]! : DAN_C[end ? k + 8 : k]!, last = p === 31 && s > 11;
    if (s === 0 && p < 17 && p % 4 === 0) b.note('toll', 60, t, 6, p % 8 ? 0.07 : 0.1);
    if (s === 0 && !box) { const l = p === 31 ? q * 12 : q * 16; if (end) { b.note('organ', 43, t, l, 0.06); b.note('organ', 31, t, l, 0.05); } if (p < 16) chord(b, 'organ', c, t, l, p < 8 ? 0.026 : 0.022); if (p > 3) chord(b, 'choir', c, t, l + 0.3, end ? 0.02 + k * 0.004 : 0.03); }
    if (box) { if (s === 0) chord(b, 'choir', c, t, q * 16 + 0.3, 0.046); tune(b, 'bell', DAN_O[k]!, s, t, 2.2, 0.11); }
    if (p < 8) sing(b, 'reed', DAN_L[k]!, s, t, q, 0.07); else if (p < 16) { sing(b, 'organ', DAN_M[k]!, s, t, q, 0.06); sing(b, 'horn', DAN_M[k]!, s, t, q, 0.03); }
    if (p < 16 && (s === 0 || s === 8 || s === 14)) { const l = q * (s ? s === 8 ? 6 : 2 : 8); b.note('organ', DAN_B[k]!, t, l, 0.075); b.note('organ', DAN_B[k]! - 12, t, l, 0.06); b.hit('taiko', t, s === 14 ? 0.1 : s ? 0.16 : 0.24); } if (end && !last && (s % 8 === 0 || s % 8 === 1) && k > 1) b.hit('taiko', t, (s % 8 ? 0.09 : 0.15) * (0.6 + k * 0.08));
    if (s % 4 === 0) b.hit(s % 8 ? 'tock' : 'tick', t, 0.13); else if (!last && ((p > 15 && s % 2 === 0) || p > 27)) b.hit('tick', t, end ? 0.03 + k * 0.004 : 0.03); } },
  /** 戴冠。ダニエレのハ短調がハ長調に明けて、先生の主題が堂々と歌う */
  crown: { bpm: 92, vol: 0.8, play: (b, bar, s, t, q) => { const p = bar % 32, fan = p < 4, glow = p > 19, k = fan ? p : glow ? p - 8 : 4 + (p - 4) % 8, full = p > 11 && !glow, c = p === 19 ? CRO_C[4]! : CRO_C[k]!, r = CRO_B[p === 19 ? 4 : k]!;
    if (fan) { sing(b, 'horn', CRO_F[p]!, s, t, q, p === 2 ? 0.06 : 0.09); const u = p === 1 && s === 8 ? [62, 65, 70] : c; if (s === 0 || (p === 1 && s === 8)) { chord(b, 'horn', u, t, q * (p === 1 ? 7.5 : 15), 0.035); b.note('bass', p === 1 && s ? 46 : r, t, q * 7, 0.18); b.hit('taiko', t, 0.26); b.hit('crash', t, 0.06); } if (p === 3 && s > 3) b.hit('snare', t, 0.01 + s * 0.004); return; }
    const walk = !glow && p < 19 && (p - 4) % 4 === 0 ? CRO_W[(p >> 2) % 2 ? 0 : 1]! : null; if (walk) { const w = walk[s]; if (w) { b.note('bass', w[0]!, t, q * 3, 0.16); chord(b, 'organ', w.slice(1), t, q * (s === 10 ? 5.7 : s ? 3 : 4), 0.026); } }
    else { if (s === 0) { b.note('bass', r, t, q * 7, 0.17); chord(b, glow ? 'pad' : 'organ', c, t, q * 15.5, glow ? 0.03 : 0.022); if (full || p > 27) chord(b, 'choir', c, t, q * 16, 0.02); } if (s === 8) b.note('bass', r + (glow ? 12 : fifth(c, r)), t, q * 6, 0.11); }
    if (glow) { if (s % 2 === 0) b.note('piano', c[[0, 1, 2, 1][(s / 2) % 4]!]! + (s % 8 === 6 ? 12 : 0) + 12, t, 0.8, 0.034); tune(b, 'bell', CRO_E[p - 20]!, s, t, 1.4, 0.07); if (p === 20 && s === 0) b.hit('crash', t, 0.04); return; }
    const m: Notes = p === 19 ? { 0: 84 } : CRO_T[k - 4]!, n = m[s]; if (full) { sing(b, 'horn', m, s, t, q, 0.07); sing(b, 'horn', shift([m], -12)[0]!, s, t, q, 0.045); if (n !== undefined) b.note('bell', n, t, 0.9, 0.03); } else if (n !== undefined) sing(b, 'horn', shift([m], -12)[0]!, s, t, q, 0.1);
    if (s % 8 === 0) b.hit('taiko', t, s ? 0.14 : 0.2); if ([4, 7, 8, 12, 14, 15].includes(s)) b.hit('snare', t, s % 8 === 4 ? 0.05 : 0.026); if (s % 4 === 2 && !walk) chord(b, 'piano', c, t, 0.3, 0.024); if (s === 0 && (p === 4 || p === 12 || p === 19)) b.hit('crash', t, 0.06); } },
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
