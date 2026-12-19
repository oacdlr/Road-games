import { describe, it, expect } from 'vitest';
import { canPlace, randomFleet, emptyShots, fire, allSunk, aiShot, shipCells, isSunk, FLEET, SIZE, key, type Ship } from '../src/games/battleship/logic';
import { mulberry32 } from '../src/core/dom';

const ships: Ship[] = [
  { id: 'carrier', len: 5, r: 0, c: 0, horiz: true },
  { id: 'battleship', len: 4, r: 2, c: 0, horiz: false },
  { id: 'cruiser', len: 3, r: 9, c: 7, horiz: true },
  { id: 'sub', len: 3, r: 5, c: 5, horiz: false },
  { id: 'destroyer', len: 2, r: 7, c: 0, horiz: true },
];

describe('battleship placement', () => {
  it('rejects out-of-bounds and overlapping ships', () => {
    expect(canPlace([], { id: 'x', len: 5, r: 0, c: 6, horiz: true })).toBe(false);
    expect(canPlace([], { id: 'x', len: 5, r: 0, c: 5, horiz: true })).toBe(true);
    expect(canPlace(ships, { id: 'x', len: 3, r: 0, c: 2, horiz: false })).toBe(false);
    // moving a ship onto its own old cells is fine
    expect(canPlace(ships, { id: 'carrier', len: 5, r: 0, c: 1, horiz: true })).toBe(true);
  });
  it('random fleets are always legal', () => {
    for (let seed = 1; seed < 60; seed++) {
      const f = randomFleet(mulberry32(seed));
      expect(f).toHaveLength(FLEET.length);
      const cells = f.flatMap((s) => shipCells(s).map(([r, c]) => key(r, c)));
      expect(new Set(cells).size).toBe(17);
      expect(f.every((s) => shipCells(s).every(([r, c]) => r < SIZE && c < SIZE))).toBe(true);
    }
  });
});

describe('battleship firing', () => {
  it('reports miss, hit, sunk and repeat', () => {
    const shots = emptyShots();
    expect(fire(ships, shots, 9, 9).result).toBe('hit');
    expect(fire(ships, shots, 9, 9).result).toBe('repeat');
    expect(fire(ships, shots, 4, 4).result).toBe('miss');
    expect(fire(ships, shots, 7, 0).result).toBe('hit');
    const r = fire(ships, shots, 7, 1);
    expect(r.result).toBe('sunk');
    expect(r.ship?.id).toBe('destroyer');
  });
  it('detects the whole fleet sunk', () => {
    const shots = emptyShots();
    for (const s of ships) for (const [r, c] of shipCells(s)) fire(ships, shots, r, c);
    expect(allSunk(ships, shots)).toBe(true);
    expect(ships.every((s) => isSunk(s, shots))).toBe(true);
  });
});

describe('battleship AI', () => {
  it('never fires at the same square twice and always finishes', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const rng = mulberry32(7);
      const fleet = randomFleet(rng);
      const shots = emptyShots();
      let n = 0;
      while (!allSunk(fleet, shots)) {
        const [r, c] = aiShot(shots, fleet.filter((s) => isSunk(s, shots)), level, rng);
        expect(shots[key(r, c)]).toBe(0);
        fire(fleet, shots, r, c);
        n++;
        expect(n).toBeLessThanOrEqual(100);
      }
    }
  });
  it('hard AI is much better than random on average', () => {
    const avg = (level: 'easy' | 'hard') => {
      let total = 0;
      for (let g = 0; g < 12; g++) {
        const rng = mulberry32(100 + g);
        const fleet = randomFleet(rng);
        const shots = emptyShots();
        while (!allSunk(fleet, shots)) {
          const [r, c] = aiShot(shots, fleet.filter((s) => isSunk(s, shots)), level, rng);
          fire(fleet, shots, r, c);
          total++;
        }
      }
      return total / 12;
    };
    expect(avg('hard')).toBeLessThan(avg('easy') - 15);
  });
  it('follows up on a hit', () => {
    const shots = emptyShots();
    shots[key(5, 5)] = 2;
    const [r, c] = aiShot(shots, [], 'medium', mulberry32(3));
    expect(Math.abs(r - 5) + Math.abs(c - 5)).toBe(1);
  });
});
