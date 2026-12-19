import { describe, it, expect } from 'vitest';
import { generate, countSolutions, solve, conflicts, isSolved, LEVELS, PEERS } from '../src/games/sudoku/logic';
import { mulberry32 } from '../src/core/dom';

const valid = (g: number[]) => g.every((v, i) => v >= 1 && v <= 9 && PEERS[i].every((p) => g[p] !== v));

describe('sudoku', () => {
  it('each cell has 20 peers', () => {
    expect(PEERS.every((p) => p.length === 20)).toBe(true);
  });
  it('generates valid puzzles with a unique solution for each level', () => {
    for (const level of Object.keys(LEVELS) as (keyof typeof LEVELS)[]) {
      const { puzzle, solution } = generate(level, mulberry32(42));
      expect(valid(solution)).toBe(true);
      expect(countSolutions(puzzle, 2)).toBe(1);
      expect(puzzle.every((v, i) => !v || v === solution[i])).toBe(true);
      const clues = puzzle.filter(Boolean).length;
      expect(clues).toBeGreaterThanOrEqual(LEVELS[level].clues);
      expect(clues).toBeLessThanOrEqual(LEVELS[level].clues + 6);
    }
  });
  it('solves a known puzzle', () => {
    const p = '530070000600195000098000060800060003400803001700020006060000280000419005000080079'.split('').map(Number);
    const s = solve(p)!;
    expect(s.join('')).toBe('534678912672195348198342567859761423426853791713924856961537284287419635345286179');
    expect(isSolved(s, s)).toBe(true);
  });
  it('flags conflicts', () => {
    const g = Array(81).fill(0);
    g[0] = 5;
    g[8] = 5;
    g[40] = 3;
    expect([...conflicts(g)].sort((a, b) => a - b)).toEqual([0, 8]);
  });
});
