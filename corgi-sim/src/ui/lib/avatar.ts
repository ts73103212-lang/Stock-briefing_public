import type { SeatId } from '../../engine/rivals';

/** 顔だけを切り抜く場所。w・h は元の絵の大きさ、x・y・s は切り抜く正方形 */
export const CROP: Record<SeatId, { src: string; w: number; h: number; x: number; y: number; s: number }> = {
  mirai: { src: './art/chars/mirai_normal.webp', w: 480, h: 480, x: 90, y: 70, s: 330 }, daisuke: { src: './art/chars/daisuke_normal.webp', w: 480, h: 480, x: 90, y: 95, s: 320 }, kuro: { src: './art/chars/kuro_normal.webp', w: 480, h: 480, x: 80, y: 30, s: 330 },
  frank: { src: './art/frank/head_smile.webp', w: 800, h: 1000, x: 208, y: 100, s: 350 }, oni: { src: './art/chars/oni_glare.webp', w: 240, h: 240, x: 40, y: 20, s: 170 }, daniele: { src: './art/chars/daniele_normal.webp', w: 240, h: 240, x: 30, y: 10, s: 180 },
};
const N = 64, made = new Map<SeatId, HTMLCanvasElement | 'wait'>(), ask = new Map<SeatId, Set<() => void>>();
/** チャートに置く、丸い顔。まだ読みこんでいなければ null を返し、読めたら ready を呼ぶ */
export function avatar(k: SeatId, ready: () => void): HTMLCanvasElement | null {
  const a = made.get(k); if (a && a !== 'wait') return a; if (!ask.has(k)) ask.set(k, new Set()); ask.get(k)!.add(ready); if (a) return null;
  made.set(k, 'wait'); const c = CROP[k], im = new Image(); im.onload = () => {
    const e = document.createElement('canvas'); e.width = e.height = N; const g = e.getContext('2d')!; g.beginPath(); g.arc(N / 2, N / 2, N / 2, 0, 7); g.clip(); g.fillStyle = k === 'oni' ? '#5a1620' : '#35588f'; g.fillRect(0, 0, N, N); g.imageSmoothingQuality = 'high'; g.drawImage(im, c.x, c.y, c.s, c.s, 0, 0, N, N);
    made.set(k, e); const f = [...(ask.get(k) ?? [])]; ask.delete(k); f.forEach(x => x());
  }; /* 読めなかったら、少しおいてからもう一度 */ im.onerror = () => { setTimeout(() => made.delete(k), 5000); }; im.src = c.src; return null;
}
