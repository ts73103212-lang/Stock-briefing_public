/** 教材・物語データの型。エンジンや画面からはここの型だけを参照する。 */

export type CharId = 'frank' | 'mirai' | 'daisuke' | 'kuro' | 'daniele';

export type FrankMood = 'laugh' | 'smile' | 'teach' | 'worry' | 'wonder';
export type MiraiMood = 'normal' | 'think' | 'worry' | 'surprise' | 'happy';
export type DaisukeMood = 'normal' | 'hype' | 'cool' | 'rush' | 'panic' | 'sorry';
export type KuroMood = 'normal' | 'loupe' | 'doubt' | 'smile';
export type DanieleMood = 'normal' | 'sneer' | 'shout' | 'smile' | 'laugh' | 'aside' | 'shock' | 'rage' | 'closed';
/** 「鬼」の先生の構え。glare=にらむ、guard=指示棒を構える、shout=声をあげる */
export type OniPose = 'glare' | 'guard' | 'shout';

/** セリフ1つ。スマホで読むため text は 60字以内。
 *  fx は会話劇の仕掛け（dark=明かりが消える、bolt=雷とともに姿をあらわす、calm=鬼の影が晴れて、いつもの先生に戻る、face=ダニエレと先生が横顔で向かい合う）、
 *  as は名前を伏せるときの表示、skin は「鬼」の先生（pose は構え） */
export type Line = Said & { fx?: 'dark' | 'bolt' | 'calm' | 'face'; as?: string; skin?: 'oni'; pose?: OniPose };
type Said =
  | { who: 'frank'; mood: FrankMood; text: string }
  | { who: 'mirai'; mood: MiraiMood; text: string }
  | { who: 'daisuke'; mood: DaisukeMood; text: string }
  | { who: 'kuro'; mood: KuroMood; text: string }
  | { who: 'daniele'; mood: DanieleMood; text: string };

/** 相場パターン（= 脚本ID）。図鑑・復習・ステージで共通に使う。 */
export const PATTERN_IDS = [
  'trend_up', 'trend_down', 'range', 'breakout', 'triangle',
  'double_top', 'double_bottom', 'head_shoulders', 'yoriten', 'yorizoko',
  'gap_fill', 'vwap_battle', 'round_number', 'lunch_flip', 'closing_drive',
  'earnings_surge', 'revision_up', 'sell_the_news', 'bad_news_out', 'offering',
  'rumor_spike', 'short_squeeze', 'inago_tower', 'creep_crash', 'panic_rebound',
  'dead_cat', 'v_shape', 'market_shock', 'sector_rotation', 'quiet_day',
] as const;
export type PatternId = (typeof PATTERN_IDS)[number];

export type PatternCategory = 'trend' | 'shape' | 'time' | 'news' | 'crowd' | 'market';

export interface PatternEntry {
  id: PatternId;
  name: string;            // 例: 寄り天
  reading: string;         // ひらがな
  category: PatternCategory;
  stars: 1 | 2 | 3 | 4 | 5; // 見極めの難しさ
  summary: string;         // 1〜2文。何が起きるか
  why: string;             // 需給と心理の理由。3〜4文
  signs: string[];         // その場で見分ける手がかり 3〜4個
  tactics: string[];       // 付き合い方 2〜3個（断定しない）
  pitfalls: string[];      // 初心者がはまる失敗 2〜3個
  betrayal: string;        // 教科書どおりにならない時、何が起きているか。2文
  frank: string;           // 先生のひとこと（60字以内）
  kuro: string;            // クロさんの反論（60字以内）
}

export type GlossaryCategory = 'basic' | 'order' | 'chart' | 'indicator' | 'supply' | 'news' | 'risk' | 'mind';
export interface GlossaryTerm {
  id: string;              // 英小文字スネーク。例: 'vwap'
  term: string;
  reading: string;
  category: GlossaryCategory;
  short: string;           // 40字以内の一言説明
  long: string;            // 2〜4文。たとえ話か具体例を1つ入れる
  related: string[];       // 他の用語ID
}

export interface Proverb {
  id: string;
  text: string;            // 格言
  meaning: string;         // 60〜100字
  kuro: string;            // クロさんのひねったひとこと
  rarity: 1 | 2 | 3;
}

export type SectorId =
  | 'semi' | 'tech' | 'game' | 'auto' | 'bank' | 'trading' | 'pharma'
  | 'retail' | 'food' | 'energy' | 'shipping' | 'realestate' | 'machinery' | 'chemical';

/** 朝の外の条件。+ は 円安・金利の上昇・原油高・米国株高、− はその逆。0=ほぼ動かず、±1=ふつう、±2=大きい */
export const MACROS = ['fx', 'rate', 'oil', 'us'] as const;
export type MacroKey = (typeof MACROS)[number];
export type Macro = Record<MacroKey, number>;
/** 業種ごとの反応の大きさ。fx〜us は外の条件への向きと強さ（+ なら追い風）、mkt は指数につられる強さ、own は個別の材料で飛ぶ大きさ（どちらも 1 がふつう） */
export type React = Macro & { mkt: number; own: number };

