import { describe, it, expect } from 'vitest';
import { newGame, play, H, V, sides, edgeBoxes, isOver, winner, aiMove, giveaway, freeEdges, isSafe, doubleDeal, completes } from '../src/games/dots/logic';
import { mulberry32 } from '../src/core/dom';

describe('dots & boxes', () => {
  it('numbers edges and finds neighbouring boxes', () => {
    const s = newGame(2, 3);
    expect(s.edges).toHaveLength(3 * 3 + 2 * 4);
    expect(edgeBoxes(s, H(s, 0, 0))).toEqual([0]);
    expect(edgeBoxes(s, H(s, 1, 1))).toEqual([1, 4]);
    expect(edgeBoxes(s, V(s, 1, 3))).toEqual([5]);
    expect(edgeBoxes(s, V(s, 0, 1))).toEqual([0, 1]);
  });

  it('completing a box scores and keeps the turn', () => {
    const s = newGame(2, 2);
    play(s, H(s, 0, 0)); // p1
    play(s, V(s, 0, 0)); // p2
    play(s, V(s, 0, 1)); // p1
    expect(s.turn).toBe(2);
    expect(sides(s, 0)).toBe(3);
    const done = play(s, H(s, 1, 0)); // p2 completes box 0
    expect(done).toEqual([0]);
    expect(s.score).toEqual([0, 1]);
    expect(s.turn).toBe(2);
  });

  it('one line can complete two boxes', () => {
    const s = newGame(1, 2);
    for (const e of [H(s, 0, 0), H(s, 1, 0), V(s, 0, 0), H(s, 0, 1), H(s, 1, 1), V(s, 0, 2)]) s.edges[e] = 1;
    s.turn = 1;
    expect(play(s, V(s, 0, 1))).toHaveLength(2);
    expect(isOver(s)).toBe(true);
    expect(winner(s)).toBe(1);
  });

  it('AI takes free boxes and avoids handing out the third side', () => {
    const s = newGame(3, 3);
    for (const e of [H(s, 0, 0), V(s, 0, 0), V(s, 0, 1)]) s.edges[e] = 2;
    const m = aiMove(s, 'medium', mulberry32(1));
    expect(m).toBe(H(s, 1, 0));
    const t = newGame(3, 3);
    t.edges[H(t, 0, 0)] = 1;
    t.edges[V(t, 0, 0)] = 1;
    for (let i = 0; i < 20; i++) {
      const e = aiMove(t, 'medium', mulberry32(i));
      expect(isSafe(t, e)).toBe(true);
    }
  });

  it('when forced, gives away the fewest boxes', () => {
    // 1x3 strip with all inner/outer lines but the ends: every move gives something.
    const s = newGame(1, 3);
    for (let c = 0; c < 3; c++) {
      s.edges[H(s, 0, c)] = 1;
      s.edges[H(s, 1, c)] = 1;
    }
    // Only verticals left: an end edge gives 3, a middle edge splits.
    expect(giveaway(s, V(s, 0, 0))).toBe(3);
    const t = newGame(2, 3);
    for (const e of freeEdges(t)) t.edges[e] = 1;
    // Top row: one long open chain (3 boxes). Bottom row: box 3 alone opened on its right only.
    for (const e of [V(t, 0, 0), V(t, 0, 1), V(t, 0, 2), V(t, 0, 3)]) t.edges[e] = 0;
    t.edges[V(t, 1, 1)] = 0; // between box 3 and 4
    t.edges[V(t, 1, 2)] = 0; // between box 4 and 5
    const free = freeEdges(t);
    const min = Math.min(...free.map((e) => giveaway(t, e)));
    expect(min).toBeLessThan(3);
    const m = aiMove(t, 'medium', mulberry32(2));
    expect(giveaway(t, m)).toBe(min);
  });

  it('hard AI double-deals at the end of a chain when more chains remain', () => {
    // 2x4 board: top row is a chain being captured, bottom row is a long chain still closed.
    const s = newGame(2, 4);
    for (const e of freeEdges(s)) s.edges[e] = 1;
    // Reopen: top chain (boxes 0..3) — remove inner verticals and the left end edge so the chain is open at the left.
    for (const e of [V(s, 0, 0), V(s, 0, 1), V(s, 0, 2), V(s, 0, 3), V(s, 0, 4)]) s.edges[e] = 0;
    // Bottom chain (boxes 4..7): inner verticals open, ends closed.
    for (const e of [V(s, 1, 0), V(s, 1, 1), V(s, 1, 2), V(s, 1, 3), V(s, 1, 4)]) s.edges[e] = 0;
    // Middle horizontal row between chains closed already; outer border closed except V(0,0).
    s.turn = 2;
    // Box 0 has 3 sides (top, bottom, right? no) — simulate the capture sequence.
    // Take boxes from the left: open end V(0,0) is free, box0 sides: top+bottom = 2. Draw it as the opponent opening the chain.
    play(s, V(s, 0, 0)); // P2 opens chain (no capture) → P1 to move
    expect(s.turn).toBe(1);
    // Captures: P1 takes box0 and box1 normally.
    play(s, V(s, 0, 1));
    play(s, V(s, 0, 2));
    // Now box2 has 3 sides, box3 has 2: double-deal available.
    const caps = freeEdges(s).filter((e) => completes(s, e));
    const dd = doubleDeal(s, caps);
    expect(dd).toBe(V(s, 0, 4));
    expect(aiMove(s, 'hard', mulberry32(1))).toBe(V(s, 0, 4));
  });

  it('full AI games finish with every box owned', () => {
    for (let g = 0; g < 10; g++) {
      const rng = mulberry32(g);
      const s = newGame(4, 4);
      let n = 0;
      while (!isOver(s) && n++ < 200) play(s, aiMove(s, s.turn === 1 ? 'hard' : 'easy', rng));
      expect(isOver(s)).toBe(true);
      expect(s.score[0] + s.score[1]).toBe(16);
    }
  });
});
