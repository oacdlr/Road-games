import { describe, it, expect } from 'vitest';
import { clues, solveLine, makePuzzle, solve, generate, isSolved, isLogicSolvable, lineDone, type Cell } from '../src/games/nonogram/logic';
import { mulberry32 } from '../src/core/dom';

describe('pixel logic', () => {
  it('computes clues', () => {
    expect(clues([1, 1, 0, 1, 0, 0, 1, 1, 1])).toEqual([2, 1, 3]);
    expect(clues([0, 0, 0])).toEqual([0]);
  });

  it('line solver finds overlaps and empties', () => {
    const u = (n: number) => new Array(n).fill(-1) as Cell[];
    expect(solveLine([4], u(5))).toEqual([-1, 1, 1, 1, -1]);
    expect(solveLine([2, 2], u(5))).toEqual([1, 1, 0, 1, 1]);
    expect(solveLine([0], u(3))).toEqual([0, 0, 0]);
    expect(solveLine([1], [-1, 1, -1, -1])).toEqual([0, 1, 0, 0]);
    expect(solveLine([3], [0, 0, 1, 0, -1])).toBe(null);
  });

  it('solves a small picture uniquely', () => {
    const sol = [0, 1, 0, 1, 1, 1, 0, 1, 0];
    const p = makePuzzle(sol, 3, 3);
    expect(solve(p)).toEqual(sol);
    expect(isLogicSolvable(p)).toBe(true);
  });

  it('detects ambiguous puzzles', () => {
    // A 2x2 checkerboard has two solutions.
    expect(isLogicSolvable(makePuzzle([1, 0, 0, 1], 2, 2))).toBe(false);
  });

  it('generated puzzles are logic-solvable at every size', () => {
    for (const n of [5, 8, 10, 15]) {
      const p = generate(n, n, mulberry32(n));
      expect(isLogicSolvable(p)).toBe(true);
      expect(isSolved(p, p.sol)).toBe(true);
    }
  });

  it('checks a player grid by clues (X marks count as empty)', () => {
    const p = makePuzzle([1, 1, 0, 0], 2, 2);
    expect(isSolved(p, [1, 1, 2, 0])).toBe(true);
    expect(isSolved(p, [1, 0, 0, 0])).toBe(false);
    expect(lineDone([2], [1, 1])).toBe(true);
  });
});
