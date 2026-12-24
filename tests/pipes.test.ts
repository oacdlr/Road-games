import { describe, it, expect } from 'vitest';
import { hamiltonian, generate, adjacent, emptyBoard, begin, extend, isConnected, isSolved, filled, owner } from '../src/games/pipes/logic';
import { mulberry32 } from '../src/core/dom';

describe('pipe link', () => {
  it('backbite produces valid Hamiltonian paths', () => {
    for (const n of [5, 7, 9]) {
      const p = hamiltonian(n, mulberry32(n));
      expect(new Set(p).size).toBe(n * n);
      for (let i = 1; i < p.length; i++) expect(adjacent(n, p[i - 1], p[i])).toBe(true);
    }
  });

  it('levels cover the grid with pipes of length >= 3', () => {
    for (let seed = 0; seed < 20; seed++) {
      const lv = generate(5 + (seed % 5), mulberry32(seed));
      const all = lv.solution.flat();
      expect(new Set(all).size).toBe(lv.n * lv.n);
      expect(lv.solution.every((p) => p.length >= 3)).toBe(true);
      lv.dots.forEach(([a, z], c) => {
        expect(lv.solution[c][0]).toBe(a);
        expect(lv.solution[c][lv.solution[c].length - 1]).toBe(z);
      });
    }
  });

  it('replaying the solution solves the board', () => {
    const lv = generate(6, mulberry32(3));
    const b = emptyBoard(lv);
    lv.solution.forEach((p, c) => {
      expect(begin(b, p[0])).toBe(c);
      for (const x of p.slice(1)) expect(extend(b, c, x)).toBe(true);
      expect(isConnected(b, c)).toBe(true);
    });
    expect(filled(b)).toBe(1);
    expect(isSolved(b)).toBe(true);
  });

  it('drawing through another pipe cuts it; backtracking truncates', () => {
    const lv = { n: 3, dots: [[0, 2], [6, 8]] as [number, number][], solution: [] };
    const b = emptyBoard(lv);
    begin(b, 6);
    extend(b, 1, 7);
    expect(b.paths[1]).toEqual([6, 7]);
    begin(b, 0);
    extend(b, 0, 3);
    extend(b, 0, 4);
    extend(b, 0, 7); // cuts color 1 at 7
    expect(b.paths[1]).toEqual([6]);
    expect(owner(b, 7)).toBe(0);
    extend(b, 0, 4); // step back
    expect(b.paths[0]).toEqual([0, 3, 4]);
    expect(extend(b, 0, 8)).toBe(false); // not adjacent to 4...
    expect(extend(b, 0, 6)).toBe(false); // other color's dot
  });
});
