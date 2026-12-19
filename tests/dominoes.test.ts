import { describe, it, expect } from 'vitest';
import { fullSet, newRound, fits, play, draw, pass, roundResult, aiChoose, ends, playable, type DState } from '../src/games/dominoes/logic';
import { mulberry32 } from '../src/core/dom';

const state = (hands: [number, number][][], line: [number, number][] = [], bone: [number, number][] = []): DState => ({
  hands, bone, line: line.map((t) => ({ t, by: 1 })), turn: 0, passes: 0, scores: hands.map(() => 0), target: 0, round: 1, lastPassed: hands.map(() => []),
});

describe('dominoes', () => {
  it('a double-six set has 28 tiles', () => {
    expect(fullSet()).toHaveLength(28);
  });
  it('deals 7 each for two players and starts with the highest double', () => {
    const s = newRound(2, [0, 0], 100, 1, mulberry32(3));
    expect(s.hands.map((h) => h.length)).toEqual([7, 7]);
    expect(s.bone).toHaveLength(14);
    const doubles = s.hands.map((h) => Math.max(-1, ...h.filter((t) => t[0] === t[1]).map((t) => t[0])));
    if (Math.max(...doubles) >= 0) expect(doubles[s.turn]).toBe(Math.max(...doubles));
  });
  it('matches ends and orients tiles', () => {
    const s = state([[[3, 5], [1, 2]], [[0, 0]]], [[2, 4]]);
    expect(fits(s, [3, 5])).toEqual([]);
    expect(fits(s, [1, 2])).toEqual(['L']);
    play(s, [1, 2], 'L');
    expect(s.line[0].t).toEqual([1, 2]);
    expect(ends(s)).toEqual([1, 4]);
    s.turn = 0;
    s.hands[0].push([4, 6]);
    play(s, [4, 6], 'R');
    expect(ends(s)).toEqual([1, 6]);
  });
  it('drawing adds to the hand', () => {
    const s = state([[[0, 1]], [[2, 2]]], [[5, 5]], [[5, 6]]);
    expect(playable(s, 0)).toHaveLength(0);
    draw(s);
    expect(playable(s, 0)).toEqual([[5, 6]]);
  });
  it('scores a domino and a blocked game', () => {
    const won = state([[], [[6, 6], [1, 0]]], [[2, 2]]);
    expect(roundResult(won)).toEqual({ winner: 0, points: 13, blocked: false });
    const blocked = state([[[0, 1]], [[6, 5]]], [[2, 2]]);
    pass(blocked);
    pass(blocked);
    expect(roundResult(blocked)).toEqual({ winner: 0, points: 10, blocked: true });
  });
  it('AI only chooses legal moves', () => {
    const s = state([[[2, 3], [6, 6], [4, 4]], [[0, 0]]], [[2, 4]]);
    for (const lvl of ['easy', 'medium', 'hard']) {
      const m = aiChoose(s, lvl)!;
      expect(fits(s, m.t)).toContain(m.side);
    }
    expect(aiChoose(state([[[0, 1]], []], [[5, 5]]), 'hard')).toBeNull();
  });
});
