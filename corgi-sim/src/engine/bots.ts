import type { Session } from './session';
import { probUp } from './tape';
import { LOT } from './tse';

/** バランス確認用のボット。攻略法として何が効率的かを大量対戦で確かめる */
export type BotId = 'yolo' | 'chaser' | 'nanpin' | 'random' | 'churn' | 'watcher' | 'textbook' | 'patient' | 'randomStop';
export const BOTS: Record<BotId, string> = { yolo: '寄りで全力買い・放置', chaser: '急騰に全力で飛び乗り', nanpin: '下がったら買い増し', random: 'でたらめ・損切りなし', churn: '1日中回転売買', watcher: '何もしない', textbook: '手がかり6割で1%リスク', patient: '好機だけ待つ', randomStop: 'でたらめ・損切りあり' };
export function botThink(id: BotId, x: Session, k = 0) {
  const m = x.sim.minute, s = x.sim.stocks[k]!, b = x.broker, p = b.pos.get(k), n = x.sim.stocks.length, share = n > 1 ? 0.6 : 1; if (s.quoting || m < 1 || m > 318) return;
  const h = (Math.abs(Math.sin(m * 91.7 + s.spec.prevClose) * 1e4) % 1);
  const go = (side: 1 | -1, frac: number, stopU?: number, tgtU?: number, risk?: number) => {
    const last = s.last, stop = stopU ? s.px(s.toU(last) - side * stopU) : null; let q = Math.floor(Math.min(b.maxQty(k, side) * frac, (b.equity * b.leverage * share) / last) / LOT) * LOT; if (stop && risk) q = Math.min(q, Math.floor((b.equity * risk) / 100 / Math.abs(last - stop) / LOT) * LOT);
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
    case 'textbook': if (!p && b.trades.length < 3 + n && m > 12 && m < 270) { if (up > 0.6) go(1, 1, 0.45, 0.9, 1); else if (up < 0.4) go(-1, 1, 0.45, 0.9, 1); } break;
    case 'patient': if (!p && b.trades.length < 1 + n && m > 20 && m < 260) { if (up > 0.67) go(1, 1, 0.45, 1, 1); else if (up < 0.33) go(-1, 1, 0.45, 1, 1); } break;
  }
}
/** 何銘柄あっても、全部を見て売買するボット */
const EVERY: BotId[] = ['textbook', 'patient'];
export function playBot(id: BotId, x: Session) { while (!x.sim.closed) { const i = x.tick(); if (i.minuteEnd && !i.closed) for (let k = 0; k < (EVERY.includes(id) ? x.sim.stocks.length : 1); k++) botThink(id, x, k); x.events.length = 0; } return x.result(); }
