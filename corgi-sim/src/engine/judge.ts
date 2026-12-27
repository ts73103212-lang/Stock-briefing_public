import type { Broker, Entry, Exit, Trade } from './broker';
import { reportMove } from './scenarios/report';
import type { StockSim } from './stock';
import { factors, probUp, type Factor } from './tape';

/** 1回の新規・決済を、その瞬間に見えた情報だけで採点する。取引中の平常心ゲージと、終了後の解説の両方が使う */
export type CalmKey = 'chase' | 'nanpin' | 'revenge' | 'overtrade' | 'nostop' | 'bigrisk' | 'loosen' | 'stopset' | 'patience' | 'honored' | 'planned' | 'held' | 'forced';
export interface CalmEvent { m: number; key: CalmKey; delta: number; text: string }
export const CALM_START = 70;

export interface EntryJudge {
  score: number; p: number;                 // 賭けた向きに動く読み取り確率
  chase: boolean; nanpin: boolean; revenge: boolean;
  riskYen: number; riskPct: number; stopU: number | null; rr: number | null; stopQuality: 'none' | 'tight' | 'ok' | 'wide';
  pro: Factor[]; con: Factor[];
}
/** 決算をまたいだ株数。qty は発表の時に持っていた株数、pct は「見込みどおりに逆へ飛んだら失う額」の元手比%。中身を見る前に分かることだけで計算する */
export interface Straddle { qty: number; pct: number; right: boolean }
export function straddleOf(t: Trade, s: StockSim): Straddle | null {
  const r = s.report; if (!r?.res) return null; const n = (a: { m: number; qty: number }[]) => a.reduce((x, e) => x + (e.m < r.minute ? e.qty : 0), 0), qty = n(t.entries) - n(t.exits); if (qty <= 0) return null;
  return { qty, pct: ((qty * r.res.from * reportMove(s)) / t.entries[0]!.equity) * 100, right: t.side === r.res.dir };
}
/** 発表まで残りわずかで入るなら、損切りは間に合わない。損の見積もりは、値が飛ぶ大きさで測る */
const SOON = 20;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export function judgeEntry(t: Trade, e: Entry, s: StockSim, prev: Trade | undefined): EntryJudge {
  const d = t.side, U = (p: number) => s.toU(p), p = d > 0 ? e.pUp : 1 - e.pUp;
  const back = s.bars.c[Math.max(s.openAt, e.m - 5)] ?? e.price, dv = d * (U(e.price) - U(s.vwap[e.m] ?? e.price)), run = d * (U(e.price) - U(back));
  const chase = !e.limit && ((run > 0.34 && dv > 0.5) || (run > 0.22 && dv > 0.95));
  const stopU = e.stop === null ? null : d * (U(e.price) - U(e.stop));
  const stopQuality = stopU === null ? 'none' : stopU < 0.11 ? 'tight' : stopU > 1.15 ? 'wide' : 'ok';
  const riskYen = Math.abs(e.stop === null ? e.price * s.spec.sigma * 1.1 : e.price - e.stop) * e.qty, soon = !!s.report && e.m < s.report.minute && s.report.minute - e.m <= SOON, riskPct = (Math.max(riskYen, soon ? e.price * reportMove(s) * e.qty : 0) / e.equity) * 100;
  const goal = e.target !== null ? d * (U(e.target) - U(e.price)) : e.room; const rr = stopU !== null && stopU > 0 ? goal / Math.max(0.08, stopU) : null;
  const revenge = !!prev && !prev.open && prev.pnl < 0 && e.m - (prev.exits[prev.exits.length - 1]?.m ?? -99) <= 4 && !e.add;
  const nanpin = e.losing;
  const f = factors(e.feat, d);
  let score = 46 + (p - 0.5) * 270; if (rr !== null) score += clamp((rr - 1.3) * 9, -12, 12); else score -= 8;
  score = Math.min(100, score); if (chase) score = Math.min(60, score - 22); if (nanpin) score -= 26; if (revenge) score -= 12; if (stopQuality === 'tight') score -= 8;
  return { score: clamp(Math.round(score), 0, 100), p, chase, nanpin, revenge, riskYen, riskPct, stopU, rr, stopQuality, pro: f.filter(x => x.push > 0).slice(0, 4), con: f.filter(x => x.push < 0).slice(0, 4) };
}

