import { MARKS } from '../content/marks';
import { PATTERN_IDS, type StatKey } from '../content/types';
import { levelOf } from './economy';
import type { SaveData } from './save';

/** ほかの記録から数え直せる数。実績の判定と、短い控えから戻すときに使う */
export const tally = (s: SaveData): Partial<Record<StatKey, number>> => ({
  bond: s.bond, patternsSeen: PATTERN_IDS.filter(p => (s.patterns[p]?.tb ?? 0) + (s.patterns[p]?.bt ?? 0) > 0).length, patternsBoth: PATTERN_IDS.filter(p => s.patterns[p]?.tb && s.patterns[p]?.bt).length,
  stagesCleared: Object.keys(s.stages).length, stars: Object.values(s.stages).reduce((a, x) => a + x.stars.filter(Boolean).length, 0), proverbs: s.proverbs.length, termsRead: s.terms.length, itemsOwned: Math.max(0, s.owned.length - 4), level: levelOf(s.xp).level,
  marks: MARKS.filter(m => s.marks[m.yen]).length, guards: MARKS.filter(m => s.marks[m.yen]?.g === 2).length,
});