export interface Company {
  code: string;            // 架空コード。'0' で始まる4桁（実在しない番号帯）
  name: string;            // 架空の会社名
  sector: SectorId;
  cap: 'large' | 'mid' | 'small';
  desc: string;            // 事業の一言（30字以内）
  quirk: string;           // 値動きのクセ・株主の特徴（40字以内）
  /** 市場の区別。なければプライム市場、growth はグロース市場（値動きが大きく、板が薄い） */
  market?: 'growth';
  /** 外の条件への反応が、同じ業種の会社とちがうところだけ */
  tilt?: Partial<Macro>;
}

/** ステージの目標（星）。エンジン側で判定できるものだけ。 */
export type Goal =
  | { id: 'finish'; text: string }                          // 大引けまで終える
  | { id: 'score'; min: number; text: string }              // 判断点 min 以上
  | { id: 'profit'; text: string }                          // 損益がプラス
  | { id: 'max_loss_pct'; pct: number; text: string }       // 1日の損失が元手の pct% 以内
  | { id: 'min_trades'; n: number; text: string }           // n 回以上売買する
  | { id: 'max_trades'; n: number; text: string }           // n 回以内
  | { id: 'use_stop'; text: string }                        // すべての新規注文に損切りを付ける
  | { id: 'risk_under'; pct: number; text: string }         // 1回の想定損失が元手の pct% 以内
  | { id: 'no_chase'; text: string }                        // 飛び乗りをしない
  | { id: 'no_nanpin'; text: string }                       // 含み損での買い増しをしない
  | { id: 'win_r'; r: number; text: string }                // 1回の利益が想定損失の r 倍以上
  | { id: 'tag_all'; text: string }                         // すべての新規に「理由」を付ける
  | { id: 'wait'; minutes: number; text: string }           // 寄り付きから minutes 分は新規をしない
  | { id: 'flat_by_close'; text: string }                   // 強制決済される前に自分で手じまう
  | { id: 'use_limit'; text: string }                       // 指値注文を使う
  | { id: 'use_target'; text: string }                      // すべての新規注文に利確を付ける
  | { id: 'pre_order'; text: string }                       // 寄り付き前に注文を出す
  | { id: 'use_short'; text: string }                       // 空売りを使う
  | { id: 'beat'; rival: 'mirai' | 'daisuke' | 'kuro'; text: string }; // 判断点でライバルを上回る

export type Difficulty = 1 | 2 | 3 | 4 | 5; // 見習い・一人前・熟練・相場師・鬼

/** 遊びながら解放される機能 */
export type FeatureId = 'limit' | 'short' | 'board' | 'indicators' | 'margin' | 'multi' | 'five' | 'daily' | 'dojo' | 'free' | 'oni';

export interface Stage {
  id: string;              // '0-1' 〜 '6-5'
  chapter: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  title: string;           // 12字以内
  teach: string;           // このステージで学ぶこと（30字以内）
  scenario: PatternId;
  difficulty: Difficulty;
  intro: Line[];           // 4〜7個。物語＋学ぶ内容
  points: string[];        // 今日の要点 3個（各30字以内）
  goals: [Goal, Goal, Goal]; // ★1〜3
  outro: Line[];           // 2〜4個。結果に触れない（勝敗どちらでも通る内容）
  unlock?: FeatureId;      // 初クリアで解放
  cash?: true;             // 信用取引が開いていても、この授業は現物だけの口座
  terms: string[];         // 関連する用語ID 1〜3個
  /** ふつうの授業では、場中決算もグロースの銘柄も出ない。その話の題材にするときだけ true（DayConfig の同じ名前の欄に渡す） */
  report?: true;
  growth?: true;
}

export interface Chapter {
  no: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  title: string;
  subtitle: string;
  synopsis: string;        // 2文
}

/** 端末に貯まる統計。実績・ミッションの判定に使う。 */
export type StatKey =
  | 'sessions' | 'trades' | 'wins' | 'sRanks' | 'aRanks' | 'stopsHonored' | 'plannedTrades'
  | 'calmDays' | 'goodLosses' | 'skillWins' | 'watchDays' | 'dailyDone' | 'drills' | 'drillHits' | 'loginDays'
  | 'bestStreak' | 'patternsSeen' | 'patternsBoth' | 'level' | 'itemsOwned' | 'bond' | 'stagesCleared'
  | 'stars' | 'beatDaisuke' | 'beatKuro' | 'beatMirai' | 'shortTrades' | 'limitOrders' | 'termsRead'
  | 'parallels' | 'proverbs' | 'pets' | 'reviews' | 'bestScore' | 'bigR' | 'battleWins' | 'battleRank' | 'marks' | 'guards';

export interface Achievement {
  id: string;
  name: string;            // 12字以内
  desc: string;            // 条件（30字以内）
  stat: StatKey;
  need: number;
  bones: number;           // 報酬の骨コイン 50〜1000
  item?: string;           // 特別報酬の衣装ID（items.ts にあるもの）
  tier: 1 | 2 | 3 | 4;     // 銅・銀・金・白金
}

export type MissionKind =
  | 'play' | 'score' | 'use_stop' | 'low_risk' | 'tag_all' | 'no_chase' | 'drill' | 'daily'
  | 'review' | 'read_terms' | 'pet' | 'win_r' | 'few_trades' | 'parallel' | 'stage';
export interface Mission {
  id: string;
  kind: MissionKind;
  text: string;            // 例: 判断点70以上を1回とる
  need: number;            // 必要回数
  param?: number;          // score の点数など
  bones: number;           // 40〜150
}

export interface BondStory {
  bond: number;            // 必要ななつき度
  title: string;
  lines: Line[];           // 5〜9個
}
