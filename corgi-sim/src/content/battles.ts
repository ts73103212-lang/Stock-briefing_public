/**
 * バトル。同じ相場・同じ資金で相手と売買する。クロさんまでは日ごとの「損益点＋判断点」の合計、
 * フランク先生から上は、もうけた金額（円）の合計だけで決める。
 * 先の値動きをほのめかすセリフは書かないこと。
 */
import type { RivalId } from '../engine/rivals';
import { daisuke, daniele, frank, kuro, mirai, oni } from './lines';
import type { Difficulty, Line } from './types';

export type BattleKey = 'mirai' | 'daisuke' | 'kuro' | 'frank' | 'oni' | 'daniele';
export interface Battle {
  key: BattleKey; foe: RivalId; name: string; title: string; style: string; days: number; d: Difficulty;
  /** 空売りを使えるか（相手が使うなら、習っていなくても使える） */
  short: boolean; leverage: 1 | 2; /** 同時に見る銘柄の数 */ stocks: 1 | 3 | 5; bones: number; item?: string; /** はじめて勝ったときに、口座に入る賞金（円） */ prize?: number;
  /** 1つ前の相手に何勝すると挑めるか（省略=1）。鬼だけは、ほかの条件もある（store.ts の battleState） */ need?: number;
  /** 損益だけの勝負（円の合計で決める）。フランク先生から上。持ち金、1銘柄に使える上限（持ち金に対する割合）、君が先に行くと相手が追い上げ、大きな賭けには相乗りするか（chase）、
   *  日ごとの損益を次の日の持ち金に持ち越すか、挑むたびに口座から払う挑戦料 */
  money?: { capital: number; cap: number; chase?: boolean; carry?: boolean; fee?: number };
  /** はじめて勝ったときに、item といっしょに渡す品 */ gifts?: string[];
  intro: Line[]; win: Line[]; lose: Line[];
  /** はじめて勝った会話のあと、次の相手があらわれる場面に続く会話 */ after?: Line[];
  /** 2回目からの勝ち。なければ win の最初の2つ */
  again?: Line[];
  /** 日と日のあいだの一言。リードしているとき・追いかけているとき */
  ahead: Line[]; behind: Line[];
}

