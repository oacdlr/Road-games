import { describe, it, expect } from 'vitest';
import { lineWinner, classicAi, newUltimate, ultimatePlay, ultimateMoves, ultimateWinner, ultimateAi, type Classic, type Mark } from '../src/games/tictactoe/logic';

describe('tic-tac-toe', () => {
  it('detects rows, columns and diagonals', () => {
    expect(lineWinner([1, 1, 1, 0, 0, 0, 0, 0, 0]).w).toBe(1);
    expect(lineWinner([2, 0, 0, 2, 0, 0, 2, 0, 0]).w).toBe(2);
    expect(lineWinner([0, 0, 1, 0, 1, 0, 1, 0, 0]).line).toEqual([2, 4, 6]);
    expect(lineWinner([1, 2, 1, 1, 2, 2, 2, 1, 1]).w).toBe(0);
  });
  it('hard AI wins when it can and blocks otherwise', () => {
    const win: Classic = { cells: [2, 2, 0, 1, 1, 0, 0, 0, 0] as Mark[], turn: 2 };
    expect(classicAi(win, 'hard')).toBe(2);
    const block: Classic = { cells: [1, 1, 0, 0, 2, 0, 0, 0, 0] as Mark[], turn: 2 };
    expect(classicAi(block, 'hard')).toBe(2);
  });
  it('hard AI never loses against itself (always a draw)', () => {
    let s: Classic = { cells: Array(9).fill(0), turn: 1 };
    while (!lineWinner(s.cells).w && s.cells.some((x) => !x)) {
      const m = classicAi(s, 'hard');
      s = { cells: s.cells.map((v, i) => (i === m ? s.turn : v)) as Mark[], turn: s.turn === 1 ? 2 : 1 };
    }
    expect(lineWinner(s.cells).w).toBe(0);
  });
});

describe('ultimate tic-tac-toe', () => {
  it('sends the opponent to the matching board', () => {
    const s = ultimatePlay(newUltimate(), 4 * 9 + 2); // center board, top-right cell
    expect(s.next).toBe(2);
    expect(ultimateMoves(s).every((m) => Math.floor(m / 9) === 2)).toBe(true);
  });
  it('claims a local board and frees the choice when sent to a finished board', () => {
    const s = newUltimate();
    s.cells[0] = 1;
    s.cells[1] = 1;
    s.next = 0;
    const won = ultimatePlay(s, 2); // X completes the top row of board 0
    expect(won.boards[0]).toBe(1);
    expect(won.next).toBe(2);
    // O plays cell 0 of board 2 → would send X to board 0, which is finished → free choice.
    const sent = ultimatePlay(won, 2 * 9 + 0);
    expect(sent.next).toBe(-1);
    expect(ultimateMoves(sent).some((m) => Math.floor(m / 9) === 0)).toBe(false);
  });
  it('detects a global win from three local boards in a row', () => {
    const s = newUltimate();
    s.boards = [1, 1, 1, 0, 0, 0, 0, 0, 0];
    expect(ultimateWinner(s)).toBe(1);
  });
  it('AI returns a legal move', () => {
    let s = newUltimate();
    for (let i = 0; i < 20 && !ultimateWinner(s); i++) {
      const m = ultimateAi(s, i % 2 ? 'hard' : 'easy');
      expect(ultimateMoves(s)).toContain(m);
      s = ultimatePlay(s, m);
    }
  });
});
