import { CONT, volumeShape } from './tse';
import { sma } from './history';
import type { Bars, Features, Level, News, Feature, EvidenceKey } from './types';

/** その時点でプレイヤーが画面から見られるものだけを集めた窓 */
export interface View {
  t: number;                   // いまの分（0〜325）
  prevClose: number; sigma: number; dayVolume: number;
  bars: Bars; prev: Bars; daily: Bars;
  vwap: number[]; levels: Level[]; news: News[];
  shortInterest: number; openAt: number;
  index: number[]; indexSigma: number; indexPrev: number;   // 指数の1分足終値
  sector: number[];            // セクターの指数に対する強さ（対数・累積）
  mkt: number;                 // その業種が、指数につられる強さ（1がふつう）
  report: number | null;       // 予定されている決算の時刻（分）。朝から分かっている
  reopen: number | null;       // 決算のあと、値段が付いた分（まだ出ていなければ null）
}

/** 決算の発表まであと何分で、手がかりの効き目がおよそ3分の1になるか。ふだんの値動きが損切りか利確に届くまでの時間に合わせてある（測定は tools/market-check.ts） */
const DUE = 50;
/** 発表のあと、値段が付いてからおよそ何分、ふだんの手がかりが当てにならないか（飛んだ直後は、VWAPからの離れ方も出来高も、意味を持たない） */
const SETTLE = 10;
const tanh = Math.tanh, clamp = (x: number, a = -1, b = 1) => Math.max(a, Math.min(b, x));

function ema(v: View, n: number, t: number): number {
  // 前日の終盤から助走をつける
  const k = 2 / (n + 1); const start = Math.max(0, t - n * 3); let e: number;
  if (start > 0) e = v.bars.c[start]!; else { const p = v.prev.c; e = p[p.length - 1]!; for (let i = Math.max(0, p.length - n * 2); i < p.length; i++) e += (p[i]! - e) * k; }
  for (let i = start; i <= t; i++) e += (v.bars.c[i]! - e) * k;
  return e;
}

/** 手がかりを数値にする。t 分までの情報しか使わない（未来は存在しない） */
export function observe(v: View, t = v.t): Features {
  const { bars: b, sigma: s } = v; const c = b.c[t]!;
  const d = (p: number, q: number) => Math.log(p / q) / s;
  const at = (n: number) => (t - n >= v.openAt ? b.c[t - n]! : b.o[Math.min(v.openAt, t)]!);
  const vw = v.vwap[t]!, dv = d(c, vw);
  let vol = 0, exp = 0; const n5 = Math.min(5, t + 1);
  for (let i = t - n5 + 1; i <= t; i++) { vol += b.v[i]!; exp += (v.dayVolume / CONT) * (i < CONT ? volumeShape(i) : 9); }
  const rvolX = vol / Math.max(1, exp), rvol = clamp(Math.log2(Math.max(0.05, rvolX)) / 2);
  let hi = -Infinity, lo = Infinity; for (let i = Math.max(0, t - 14); i <= t; i++) { hi = Math.max(hi, b.h[i]!); lo = Math.min(lo, b.l[i]!); }
  const rng15 = d(hi, lo);
  const ix = v.index, i0 = v.indexPrev, it = Math.min(t, ix.length - 1); const di = (p: number, q: number) => Math.log(p / q) / v.indexSigma;
  const im = it >= 0 ? di(ix[it]!, ix[Math.max(0, it - 20)]!) : 0, io = it >= 0 ? di(ix[it]!, i0) : 0;
  const sec = v.sector.length ? v.sector[Math.min(t, v.sector.length - 1)]! / v.indexSigma : 0;
  const dc = v.daily.c, n = dc.length, m25 = sma(dc, 25), m25p = sma(dc, 25, n - 6);
  let up = 1.5, dn = 1.5, brk = 0;
  for (const l of v.levels) {
    if (l.from > t) continue; const x = d(l.price, c);
    if (l.brokenAt >= 0 && l.brokenAt <= t && t - l.brokenAt < 20) { const dir = d(c, l.price) > 0 ? 1 : -1; const w = l.strength * (1 - (t - l.brokenAt) / 20); if (Math.abs(w) > Math.abs(brk)) brk = dir * w; }
    if (x > 0.03 && x < up) up = x; if (x < -0.03 && -x < dn) dn = -x;
  }
  let news = 0; for (const w of v.news) if (w.scope === 'stock' && w.minute <= t) { const x = w.surprise * Math.exp(-(t - Math.max(0, w.minute)) / 140); if (Math.abs(x) > Math.abs(news)) news = x; }
  const run10 = clamp(d(dc[n - 1]!, dc[n - 11]!) / 5);
  const O = b.o[Math.min(v.openAt, t)]!; const upDay = d(c, O);
  return {
    vwap: tanh(dv / 0.35), slope: tanh(d(vw, v.vwap[Math.max(0, t - 20)]!) / 0.12),
    ma: tanh(d(ema(v, 8, t), ema(v, 25, t)) / 0.15), mom: tanh(d(c, at(20)) / 0.45),
    burst: tanh(d(c, at(5)) / 0.2) * clamp(rvol, 0, 1),
    market: (0.6 * tanh(im / 0.3) + 0.4 * tanh(io / 0.7)) * v.mkt, sector: tanh(sec / 0.35),
    daily: 0.5 * tanh(d(m25, m25p) / 0.5) + 0.5 * tanh(d(dc[n - 1]!, m25) / 1.5),
    room: tanh((up - dn) / 0.6), ext: -tanh(Math.max(0, Math.abs(dv) - 0.8) / 0.5) * Math.sign(dv),
    wick: rng15 > 0 ? clamp((((c - lo) - (hi - c)) / (hi - lo)) * Math.min(1, rng15 / 0.35)) : 0,
    news, priced: news > 0.05 ? -Math.max(0, run10) : news < -0.05 ? Math.max(0, -run10) : 0,
    squeeze: v.shortInterest * Math.max(0, tanh(upDay / 0.6)), levelBreak: brk,
    rvol, rvolX, late: t / CONT, gap: tanh(d(O, v.prevClose) / 1.5),
    due: v.report === null ? 0 : t < v.report ? Math.exp(-(v.report - 1 - t) / DUE) : t < (v.reopen ?? CONT) ? 1 : 0.9 * Math.exp(-(((t - v.reopen!) / SETTLE) ** 2)),
  };
}

