import type { PatternId } from '../../content/types';
/** 何が起きるか分かっている相場（確認用）。up / down=ストップ高・安、report=場中決算、growth=グロースの銘柄。
 *  地合いがちがっても同じことが起きるコードだけを選んである。相場の作り方（ENGINE）を変えたら取り直す */
export const SAMPLES: { k: 'up' | 'down' | 'report' | 'growth'; t: string; code: string; d: 1 | 2 | 3 | 4 | 5; pat: PatternId }[] = [
  { k: 'up', t: '11:14にTOB → 張り付いて引け', code: 'STOP-137', d: 4, pat: 'panic_rebound' },
  { k: 'up', t: '14:20に発表 → 張り付いて引け', code: 'STOP-448', d: 4, pat: 'offering' },
  { k: 'up', t: '10:09に発表 → 一度寄ってから張り付く', code: 'STOP-26', d: 5, pat: 'earnings_surge' },
  { k: 'up', t: '10:11に発表 → 途中ではがれる', code: 'STOP-290', d: 4, pat: 'v_shape' },
  { k: 'down', t: '9:43に発表 → 張り付いて引け', code: 'STOP-78', d: 4, pat: 'trend_up' },
  { k: 'down', t: '12:30に発表 → 張り付いて引け', code: 'STOP-436', d: 5, pat: 'closing_drive' },
  { k: 'down', t: '10:21に発表 → 一度寄ってから張り付く', code: 'STOP-319', d: 4, pat: 'v_shape' },
  { k: 'down', t: '10:40に発表 → 途中ではがれる', code: 'STOP-679', d: 3, pat: 'breakout' },
  { k: 'report', t: '12:30の決算 → 良い数字で上へ（特別気配）', code: 'STOP-12', d: 3, pat: 'closing_drive' },
  { k: 'report', t: '12:30の決算 → 良い数字なのに下へ（特別気配）', code: 'STOP-872', d: 4, pat: 'closing_drive' },
  { k: 'report', t: '14:00の決算 → 悪い数字で下へ', code: 'STOP-727', d: 3, pat: 'yoriten' },
  { k: 'report', t: '10:00の決算 → 悪い数字なのに上へ', code: 'STOP-492', d: 4, pat: 'triangle' },
  { k: 'growth', t: 'グロース: 朝凪波力（原油の大幅高が追い風）', code: 'STOP-23', d: 4, pat: 'breakout' },
  { k: 'growth', t: 'グロース: 木霊バイオ', code: 'STOP-17', d: 5, pat: 'inago_tower' },
];
