import type { Company, Difficulty, MacroKey, PatternId, React, SectorId } from '../content/types';

/** 価格を動かす参加者。種明かしで公開する */
export const ACTORS = ['inst', 'momo', 'contra', 'shorts', 'profit', 'herd', 'market'] as const;
export type Actor = (typeof ACTORS)[number];
export const ACTOR_NAME: Record<Actor, string> = {
  inst: '大口・機関', momo: '順張り短期筋', contra: '押し目・逆張り勢', shorts: '空売り勢',
  profit: '利益確定売り', herd: 'イナゴ個人', market: '地合い・セクター',
};

export interface Bars { o: number[]; h: number[]; l: number[]; c: number[]; v: number[] }
export const newBars = (): Bars => ({ o: [], h: [], l: [], c: [], v: [] });

export type LevelKind = 'S' | 'R';
export interface Level {
  id: string; kind: LevelKind; u: number; price: number; strength: number; label: string;
  tests: number; broken: boolean; brokenAt: number; from: number; near: boolean;
}

/** 画面から読み取れる手がかり。+1=強気に有利、-1=弱気に有利（rvol だけは出来高の多さ） */
export const FEATURES = [
  'vwap', 'slope', 'ma', 'mom', 'burst', 'market', 'sector', 'daily', 'room', 'ext', 'wick', 'news', 'priced', 'squeeze', 'levelBreak',
] as const;
export type Feature = (typeof FEATURES)[number];
export type EvidenceKey = Feature | 'rvol' | 'tests' | 'late' | 'gap';
/** due は、決算の前後の「読みの効かなさ」（0=ふだんどおり〜1=発表の直前）。中身は五分五分なので、近づくほど、どの手がかりも役に立たなくなる。発表のあとも10分ほどは残る */
export type Features = Record<Feature, number> & { rvol: number; rvolX: number; late: number; gap: number; due: number };

export interface Evidence { key: EvidenceKey; v: number; w: number; note?: string }

export type NewsTone = -2 | -1 | 0 | 1 | 2;
export interface News {
  minute: number;          // -1 = 寄り前
  title: string; body: string;
  tone: NewsTone;          // 見出しの印象
  surprise: number;        // -1..1 市場予想との差（本文から読み取れる）
  kind: 'earnings' | 'revision' | 'offering' | 'rumor' | 'denial' | 'order' | 'buyback' | 'rating' | 'market' | 'sector' | 'other';
  scope: 'stock' | 'market' | 'sector';
  /** 予定の決まっていた決算か。true=朝から時刻が分かっていた / false=予定より早い、予告なしの発表（「好決算の急騰」の型） */
  planned?: boolean;
  /** 取引中の急な知らせが、どの外の条件（為替・金利・原油・米国株）の、どちら向きの話か */
  macro?: [MacroKey, 1 | -1];
}

/** 脚本の分岐点。成功確率と根拠を必ず残す */
export interface Decision {
  minute: number; price: number; id: string;
  question: string;        // 例: 「高値1,520円を上抜けた。このまま走る？」
  dir: 1 | -1;             // 成功したときに動く向き
  p: number;               // 成功確率
  ok: boolean;             // 実際の抽選結果
  evidence: Evidence[];
  yes: string; no: string; // 結果ごとの需給の説明
}
/** 種明かし用の出来事 */
export interface Beat {
  minute: number; end?: number; price: number;
  actor: Actor; tone: -1 | 0 | 1;
  title: string; text: string;
  weight: number;          // 解説での重要度
}

/** 値幅制限へ向かう一大事。ir=突発の発表 / chain=型の値動きが止まらなくなった連鎖。起きていなければ null */
export interface LimitEvent {
  kind: 'ir' | 'chain'; dir: 1 | -1; minute: number; title: string;
  from: number;            // 直前の値段
  run: number;             // 特別気配に入る前、最後に売買できた値段（まだなら 0）
  open: number;            // 特別気配のあとに寄り付いた分（寄らずに張り付いたら -1）
  lock: number; peel: number; // 張り付いた分・はがれた分（なければ -1）
}

/** 取引時間中の決算。時刻（minute）は寄り付き前から分かる。中身（res）は発表の瞬間に決まり、それまでは null */
export interface Report { minute: number; res: ReportResult | null }
export interface ReportResult {
  good: boolean;           // 数字が市場予想より良かったか
  dir: 1 | -1;             // 値が飛んだ向き。良い数字でも下、悪い数字でも上のことがある
  title: string; why: string; // 見出しと、その向きになった理由（本文に書いてあること）
  from: number;            // 発表の直前の値段
  to: number | null;       // 飛んだ先の値段。特別気配のあいだは、まだ付いていないので null
  open: number;            // 値が付く分。特別気配になったときは、発表より数分あと
}

export type DailyShape = 'up' | 'down' | 'box' | 'base' | 'runup' | 'slump' | 'peak' | 'flat';

export interface ScenarioSetup {
  daily: DailyShape;
  gap: number;                 // 寄り付きの窓（日中σ単位）
  sigma?: number;              // 荒さの倍率
  news?: News[];
  shortInterest?: number;      // 0..1 空売り残の多さ
  preRun?: number;             // 0..1 材料前の先回り
  weights?: Partial<Weights>;
  quoteDelay?: number;         // 特別気配で寄り付きが遅れる分数
  market?: number;             // 地合いの傾き指定（-1..1）
  liquidity?: number;          // 出来高倍率
}
export interface Weights { momo: number; contra: number; herd: number; profit: number; noise: number; level: number }

export interface StockSpec {
  company: Company; pattern: PatternId; difficulty: Difficulty; setup: ScenarioSetup;
  prevClose: number; sigma: number; beta: number; dayVolume: number; large: boolean;
  /** 業種ごとの反応（授業では、どの業種もふつう=1）。wind は、同じ業種の中でこの会社だけがちがう分の流れ（1日の値幅の割合） */
  react: React; wind: number;
}

export interface MarketEnv {
  source: 'live' | 'internal';
  asOf: string;                // 表示用の日付
  trend: number;               // -2..2 地合いの傾き
  vol: number;                 // 0..3 荒さ
  label: string;
  sectors: Partial<Record<SectorId, number>>; // -2..2
  notes: string[];
}

export interface DayConfig {
  code: string;                // 相場コード（シード）
  difficulty: Difficulty;
  patterns: PatternId[];       // 銘柄ごとの脚本。プレイヤーには終了まで見せない
  env: MarketEnv;
  capital: number;
  lesson?: boolean;            // ステージ用（外乱を減らす。業種ごとの反応・場中決算・グロースの銘柄も出ない）
  report?: boolean;            // 場中決算を必ず入れる（true）・入れない（false）。省略すると、ふだんのまれさで決まる
  growth?: boolean;            // 1つめの銘柄をグロースにする（true）・グロースを混ぜない（false）。省略すると難易度で決まる
  reseedAt?: number;           // パラレル相場用: この分から先の乱数を差し替える
  reseed?: string;
}