/** 決算の発表まで30分を切ってから、自分で手じまったか */
export const beforeReport = (x: Exit, s: StockSim) => x.why === 'manual' && !!s.report && x.m < s.report.minute && s.report.minute - x.m <= 30;
export type ExitKind = 'stopOk' | 'stopLate' | 'target' | 'trail' | 'cutEarly' | 'cutGood' | 'takeGood' | 'takeEarly' | 'gaveBack' | 'forced' | 'panic' | 'flip';
/** 自分に有利な側へ張り付いたまま、大引けを迎えた */
export const rodeLimit = (t: Trade, s: StockSim) => !!s.event && s.event.dir === t.side && s.event.lock >= 0 && s.event.peel < 0;
export interface ExitJudge { score: number; kind: ExitKind; r: number | null }
/** 取引全体の出口を採点する。最後の決済理由と、その時点の状況で見る */
export function judgeExit(t: Trade, s: StockSim): ExitJudge {
  const x = t.exits[t.exits.length - 1]!, e = t.entries[0]!, d = t.side, U = (p: number) => s.toU(p);
  const avg = t.entries.reduce((a, b) => a + b.price * b.qty, 0) / t.entries.reduce((a, b) => a + b.qty, 0), out = t.exits.reduce((a, b) => a + b.price * b.qty, 0) / t.exits.reduce((a, b) => a + b.qty, 0);
  const moveU = d * (U(out) - U(avg)), bestU = t.best / (avg * s.spec.sigma), stopU = t.stop0 === null ? null : Math.max(0.08, d * (U(e.price) - U(t.stop0)));
  const r = stopU === null ? null : moveU / stopU; const pNow = d > 0 ? probUp(x.feat) : 1 - probUp(x.feat);
  const loosened = t.stopMoves.some(m => m.worse); const J = (kind: ExitKind, score: number): ExitJudge => ({ kind, score: clamp(Math.round(score), 0, 100), r });
  // 味方のストップ高・安に張り付いたまま引けたなら、待ったのは悪い判断ではない
  if (x.why === 'close') return J('forced', rodeLimit(t, s) ? 74 : moveU > 0 ? 48 : 25);
  if (x.why === 'target' && t.pnl > 0) return J('target', 88);
  if (x.why === 'stop') { if (t.pnl > 0) return J('trail', moveU > 0.05 ? 92 : 82); return loosened ? J('stopLate', 35) : J('stopOk', 82); }
  // 入ってすぐ、値動きもないのに手放す往復は、何も確かめていない
  if (x.why === 'manual' && x.m - e.m < 2 && Math.abs(moveU) < 0.1) return J('flip', 30);
  const calmOut = beforeReport(x, s); // 決算の前に席を空けるのは、手がかりが崩れていなくても、良い撤退
  if (t.pnl <= 0) {
    if (stopU !== null && moveU < -stopU * 1.15) return J('stopLate', 28); if (stopU === null && moveU < -0.8) return J('stopLate', 22); if (calmOut) return J('cutGood', 80);
    if (pNow < 0.47) return J('cutGood', 80); return J(Math.abs(moveU) < 0.12 ? 'panic' : 'cutEarly', 52);
  }
  if (bestU > 0.55 && moveU < bestU * 0.35) return J('gaveBack', 42);
  if (!calmOut && pNow > 0.56 && (r ?? moveU / 0.4) < 0.8) return J('takeEarly', 52);
  return J('takeGood', 70 + clamp((r ?? moveU / 0.4) * 9, 0, 25));
}

/** 平常心ゲージの増減。新規・決済・損切り変更のたびに呼ぶ */
export function calmOnEntry(b: Broker, t: Trade, e: Entry, s: StockSim): CalmEvent[] {
  const prev = b.trades.filter(x => x !== t && !x.open).pop(), j = judgeEntry(t, e, s, prev), out: CalmEvent[] = [], m = e.m;
  if (j.chase) out.push({ m, key: 'chase', delta: -14, text: '飛び乗り' });
  if (j.nanpin) out.push({ m, key: 'nanpin', delta: -18, text: '含み損で買い増し' });
  if (j.revenge) out.push({ m, key: 'revenge', delta: -16, text: '取り返し売買' });
  if (b.trades.length > 7 && !e.add) out.push({ m, key: 'overtrade', delta: -8, text: '売買しすぎ' });
  if (j.stopQuality === 'none') out.push({ m, key: 'nostop', delta: -10, text: '損切りなし' }); else if (!e.add) out.push({ m, key: 'stopset', delta: +5, text: '損切りを決めた' });
  if (j.riskPct > 2.6) out.push({ m, key: 'bigrisk', delta: -10, text: '賭けすぎ' });
  if (!e.add && !j.chase && b.trades.length === 1 && e.m >= 20) out.push({ m, key: 'patience', delta: +5, text: 'あわてず待てた' });
  return out;
}
export function calmOnExit(t: Trade, x: Exit, flat: boolean, s: StockSim): CalmEvent[] {
  if (!flat) return x.pnl > 0 ? [{ m: x.m, key: 'planned', delta: +3, text: '一部を利益確定' }] : [];
  if (x.why === 'close') return rodeLimit(t, s) ? [] : [{ m: x.m, key: 'forced', delta: -10, text: '強制決済' }];
  if (x.why === 'stop' && !t.stopMoves.some(m => m.worse)) return [{ m: x.m, key: 'honored', delta: t.pnl < 0 ? +8 : +5, text: t.pnl < 0 ? '損切りを守った' : '利益を守った' }];
  if (x.why === 'target') return [{ m: x.m, key: 'planned', delta: +7, text: '計画どおりの利確' }];
  return t.pnl > 0 && t.stop0 !== null ? [{ m: x.m, key: 'planned', delta: +4, text: '落ち着いた利確' }] : [];
}
export const calmOnLoosen = (m: number): CalmEvent => ({ m, key: 'loosen', delta: -12, text: '損切りを遠ざけた' });
export function calmTotal(ev: CalmEvent[]): number { let c = CALM_START; for (const e of ev) c = clamp(c + e.delta, 0, 100); return c; }
