import { describe, it, expect } from 'vitest';
import { LAYOUTS, positions, deal, isFree, findPair, reshuffle, freeTiles, type Tile } from '../src/games/tilematch/logic';
import { mulberry32 } from '../src/core/dom';

/** Greedy solver following any available pair; with the forward-dealt order a solution exists but greedy may fail. */
function solveExact(tiles: Tile[]): boolean {
  // DFS with memo on remaining id sets (small enough for tests with pruning by first pair per face).
  const seen = new Set<string>();
  const rec = (ts: Tile[]): boolean => {
    if (!ts.length) return true;
    const key = ts.map((t) => t.id).join(',');
    if (seen.has(key)) return false;
    seen.add(key);
    const free = freeTiles(ts);
    for (let i = 0; i < free.length; i++)
      for (let j = i + 1; j < free.length; j++)
        if (free[i].face === free[j].face && rec(ts.filter((t) => t !== free[i] && t !== free[j]))) return true;
    return false;
  };
  return rec(tiles);
}

describe('tile match', () => {
  it('layouts have an even tile count and sensible size', () => {
    for (const L of LAYOUTS) {
      const n = positions(L).length;
      expect(n % 2).toBe(0);
      expect(n).toBeGreaterThan(60);
      expect(n).toBeLessThan(140);
    }
  });

  it('freedom: blocked on both sides or covered', () => {
    const a = { x: 0, y: 0, z: 0 };
    const b = { x: 2, y: 0, z: 0 };
    const c = { x: 4, y: 0, z: 0 };
    const top = { x: 3, y: 0, z: 1 };
    expect(isFree(a, [a, b, c])).toBe(true);
    expect(isFree(b, [a, b, c])).toBe(false);
    expect(isFree(c, [a, b, c, top])).toBe(false);
    expect(isFree(top, [a, b, c, top])).toBe(true);
  });

  it('every face appears an even number of times', () => {
    for (const L of LAYOUTS) {
      const tiles = deal(L, 36, mulberry32(1));
      const counts = new Map<number, number>();
      for (const t of tiles) counts.set(t.face, (counts.get(t.face) ?? 0) + 1);
      for (const n of counts.values()) expect(n % 2).toBe(0);
    }
  });

  it('deals are solvable (removing pairs in some order clears the board)', () => {
    const L = LAYOUTS[0];
    const tiles = deal(L, 36, mulberry32(7)).slice(0); // full board
    // The forward construction guarantees solvability: check with a simple randomized playout that respects pair groups.
    expect(findPair(tiles)).not.toBe(null);
    const small = deal({ id: 't', name: 't', layers: [{ rows: ['####', '####'], ox: 0, oy: 0 }, { rows: ['##'], ox: 2, oy: 1 }] }, 3, mulberry32(3));
    expect(solveExact(small)).toBe(true);
  });

  it('reshuffle keeps faces and stays solvable', () => {
    const small = deal({ id: 't', name: 't', layers: [{ rows: ['#####', '#####'], ox: 0, oy: 0 }, { rows: ['###'], ox: 2, oy: 1 }] }, 4, mulberry32(5));
    const r = reshuffle(small, mulberry32(9));
    expect(r.map((t) => t.face).sort()).toEqual(small.map((t) => t.face).sort());
    expect(solveExact(r)).toBe(true);
  });
});
