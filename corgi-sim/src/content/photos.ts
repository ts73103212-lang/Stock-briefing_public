/** 「思い出」のアルバムに貼る写真。先生との絆の物語（stories.ts の BOND_STORIES）と、同じ なつき度で組にする。
 *  立っている人は左から順に。先生の服は、着せ替えにかかわらず、いつもの帽子とネクタイにする（昔の写真なので） */
import type { CharId, FrankMood } from './types';

export type Shot = { who: 'frank'; mood: FrankMood } | { who: Exclude<CharId, 'frank' | 'daniele'>; mood: string };
export interface Photo { bond: number; room: string; /** 背景の寄り方（倍率と、見せる位置） */ zoom?: [number, string]; /** 光の具合 */ tone?: 'sepia' | 'night' | 'rain' | 'storm'; cast: Shot[]; /** 先生が、いつもの帽子のほかに身につけている物 */ wear?: Partial<Record<'hat' | 'neck' | 'hand', string | null>> }
const f = (mood: FrankMood): Shot => ({ who: 'frank', mood }), m = (mood: string): Shot => ({ who: 'mirai', mood }), d = (mood: string): Shot => ({ who: 'daisuke', mood }), k = (mood: string): Shot => ({ who: 'kuro', mood });

export const PHOTOS: Photo[] = [
  { bond: 5, room: 'room_study_day', cast: [f('wonder'), k('loupe')] },
  { bond: 15, room: 'room_sky', zoom: [2, '56% 48%'], cast: [f('laugh'), d('sorry')] },
  { bond: 30, room: 'room_study_day', cast: [d('hype'), f('laugh'), m('happy')], wear: { neck: 'neck_scarf' } },
  { bond: 50, room: 'room_floor', tone: 'sepia', cast: [f('smile')] },
  { bond: 75, room: 'room_study_evening', zoom: [1.5, '50% 30%'], tone: 'rain', cast: [f('laugh'), k('doubt')] },
  { bond: 100, room: 'room_study', zoom: [1.4, '92% 80%'], cast: [f('teach'), m('think')] },
  { bond: 130, room: 'room_study', zoom: [1.6, '18% 80%'], tone: 'night', cast: [f('worry')] },
  { bond: 165, room: 'room_study_evening', cast: [f('wonder'), k('smile')] },
  { bond: 200, room: 'room_study', zoom: [1.3, '50% 40%'], tone: 'storm', cast: [d('panic'), f('worry'), m('surprise')] },
  { bond: 250, room: 'room_study_day', zoom: [1.2, '50% 60%'], cast: [k('normal'), f('laugh'), m('happy')] },
];
export const photoOf = (bond: number) => PHOTOS.find(p => p.bond === bond);
