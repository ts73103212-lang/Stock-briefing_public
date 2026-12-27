/** バトルの強さを測る。日数・銘柄・差の引き継ぎ・持ち越しまで、本番（store.ts の battleInit）と同じ条件で、ボットに戦わせる。
 *  npx vite-node tools/battle-sim.ts 相手 from to [流儀の上書きjson（{"each":0.4,"behind":{"seats":1}} など。cap で1銘柄の上限、capital で持ち金、lev で信用の倍率、ride で相乗りも変えられる）]
 *  ME=skilled,allin のように、戦わせるボットを選べる。結果は tools/battle-sum.py で集計する。4つに分けて同時に走らせる（tools/battle.sh） */
import { battleOf, type BattleKey } from '../src/content/battles';
import { battlePoints, matchOf, sumPoints, type DayPoints } from '../src/engine/battle';
import { playBot, type BotId } from '../src/engine/bots';
import { PATTERN_POOL } from '../src/engine/day';
import { internalEnv } from '../src/engine/env';
import { KURO, PRO, RIDE } from '../src/engine/rivals';
import { Rng } from '../src/engine/rng';
import { Session } from '../src/engine/session';

const [key, from, to, tune] = process.argv.slice(2), B = battleOf(key as BattleKey), $ = B.money;
if (tune) { const { cap, capital, lev, ride, chase, ...T } = JSON.parse(tune); if (cap && $) $.cap = cap; if (capital && $) $.capital = capital; if (lev) B.leverage = lev; if (ride) Object.assign(RIDE, ride); if (chase === false && $) delete $.chase; const K = (key === 'kuro' ? KURO : PRO[key as 'frank']) as unknown as Record<string, unknown>; Object.assign(K, T, T.behind ? { behind: { ...(K['behind'] as object), ...T.behind } } : {}); }
const ME: BotId[] = process.env.ME ? process.env.ME.split(',') as BotId[] : ['skilled', 'ace', 'allin', 'yolo'];
for (let z = Number(from); z < Number(to); z++) for (const m of ME) {
  const me: DayPoints[] = [], foe: DayPoints[] = [], pats = new Rng('bt|SIM' + z).shuffle(PATTERN_POOL[B.d]), purse = (p: DayPoints[]) => Math.max(100_000, $!.capital + ($!.carry ? sumPoints(p) : 0)); let a = 0, b = 0;
  for (let day = 0; day < B.days; day++) {
    const code = `BT-SIM${z}-${day + 1}`, x = new Session({ cfg: { code, difficulty: B.d, patterns: Array.from({ length: B.stocks }, (_, i) => pats[(day * B.stocks + i) % pats.length]!), env: internalEnv(code), capital: $ ? purse(me) : 3e6 }, mode: 'battle', leverage: B.leverage, coach: false, ...(B.short ? {} : { cash: true }), battle: { foe: B.foe, day, days: B.days, key: B.key, short: B.short, ...($ ? { money: true, rule: { cap: $.cap }, chase: !!$.chase, lead: sumPoints(me) - sumPoints(foe), ...($.carry ? { carry: true, foeCapital: purse(foe) } : {}) } : {}) } });
    playBot(m, x); const r = x.rivalScores()[0]!; me.push(battlePoints(x.result(), !!$)); foe.push(battlePoints(r.score, !!$)); a += x.broker.trades.length; b += r.trades;
  }
  console.log(m, matchOf(me, foe), sumPoints(me), sumPoints(foe), a / B.days, b / B.days);
}
