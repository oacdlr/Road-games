import { describe, it, expect } from 'vitest';
import { newCheckers, legalMoves, applyMove, result, aiMove, type CState } from '../src/games/checkers/logic';

const empty = (turn: 1 | -1 = 1): CState => ({ cells: Array(64).fill(0), turn, quiet: 0 });
const sq = (r: number, c: number) => r * 8 + c;

describe('checkers rules', () => {
  it('has 7 opening moves', () => {
    expect(legalMoves(newCheckers())).toHaveLength(7);
  });
  it('forces captures', () => {
    const s = empty();
    s.cells[sq(5, 2)] = 1;
    s.cells[sq(4, 3)] = -1;
    s.cells[sq(5, 6)] = 1;
    const ms = legalMoves(s);
    expect(ms).toHaveLength(1);
    expect(ms[0]).toEqual({ path: [sq(5, 2), sq(3, 4)], captures: [sq(4, 3)] });
  });
  it('requires completing multi-jumps', () => {
    const s = empty();
    s.cells[sq(7, 0)] = 1;
    s.cells[sq(6, 1)] = -1;
    s.cells[sq(4, 3)] = -1;
    const ms = legalMoves(s);
    expect(ms).toHaveLength(1);
    expect(ms[0].path).toEqual([sq(7, 0), sq(5, 2), sq(3, 4)]);
    const after = applyMove(s, ms[0]);
    expect(after.cells.filter((x) => x < 0)).toHaveLength(0);
    expect(result(after)).toBe(1);
  });
  it('crowns on the last row and the crowning ends the move', () => {
    const s = empty();
    s.cells[sq(2, 1)] = 1;
    s.cells[sq(1, 2)] = -1;
    s.cells[sq(1, 4)] = -1; // could continue as a king, but promotion stops the jump
    const ms = legalMoves(s);
    expect(ms[0].path).toEqual([sq(2, 1), sq(0, 3)]);
    expect(applyMove(s, ms[0]).cells[sq(0, 3)]).toBe(2);
  });
  it('kings move backwards; men do not', () => {
    const s = empty();
    s.cells[sq(4, 3)] = 2;
    expect(legalMoves(s)).toHaveLength(4);
    s.cells[sq(4, 3)] = 1;
    expect(legalMoves(s)).toHaveLength(2);
  });
  it('a blocked side loses', () => {
    const s = empty(-1);
    s.cells[sq(7, 0)] = -1; // black man on the last row can't move
    s.cells[sq(0, 1)] = 1;
    expect(result(s)).toBe(1);
  });
  it('AI picks a legal move and takes a free capture', () => {
    const s = empty(-1);
    s.cells[sq(2, 1)] = -1;
    s.cells[sq(3, 2)] = 1;
    s.cells[sq(7, 6)] = 1;
    const m = aiMove(s, 'hard')!;
    expect(m.captures).toEqual([sq(3, 2)]);
  });
});
