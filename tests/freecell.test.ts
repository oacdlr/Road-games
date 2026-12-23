import { describe, it, expect } from 'vitest';
import { dealNumbered, canMove, move, maxMove, autoDest, autoPlay, runLength, isWon, type FCState } from '../src/games/freecell/logic';
import { cardName } from '../src/core/cards';

describe('freecell', () => {
  it('deals the classic deal #1', () => {
    const s = dealNumbered(1);
    expect(s.cols.map((c) => c.length)).toEqual([7, 7, 7, 7, 6, 6, 6, 6]);
    // Deal #1 starts: J♦ 2♦ 9♥ J♣ 5♦ 7♥ 7♣ 5♥ in the first row.
    expect(s.cols.map((c) => cardName(c[0]))).toEqual(['J♦', '2♦', '9♥', 'J♣', '5♦', '7♥', '7♣', '5♥']);
    const ids = new Set(s.cols.flat().map((c) => `${c.s}-${c.r}`));
    expect(ids.size).toBe(52);
  });

  it('supermove size follows free cells and empty columns', () => {
    const s = dealNumbered(5);
    expect(maxMove(s, false)).toBe(5);
    s.cells = [s.cols[0][0], null, null, null];
    s.cols[7] = [];
    expect(maxMove(s, false)).toBe(8);
    expect(maxMove(s, true)).toBe(4);
  });

  it('only stacks alternating colours one rank down', () => {
    const s: FCState = { cols: [[{ id: 1, s: 0, r: 9 }], [{ id: 2, s: 1, r: 8 }], [{ id: 3, s: 2, r: 8 }], [], [], [], [], []], cells: [null, null, null, null], found: [0, 0, 0, 0], deal: 0, moves: 0 };
    expect(canMove(s, { t: 'col', i: 1 }, 1, { t: 'col', i: 0 })).toBe(true); // red 8 on black 9
    const t = move(s, { t: 'col', i: 1 }, 1, { t: 'col', i: 0 });
    expect(canMove(t, { t: 'col', i: 2 }, 1, { t: 'col', i: 0 })).toBe(false); // red 8 on red 8
    expect(runLength(t.cols[0])).toBe(2);
    expect(canMove(t, { t: 'col', i: 0 }, 2, { t: 'col', i: 3 })).toBe(true);
    expect(canMove(t, { t: 'col', i: 0 }, 1, { t: 'cell', i: 0 })).toBe(true);
    expect(canMove(t, { t: 'col', i: 0 }, 2, { t: 'cell', i: 0 })).toBe(false);
  });

  it('foundations build up by suit from the ace; auto-play is safe', () => {
    const s: FCState = { cols: [[{ id: 1, s: 1, r: 1 }], [{ id: 2, s: 1, r: 2 }], [{ id: 3, s: 1, r: 3 }], [], [], [], [], []], cells: [null, null, null, null], found: [0, 0, 0, 0], deal: 0, moves: 0 };
    expect(autoDest(s, { t: 'col', i: 0 }, 1)).toEqual({ t: 'found', i: 0 });
    const r = autoPlay(s);
    // A♥ and 2♥ are always safe; 3♥ waits for the black 2s.
    expect(r.s.found[1]).toBe(2);
    expect(r.s.cols[2]).toHaveLength(1);
  });

  it('tapping prefers a real stack over a free cell', () => {
    const s: FCState = { cols: [[{ id: 1, s: 0, r: 9 }], [{ id: 4, s: 3, r: 4 }, { id: 2, s: 1, r: 8 }], [], [], [], [], [], []], cells: [null, null, null, null], found: [0, 0, 0, 0], deal: 0, moves: 0 };
    expect(autoDest(s, { t: 'col', i: 1 }, 1)).toEqual({ t: 'col', i: 0 });
    expect(autoDest(s, { t: 'col', i: 0 }, 1)).toEqual({ t: 'cell', i: 0 });
  });

  it('a finished game is won', () => {
    const s = dealNumbered(1);
    s.found = [13, 13, 13, 13];
    expect(isWon(s)).toBe(true);
  });
});
