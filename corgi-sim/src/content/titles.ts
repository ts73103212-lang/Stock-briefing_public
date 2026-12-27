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
/** いま名のる称号 */
export const titleNow = (level: number, win: Partial<Record<string, number>>): { title: string; note: string; king: boolean } => (win.daniele ? { ...KING, king: true } : { ...titleForLevel(level), king: false });
/** そのレベルで名のれる、いちばん上の称号 */
export const titleForLevel = (level: number): (typeof TITLES)[number] =>
  TITLES.reduce((best, t) => (t.level <= level ? t : best), TITLES[0]!);
