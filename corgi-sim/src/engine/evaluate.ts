import { Broker, type Trade } from './broker';
import { calmTotal, judgeEntry, judgeExit, straddleOf, type CalmEvent, type EntryJudge, type ExitJudge, type Straddle } from './judge';
import { probUp } from './tape';
import type { StockSim } from './stock';
import { CONT } from './tse';

export type Rank = 'S' | 'A' | 'B' | 'C' | 'D';
export type Quadrant = 'skillWin' | 'goodLoss' | 'luckyWin' | 'badLoss';
export interface TradeReview { trade: Trade; entry: EntryJudge; adds: EntryJudge[]; exit: ExitJudge; risk: number; process: number; quadrant: Quadrant; r: number | null; /** 決算をまたいだなら、その株数と、逆へ飛んだときの損の見込み */ straddle: Straddle | null }
export interface Score {
  entry: number; risk: number; exit: number; discipline: number;
  judgement: number; result: number; total: number; rank: Rank;
  pnl: number; pnlPct: number; calm: number; watch: boolean; quadrant: Quadrant | 'watch'; reviews: TradeReview[]; maxDdPct: number;
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const lerp = (x: number, pts: [number, number][]) => { if (x <= pts[0]![0]) return pts[0]![1]; for (let i = 1; i < pts.length; i++) { const [x1, y1] = pts[i]!, [x0, y0] = pts[i - 1]!; if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); } return pts[pts.length - 1]![1]; };
export const rankOf = (t: number): Rank => (t >= 84 ? 'S' : t >= 72 ? 'A' : t >= 58 ? 'B' : t >= 42 ? 'C' : 'D');

export function reviewTrade(b: Broker, t: Trade, stocks: StockSim[]): TradeReview {
  const s = stocks[t.stock]!, i = b.trades.indexOf(t), prev = b.trades.slice(0, i).filter(x => (x.exits[x.exits.length - 1]?.m ?? 999) <= t.entries[0]!.m).pop();
  const js = t.entries.map(e => judgeEntry(t, e, s, prev)), entry = js[0]!, adds = js.slice(1), exit = judgeExit(t, s);
  const riskPct = js.reduce((a, j) => a + j.riskPct, 0);
  const SCALE: [number, number][] = [[0, 100], [1, 96], [2, 78], [3, 58], [5, 30], [9, 8]], straddle = straddleOf(t, s);
  let risk = lerp(riskPct, SCALE);
  if (entry.stopQuality === 'none') risk *= t.stop0 !== null ? 0.8 : 0.5; if (entry.stopQuality === 'wide') risk -= 12; if (t.stopMoves.some(m => m.worse)) risk -= 25; if (adds.some(a => a.nanpin)) risk -= 22;
  // 決算をまたいだこと自体は良くも悪くもない。逆へ飛んでも耐えられる株数だったかだけを、同じものさしで見る。当たったか外れたかは点に入れない
  if (straddle) risk = Math.min(risk, lerp(straddle.pct, SCALE));
  risk = clamp(Math.round(risk), 0, 100);
  const eScore = Math.round(js.reduce((a, j, k) => a + j.score * t.entries[k]!.qty, 0) / t.entries.reduce((a, e) => a + e.qty, 0));
  const process = Math.round(eScore * 0.4 + risk * 0.32 + exit.score * 0.28);
  const quadrant: Quadrant = process >= 60 ? (t.pnl > 0 ? 'skillWin' : 'goodLoss') : t.pnl > 0 ? 'luckyWin' : 'badLoss';
  return { trade: t, entry: { ...entry, score: eScore }, adds, exit, risk, process, quadrant, r: exit.r, straddle };
}

/** 機会の多さ。読み取り確率が大きく傾いていた時間の割合 */
export function opportunity(stocks: StockSim[]): number {
  let n = 0, k = 0; for (const s of stocks) for (let m = s.openAt + 12; m < CONT - 40; m += 6) { const p = probUp(s.features(m)); n++; if (Math.abs(p - 0.5) > 0.13) k++; } return n ? k / n : 0;
}

/** 入口の根拠が弱い日は、ほかが完璧でも上位ランクに届かない */
export function evaluate(b: Broker, calm: CalmEvent[], stocks: StockSim[], maxDdPct = 0): Score {
  const reviews = b.trades.filter(t => !t.open).map(t => reviewTrade(b, t, stocks)), pnl = Math.round(b.realized), pnlPct = (pnl / Math.max(1, b.capital)) * 100, c = calmTotal(calm);
  const result = clamp(Math.round(50 + pnlPct * 22), 0, 100);
  if (!reviews.length) {
    const op = opportunity(stocks), j = Math.round(clamp(80 - op * 45, 58, 80)); const total = Math.round(j * 0.85 + 50 * 0.15);
    return { entry: j, risk: 100, exit: j, discipline: 85, judgement: j, result, total, rank: rankOf(Math.min(total, 74)), pnl: 0, pnlPct: 0, calm: c, watch: true, quadrant: 'watch', reviews, maxDdPct: 0 };
  }
  // 金額の大きい取引ほど重く見る
  const w = reviews.map(r => Math.sqrt(r.trade.maxQty * r.trade.entries[0]!.price)), W = w.reduce((a, x) => a + x, 0), avg = (f: (r: TradeReview) => number) => reviews.reduce((a, r, i) => a + f(r) * w[i]!, 0) / W;
  const entry = Math.round(avg(r => r.entry.score)), exit = Math.round(avg(r => r.exit.score));
  const risk = clamp(Math.round(avg(r => r.risk) - Math.max(0, maxDdPct - 3) * 8), 0, 100), discipline = clamp(Math.round(c * 1.08), 0, 100);
  const judgement = Math.round(entry * 0.36 + risk * 0.27 + exit * 0.19 + discipline * 0.18), total = Math.round(judgement * 0.85 + result * 0.15);
  return { entry, risk, exit, discipline, judgement, result, total, rank: rankOf(Math.min(total, entry < 48 ? 71 : entry < 62 ? 83 : 100)), pnl, pnlPct, calm: c, watch: false, quadrant: judgement >= 60 ? (pnl > 0 ? 'skillWin' : 'goodLoss') : pnl > 0 ? 'luckyWin' : 'badLoss', reviews, maxDdPct };
}
