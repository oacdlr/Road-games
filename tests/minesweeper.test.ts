import { describe, it, expect } from 'vitest';
import { newBoard, reveal, chord, toggleFlag, isWon, neighbors, count, layMines, type MSBoard } from '../src/games/minesweeper/logic';
import { mulberry32 } from '../src/core/dom';

function fixed(w: number, h: number, mines: number[]): MSBoard {
  const b = newBoard(w, h, mines.length);
  b.mine = Array(w * h).fill(false);
  for (const m of mines) b.mine[m] = true;
  return b;
}

describe('minesweeper', () => {
  it('first tap and its neighbours are always safe', () => {
    for (let seed = 0; seed < 30; seed++) {
      const b = newBoard(9, 9, 10);
      const mine = layMines(b, 40, mulberry32(seed));
      expect(mine.filter(Boolean)).toHaveLength(10);
      expect([40, ...neighbors(b, 40)].some((i) => mine[i])).toBe(false);
    }
  });
  it('counts neighbouring mines', () => {
    const b = fixed(3, 3, [0, 2]);
    expect(count(b, 1)).toBe(2);
    expect(count(b, 4)).toBe(2);
    expect(count(b, 8)).toBe(0);
  });
  it('flood-fills zeros', () => {
    const b = fixed(4, 4, [0]);
    const opened = reveal(b, 15);
    expect(opened).toHaveLength(15);
    expect(isWon(b)).toBe(true);
  });
  it('loses on a mine and ignores flagged cells', () => {
    const b = fixed(3, 3, [4]);
    toggleFlag(b, 4);
    expect(reveal(b, 4)).toEqual([]);
    toggleFlag(b, 4);
    reveal(b, 4);
    expect(b.lost).toBe(true);
  });
  it('chords when flags match the number', () => {
    const b = fixed(3, 3, [0]);
    reveal(b, 4);
    expect(chord(b, 4)).toEqual([]); // no flags yet
    toggleFlag(b, 0);
    expect(chord(b, 4).length).toBeGreaterThan(0);
    expect(isWon(b)).toBe(true);
  });
  it('a wrong chord flag detonates a mine', () => {
    const b = fixed(3, 3, [0]);
    reveal(b, 4);
    toggleFlag(b, 2);
    chord(b, 4);
    expect(b.lost).toBe(true);
  });
});
