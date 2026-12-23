import { describe, it, expect } from 'vitest';
import { newGame, ADJ, MILLS, legalMoves, apply, result, removable, phase, aiMove, inMill, type MState } from '../src/games/morris/logic';
import { mulberry32 } from '../src/core/dom';

describe("nine men's morris", () => {
  it('has the classic board: 24 points, 32 links, 16 mills', () => {
    expect(ADJ).toHaveLength(24);
    expect(ADJ.reduce((n, a) => n + a.length, 0) / 2).toBe(32);
    expect(MILLS).toHaveLength(16);
    for (let i = 0; i < 24; i++) for (const j of ADJ[i]) expect(ADJ[j]).toContain(i);
  });

  it('closing a mill lets you remove a piece not in a mill', () => {
    const s = newGame();
    s.board[0] = 1;
    s.board[1] = 1;
    s.board[8] = 2;
    s.board[9] = 2;
    s.board[10] = 2; // a mill for player 2
    s.board[20] = 2;
    s.hand = [7, 5];
    const ms = legalMoves(s).filter((m) => m.to === 2);
    expect(ms.map((m) => m.remove).sort((a, b) => a - b)).toEqual([20]);
    const t = apply(s, ms[0]);
    expect(t.board[20]).toBe(0);
    expect(t.hand[0]).toBe(6);
  });

  it('pieces in mills can be taken when nothing else is', () => {
    const b = new Array(24).fill(0);
    b[0] = b[1] = b[2] = 2;
    expect(removable(b, 1)).toEqual([0, 1, 2]);
    expect(inMill(b, 1)).toBe(true);
  });

  it('moves only along lines, flies with three, loses with two', () => {
    const s: MState = { board: new Array(24).fill(0), turn: 1, hand: [0, 0], quiet: 0 };
    s.board[0] = 1;
    s.board[5] = 1;
    s.board[12] = 1;
    s.board[3] = 1;
    s.board[20] = 2;
    s.board[21] = 2;
    s.board[22] = 2;
    expect(phase(s, 1)).toBe('move');
    expect(legalMoves(s).filter((m) => m.from === 0).map((m) => m.to).sort()).toEqual([1, 7]);
    s.turn = 2;
    expect(phase(s, 2)).toBe('fly');
    expect(legalMoves(s).some((m) => m.from === 20 && m.to === 0 + 6)).toBe(true);
    s.board[22] = 0;
    expect(result(s)).toBe(1);
  });

  it('a blocked player loses', () => {
    const s: MState = { board: new Array(24).fill(0), turn: 2, hand: [0, 0], quiet: 0 };
    // Player 2 at corner 0 with neighbours 1 and 7 taken by player 1, plus 3 others boxed in the same way.
    s.board[0] = 2;
    s.board[1] = 1;
    s.board[7] = 1;
    s.board[2] = 2;
    s.board[3] = 1;
    s.board[4] = 2;
    s.board[5] = 1;
    s.board[6] = 2;
    s.board[9] = 1;
    s.board[11] = 1;
    s.board[13] = 1;
    s.board[15] = 1;
    expect(result(s)).toBe(1);
  });

  it('AI closes an available mill and blocks an obvious one', () => {
    const s = newGame();
    s.board[0] = 2;
    s.board[1] = 2;
    s.board[12] = 1;
    s.turn = 2;
    s.hand = [8, 7];
    const m = aiMove(s, 'medium', mulberry32(1));
    expect(m.to).toBe(2);
    expect(m.remove).toBe(12);
    const t = newGame();
    t.board[0] = 1;
    t.board[1] = 1;
    t.board[12] = 2;
    t.turn = 2;
    t.hand = [7, 8];
    expect(aiMove(t, 'medium', mulberry32(1)).to).toBe(2);
  });

  it('AI vs AI games end', () => {
    const rng = mulberry32(5);
    let s = newGame();
    let n = 0;
    while (result(s) == null && n++ < 400) s = apply(s, aiMove(s, n % 2 ? 'medium' : 'easy', rng));
    expect(result(s)).not.toBe(null);
  });
});
