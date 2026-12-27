import type { Stage } from './types';
import { daisuke, frank, kuro, mirai } from './lines';

/**
 * 1.7.0 で足した授業。3-6 は3章の、5-6 は5章の最後に入る（stages.ts の STAGES の末尾に続く）。
 * report / growth の印は、store.ts の stageInit が相場の条件へ渡す。
 */
export const STAGES_1_7: Stage[] = [
  {
    id: '3-6',
    chapter: 3,
    title: '決算またぎ',
    teach: '決算の前に、持つか降りるか',
    scenario: 'range',
    difficulty: 3,
    report: true,
    intro: [
      frank('smile', '修了試験のあとの、特別講義だよ。今日は、発表の時刻が朝から分かっている会社なんだ'),
      daisuke('hype', '時刻が分かるなら、直前に全力で買えば勝ちっしょ！'),
      kuro('loupe', '分かるのは時刻だけだね。上か下かは、コインの裏表と変わらないよ'),
      frank('teach', '持ったまま発表を迎えることを、決算またぎと言うんだ。値段は、いきなり飛ぶよ'),
      mirai('think', '損切りを置いておけば、だいじょうぶ…じゃないんですか？'),
      frank('teach', '間の値段では誰も売買しないから、損切りも飛んだ先で約定する。守りは株数だけなんだ'),
    ],
    points: ['発表の時刻を、朝のうちに見ておく', '上か下かは、五分五分と考える', 'またぐなら、飛んでも困らない株数に'],
    goals: [
      { id: 'use_stop', text: 'すべての注文に損切りを付ける' },
      { id: 'risk_under', pct: 1, text: '1回の想定損失を元手の1%以内に' },
      { id: 'score', min: 75, text: '判断点75以上' },
    ],
    outro: [
      mirai('normal', '発表の5分前、手が冷たくなってました。株数って、体温にも出るんですね'),
      kuro('smile', 'いい物差しだね。手が冷たくなる株数は、君には多すぎるということかな'),
      daisuke('sorry', 'オレ、いつも手が冷たいんだけど…。これ、冷え性じゃなかったんだ…'),
      frank('laugh', '肉球で温めてあげよう。発表の時刻は、また来るからね'),
    ],
    terms: ['earnings_straddle', 'earnings', 'position_size'],
  },
  {
    id: '5-6',
    chapter: 5,
    title: 'プライムとグロース',
    teach: '市場の違いと、薄い板の歩き方',
    scenario: 'breakout',
    difficulty: 4,
    growth: true,
    intro: [
      frank('teach', '修了試験のあとの、補講だよ。株の市場には、大きな会社のプライムと、若い会社のグロースがある'),
      daisuke('hype', 'グロース！ 名前がもう、伸びそうっしょ！'),
      kuro('normal', '伸びる会社も、消える会社もあるね。まだ数字より、夢の大きさで値が付いているんだ'),
      mirai('surprise', '先生、板がすかすかです。注文が、1,000株ずつもありません'),
      frank('teach', '参加する人が少ないと、少しの注文で値段が動く。買う時も売る時も、不利な値段になりやすい'),
      kuro('loupe', '同じ株数でも、揺れは大きく、出口は狭い。いつもの半分で、ちょうどいいかな'),
    ],
    points: ['板の厚さと出来高を、先に見る', '値動きが大きい分、株数を減らす', '成行より、指値で値段を決める'],
    goals: [
      { id: 'use_limit', text: '指値注文で1回以上買う' },
      { id: 'risk_under', pct: 1, text: '1回の想定損失を元手の1%以内に' },
      { id: 'score', min: 78, text: '判断点78以上' },
    ],
    outro: [
      frank('smile', 'プライムもグロースも、中で働いているのは人なんだ。どちらが偉いわけでもないよ'),
      mirai('think', '若い会社…。なんだか、私たちみたいですね。揺れやすいところも'),
      kuro('smile', '板が薄いうちは、小さく注文してもらうといいね。人も、会社も'),
      daisuke('normal', 'よし、オレの出来高は今日から2倍っしょ！ …声の大きさの話ね'),
    ],
    terms: ['growth_market', 'prime_market', 'liquidity'],
  },
];
