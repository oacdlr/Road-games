import { describe, it, expect } from 'vitest';
import { newState, play, winner, isFull, dropRow, aiMove, idx, type C4State } from '../src/games/connect4/logic';
import { mulberry32 } from '../src/core/dom';

const seq = (cols: number[]): C4State => cols.reduce((s, c) => play(s, c)!, newState());

describe('connect four rules', () => {
  it('discs stack from the bottom', () => {
    const s = seq([3, 3]);
    expect(s.cells[idx(5, 3)]).toBe(1);
    expect(s.cells[idx(4, 3)]).toBe(2);
    expect(dropRow(s.cells, 3)).toBe(3);
  });
  it('rejects a full column', () => {
    const s = seq([0, 0, 0, 0, 0, 0]);
    expect(dropRow(s.cells, 0)).toBe(-1);
    expect(play(s, 0)).toBeNull();
  });
  it('detects horizontal, vertical and diagonal wins', () => {
    expect(winner(seq([0, 0, 1, 1, 2, 2, 3]).cells)?.player).toBe(1);
    expect(winner(seq([0, 1, 0, 1, 0, 1, 0]).cells)?.player).toBe(1);
    // diagonal /
    const diag = seq([0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]);
    expect(winner(diag.cells)).toMatchObject({ player: 1 });
    expect(winner(seq([0, 1, 2]).cells)).toBeNull();
  });
  it('detects a full board', () => {
    expect(isFull(newState().cells)).toBe(false);
  });
});

describe('connect four AI', () => {
  it('takes an immediate win', () => {
    const s = seq([0, 6, 1, 6, 2]); // P2 to move; P1 threatens col 3
    const p1Turn: C4State = { ...s, turn: 1 };
    expect(aiMove(p1Turn, 'hard')).toBe(3);
  });
  it('blocks the opponent’s three (medium/hard)', () => {
    const s = seq([0, 6, 1, 6, 2]); // P2 to move, must block col 3
    expect(aiMove(s, 'medium', mulberry32(1))).toBe(3);
    expect(aiMove(s, 'hard')).toBe(3);
  });
});