export const BATTLES: Battle[] = [
  {
    key: 'mirai', foe: 'mirai', name: 'ミライちゃん', title: '教科書どおりの挑戦者', style: '買いだけ。根拠がそろうまで待ち、損切りを必ず置く', days: 3, d: 2, short: false, leverage: 1, stocks: 1, bones: 120, prize: 50_000,
    intro: [
      mirai('happy', 'バトル、私からお願いします！ ノートの余白も、ちゃんと空けてきました'),
      frank('smile', '同じ相場、同じ300万円。もうけの点と判断の点を、3日分足して決めるよ'),
      mirai('think', 'もうけだけじゃなくて、判断もなんですね。…それなら、私にも勝ち目があります'),
      frank('teach', '負けても、君の口座は減らないよ。はじめて勝ったら、少しだけ賞金が出る。のびのびやってごらん'),
    ],
    win: [mirai('surprise', '負けました…！ でも、どこで差がついたか、もうノートに書いてあります'), mirai('happy', 'もう一回やりましょう。次は、待つ場所を一つ変えてきます'), frank('laugh', 'いい勝負だった。二人とも、背筋が伸びているよ')],
    lose: [mirai('happy', 'やった…！ あ、すみません。声が出ちゃいました'), mirai('normal', '損切りの場所、見せ合いっこしませんか？ 私のも、見てほしいです'), frank('smile', 'いい記録が残ったね。次は、入る前の10秒だけ、いつもより長く考えてごらん')],
    ahead: [mirai('think', '追いかけるのも、嫌いじゃないです'), mirai('worry', 'うう、差が…。でも、いつもどおりにいきます')],
    behind: [mirai('happy', '今のところ、私の勝ちです。…今のところ、です'), mirai('normal', 'リードしてるときほど、損切りは忘れません')],
  },
  {
    key: 'daisuke', foe: 'daisuke', name: 'ダイスケ先輩', title: '大勝ちか、大負けか', style: '信用2倍でドカンと勝負。勝つ日は大勝ち、負ける日は大負け', days: 3, d: 3, short: true, leverage: 2, stocks: 1, bones: 180, prize: 50_000,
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
    key: 'kuro', foe: 'kuro', name: 'クロさん', title: '疑う黒猫', style: '3つの銘柄を見くらべて、一日に多くて5回。行きすぎた値動きの反対側に、小さく賭ける', days: 4, d: 3, short: true, leverage: 1, stocks: 3, bones: 260, prize: 100_000, need: 2,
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
    key: 'frank', foe: 'frank', name: 'フランク先生', title: '先生との手合わせ', style: '3つの銘柄を見くらべ、見込みの強い2つにしぼって大きく張る。伸びたら、守りを上げていく', days: 5, d: 4, short: true, leverage: 1, stocks: 3, money: { capital: 10_000_000, cap: 0.5 }, bones: 400, prize: 100_000, need: 3, item: 'face_silver',
    intro: [
      frank('wonder', 'ぼくと勝負？ …うれしいなあ。そう言われる日を、ずっと待っていたんだ'),
      mirai('surprise', '先生、しっぽが見たことない速さです…！'),
      kuro('smile', 'ここからは判断の点はなし。もうけた金額だけの勝負だそうだよ'),
      frank('teach', '持ち金は1000万円、信用は使わない。1つの銘柄には、その半分までだよ'),
      frank('smile', '手加減はしないよ。さあ、寄り付きの鐘を、二人で聞こう'),
    ],
    win: [
      frank('wonder', '…まいった。ぼくの負けだ。本当に、ぼくの負けだよ'),
      mirai('happy', '先生に勝った人、はじめて見ました！'),
      frank('laugh', 'くやしいなあ！ くやしいのに、しっぽが止まらないんだ'),
      frank('smile', 'これを持っていって。机の奥で、ずっと眠っていた片眼鏡なんだ'),
      kuro('loupe', '…見ない品だね。先生のものかい'),
      frank('worry', '……さあ、どうだったかな'),
      frank('teach', 'それより、次だ。ぼくがまだ見せていない顔が、一つだけあるよ'),
    ],
    again: [frank('laugh', 'また君の勝ち！ 先生のほうが、宿題を出される側になってきたなあ'), mirai('happy', '先生、しっぽはうれしそうですよ')],
    lose: [frank('smile', 'ぼくの勝ち。でも、ひやりとした場面が何度もあったよ'), frank('teach', 'ぼくの売り買いを見てごらん。全部には手を出さず、強いと思った2つに集めているよ'), frank('laugh', 'そしてまた来て。先生は、何度でも受けて立つからね')],
    ahead: [frank('wonder', 'やるなあ。先生のほうが、勉強になっているよ'), frank('smile', '君が先にいる。…うん、いい顔をしているね')],
    behind: [frank('teach', '差は気にしないで。今日の一回目の売買だけを考えよう'), frank('smile', '先生が少し前にいるね。あわてなくて大丈夫だよ')],
  },
  {
    key: 'oni', foe: 'frank', name: 'フランク先生「鬼」', title: '本気モード', style: '信用2倍で、見込みの強い所に厚く張ってくる。君が前に出ると、上限いっぱいで追ってくる', days: 5, d: 5, short: true, leverage: 2, stocks: 3, money: { capital: 10_000_000, cap: 0.5, chase: true, carry: true, fee: 100_000 }, bones: 700, need: 3, item: 'hat_silver', gifts: ['hat_oni', 'body_oni', 'room_oni'],
    intro: [
      oni('glare', '…来たね。今日は、笑わないよ'),
      daisuke('panic', 'ネクタイ、腕に巻いてるっしょ…！ 影にツノ生えてるっしょ…！？'),
      oni('guard', '持ち金1000万円に、信用2倍。もうけも損も、次の日へ持ち越しだ'),
      mirai('worry', '空気が、ぴりぴりします…'),
      oni('guard', '荒れた相場を、5日間。君が前に出たら、本気で追いかける'),
      oni('shout', '背筋を伸ばして。…さあ、始めよう！'),
    ],
    win: [
      oni('guard', '……そこまで。いい腕だ'),
      { ...frank('worry', '…完敗だ。「鬼」になっても、届かなかったよ'), fx: 'calm' },
      mirai('happy', '先生にも「鬼」にも勝っちゃいました！ もう、だれもいませんよ！'),
      frank('smile', 'うん。これで、ぼくが教えられることは、もう何も……'),
      { ...daniele('normal', '……終わり、だと？ 笑わせるな'), fx: 'dark', as: '？？？' },
    ],
    after: [
      daniele('aside', '弟に勝った程度で、頂に立ったつもりか'),
      { ...frank('wonder', 'ダニエレ兄さん！'), fx: 'face' },
      mirai('surprise', '先生の、お兄さん…！？'),
      daniele('sneer', 'フランクは相場に情けをかける。だから負ける。私は、かけん'),
      daniele('normal', '7日、5銘柄、持ち金は1億。挑戦料は100万だ'),
      daniele('laugh', '払えんうちは、相手にもせん。…逃げても構わんぞ。みな、そうしてきた'),
    ],
    again: [oni('glare', '…二度までも、か。その強さ、もう疑わないよ'), { ...frank('wonder', '荒れ相場で、また負けた。…君の落ち着きは、本物だね'), fx: 'calm' }, frank('smile', '兄さんが、奥で舌打ちしていたよ。…あれは、うれしいんだと思う')],
    lose: [oni('shout', 'そこまで！ …この勝負、ぼくの勝ちだ'), { ...frank('smile', 'よく5日間、投げ出さなかったね。荒れ相場では、それがいちばん難しいんだ'), fx: 'calm' }, frank('teach', '荒い日は、株数を半分にしてみて。同じ損切りでも、心の広さが変わるよ')],
    ahead: [oni('glare', '前を走っているね。…ここからは、遠慮しないよ'), oni('shout', 'いい差だ。なら、こちらも張り方を変えよう')],
    behind: [oni('guard', '差がついたね。あわてたら、荒れ相場に飲まれるよ'), oni('guard', 'まだ残りの日がある。…深呼吸を、一回')],
  },
  {
    key: 'daniele', foe: 'daniele', name: 'ダニエレ', title: '頂に立つ者', style: '5つの銘柄を見張り、強い所だけに大きく張って長く持つ。1億円と信用2倍で、一日に20回あまり', days: 7, d: 5, short: true, leverage: 2, stocks: 5, money: { capital: 100_000_000, cap: 0.5, chase: true, carry: true, fee: 1_000_000 }, bones: 1200, item: 'body_silver',
    intro: [
      daniele('sneer', '来たか。…その震えは、武者ぶるいか？ それとも、怖いのか'),
      mirai('worry', 'い、いつつ同時…！？ 画面が、あっちもこっちも動いてます…'),
      daniele('normal', '持ち金は1億、信用2倍で7日。損も得も、すべて次の日へ背負っていけ'),
      frank('worry', '兄さんには、ぼくも一度も勝てていない。…一度の大当たりじゃ、届かないよ'),
      frank('teach', '1億円では、大きな注文が自分で値段を動かす。株数も、腕のうちだよ'),
      daniele('laugh', '弟に知恵を借りるとは、かわいいものだな'),
      daniele('shout', '座れ。格の違いを、数字で教えてやる'),
    ],
    win: [
      daniele('shock', '……ばかな。もう一度、数えろ'),
      kuro('loupe', '3回数えたよ。何度数えても、あなたの負けだね'),
      daniele('rage', 'この私が……負けた、だと……！'),
      daniele('closed', '…………'),
      daniele('smile', '……認めよう。この私を越えたのは、お前がはじめてだ'),
      mirai('happy', 'やったあ！ ほんとうに、ほんとうに勝ったんですね…！'),
      daniele('sneer', '勘違いするな。頂は、登るより守るほうがつらいぞ'),
      daniele('normal', 'この服を持っていけ。フランクに着せて、せいぜい自慢させてやれ'),
      frank('laugh', '兄さん、しっぽがゆれているよ！'),
      daniele('aside', '……風だ'),
      daniele('normal', '顔を上げろ。王冠は、うつむいた頭には載らん'),
    ],
    again: [daniele('rage', '……また、お前か'), daniele('smile', 'いいだろう。その椅子を、磨いて待っていろ。次は奪い返す'), frank('laugh', '兄さん、楽しそうだなあ！')],
    lose: [daniele('laugh', 'どうした、もう終わりか？ 座り方だけは、さまになっていたぞ'), daniele('normal', 'この差が、積み上げてきた年月だ。一晩で埋まると思うな'), frank('teach', 'くやしいね。…兄さんの売り買いを、一つずつ見てみよう。必ず、まねできる所があるよ'), daniele('sneer', 'また来い。何度でも、ひざまずかせてやる')],
    ahead: [daniele('rage', '……調子に乗るなよ'), daniele('aside', '前を走らせてやっているだけだ。その背中、よく見えるぞ')],
    behind: [daniele('sneer', 'その差で、まだ続けるのか？ 見上げた度胸だ'), daniele('normal', '横を見るな。私は、もうそこにはいない')],
  },
];
/** ダニエレとの5日目、残り三日の朝のひとこと。ahead=君が前にいる。先の値動きには触れない。\n は、せまい画面での区切り */
export const STARE = { ahead: '「……その背中は、\nもう見飽きた」', behind: '「よく逃げなかった。\nそれだけは、ほめてやる」', even: '「並んだまま、\n終われると思うな」' };
export const battleOf = (k: BattleKey) => BATTLES.find(b => b.key === k)!;
