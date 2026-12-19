import { describe, it, expect } from 'vitest';
import { newMancala, sow, legalMoves, isOver, score, aiMove, type MState } from '../src/games/mancala/logic';

describe('mancala (kalah)', () => {
  it('sows counter-clockwise and grants an extra turn on the store', () => {
    const r = sow(newMancala(), 2); // 4 seeds: 3,4,5,store
    expect(r.path).toEqual([3, 4, 5, 6]);
    expect(r.extraTurn).toBe(true);
    expect(r.state.turn).toBe(0);
    expect(r.state.pits[6]).toBe(1);
  });
  it('skips the opponent store', () => {
    const s: MState = { pits: [0, 0, 0, 0, 0, 10, 0, 1, 1, 1, 1, 1, 1, 0], turn: 0 };
    const r = sow(s, 5);
    expect(r.path).not.toContain(13);
    expect(r.path.at(-1)).toBe(2);
  });
  it('captures from the opposite pit when landing in an own empty pit', () => {
    const s: MState = { pits: [1, 0, 0, 0, 0, 1, 0, 1, 1, 1, 1, 5, 1, 0], turn: 0 };
    const r = sow(s, 0); // lands in pit 1 (empty), opposite is 11 with 5
    expect(r.captured).toBe(6);
    expect(r.state.pits[6]).toBe(6);
    expect(r.state.pits[11]).toBe(0);
    expect(r.state.turn).toBe(1);
  });
  it('sweeps remaining seeds at the end', () => {
    const s: MState = { pits: [0, 0, 0, 0, 0, 1, 10, 2, 0, 0, 0, 0, 3, 5], turn: 0 };
    const r = sow(s, 5);
    expect(isOver(r.state)).toBe(true);
    expect(score(r.state, 0)).toBe(11);
    expect(score(r.state, 1)).toBe(10);
    expect(legalMoves(r.state)).toEqual([]);
  });
  it('conserves seeds over a whole AI game', () => {
    let s = newMancala();
    let guard = 0;
    while (!isOver(s) && guard++ < 300) s = sow(s, aiMove(s, guard % 2 ? 'hard' : 'easy')).state;
    expect(score(s, 0) + score(s, 1)).toBe(48);
  });
  it('AI goes for a big capture', () => {
    const s: MState = { pits: [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 10, 0, 0], turn: 0 };
    expect(aiMove(s, 'medium')).toBe(0);
    expect(aiMove(s, 'hard')).toBe(0);
  });
});
