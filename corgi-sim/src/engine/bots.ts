import { dueIn } from './scenarios/report';
import type { Session } from './session';
import { probUp } from './tape';
import { LOT } from './tse';

/** バランス確認用のボット。攻略法として何が効率的かを大量対戦で確かめる */
export type BotId = 'yolo' | 'chaser' | 'nanpin' | 'random' | 'churn' | 'watcher' | 'textbook' | 'patient' | 'randomStop' | 'skilled' | 'ace' | 'allin' | 'spread' | 'event' | 'straddle' | 'skilledw' | 'acew';
export const BOTS: Record<BotId, string> = { yolo: '寄りで全力買い・放置', chaser: '急騰に全力で飛び乗り', nanpin: '下がったら買い増し', random: 'でたらめ・損切りなし', churn: '1日中回転売買', watcher: '何もしない', textbook: '手がかり6割で1%リスク', patient: '好機だけ待つ', randomStop: 'でたらめ・損切りあり', skilled: '上手な人（見落としと読み違いあり）', ace: '達人（見落としなし）', allin: '上限まで一度だけ張って放置', spread: '全銘柄に分けて張って放置', event: '上手な人＋決算の直前に上限まで張ってまたぐ', straddle: '決算の直前に上限まで張ってまたぐだけ', skilledw: '上手な人＋自分の注文で値段が動く分を見て、株数をへらす', acew: '達人＋自分の注文で値段が動く分を見て、株数をへらす' };
export function botThink(id: BotId, x: Session, k = 0) {
  if (id === 'event' || id === 'straddle') { // 発表の3分前にほかを全部手じまい、2分前に上限まで。発表のあとは30分だけ持つ
    const i = x.sim.stocks.findIndex(z => z.report), z = x.sim.stocks[i], d = z ? dueIn(z) : null, r = z?.report?.res, t = x.sim.minute, q = i < 0 ? undefined : x.broker.pos.get(i);
    if (d !== null && d <= 3) { if (d === 3) { if (x.broker.pos.has(k)) x.act({ k: 'close', i: k }); } else if (k === i && d === 2 && !z!.quoting) { const side = probUp(z!.features()) >= 0.5 ? 1 : -1, n = Math.min(x.broker.maxQty(i, side), Math.floor((x.broker.equity * x.broker.leverage * (x.broker.rule.cap ?? 1) * 0.98) / z!.last / LOT) * LOT); if (n >= LOT) x.act({ k: 'order', o: { stock: i, side, qty: n, tag: null } }); } return; }
    if (r && k === i && q && q.trade.entries[0]!.m < z!.report!.minute) { if (t >= r.open + 30) x.act({ k: 'close', i }); return; }
    if (id === 'straddle') return; id = 'skilled';
  }
  const wise = id === 'skilledw' || id === 'acew'; if (wise) id = id === 'acew' ? 'ace' : 'skilled';
  const m = x.sim.minute, s = x.sim.stocks[k]!, b = x.broker, p = b.pos.get(k), n = x.sim.stocks.length, share = n > 1 ? 0.6 : 1; if (s.quoting || m < 1 || m > 318) return;
  const h = (Math.abs(Math.sin(m * 91.7 + s.spec.prevClose) * 1e4) % 1);
  const go = (side: 1 | -1, frac: number, stopU?: number, tgtU?: number, risk?: number) => {
    const last = s.last, stop = stopU ? s.px(s.toU(last) - side * stopU) : null; let q = Math.floor(Math.min(b.maxQty(k, side) * frac, (b.equity * b.leverage * share) / last) / LOT) * LOT; if (stop && risk) q = Math.min(q, Math.floor((b.equity * risk) / 100 / Math.abs(last - stop) / LOT) * LOT);
    if (wise) { const one = b.quote(k, side, LOT); let g = 0, w = 0; for (const f of [1, 0.75, 0.5, 0.33, 0.2, 0.12, 0.07]) { const z = Math.floor((q * f) / LOT) * LOT, y = z * (last * s.spec.sigma * 0.15 - 2 * Math.abs(b.quote(k, side, z) - one)); if (y > g) { g = y; w = z; } } q = w; }
    if (q >= LOT) x.act({ k: 'order', o: { stock: k, side, qty: q, stop, target: tgtU ? s.px(s.toU(last) + side * tgtU) : null, tag: stop ? 'pullback' : null } });
  };
  const f = s.features(), up = probUp(f);
  switch (id) {
    case 'yolo': if (!p && b.trades.length === 0) go(1, 1); break;
    case 'chaser': if (!p) { if (s.ret(5) > 0.28) go(1, 1); } else { const mv = s.u - s.toU(p.avg); if (mv > 0.4 || mv < -0.8) x.act({ k: 'close', i: k }); } break;
    case 'nanpin': if (!b.trades.length && m > 5) go(1, 0.3); else if (p && s.u - s.toU(p.avg) < -0.4 && p.trade.entries.length < 4) go(1, 0.5); break;
    case 'random': if (!p) { if (h < 0.03) go(h < 0.015 ? 1 : -1, 0.8); } else if (h > 0.97) x.act({ k: 'close', i: k }); break;
    case 'randomStop': if (!p && b.trades.length < 3 && h < 0.02) go(h < 0.01 ? 1 : -1, 1, 0.45, 0.9, 1); break;
    case 'churn': if (!p) { if (m % 6 === 0) go(s.ret(3) > 0 ? 1 : -1, 0.8); } else if (m % 6 === 4) x.act({ k: 'close', i: k }); break;
    case 'watcher': break;
    // 1銘柄の上限がある勝負では、上限いっぱいを手がかりの強い順に置く。ない勝負では、いちばん強い1つに全力
    case 'allin': case 'spread': { if (m !== 8 || b.trades.length >= n) break; const c = id === 'spread' ? 1 / n : b.rule.cap ?? 1, top = x.sim.stocks.map((z, i) => ({ i, e: z.quoting ? -1 : Math.abs(probUp(z.features()) - 0.5) })).sort((a, z) => z.e - a.e).slice(0, Math.min(n, Math.floor(1 / c + 0.01))); if (!top.some(z => z.i === k && z.e >= 0)) break; const side = up > 0.5 ? 1 : -1, q = Math.min(b.maxQty(k, side), Math.floor((b.equity * b.leverage * c * 0.98) / s.last / LOT) * LOT); if (q >= LOT) x.act({ k: 'order', o: { stock: k, side, qty: q, tag: null } }); break; }
    // 人に見立てたボット。4分ごとに読みがぶれ、3回に2回は見落とす。達人は、ぶれも見落としもない
    case 'skilled': case 'ace': {
      const ace = id === 'ace', r = (z: number) => Math.abs(Math.sin((Math.floor(m / 4) + 1) * 127.1 + s.spec.prevClose * 3.7 + z * 311.7) * 43758.5453) % 1, u = ace ? up : 1 / (1 + Math.exp(-(Math.log(up / (1 - up)) + (r(1) + r(2) + r(3) - 1.5) * 0.8)));
      if (p) { const mv = p.side * (s.u - s.toU(p.avg)), mine = p.side > 0 ? u : 1 - u; if (m > 316 || (m - p.trade.entries[0]!.m > 10 && mine < 0.42)) x.act({ k: 'close', i: k }); else if (mv > 0.7 && p.stop !== null) { const st = s.px(s.u - p.side * 0.7); if (p.side * (st - p.stop) > 0) x.act({ k: 'stop', i: k, p: st }); } break; }
      const last = b.trades.filter(t => t.stock === k).pop(); if (b.trades.length >= (ace ? 10 : 8) || m < 10 || m > 285 || (last && m < last.entries[0]!.m + 20) || Math.max(u, 1 - u) < 0.6 || (!ace && r(4) > 0.35)) break; go(u > 0.5 ? 1 : -1, 1, 0.5, ace ? 1.6 : 1.5, (ace ? 3 : 2.5) * Math.sqrt(b.leverage)); break;
    }
    case 'textbook': if (!p && b.trades.length < 3 + n && m > 12 && m < 270) { if (up > 0.6) go(1, 1, 0.45, 0.9, 1); else if (up < 0.4) go(-1, 1, 0.45, 0.9, 1); } break;
    case 'patient': if (!p && b.trades.length < 1 + n && m > 20 && m < 260) { if (up > 0.67) go(1, 1, 0.45, 1, 1); else if (up < 0.33) go(-1, 1, 0.45, 1, 1); } break;
  }
}
/** 何銘柄あっても、全部を見て売買するボット */
const EVERY: BotId[] = ['textbook', 'patient', 'skilled', 'ace', 'allin', 'spread', 'event', 'straddle', 'skilledw', 'acew'];
export function playBot(id: BotId, x: Session) { while (!x.sim.closed) { const i = x.tick(); if (i.minuteEnd && !i.closed) for (let k = 0; k < (EVERY.includes(id) ? x.sim.stocks.length : 1); k++) botThink(id, x, k); x.events.length = 0; } return x.result(); }
