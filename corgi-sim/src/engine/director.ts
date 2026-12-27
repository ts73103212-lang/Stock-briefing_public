import type { Difficulty } from '../content/types';
import { Rng } from './rng';
import type { MarketSim } from './market';
import type { StockSim } from './stock';
import { CONT } from './tse';
import { isFeature } from './observe';
import type { Actor, Decision, Evidence, EvidenceKey, News } from './types';

export type Script = Generator<void, void, void>;
export type Step<T> = Generator<void, T, void>;

export interface ResolveSpec {
  id: string; dir: 1 | -1; base?: number;
  /** 手がかりの重み。符号つきの手がかりは dir の向きに揃えて評価する */
  w: Partial<Record<EvidenceKey, number>>;
  extra?: Evidence[];
  question: string; yes: string; no: string;
}

export const CLARITY = [1.35, 1.15, 1, 0.85, 0.7] as const;
const logistic = (x: number) => 1 / (1 + Math.exp(-x));

/**
 * 脚本の道具箱。脚本は「誰が・どこまで・何分で」を指示するだけで、
 * 実際の値動きは反応する参加者・地合い・ノイズとの合成で決まる。
 */
export class Director {
  constructor(readonly s: StockSim, readonly mk: MarketSim, public rng: Rng, readonly diff: Difficulty) {}
  get m() { return this.s.minute; }
  get u() { return this.s.u; }
  get open() { return this.s.openU; }
  /** 個別の材料で飛ぶ大きさ。業種ごとにちがう（1がふつう。医薬は大きく、食品は小さい） */
  get own() { return this.s.spec.react.own; }
  dayHighU() { return this.s.dayHigh; }
  get left() { return CONT - this.m; }
  f() { return this.s.features(); }
  yen(u: number) { return this.s.px(u).toLocaleString() + '円'; }
  r(a: number, b: number) { return this.rng.range(a, b); }

  *wait(n: number): Script { for (let i = 0; i < n; i++) yield; }
  *until(cond: () => boolean, max: number): Step<boolean> { for (let i = 0; i < max; i++) { if (cond()) return true; yield; } return cond(); }

  /** actor が to(σ単位) へ mins 分かけて値を動かす。急がせすぎると達しないこともある */
  *move(actor: Actor, to: number, mins: number, o: { vol?: number; max?: number; jitter?: number; until?: () => boolean } = {}): Step<boolean> {
    const n = Math.max(2, Math.round(mins)); if (o.vol !== undefined) this.s.volTarget = o.vol;
    const max = o.max ?? 0.11, up = to > this.u;
    for (let i = 0; i < n; i++) {
      to += this.s.lean * 1.1; // 流れ（地合い・VWAP・日足）に押されて、着地点も少しずれる
      const need = (to - this.u) / Math.max(2, n - i);
      const f = Math.max(-max, Math.min(max, need * (1 + this.rng.normal() * (o.jitter ?? 0.55))));
      this.s.script[actor] += f; yield;
      if (o.until?.() || (up ? this.u >= to - 0.03 : this.u <= to + 0.03)) return true;
    }
    return false;
  }
  /** mins 分のあいだ、center 付近にとどめる（持ち合い） */
  *hover(center: number, mins: number, width = 0.2, vol?: number): Script {
    if (vol !== undefined) this.s.volTarget = vol; let tgt = center;
    for (let i = 0; i < mins; i++) {
      if (i % 9 === 0) tgt = center + this.r(-width, width);
      center += this.s.lean * 0.9; tgt += this.s.lean * 0.9;
      const d = tgt - this.u; this.s.script.contra += Math.max(-0.05, Math.min(0.05, d * 0.11)); yield;
    }
  }
  /** 一定の圧力をかけ続ける */
  *press(actor: Actor, perMin: number, mins: number): Script { for (let i = 0; i < mins; i++) { this.s.script[actor] += perMin * this.rng.logn(0.5); yield; } }

  mark(actor: Actor, tone: -1 | 0 | 1, title: string, text: string, weight = 1, from = this.m) {
    this.s.beats.push({ minute: Math.max(0, from), end: this.m, price: this.s.last, actor, tone, title, text, weight });
  }
  news(n: News) { this.s.publish(n); }
  vol(v: number) { this.s.volTarget = v; }

  resolve(spec: ResolveSpec): boolean {
    const f = this.f(), ev: Evidence[] = [];
    let x = spec.base ?? 0;
    for (const [k, w] of Object.entries(spec.w) as [EvidenceKey, number][]) {
      const raw = isFeature(k) ? f[k] * spec.dir : k === 'rvol' ? f.rvol : k === 'late' ? f.late : k === 'gap' ? f.gap * spec.dir : 0;
      ev.push({ key: k, v: raw, w }); x += raw * w;
    }
    for (const e of spec.extra ?? []) { ev.push(e); x += e.v * e.w; }
    const p = Math.max(0.22, Math.min(0.8, logistic(x * CLARITY[this.diff - 1]!)));
    const ok = this.rng.next() < p;
    const d: Decision = { minute: this.m, price: this.s.last, id: spec.id, question: spec.question, dir: spec.dir, p, ok, evidence: ev, yes: spec.yes, no: spec.no };
    this.s.decisions.push(d); return ok;
  }
}
