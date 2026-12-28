import { MARKS } from './marks';

/** レベルに応じた称号。level に達した時点で名のれる。note は先生からのひとこと（30字以内）。 */
export const TITLES: { level: number; title: string; note: string }[] = [
  { level: 1, title: 'まっさらな見習い', note: '白いノートは、書きがいがあるね' },
  { level: 3, title: 'ローソク足の読書家', note: 'ヒゲの長さが気になってきた頃' },
  { level: 5, title: '損切りの一年生', note: '置けたね。あとは動かさないだけ' },
  { level: 7, title: '寄り付きの観察者', note: '9時に手を出さない。それが難しい' },
  { level: 9, title: '押し目の待ち人', note: '次の電車を待てるようになった' },
  { level: 12, title: '出来高の聞き手', note: 'ささやきと大合唱を聞き分ける' },
  { level: 15, title: '一人前のトレーダー', note: '負けた日の夜も、ちゃんと眠れる' },
  { level: 18, title: 'ダマシの目利き', note: '壁の向こうを見てから決める' },
  { level: 21, title: '材料の読み手', note: '見出しの続きまで読む人' },
  { level: 24, title: '資金管理の職人', note: '株数の決め方に、迷いがない' },
  { level: 27, title: '群衆の観察者', note: '熱狂の中で、出口の場所を覚えている' },
  { level: 30, title: '熟練の相場師', note: '迷う時間まで、計画に入れてある' },
  { level: 33, title: '地合いの船頭', note: '波が高ければ、船を出さない' },
  { level: 36, title: '見送りの名人', note: '振らない球を知っている' },
  { level: 40, title: '兜町の知恵袋', note: 'ダイスケくんが質問に来るようになった' },
  { level: 43, title: '確率の使い手', note: '当てることより、続けること' },
  { level: 47, title: '黄金の肉球', note: '何があっても、ひんやりしている' },
  { level: 50, title: 'フランク先生の相棒', note: 'もう教えることはないよ。隣においで' },
];

/** ダニエレに勝った人だけの、このゲームで最高の称号。レベルの称号より優先して名のる */
export const KING = { title: '相場の王', note: '頂の椅子は、君のものだ' };
export interface Named { title: string; note: string; king: boolean; /** 口座の節目でもらった称号 */ gold?: boolean }
/** 名のれる称号。pick は保存に使う名前（L=レベル、M=口座の節目、K=相場の王）。並びは、もらいにくいものが上 */
export function titlesOf(level: number, win: Partial<Record<string, number>>, marks: Record<string, unknown> = {}): (Named & { pick: string; from: string })[] {
  return [...(win.daniele ? [{ pick: 'K', ...KING, king: true, from: 'ダニエレに勝つ' }] : []), ...MARKS.filter(m => marks[m.yen]).reverse().map(m => ({ pick: `M${m.yen / 10_000}`, title: m.title, note: m.note, king: false, gold: true, from: `口座が${m.yen >= 1e8 ? '1億円' : `${(m.yen / 10_000).toLocaleString('ja-JP')}万円`}に届く` })), ...TITLES.filter(t => t.level <= level).reverse().map(t => ({ pick: `L${t.level}`, title: t.title, note: t.note, king: false, from: `レベル${t.level}` }))];
}
/** いま名のる称号。選んでいなければ、いちばん新しいレベルの称号（ダニエレに勝っていれば、相場の王） */
export const titleNow = (level: number, win: Partial<Record<string, number>>, pick = '', marks: Record<string, unknown> = {}): Named => (pick && titlesOf(level, win, marks).find(t => t.pick === pick)) || (win.daniele ? { ...KING, king: true } : { ...titleForLevel(level), king: false });
/** そのレベルで名のれる、いちばん上の称号 */
export const titleForLevel = (level: number): (typeof TITLES)[number] =>
  TITLES.reduce((best, t) => (t.level <= level ? t : best), TITLES[0]!);
