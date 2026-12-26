/**
 * バトル。同じ相場・同じ資金で相手と売買し、日ごとの「損益点＋判断点」の合計で決める。
 * 先の値動きをほのめかすセリフは書かないこと。
 */
import type { RivalId } from '../engine/rivals';
import { daisuke, daniele, frank, kuro, mirai } from './lines';
import type { Difficulty, Line } from './types';

export type BattleKey = 'mirai' | 'daisuke' | 'kuro' | 'frank' | 'oni' | 'daniele';
export interface Battle {
  key: BattleKey; foe: RivalId; name: string; title: string; style: string; days: number; d: Difficulty;
  /** 空売りを使えるか（相手が使うなら、習っていなくても使える） */
  short: boolean; leverage: 1 | 2; /** 同時に見る銘柄の数 */ stocks: 1 | 3 | 5; bones: number; item?: string;
  intro: Line[]; win: Line[]; lose: Line[];
  /** 2回目からの勝ち。なければ win の最初の2つ */
  again?: Line[];
  /** 日と日のあいだの一言。リードしているとき・追いかけているとき */
  ahead: Line[]; behind: Line[];
}

export const BATTLES: Battle[] = [
  {
    key: 'mirai', foe: 'mirai', name: 'ミライちゃん', title: '教科書どおりの挑戦者', style: '買いだけ。根拠がそろうまで待ち、損切りを必ず置く', days: 3, d: 2, short: false, leverage: 1, stocks: 1, bones: 120,
    intro: [
      mirai('happy', 'バトル、私からお願いします！ ノートの余白も、ちゃんと空けてきました'),
      frank('smile', '同じ相場、同じ300万円。もうけの点と判断の点を、3日分足して決めるよ'),
      mirai('think', 'もうけだけじゃなくて、判断もなんですね。…それなら、私にも勝ち目があります'),
      frank('teach', '勝っても負けても、君の口座のお金は動かない。のびのびやってごらん'),
    ],
    win: [mirai('surprise', '負けました…！ でも、どこで差がついたか、もうノートに書いてあります'), mirai('happy', 'もう一回やりましょう。次は、待つ場所を一つ変えてきます'), frank('laugh', 'いい勝負だった。二人とも、背筋が伸びているよ')],
    lose: [mirai('happy', 'やった…！ あ、すみません。声が出ちゃいました'), mirai('normal', '損切りの場所、見せ合いっこしませんか？ 私のも、見てほしいです'), frank('smile', 'いい記録が残ったね。次は、入る前の10秒だけ、いつもより長く考えてごらん')],
    ahead: [mirai('think', '追いかけるのも、嫌いじゃないです'), mirai('worry', 'うう、差が…。でも、いつもどおりにいきます')],
    behind: [mirai('happy', '今のところ、私の勝ちです。…今のところ、です'), mirai('normal', 'リードしてるときほど、損切りは忘れません')],
  },
  {
    key: 'daisuke', foe: 'daisuke', name: 'ダイスケ先輩', title: '大勝ちか、大負けか', style: '信用2倍でドカンと勝負。勝つ日は大勝ち、負ける日は大負け', days: 3, d: 3, short: true, leverage: 2, stocks: 1, bones: 180,
    intro: [
      daisuke('hype', '来たっしょ！ オレの作戦は一つ。大きく張って、大きく勝つ！'),
      mirai('worry', '…負けるときは、どうなるんですか？'),
      daisuke('cool', '大きく負ける！ オレのロマンに、中くらいは無いっしょ！'),
      frank('teach', '一日で大差がつくことがある。先に行かれても、あわてて大きく張り返さないことだよ'),
    ],
    win: [daisuke('sorry', '3日で天国と地獄、両方行ってきた…。おみやげは無いっしょ'), daisuke('cool', 'でもオレ、次は勝つから。なぜって、次は大勝ちの番だから！'), frank('smile', '順番は決まっていないんだけどね。君は、よくつられなかったよ')],
    lose: [daisuke('hype', '見たか！ これが大勝ちっしょ！ 今日は全員に焼き肉おごる！'), kuro('doubt', '明日の昼には、だれかに昼食代を借りていると思うよ'), frank('teach', '大きく張れば、こういう日もある。10回続けたらどうなるかを、考えてごらん')],
    ahead: [daisuke('rush', 'こんな差、一発で返せるっしょ！ 一発で！'), daisuke('cool', 'ここからがオレの見せ場っしょ')],
    behind: [daisuke('hype', '見て見て、この点差！ 額に入れて飾るっしょ！'), daisuke('cool', '風が全部、オレに吹いてるっしょ！')],
  },
  {
    key: 'kuro', foe: 'kuro', name: 'クロさん', title: '疑う黒猫', style: '3つの銘柄を見くらべて、一日に多くて2回。行きすぎた値動きの反対側に、小さく賭ける', days: 4, d: 3, short: true, leverage: 1, stocks: 3, bones: 260,
    intro: [
      kuro('normal', '勝負か。かまわないよ。…君が勝てると思う根拠を、3つ聞いてもいいかな'),
      daisuke('panic', '始まる前から質問攻めっしょ！'),
      kuro('smile', '答えは、4日間の売買で見せてもらうことにするよ。…それと、ここからは銘柄が3つだ'),
      mirai('surprise', '3つ同時に、ですか！？ 目が足りません…！'),
      kuro('loupe', '全部を見る必要はないさ。どれを見ないか決めるのが、いちばん難しいけれどね'),
      frank('teach', 'クロさんは、みんなが同じ方を向いたときに反対を見る。君は君の理由で動けばいい'),
    ],
    win: [kuro('doubt', 'ふむ。4日間の記録を3回見直したけれど、君の勝ちのようだね'), kuro('smile', '疑いようがないのは、少しつまらないな。…おめでとう'), frank('laugh', 'クロさんがほめた！ 今日は記念日だね')],
    lose: [kuro('normal', '勝ったね。もっとも、4日で実力は決まらない。40日なら少し分かるかな'), kuro('loupe', '君の一番いい売買は、見送った場面にあったと思うよ'), frank('smile', 'クロさんなりの、はげましだよ。分かりにくいけどね')],
    ahead: [kuro('loupe', '点差は見たよ。理由のほうを、いま調べているところだね'), kuro('normal', '残りの日数のほうが、点差より大事かな')],
    behind: [kuro('smile', '少し先にいるようだ。もっとも、差は縮むのが普通だね'), kuro('normal', 'リードは忘れることにしているよ。手元が狂うからね')],
  },
  {
    key: 'frank', foe: 'frank', name: 'フランク先生', title: '先生との手合わせ', style: '3つの銘柄から、追い風の吹くものだけを選ぶ。買いも売りも使い、伸びたら守りを上げていく', days: 4, d: 4, short: true, leverage: 1, stocks: 3, bones: 400, item: 'face_silver',
    intro: [
      frank('wonder', 'ぼくと勝負？ …うれしいなあ。そう言われる日を、ずっと待っていたんだ'),
      mirai('surprise', '先生、しっぽが見たことない速さです…！'),
      frank('teach', '4日間、3つの銘柄で勝負だ。手加減はしないよ。それがいちばんの授業だと思うから'),
      frank('smile', 'さあ、席について。寄り付きの鐘を、二人で聞こう'),
    ],
    win: [
      frank('wonder', '…まいった。ぼくの負けだ。本当に、ぼくの負けだよ'),
      mirai('happy', '先生に勝った人、はじめて見ました！'),
      frank('laugh', 'くやしいなあ！ くやしいのに、しっぽが止まらないんだ'),
      frank('smile', '机の奥に、古い片眼鏡があるんだ。君に持っていてほしい'),
      kuro('loupe', '…銀の片眼鏡。それ、先生のものじゃないよね'),
      frank('worry', '……うん。いつか話すよ。ぼくが「鬼」になっても、君が勝てたらね'),
    ],
    again: [frank('laugh', 'また君の勝ち！ 先生のほうが、宿題を出される側になってきたなあ'), mirai('happy', '先生、しっぽはうれしそうですよ')],
    lose: [frank('smile', 'ぼくの勝ち。でも、ひやりとした場面が何度もあったよ'), frank('teach', '負けた日の売買を、一つだけ見直してごらん。全部じゃなくて、一つだけ'), frank('laugh', 'そしてまた来て。先生は、何度でも受けて立つからね')],
    ahead: [frank('wonder', 'やるなあ。先生のほうが、勉強になっているよ'), frank('smile', '君が先にいる。…うん、いい顔をしているね')],
    behind: [frank('teach', '差は気にしないで。今日の一回目の売買だけを考えよう'), frank('smile', '先生が少し前にいるね。あわてなくて大丈夫だよ')],
  },
  {
    key: 'oni', foe: 'frank', name: 'フランク先生「鬼」', title: '本気モード', style: '荒れ相場の「鬼」に、3つの銘柄で挑む。流儀は同じ、相場のほうが手ごわい', days: 4, d: 5, short: true, leverage: 1, stocks: 3, bones: 700, item: 'hat_silver',
    intro: [
      frank('teach', '荒れた相場で、もう一度。だましも急変も、何でもありの4日間だよ'),
      daisuke('panic', '先生の目が笑ってないっしょ！ いや、いつもどおり閉じてるけど！'),
      frank('smile', 'こわい日ほど、やることは少なくなる。…それじゃあ、始めよう'),
    ],
    win: [
      frank('worry', '…完敗だ。約束だったね。あの片眼鏡の話をするよ'),
      frank('teach', 'ぼくには兄がいる。相場のすべてを、ぼくに教えてくれた兄さんが'),
      mirai('surprise', '先生の、お兄さん…！？'),
      daniele('closed', '……'),
      kuro('doubt', '…いつから、そこに？'),
      daniele('normal', '……寄り付きから、見ていた'),
      frank('wonder', 'ダニエレ兄さん！'),
      daniele('sharp', '……フランクに勝ったそうだな。…5日、5つの銘柄で、やろう'),
    ],
    again: [frank('wonder', '荒れ相場で、また負けた。…君の落ち着きは、本物だね'), frank('smile', '兄さんも、どこかで見ていると思うよ')],
    lose: [frank('smile', 'よく4日間、投げ出さなかったね。荒れ相場では、それがいちばん難しいんだ'), frank('teach', '荒い日は、株数を半分にしてみて。同じ損切りでも、心の広さが変わるよ')],
    ahead: [frank('wonder', '「鬼」の相場で前を走るなんて。…背中が大きく見えるよ'), frank('teach', '君が先だ。守りに入りすぎないようにね')],
    behind: [frank('teach', '荒れているときほど、待つ時間が効いてくるよ'), frank('smile', 'まだ残りの日がある。深呼吸しよう')],
  },
  {
    key: 'daniele', foe: 'daniele', name: 'ダニエレ', title: 'フランク先生の兄', style: '5つの銘柄を静かに見わたす。買いも売りも、信用2倍。無駄がなく、勝ちを大きく伸ばす', days: 5, d: 5, short: true, leverage: 2, stocks: 5, bones: 1200, item: 'body_silver',
    intro: [
      daniele('closed', '……座れ'),
      frank('worry', '兄さんは、ぼくよりずっと強い。…でも、君なら分かることがあると思うんだ'),
      daniele('normal', '……5つの銘柄。5日だ。言葉は、要らない'),
      mirai('worry', 'い、いつつ…！？ 画面が、あっちもこっちも動いてます…'),
      frank('teach', '全部を追わなくていいんだ。兄さんも、手を出すのは数えるほどだよ'),
      daniele('sharp', '……売買を、見せてくれ'),
    ],
    win: [
      daniele('closed', '……'),
      daniele('normal', '……私の、負けだ'),
      mirai('surprise', 'ダニエレさんが、いま、ちょっと笑いました…！'),
      daniele('closed', '……よい5日だった。何年ぶりだろうな'),
      frank('laugh', '兄さんがこんなに話すの、子どものころ以来だよ！'),
      daniele('normal', '……この服を、やる。フランクに着せてやれ'),
      frank('wonder', '…ぼくに？ ……ありがとう、兄さん。大事に着るよ'),
    ],
    lose: [daniele('normal', '……悪くない'), daniele('closed', '……3日目の昼。迷ったな'), frank('teach', '兄さんは、君の手が止まった所を見ているんだ。…また挑んでごらん'), daniele('normal', '……待っている')],
    ahead: [daniele('sharp', '……やるな'), daniele('normal', '……面白い')],
    behind: [daniele('normal', '……まだ、ある'), daniele('closed', '……急ぐな')],
  },
];
export const battleOf = (k: BattleKey) => BATTLES.find(b => b.key === k)!;
