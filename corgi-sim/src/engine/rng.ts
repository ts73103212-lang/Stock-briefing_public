/** シード付き乱数（sfc32）。同じシードなら必ず同じ相場になる。 */
export function hash32(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
  return h >>> 0;
}

export class Rng {
  private a: number; private b: number; private c: number; private d: number;
  private spare: number | null = null;
  constructor(seed: number | string) {
    const s = typeof seed === 'string' ? seed : String(seed >>> 0);
    this.a = hash32(s + ':a'); this.b = hash32(s + ':b'); this.c = hash32(s + ':c'); this.d = 1;
    for (let i = 0; i < 12; i++) this.next();
  }
  next(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return (t >>> 0) / 4294967296;
  }
  range(a: number, b: number): number { return a + (b - a) * this.next(); }
  int(a: number, b: number): number { return Math.floor(this.range(a, b + 1)); }
  chance(p: number): boolean { return this.next() < p; }
  sign(): 1 | -1 { return this.next() < 0.5 ? -1 : 1; }
  normal(): number {
    if (this.spare !== null) { const v = this.spare; this.spare = null; return v; }
    let u = 0, v = 0, s = 0;
    do { u = this.next() * 2 - 1; v = this.next() * 2 - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
    const m = Math.sqrt((-2 * Math.log(s)) / s);
    this.spare = v * m;
    return u * m;
  }
  /** 平均1の対数正規。sd が大きいほどばらつく */
  logn(sd: number): number { return Math.exp(this.normal() * sd - (sd * sd) / 2); }
  pick<T>(arr: readonly T[]): T { return arr[Math.floor(this.next() * arr.length)]!; }
  weighted<T>(arr: readonly T[], w: (x: T) => number): T {
    const ws = arr.map(w); let r = this.next() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < arr.length; i++) { r -= ws[i]!; if (r <= 0) return arr[i]!; }
    return arr[arr.length - 1]!;
  }
  shuffle<T>(arr: readonly T[]): T[] {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
    return a;
  }
  fork(label: string): Rng { return new Rng(`${label}:${Math.floor(this.next() * 4294967296)}`); }
}

const ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
/** 読み上げやすい相場コード（例: K7QM-3XWD）を作る */
export function makeCode(rng: Rng): string {
  let s = ''; for (let i = 0; i < 8; i++) { if (i === 4) s += '-'; s += ALPHA[rng.int(0, ALPHA.length - 1)]; }
  return s;
}
/** 封印コード: 開始前に見せる相場コードのハッシュ。終了後に照合できる */
export function sealOf(code: string): string {
  const h = (hash32('seal|' + code).toString(16) + hash32(code + '|frank').toString(16).padStart(8, '0')).toUpperCase().padStart(16, '0');
  return `${h.slice(0, 4)}-${h.slice(4, 8)}-${h.slice(8, 12)}`;
}
