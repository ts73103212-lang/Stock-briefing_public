/** 東証の売買制度まわり。時間・呼値・値幅制限・売買単位。 */
export const AM = 150;              // 前場 9:00-11:30
export const CONT = 325;            // ザラ場の分数（前場150 + 12:30-15:25 の175）
export const BARS = CONT + 1;       // 最後の1本は 15:30 のクロージング・オークション
export const SUB = 6;               // 1分あたりの更新回数
export const LOT = 100;

export function clock(m: number): string {
  if (m >= CONT) return '15:30';
  const base = m < AM ? 9 * 60 + m : 12 * 60 + 30 + (m - AM);
  return `${Math.floor(base / 60)}:${String(base % 60).padStart(2, '0')}`;
}
export const isMorning = (m: number) => m < AM;

export function tickSize(p: number, large: boolean): number {
  if (large) {
    if (p <= 1000) return 0.1; if (p <= 3000) return 0.5; if (p <= 10000) return 1;
    if (p <= 30000) return 5; if (p <= 100000) return 10; return 50;
  }
  if (p <= 3000) return 1; if (p <= 5000) return 5; if (p <= 30000) return 10;
  if (p <= 50000) return 50; return 100;
}
export function roundTick(p: number, large: boolean, mode: 'near' | 'up' | 'down' = 'near'): number {
  const t = tickSize(p, large);
  const n = p / t;
  const r = mode === 'near' ? Math.round(n) : mode === 'up' ? Math.ceil(n - 1e-7) : Math.floor(n + 1e-7);
  return Math.round(r * t * 10) / 10;
}
const LIMITS: [number, number][] = [
  [100, 30], [200, 50], [500, 80], [700, 100], [1000, 150], [1500, 300], [2000, 400], [3000, 500],
  [5000, 700], [7000, 1000], [10000, 1500], [15000, 3000], [20000, 4000], [30000, 5000], [50000, 7000], [70000, 10000],
];
/** 制限値幅（基準値段から上下いくらまで動けるか） */
export function limitWidth(base: number): number {
  for (const [under, w] of LIMITS) if (base < under) return w;
  return 15000;
}

/** 時間帯ごとの荒さ。寄り付きと後場寄り・大引け前が荒い（二乗平均が約1） */
export function volShape(m: number): number {
  const open = 1.7 * Math.exp(-m / 14);
  const lunch = m >= AM ? 0.5 * Math.exp(-(m - AM) / 9) : 0;
  const close = m > 280 ? 0.35 * ((m - 280) / 45) : 0;
  return 0.74 + open + lunch + close;
}
/** 時間帯ごとの出来高の目安（平均が約1） */
export function volumeShape(m: number): number {
  const open = 4.2 * Math.exp(-m / 9) + 1.0 * Math.exp(-m / 45);
  const lunch = m >= AM ? 1.1 * Math.exp(-(m - AM) / 8) : 0;
  const close = m > 270 ? 1.1 * ((m - 270) / 55) ** 2 : 0;
  return 0.6 + open + lunch + close;
}
