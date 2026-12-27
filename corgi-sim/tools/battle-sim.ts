/** バトルの強さの確認。本番と同じ日数を、前の日までの差も引き継いで最後まで戦う。
 *  npx vite-node tools/battle-sim.ts 相手 from to [決まり: all / none / cap・hold・chase を + でつないだもの] [流儀の上書きjson]
 *  4つに分けて同時に走らせるときは、from と to をずらす。1行に「君役 勝ち負け 君の合計 相手の合計 君の回数 相手の回数」を出す。集計は tools/battle-sum.py */
import { battleOf, type BattleKey } from '../src/content/battles';
import { battlePoints, matchOf, sumPoints, type DayPoints } from '../src/engine/battle';
import { playBot, type BotId } from '../src/engine/bots';
import { PATTERN_POOL } from '../src/engine/day';
import { internalEnv } from '../src/engine/env';
import { KURO, PRO } from '../src/engine/rivals';
import { Rng } from '../src/engine/rng';
import { Session } from '../src/engine/session';

const [key, from, to, rule = 'all', tune] = process.argv.slice(2), B = battleOf(key as BattleKey), $ = B.money, has = (k: string) => rule === 'all' || rule.split('+').includes(k);
if (tune) Object.assign(key === 'kuro' ? KURO : PRO[key as 'frank'], JSON.parse(tune));
const ME: BotId[] = process.env.ME ? process.env.ME.split(',') as BotId[] : ['skilled', 'ace', 'allin', 'spread'];
for (let z = Number(from); z < Number(to); z++) for (const m of ME) {
  const me: DayPoints[] = [], foe: DayPoints[] = [], pats = new Rng('bt|SIM' + z).shuffle(PATTERN_POOL[B.d]); let a = 0, b = 0;
  for (let day = 0; day < B.days; day++) {
    const code = `BT-SIM${z}-${day + 1}`, x = new Session({ cfg: { code, difficulty: B.d, patterns: Array.from({ length: B.stocks }, (_, i) => pats[(day * B.stocks + i) % pats.length]!), env: internalEnv(code), capital: $?.capital ?? 3e6 }, mode: 'battle', leverage: B.leverage, coach: false, ...(B.short ? {} : { cash: true }), battle: { foe: B.foe, day, days: B.days, key: B.key, short: B.short, ...($ ? { money: true, rule: { ...(has('cap') ? { cap: $.cap } : {}), ...(has('hold') ? { hold: $.hold } : {}) }, chase: $.chase && has('chase'), lead: sumPoints(me) - sumPoints(foe) } : {}) } });
    playBot(m, x); const r = x.rivalScores()[0]!; me.push(battlePoints(x.result(), !!$)); foe.push(battlePoints(r.score, !!$)); a += x.broker.trades.length; b += r.trades;
  }
  console.log(m, matchOf(me, foe), sumPoints(me), sumPoints(foe), a / B.days, b / B.days);
}
