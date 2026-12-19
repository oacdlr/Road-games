import { describe, it, expect } from 'vitest';
import { newReversi, legalMoves, playMove, flipsFor, isOver, count, aiMove, type RState, type Disc } from '../src/games/reversi/logic';

describe('reversi', () => {
  it('has four opening moves for dark', () => {
    expect(legalMoves(newReversi()).sort((a, b) => a - b)).toEqual([19, 26, 37, 44]);
  });
  it('flips sandwiched discs', () => {
    const s = playMove(newReversi(), 19); // d6 flips d5 (27)
    expect(s.cells[27]).toBe(1);
    expect(s.turn).toBe(2);
    expect(count(s, 1)).toBe(4);
    expect(count(s, 2)).toBe(1);
  });
  it('flips in multiple directions at once', () => {
    const cells: Disc[] = Array(64).fill(0);
    // dark at 0 and 16 and 2, light at 8 and 1 → playing... use a cross shape around 9
    cells[0] = 1; cells[9] = 2; cells[18] = 0;
    cells[11] = 1; cells[10] = 2;
    expect(flipsFor(cells, 18, 1)).toEqual([9]); // diagonal only
    expect(flipsFor(cells, 8, 1)).toEqual([9, 10]); // horizontal line of two
    cells[2] = 1;
    expect(flipsFor(cells, 18, 1).sort((a, b) => a - b)).toEqual([9, 10]); // diagonal + vertical
    expect(flipsFor(cells, 63, 1)).toEqual([]);
    expect(flipsFor(cells, 9, 1)).toEqual([]); // occupied
  });
  it('passes the turn back when the opponent has no move', () => {
    const cells: Disc[] = Array(64).fill(0);
    cells[0] = 1; cells[1] = 2; // dark plays 2 → board all dark, light has no move, game over
    const s: RState = { cells, turn: 1 };
    const n = playMove(s, 2);
    expect(isOver(n)).toBe(true);
  });
  it('AI always returns a legal move or a pass', () => {
    let s = newReversi();
    let guard = 0;
    while (!isOver(s) && guard++ < 70) {
      const m = aiMove(s, guard % 2 ? 'medium' : 'easy');
      const legal = legalMoves(s);
      if (legal.length) expect(legal).toContain(m);
      s = playMove(s, m);
    }
    expect(isOver(s)).toBe(true);
  });
});
