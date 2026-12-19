import { describe, it, expect } from 'vitest';
import { newLudo, canMove, movable, moveToken, endTurn, roll, aiPick, TRACK, HOME_COL, absIndex, FINISH, tokenCell } from '../src/games/ludo/logic';
import { mulberry32 } from '../src/core/dom';

describe('ludo board geometry', () => {
  it('the track has 52 distinct cells forming a loop of neighbours', () => {
    expect(TRACK).toHaveLength(52);
    expect(new Set(TRACK.map(([r, c]) => `${r},${c}`)).size).toBe(52);
    for (let i = 0; i < 52; i++) {
      const [r1, c1] = TRACK[i];
      const [r2, c2] = TRACK[(i + 1) % 52];
      expect(Math.abs(r1 - r2) + Math.abs(c1 - c2)).toBeLessThanOrEqual(2);
    }
  });
  it('each home column starts next to that colour’s last track square', () => {
    for (let c = 0; c < 4; c++) {
      const [r1, c1] = TRACK[absIndex(c, 50)];
      const [r2, c2] = HOME_COL[c][0];
      expect(Math.abs(r1 - r2) + Math.abs(c1 - c2)).toBe(1);
    }
  });
});

describe('ludo rules', () => {
  it('needs a 6 to leave base', () => {
    const s = newLudo(4, ['human', 'ai', 'ai', 'ai'], 'medium');
    expect(movable(s, 0, 5)).toEqual([]);
    expect(movable(s, 0, 6)).toEqual([0, 1, 2, 3]);
  });
  it('requires an exact roll to finish', () => {
    const s = newLudo(2, ['human', 'ai'], 'medium');
    s.tokens[0][0] = 53;
    expect(canMove(s, 0, 0, 4)).toBe(false);
    expect(canMove(s, 0, 0, 3)).toBe(true);
    expect(moveToken(s, 0, 0, 3)).toMatchObject({ finished: true, extraTurn: true });
  });
  it('captures on normal squares but not on safe ones', () => {
    const s = newLudo(2, ['human', 'ai'], 'medium');
    // Yellow (colour 2) starts at absolute 26. Put a yellow token at absolute 30 = yellow progress 4.
    s.tokens[2][0] = 4;
    s.tokens[0][0] = 28; // red absolute 28
    const r = moveToken(s, 0, 0, 2);
    expect(r.captured).toEqual([{ color: 2, token: 0 }]);
    expect(s.tokens[2][0]).toBe(-1);
    // Safe square: yellow on its own start (absolute 26)
    s.tokens[2][1] = 0;
    s.tokens[0][1] = 24;
    expect(moveToken(s, 0, 1, 2).captured).toEqual([]);
  });
  it('gives an extra turn on a 6 but not after three sixes', () => {
    const s = newLudo(2, ['human', 'ai'], 'medium');
    s.sixes = 1;
    s.dice = 6;
    endTurn(s, true);
    expect(s.turn).toBe(0);
    s.sixes = 3;
    endTurn(s, true);
    expect(s.turn).toBe(1);
  });
  it('declares a winner when all tokens are home', () => {
    const s = newLudo(2, ['human', 'ai'], 'medium');
    s.tokens[0] = [FINISH, FINISH, FINISH, 55];
    moveToken(s, 0, 3, 1);
    expect(s.winner).toBe(0);
  });
  it('AI prefers a capture and full AI games terminate', () => {
    const s = newLudo(2, ['ai', 'ai'], 'hard');
    s.tokens[2][0] = 4;
    s.tokens[0][0] = 28;
    s.tokens[0][1] = 10;
    expect(aiPick(s, 0, 2)).toBe(0);
    const g = newLudo(4, ['ai', 'ai', 'ai', 'ai'], 'medium');
    const rng = mulberry32(9);
    let turns = 0;
    while (g.winner === null && turns++ < 5000) {
      const c = g.seats[g.turn];
      const d = roll(g, rng);
      if (g.sixes >= 3) { endTurn(g, false); continue; }
      const opts = movable(g, c, d);
      if (!opts.length) { endTurn(g, d === 6); continue; }
      const res = moveToken(g, c, aiPick(g, c, d, rng), d);
      endTurn(g, res.extraTurn);
    }
    expect(g.winner).not.toBeNull();
    expect(tokenCell(0, 0, FINISH)[0]).toBeGreaterThan(6);
  });
});
