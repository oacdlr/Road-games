import { describe, it, expect } from 'vitest';
import { newGame, play, winnerLine, aiMove, type GState } from '../src/games/gomoku/logic';
import { mulberry32 } from '../src/core/dom';

const at = (s: GState, r: number, c: number) => r * s.n + c;
function setup(n: number, black: [number, number][], white: [number, number][], turn: 1 | 2 = 1): GState {
  const s = newGame(n);
  for (const [r, c] of black) s.cells[at(s, r, c)] = 1;
  for (const [r, c] of white) s.cells[at(s, r, c)] = 2;
  s.moves = [...black, ...white].map(([r, c]) => at(s, r, c));
  s.turn = turn;
  return s;
}

describe('five in a row', () => {
  it('detects five in every direction (and overlines)', () => {
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      let s = newGame(11);
      for (let k = 0; k < 5; k++) {
        s = play(s, at(s, 5 + dr * (k - 2), 5 + dc * (k - 2)));
        if (k < 4) expect(winnerLine(s)).toBe(null);
        s = play(s, at(s, 0, k * 2)); // white elsewhere
        s.moves.pop();
        s.moves.push(at(s, 5 + dr * (k - 2), 5 + dc * (k - 2)));
      }
      const w = winnerLine(s);
      expect(w?.player).toBe(1);
      expect(w?.line).toHaveLength(5);
    }
    const six = setup(11, [[3, 0], [3, 1], [3, 2], [3, 4], [3, 5]], []);
    const s2 = play(six, at(six, 3, 3));
    expect(winnerLine(s2)?.line).toHaveLength(6);
  });

  it('four is not a win', () => {
    let s = setup(11, [[2, 2], [2, 3], [2, 4]], [], 1);
    s = play(s, at(s, 2, 5));
    expect(winnerLine(s)).toBe(null);
  });

  it('AI completes its own five and blocks the opponent’s four', () => {
    const win = setup(13, [[6, 2], [6, 3], [6, 4], [6, 5]], [[0, 0], [1, 1], [2, 2]], 1);
    for (const lvl of ['easy', 'medium', 'hard'] as const) {
      const m = aiMove(win, lvl, mulberry32(3));
      expect([at(win, 6, 1), at(win, 6, 6)]).toContain(m);
    }
    const block = setup(13, [[6, 2], [6, 3], [6, 4], [6, 5]], [[0, 0], [1, 1], [9, 9]], 2);
    for (const lvl of ['medium', 'hard'] as const) {
      const m = aiMove(block, lvl, mulberry32(3));
      expect([at(block, 6, 1), at(block, 6, 6)]).toContain(m);
    }
  });

  it('hard AI blocks an open three', () => {
    const s = setup(13, [[6, 4], [6, 5], [6, 6]], [[3, 3], [9, 9]], 2);
    const m = aiMove(s, 'hard', mulberry32(1));
    expect([at(s, 6, 3), at(s, 6, 7), at(s, 6, 2), at(s, 6, 8)]).toContain(m);
  });

  it('hard beats easy', () => {
    let wins = 0;
    for (let g = 0; g < 6; g++) {
      const rng = mulberry32(g + 10);
      let s = newGame(13);
      while (!winnerLine(s) && s.moves.length < 169) s = play(s, aiMove(s, s.turn === (g % 2 ? 1 : 2) ? 'hard' : 'easy', rng));
      if (winnerLine(s)?.player === (g % 2 ? 1 : 2)) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(5);
  });
});
