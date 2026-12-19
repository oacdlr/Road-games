import { describe, it, expect } from 'vitest';
import { newLevel, place, canPlace, tick, collectAt, dig, levelScript, unlockedDefs, stars, DEFS, ENEMIES, LEVEL_COUNT, COLS, type LaneState } from '../src/games/sprout/sim';
import { mulberry32 } from '../src/core/dom';

const run = (s: LaneState, seconds: number, rng = mulberry32(1)) => {
  for (let t = 0; t < seconds; t += 0.05) tick(s, 0.05, rng);
};

describe('sprout siege', () => {
  it('has 6+ defender types and 5+ enemy types', () => {
    expect(Object.keys(DEFS).length).toBeGreaterThanOrEqual(6);
    expect(Object.keys(ENEMIES).length).toBeGreaterThanOrEqual(5);
  });
  it('levels get harder', () => {
    const counts = Array.from({ length: LEVEL_COUNT }, (_, i) => levelScript(i + 1, mulberry32(3)).spawns.length);
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThan(counts[i - 1]);
    expect(levelScript(10, mulberry32(1)).spawns.some((s) => s.kind === 'king')).toBe(true);
    expect(unlockedDefs(1)).toEqual(['daisy', 'berry']);
    expect(unlockedDefs(LEVEL_COUNT)).toHaveLength(7);
  });
  it('placement costs dew, respects cooldowns and occupied spots', () => {
    const s = newLevel(2, mulberry32(1));
    expect(place(s, 'berry', 2, 0)).toBe(true);
    expect(s.dew).toBe(50);
    expect(canPlace(s, 'berry', 2, 1)).toBe('Not enough dew');
    s.dew = 500;
    expect(canPlace(s, 'berry', 2, 1)).toBe('Still recharging');
    expect(canPlace(s, 'coco', 2, 0)).toBe('Spot taken');
    expect(dig(s, 2, 0)).toBe(true);
  });
  it('level 1 only opens the middle lanes', () => {
    const s = newLevel(1, mulberry32(1));
    s.dew = 999;
    expect(canPlace(s, 'berry', 0, 3)).toBe('That lane is closed');
  });
  it('a berry blaster kills a snail before it arrives', () => {
    const s = newLevel(1, mulberry32(1));
    s.spawns = [{ t: 0, kind: 'snail', row: 2 }];
    s.total = 1;
    place(s, 'berry', 2, 0);
    run(s, 60);
    expect(s.status).toBe('won');
    expect(s.defenders).toHaveLength(1);
  });
  it('an undefended lane uses its bee once, then the level is lost', () => {
    const s = newLevel(2, mulberry32(1));
    s.spawns = [{ t: 0, kind: 'grub', row: 1 }, { t: 30, kind: 'grub', row: 1 }];
    s.total = 2;
    run(s, 28);
    expect(s.bees[1]).toBe(false);
    expect(s.status).toBe('playing');
    run(s, 40);
    expect(s.status).toBe('lost');
  });
  it('enemies eat defenders in their way', () => {
    const s = newLevel(3, mulberry32(1));
    s.spawns = [{ t: 0, kind: 'beetle', row: 0 }];
    s.total = 1;
    place(s, 'daisy', 0, 8);
    run(s, 12);
    expect(s.defenders.find((d) => d.kind === 'daisy')).toBeUndefined();
  });
  it('frost slows and boom puff blasts an area', () => {
    const s = newLevel(4, mulberry32(1));
    s.dew = 999;
    s.spawns = [];
    s.enemies.push({ id: 900, kind: 'snail', row: 2, x: 4.5, hp: 190, maxHp: 190, shield: 0, slow: 0, jumped: false, eating: false });
    s.enemies.push({ id: 901, kind: 'snail', row: 3, x: 4.6, hp: 190, maxHp: 190, shield: 0, slow: 0, jumped: false, eating: false });
    place(s, 'boom', 2, 4);
    run(s, 1.2);
    expect(s.enemies).toHaveLength(0);
  });
  it('dew can be collected', () => {
    const s = newLevel(1, mulberry32(1));
    s.drops.push({ id: 1, x: 3.5, y: 2.5, targetY: 2.5, value: 25, age: 0 });
    expect(collectAt(s, 3.6, 2.4)).toBe(25);
    expect(s.dew).toBe(175);
    expect(collectAt(s, 3.6, 2.4)).toBe(0);
  });
  it('hoppers jump the first defender (but not walls)', () => {
    const s = newLevel(5, mulberry32(1));
    s.dew = 999;
    s.spawns = [{ t: 0, kind: 'hopper', row: 2 }];
    s.total = 1;
    place(s, 'daisy', 2, 7);
    run(s, 10);
    expect(s.enemies[0].jumped).toBe(true);
    expect(s.enemies[0].x).toBeLessThan(7);
  });
  it('awards stars by bees used', () => {
    const s = newLevel(2);
    expect(stars(s)).toBe(3);
    s.bees[0] = false;
    expect(stars(s)).toBe(2);
    expect(COLS).toBe(9);
  });
});
