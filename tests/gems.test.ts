import { describe, it, expect } from 'vitest';
import { N, findGroups, blast, trySwap, newBoard, findMove, cascade, reshuffle, type Board, type Ctx, type Gem } from '../src/games/gems/logic';
import { mulberry32 } from '../src/core/dom';

const ctx = (seed = 1): Ctx => ({ rng: mulberry32(seed), nextId: 1000 });
/** Build a board from 8 strings of digits (kinds) / '.' = filler that never matches. */
function board(rows: string[]): Board {
  let id = 1;
  const filler = [0, 1, 2, 3, 4, 5];
  return rows.join('').split('').map((ch, i): Gem => {
    if (ch === '.') {
      // Checkerboard-ish filler using kinds 4/5 that can't form runs.
      const r = Math.floor(i / N);
      const c = i % N;
      return { id: id++, k: filler[4 + ((r + Math.floor(c / 2)) % 2)], sp: '' };
    }
    return { id: id++, k: Number(ch), sp: '' };
  });
}
const blank = ['........', '........', '........', '........', '........', '........', '........', '........'];

describe('match-3', () => {
  it('finds a simple run of three', () => {
    const rows = [...blank];
    rows[0] = '000.....';
    const g = findGroups(board(rows));
    expect(g).toHaveLength(1);
    expect(g[0].cells).toEqual([0, 1, 2]);
    expect(g[0].special).toBe('');
  });

  it('classifies four, five and L shapes', () => {
    let rows = [...blank];
    rows[2] = '1111....';
    expect(findGroups(board(rows))[0].special).toBe('h');
    rows = [...blank];
    rows[2] = '11111...';
    expect(findGroups(board(rows))[0].special).toBe('rainbow');
    rows = [...blank];
    rows[0] = '2.......';
    rows[1] = '2.......';
    rows[2] = '222.....';
    const g = findGroups(board(rows));
    expect(g).toHaveLength(1);
    expect(g[0].special).toBe('bomb');
    expect(g[0].cells).toHaveLength(5);
  });

  it('special gems blast rows, columns and 3x3 areas', () => {
    const b = board(blank);
    b[3 * N + 3] = { id: 999, k: 0, sp: 'h' };
    expect(blast(b, [3 * N + 3], Math.random).size).toBe(N);
    const b2 = board(blank);
    b2[0] = { id: 999, k: 0, sp: 'bomb' };
    expect(blast(b2, [0], Math.random).size).toBe(4);
  });

  it('rejects swaps that make no match', () => {
    const rows = [...blank];
    rows[0] = '001.....';
    const b = board(rows);
    const copy = b.map((g) => g!.id);
    expect(trySwap(b, 0, 8, ctx())).toBe(null);
    expect(b.map((g) => g!.id)).toEqual(copy);
  });

  it('valid swaps clear, refill and create specials at the swap', () => {
    const rows = [...blank];
    rows[0] = '00.0....';
    rows[1] = '..0.....';
    const b = board(rows);
    const steps = trySwap(b, 2, 10, ctx())!;
    expect(steps.length).toBeGreaterThan(0);
    expect(steps[0].cleared.length).toBeGreaterThanOrEqual(4);
    expect(steps[0].created).toHaveLength(1);
    expect(b.every(Boolean)).toBe(true);
    const made = b.find((g) => g!.id === steps[0].created[0]);
    expect(made?.sp).toBe('h');
  });

  it('new boards have no matches but have a move', () => {
    for (let s = 0; s < 20; s++) {
      const b = newBoard(ctx(s));
      expect(findGroups(b)).toHaveLength(0);
      expect(findMove(b)).not.toBe(null);
    }
  });

  it('cascades always end stable, and reshuffle restores a move', () => {
    const c = ctx(5);
    const b = newBoard(c);
    for (let t = 0; t < 40; t++) {
      const m = findMove(b);
      if (!m) {
        reshuffle(b, c);
        continue;
      }
      expect(trySwap(b, m[0], m[1], c)).not.toBe(null);
      expect(findGroups(b)).toHaveLength(0);
      expect(cascade(b, c)).toHaveLength(0);
    }
  });
});
