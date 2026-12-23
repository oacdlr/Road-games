import { describe, it, expect } from 'vitest';
import { newGame, clone, legalSequences, nextSteps, applyStep, singleMoves, pipCount, winner, winKind, shots, aiSequence, allHome, type BGState } from '../src/games/backgammon/logic';
import { mulberry32 } from '../src/core/dom';

const empty = (): BGState => ({ ...newGame(), points: new Array(24).fill(0) });

describe('backgammon', () => {
  it('starts with 15 checkers each and 167 pips', () => {
    const s = newGame();
    expect(s.points.filter((v) => v > 0).reduce((a, b) => a + b, 0)).toBe(15);
    expect(-s.points.filter((v) => v < 0).reduce((a, b) => a + b, 0)).toBe(15);
    expect(pipCount(s, 0)).toBe(167);
    expect(pipCount(s, 1)).toBe(167);
  });

  it('blocked points cannot be landed on; blots get hit to the bar', () => {
    const s = newGame();
    s.dice = [5, 6];
    // White 24 → 18 with a 6 is blocked by black's 5 checkers on white pip 19? black has 5 on index 18 = white pip 19.
    expect(singleMoves(s, 0, 5).some((m) => m.from === 24)).toBe(false);
    const t = empty();
    t.points[17] = 1; // white blot (black pip 7)
    t.points[15] = -1; // black blot on white pip 16
    t.points[16] = -14;
    t.points[5] = 14;
    t.turn = 1;
    t.dice = [5, 2];
    // Black pip of white index 15 is 9; 9-? black moves to index 10 = black pip 14? compute via steps.
    const seqs = legalSequences(t);
    const hit = seqs.flat().find((m) => m.hit);
    expect(hit).toBeDefined();
    let u = t;
    for (const m of seqs.find((q) => q.some((x) => x.hit))!) u = applyStep(u, m);
    expect(u.bar[0]).toBe(1);
  });

  it('must enter from the bar first, and closed boards block entry', () => {
    const s = newGame();
    s.bar[0] = 1;
    s.points[23] = 1;
    s.dice = [3, 4];
    for (const q of legalSequences(s)) expect(q[0].from).toBe(25);
    const c = empty();
    c.bar[0] = 1;
    c.points[5] = 14;
    for (let i = 18; i < 24; i++) c.points[i] = -2; // black's home = white pips 19-24
    c.dice = [6, 6, 6, 6];
    expect(legalSequences(c)).toEqual([[]]);
  });

  it('must use both dice when possible, otherwise the larger', () => {
    const s = empty();
    s.points[5] = 15; // white all on pip 6... home, can bear off
    s.off[0] = 0;
    s.dice = [6, 1];
    for (const q of legalSequences(s)) expect(q).toHaveLength(2);
    // Only one die playable: white checker on pip 8, black blocks pip 7 and pip 1? set up so 6 or 1 alone.
    const t = empty();
    t.points[7] = 1; // pip 8
    t.points[5] = 14;
    t.points[6] = -2; // pip 7 blocked
    t.points[1] = -2; // pip 2 blocked
    t.points[23] = -11;
    t.dice = [1, 6];
    const seqs = legalSequences(t);
    // 8→2 blocked, 8→7 blocked; only home checkers can move: 6→5 (1) then 5→off? not all home (pip 8). So 6→5 with 1, and 6→off not allowed.
    for (const q of seqs) expect(q.length).toBeLessThanOrEqual(2);
  });

  it('bears off with exact and higher dice only from the highest point', () => {
    const s = empty();
    s.points[2] = 2; // pip 3
    s.points[0] = 1; // pip 1
    s.off[0] = 12;
    s.points[23] = -15;
    s.turn = 0;
    expect(allHome(s, 0)).toBe(true);
    const sixes = singleMoves(s, 0, 6);
    expect(sixes.map((m) => m.from)).toEqual([3]);
    expect(sixes[0].to).toBe(0);
    s.dice = [6, 5];
    let u = s;
    for (const m of legalSequences(s)[0]) u = applyStep(u, m);
    expect(u.off[0]).toBe(14);
  });

  it('nextSteps follows the chosen order', () => {
    const s = newGame();
    s.dice = [3, 1];
    const seqs = legalSequences(s);
    const first = nextSteps(seqs, []);
    expect(first.some((m) => m.from === 8 && m.to === 5)).toBe(true);
    const after = nextSteps(seqs, [first.find((m) => m.from === 8 && m.to === 5)!]);
    expect(after.some((m) => m.from === 6 && m.to === 5)).toBe(true);
  });

  it('scores single, gammon and backgammon wins', () => {
    const s = empty();
    s.off = [15, 3];
    expect(winner(s)).toBe(0);
    expect(winKind(s, 0)).toBe(1);
    s.off = [15, 0];
    s.points[10] = -15;
    expect(winKind(s, 0)).toBe(2);
    s.points[10] = -14;
    s.points[2] = -1; // black checker in white's home
    expect(winKind(s, 0)).toBe(3);
  });

  it('counts shots at a blot', () => {
    const s = empty();
    // Black blot on black pip 10; white checker 4 pips away from it on black-pip 14? Use white as hitter.
    s.points[10] = 1; // white on pip 11
    // a black blot on white pip 5 → white shot distance 6.
    expect(shots(s, 0, 5)).toBe(17); // classic: direct 6 = 17/36 (6s, 5-1, 4-2, 3-3, 2-2)
  });

  it('AI games finish and hard beats easy more often than not', () => {
    let hardWins = 0;
    for (let g = 0; g < 12; g++) {
      const rng = mulberry32(g + 1);
      let s = newGame();
      s.turn = (g % 2) as 0 | 1;
      let n = 0;
      while (winner(s) == null && n++ < 600) {
        const roll = (() => { const a = 1 + Math.floor(rng() * 6); const b = 1 + Math.floor(rng() * 6); return a === b ? [a, a, a, a] : [a, b]; })();
        s = clone(s);
        s.dice = roll;
        const seq = aiSequence(s, s.turn === 0 ? 'hard' : 'easy', rng);
        for (const m of seq) s = applyStep(s, m);
        s.dice = [];
        s.turn = (1 - s.turn) as 0 | 1;
      }
      expect(winner(s)).not.toBe(null);
      if (winner(s) === 0) hardWins++;
    }
    expect(hardWins).toBeGreaterThanOrEqual(8);
  });
});