/** 手がかりの呼び名と、良い/悪いときの言い回し（解説・コーチ共通） */
export const FEATURE_TEXT: Record<EvidenceKey, { name: string; pos: string; neg: string; term?: string }> = {
  vwap: { name: 'VWAPとの位置', pos: 'VWAPより上（今日買った人は、ならすと含み益）', neg: 'VWAPより下（今日買った人は、ならすと含み損）', term: 'vwap' },
  slope: { name: 'VWAPの傾き', pos: 'VWAPが右肩上がり', neg: 'VWAPが右肩下がり', term: 'vwap' },
  ma: { name: '移動平均線の並び', pos: '短い線が長い線の上（上向き）', neg: '短い線が長い線の下（下向き）', term: 'ma' },
  mom: { name: '直近20分の勢い', pos: '直近20分は買いが優勢', neg: '直近20分は売りが優勢', term: 'trend' },
  burst: { name: '出来高をともなう動き', pos: '出来高をともなって上げている', neg: '出来高をともなって下げている', term: 'volume' },
  market: { name: '地合い', pos: '指数が上向き', neg: '指数が下向き', term: 'market_mood' },
  sector: { name: 'セクターの強さ', pos: '同じ業種に買いが入っている', neg: '同じ業種が売られている', term: 'sector' },
  daily: { name: '日足の流れ', pos: '日足は上向き', neg: '日足は下向き', term: 'trend' },
  room: { name: '値幅の余地', pos: '上の壁まで余地がある', neg: 'すぐ上に壁がある', term: 'resistance' },
  ext: { name: '行き過ぎ', pos: 'VWAPから下に離れすぎ（反発もありうる）', neg: 'VWAPから上に離れすぎ（反落に注意）', term: 'fomo' },
  wick: { name: '直近の値幅のどこにいるか', pos: '直近の値幅の上の方で粘っている', neg: '直近の高値から押し戻されている', term: 'wick' },
  news: { name: '材料の強さ', pos: '期待を上回る材料が出ている', neg: '期待を下回る材料が出ている', term: 'consensus' },
  priced: { name: '織り込み', pos: '事前に売られていて悪材料は織り込み気味', neg: '事前に買われていて好材料は織り込み気味', term: 'priced_in' },
  squeeze: { name: '空売りの多さ', pos: '空売りが多く、上がるほど買い戻しが出やすい', neg: '空売りが少なく、買い戻しは期待しにくい', term: 'short_interest' },
  levelBreak: { name: '節目の突破', pos: '節目を上抜けた直後', neg: '節目を割り込んだ直後', term: 'breakout' },
  rvol: { name: '出来高', pos: '出来高が平常より多い', neg: '出来高が平常より少ない', term: 'rvol' },
  tests: { name: 'ラインを試した回数', pos: '何度も試されて壁が薄くなっている', neg: 'まだ壁が厚い', term: 'resistance' },
  late: { name: '時間帯', pos: '一日の終わりが近い', neg: 'まだ時間が残っている', term: 'closing_auction' },
  gap: { name: '寄り付きの窓', pos: '窓を開けて高く始まった', neg: '窓を開けて安く始まった', term: 'gap' },
};
export const isFeature = (k: EvidenceKey): k is Feature => !['rvol', 'tests', 'late', 'gap'].includes(k);
