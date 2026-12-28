import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { PHOTOS, photoOf } from '../src/content/photos';
import { PATH } from '../src/content/stages';
import { BOND_STORIES } from '../src/content/stories';
import { exportCode, freshSave, migrate, type SaveData } from '../src/game/save';
import { battleNeed, battleOpen, nextBond, onboard, prepped, readBond, replaceSave, save, stageOpen, startBattle, toasts, update } from '../src/game/store';

const pass = (...ids: string[]) => update(s => { s.stages = { ...s.stages, ...Object.fromEntries(ids.map(i => [i, { stars: [true, false, false] as [boolean, boolean, boolean], best: 60, plays: 1 }])) }; });
const ZERO = PATH.filter(x => !x.chapter).map(x => x.id);
beforeEach(() => { replaceSave(freshSave()); toasts.value = []; });

describe('はじめての人は、0章が終わるまでバトルに出られない', () => {
  it.each(['new', 'some', 'pro'] as const)('%s: 4話のうち1話でも残っていれば出られない', exp => {
    onboard(exp); expect(battleOpen(save.value)).toBe(false); for (const id of ZERO.slice(0, -1)) { pass(id); expect(battleOpen(save.value), id).toBe(false); }
    pass(ZERO[ZERO.length - 1]!); expect(prepped(save.value)).toBe(true); expect(battleOpen(save.value)).toBe(exp !== 'new'); expect(battleNeed(save.value)).toBe(exp === 'new' ? '1-3' : '0章');
  });
  it('株は初めての人は、これまでどおり 1-3 の修了で出られる。1-3 に進めるのは0章のあと', () => { onboard('new'); expect(stageOpen(save.value, PATH.find(x => x.id === '1-1')!)).toBe(false); pass(...ZERO, '1-1', '1-2', '1-3'); update(s => { s.features = [...s.features, 'free']; }); expect(battleOpen(save.value)).toBe(true); });
  it('もう勝負をしたことがある人、勝負の途中の人、0章が無かった版から遊んでいる人は、閉め出さない', () => {
    onboard('pro'); const put = (f: (s: SaveData) => void) => { replaceSave(freshSave()); onboard('pro'); update(f); return battleOpen(save.value); };
    expect(put(s => { s.battle = { ...s.battle, win: { mirai: 1 } }; })).toBe(true); expect(put(s => { s.battle = { ...s.battle, lose: { mirai: 1 } }; })).toBe(true); expect(put(s => { s.battle = { ...s.battle, win: { mirai: 0 } }; })).toBe(false); expect(put(s => { s.must = false; })).toBe(true);
    replaceSave(freshSave()); onboard('pro'); startBattle('mirai'); expect(save.value.battle.cur).toBeTruthy(); expect(battleOpen(save.value)).toBe(true);
  });
});

describe('先生との思い出', () => {
  it('写真は、物語と1枚ずつ組になっていて、使う絵がそろっている', () => {
    expect(PHOTOS.map(p => p.bond)).toEqual(BOND_STORIES.map(b => b.bond));
    for (const b of BOND_STORIES) { const p = photoOf(b.bond)!, talk = new Set(b.lines.map(l => l.who)); expect(existsSync(`public/art/rooms/${p.room}.webp`), p.room).toBe(true); expect(p.cast.length).toBeGreaterThan(0); for (const c of p.cast) { expect(talk.has(c.who), `${b.title} ${c.who}`).toBe(true); expect(existsSync(c.who === 'frank' ? `public/art/frank/head_${c.mood}.webp` : `public/art/chars/${c.who}_${c.mood}.webp`), `${c.who}_${c.mood}`).toBe(true); } expect(p.cast.some(c => c.who === 'frank'), b.title).toBe(true); }
  });
  it('読み終えると残り、骨コインは、はじめての1回だけ', () => {
    onboard('some'); update(s => { s.bond = 40; }); const n = save.value.bones; expect(nextBond(save.value)!.bond).toBe(5); readBond(5); expect(save.value.stories).toEqual([5]); expect(save.value.bones).toBe(n + 30); expect(toasts.value).toHaveLength(1); readBond(5); expect(save.value.bones).toBe(n + 30); expect(save.value.stories).toEqual([5]); expect(toasts.value).toHaveLength(1);
    readBond(999); expect(save.value.stories).toEqual([5]); expect(nextBond(save.value)!.bond).toBe(15); readBond(15); readBond(30); expect(save.value.owned).toContain('neck_scarf'); for (const b of BOND_STORIES) readBond(b.bond); expect(nextBond(save.value)).toBeUndefined();
  });
  it('前の版までに読んだ話も、そのまま並ぶ', () => { onboard('some'); update(s => { s.stories = [5, 15, 30]; }); const back = migrate(JSON.parse(JSON.stringify(save.value)))!; expect(back.stories).toEqual([5, 15, 30]); replaceSave(back); expect(nextBond(save.value)!.bond).toBe(50); expect(exportCode(save.value)).toBeTruthy(); });
});
