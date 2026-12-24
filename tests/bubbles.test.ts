import { describe, it, expect } from 'vitest';
import { neighbors, center, newLevel, trace, shoot, floating, pushRow, rowLen, D, W, R, ROWS, type BState } from '../src/games/bubbles/sim';
import { mulberry32 } from '../src/core/dom';

const empty = (): BState => ({ grid: [], parity: 0, current: 0, next: 0, score: 0, shots: 0, untilPush: 5, level: 1, colors: 4, over: false });

describe('bubble pop', () => {
  it('hex neighbours are all one diameter away', () => {
    const s = empty();
    for (const [r, c] of [[2, 4], [3, 4], [0, 0], [1, 7]] as [number, number][]) {
      const [x, y] = center(s, r, c);
      for (const [rr, cc] of neighbors(s, r, c)) {
        const [x2, y2] = center(s, rr, cc);
        expect(Math.hypot(x2 - x, y2 - y)).toBeCloseTo(D, 0);
      }
    }
  });

  it('levels fill the top rows with valid colors', () => {
    const s = newLevel(3, mulberry32(1));
    expect(s.grid.length).toBeGreaterThanOrEqual(4);
    s.grid.forEach((row, r) => expect(row.length).toBe(rowLen(s, r)));
    expect(s.grid.flat().every((v) => v >= 0 && v < s.colors)).toBe(true);
  });

  it('straight-up shot sticks to the ceiling in an empty field', () => {
    const s = empty();
    const t = trace(s, -Math.PI / 2);
    expect(t.cell[0]).toBe(0);
    expect(t.cell[1]).toBe(4);
  });

  it('angled shots bounce off walls', () => {
    const s = empty();
    const t = trace(s, -Math.PI / 2 + 1.2);
    expect(t.path.length).toBeGreaterThan(2);
    for (const [x] of t.path) {
      expect(x).toBeGreaterThanOrEqual(R - 0.01);
      expect(x).toBeLessThanOrEqual(W - R + 0.01);
    }
  });

  it('three of a color pop and orphans drop', () => {
    const s = empty();
    s.grid = [
      [2, -1, -1, 1, -1, 1, -1, -1, -1],
      [-1, -1, 3, -1, -1, -1, -1, -1], // (1,2) hangs only from the 1 at (0,3)
    ];
    s.current = 1;
    const res = shoot(s, -Math.PI / 2, mulberry32(1)); // straight up lands at (0,4)
    expect(res.placed).toEqual([0, 4]);
    expect(res.popped).toHaveLength(3);
    expect(res.dropped).toEqual([[1, 2, 3]]);
    expect(floating(s)).toHaveLength(0);
    expect(s.grid[0][0]).toBe(2);
  });

  it('a miss counts down to a new row; overflow ends the game', () => {
    const s = empty();
    s.grid = [[0, 0, 0, 0, 0, 0, 0, 0, 0]];
    s.current = 1;
    s.untilPush = 1;
    const res = shoot(s, -Math.PI / 2, mulberry32(2));
    expect(res.pushed).toBe(true);
    expect(s.grid[0].length).toBe(rowLen(s, 0));
    const s2 = empty();
    s2.grid = Array.from({ length: ROWS }, (_, r) => new Array(rowLen(s2, r)).fill(r % 4));
    s2.current = 3;
    shoot(s2, -Math.PI / 2, mulberry32(3));
    expect(s2.over).toBe(true);
  });

  it('pushRow keeps row lengths consistent', () => {
    const s = newLevel(1, mulberry32(4));
    pushRow(s, mulberry32(5));
    s.grid.forEach((row, r) => expect(row.length).toBe(rowLen(s, r)));
  });
});
