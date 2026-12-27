import { FEATURES, type Feature, type Features } from './types';
import { TAPE_BIAS, TAPE_WEIGHTS } from './tapeWeights';

/**
 * 先生の「読み取り確率」。
 * 画面から見える手がかりだけで、次に大きく動く向きが上である確率を推定する。
 * 重みはエンジンの大量シミュレーションで校正してあるので、結果論ではなく統計として公平。
 * 決算の発表が近い銘柄（f.due）は、中身が五分五分なので、どんな手がかりがあっても五割へ近づく。
 */
export function probUp(f: Features): number {
  let x = TAPE_BIAS; for (const k of FEATURES) x += (TAPE_WEIGHTS[k] ?? 0) * f[k];
  x += (TAPE_WEIGHTS.marketMa ?? 0) * f.market * f.ma + (TAPE_WEIGHTS.gap ?? 0) * f.gap;
  return 1 / (1 + Math.exp(-x * (1 - f.due)));
}
export interface Factor { key: Feature; v: number; push: number }
/** dir の向きに賭けるときの追い風・向かい風を、効き目の大きい順に返す */
export function factors(f: Features, dir: 1 | -1): Factor[] {
  return FEATURES.map(k => ({ key: k, v: f[k], push: (TAPE_WEIGHTS[k] ?? 0) * f[k] * dir * (1 - f.due) })).filter(x => Math.abs(x.push) > 0.03).sort((a, b) => Math.abs(b.push) - Math.abs(a.push));
}
