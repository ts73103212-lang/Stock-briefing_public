import type { Item } from '../content/items';
import type { FeatureId } from '../content/types';
import type { SaveData } from './save';

/**
 * 「使ってよいか」の判定はすべてここを通す。
 * 有料機能を足すときは PremiumId を増やし、plan に購入状態を入れるだけで画面側は変えずに済む。
 */
export type PremiumId = 'premium_items' | 'premium_chapters' | 'swing_mode';
export interface Plan { id: 'free' | 'premium'; grants: PremiumId[] }
export const plan: Plan = { id: 'free', grants: [] };
export const hasPremium = (p: PremiumId) => plan.grants.includes(p);
export const hasFeature = (s: SaveData, f: FeatureId) => s.features.includes(f);
export function itemState(s: SaveData, i: Item, level: number, month: number): { state: 'owned' | 'buy' | 'level' | 'reward' | 'season' | 'premium' } {
  if (s.owned.includes(i.id)) return { state: 'owned' }; if (i.premium && !hasPremium('premium_items')) return { state: 'premium' }; if (i.how) return { state: 'reward' };
  if (i.season && !i.season.includes(month)) return { state: 'season' }; if (i.level && level < i.level) return { state: 'level' }; return { state: 'buy' };
}
