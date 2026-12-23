import { describe, it, expect } from 'vitest';
import { deal, isRun, canMove, move, canDeal, dealRow, autoDest, type SpState, type SCard } from '../src/games/spider/logic';
import { mulberry32 } from '../src/core/dom';

const up = (s: number, r: number, id = r): SCard => ({ c: { id, s, r }, up: true });
const empty = (): SpState => ({ cols: Array.from({ length: 10 }, () => []), stock: [], done: [], moves: 0, score: 500, suits: 4 });

describe('spider', () => {
  it('deals 54 cards (10 face up) and leaves 50 in the stock', () => {
    for (const suits of [1, 2, 4] as const) {
      const s = deal(suits, mulberry32(1));
      expect(s.cols.map((c) => c.length)).toEqual([6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
      expect(s.cols.flat().filter((x) => x.up)).toHaveLength(10);
      expect(s.stock).toHaveLength(50);
      expect(new Set([...s.cols.flat().map((x) => x.c.s), ...s.stock.map((c) => c.s)]).size).toBe(suits);
    }
  });

  it('only same-suit descending runs move together', () => {
    const s = empty();
    s.cols[0] = [up(0, 9), up(0, 8), up(1, 7)];
    expect(isRun(s.cols[0], 2)).toBe(true);
    expect(isRun(s.cols[0], 1)).toBe(false);
    s.cols[1] = [up(2, 8)];
    expect(canMove(s, 0, 2, 1)).toBe(true); // any suit may be placed on rank+1
    expect(canMove(s, 0, 1, 1)).toBe(false);
  });

  it('a full King→Ace run is removed and scores', () => {
    const s = empty();
    s.cols[0] = [{ c: { id: 99, s: 3, r: 5 }, up: false }];
    for (let r = 13; r >= 2; r--) s.cols[0].push(up(1, r, 100 + r));
    s.cols[1] = [up(1, 1, 200)];
    const r = move(s, 1, 0, 0);
    expect(r.completed).toBe(1);
    expect(r.s.done).toEqual([1]);
    expect(r.s.cols[0]).toHaveLength(1);
    expect(r.s.cols[0][0].up).toBe(true); // newly exposed card flips
    expect(r.s.score).toBe(599);
  });

  it('dealing needs every column filled', () => {
    const s = deal(1, mulberry32(2));
    expect(canDeal(s)).toBe(null);
    const t = dealRow(s).s;
    expect(t.stock).toHaveLength(40);
    expect(t.cols.every((c) => c[c.length - 1].up)).toBe(true);
    t.cols[3] = [];
    expect(canDeal(t)).toMatch(/empty/);
  });

  it('tapping prefers a same-suit target', () => {
    const s = empty();
    s.cols[0] = [up(0, 9, 1)];
    s.cols[1] = [up(1, 9, 2)];
    s.cols[2] = [up(3, 2, 5), up(1, 8, 3)];
    expect(autoDest(s, 2, 1)).toBe(1);
  });
});
