export const yen = (n: number) => `${Math.round(n).toLocaleString('ja-JP')}円`;
export const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(Math.round(n)).toLocaleString('ja-JP')}`;
export const pct = (n: number, d = 2) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(d)}%`;
export const price = (p: number) => p.toLocaleString('ja-JP', { minimumFractionDigits: Number.isInteger(p) ? 0 : 1, maximumFractionDigits: 1 });
export const tone = (n: number) => (n > 0 ? 'up' : n < 0 ? 'down' : 'flat');
/** 口座の額は切り捨て、残りは切り上げ。四捨五入だと「310万円で挑めます（いま310万円）」のように食い違う */
export const manNow = (n: number) => man(Math.floor(n / 1000) * 1000), manLeft = (n: number) => man(Math.ceil(Math.max(0, n) / 1000) * 1000);
export const man = (n: number) => (n >= 1e8 ? `${(n / 1e8).toFixed(2).replace('.00', '')}億円` : `${(n / 1e4).toLocaleString('ja-JP', { maximumFractionDigits: 1 })}万円`);
export const date = (t: number) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
export const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]!;
/** その銘柄が1日に前日終値から離れる幅の目安（%）。σの2.5倍が、300日分の真ん中 */
export const swing = (sigma: number) => (sigma * 250).toFixed(1);
