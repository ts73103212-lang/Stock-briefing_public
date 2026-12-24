import type { PatternId } from '../../content/types';
import type { Scenario } from './common';
import * as trend from './trend';
import * as shape from './shape';
import * as time from './time';
import * as news from './news';
import * as crowd from './crowd';

/** 脚本の登録簿。新しい型を足すときは、脚本を書いて PATTERN_IDS と図鑑(content/patterns.ts)に加える */
export const SCENARIOS: Record<PatternId, Scenario> = { ...trend, ...shape, ...time, ...news, ...crowd };
export type { Scenario };
