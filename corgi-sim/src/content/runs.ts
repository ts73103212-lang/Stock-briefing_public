/** フリートレードの連続勝負と、仲間を呼んだ日のセリフ。先の値動きをほのめかすことは書かない */
import type { SeatId } from '../engine/rivals';
import { daisuke, daniele, frank, kuro, mirai, oni } from './lines';
import type { Line } from './types';

/** 最後の日の順位が決まったとき。top=その人が1位、beaten=君が1位で、その人が2位 */
export const RUN_END: Record<SeatId, { top: Line; beaten: Line }> = {
  mirai: { top: mirai('happy', '1位、私です…！ 毎日おなじことを続けたのが、効きました'), beaten: mirai('think', '負けました…。でも、毎日の記録がこんなにたまりました。宝物です') },
  daisuke: { top: daisuke('hype', '見たか！ 最後に笑うのは、オレっしょ！'), beaten: daisuke('sorry', '連日の全力は、財布にくるっしょ…。次は負けない！') },
  kuro: { top: kuro('smile', '最後まで残ったのは、疑うくせだったね。悪くない気分だ'), beaten: kuro('normal', 'おめでとう。根拠の数は、君のほうが1つ多かったようだ') },
  frank: { top: frank('laugh', 'ぼくの勝ちだ！ でも、君の売買にも、いい所がいくつもあったよ'), beaten: frank('smile', 'まいった！ 教え子に負けるのは、いい気分だなあ') },
  oni: { top: oni('guard', 'まだ、届かないね。…次も、席をあけて待っているよ'), beaten: oni('shout', '見事だ！ 本気で張って、負けたよ') },
  daniele: { top: daniele('sneer', '何日やろうと、頂は変わらん'), beaten: daniele('aside', '……今日のところは、お前の勝ちにしておいてやる') },
};
/** ダニエレとフランク先生が、同じ日に席についたとき。oni は、先生が「鬼」のとき */
export const BROTHERS = {
  meet: [daniele('sneer', 'フランク。手加減はいらん。お前のやり方を、横で見せてもらう'), frank('smile', '兄さんと並んで座れるなんてね。…お手やわらかに')],
  meetOni: [daniele('normal', 'その目だ、フランク。……ようやく、本気で座る気になったか'), oni('glare', '兄さん。今日は、下がらないよ')],
  elder: [daniele('laugh', '弟よ。まだ、私の背中を見ていろ'), frank('laugh', '兄さん、途中で何度もこっちを見ていたよね？')],
  younger: [daniele('shock', '……私が、フランクの下だと？'), frank('laugh', 'やった、兄さんの前だ！ …もう一回、数えてもいいかな')],
};
/** 2人がそろっているか */
export const brothers = (seats: SeatId[]) => seats.includes('daniele') && (seats.includes('frank') || seats.includes('oni'));
