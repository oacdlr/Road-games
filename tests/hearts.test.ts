import { describe, it, expect } from 'vitest';
import { newRound, doPass, legalPlays, playCard, trickWinner, scoreRound, passTarget, aiPass, aiPlay, points, type HState } from '../src/games/hearts/logic';
import { mulberry32 } from '../src/core/dom';

const C = (s: number, r: number) => ({ id: s * 13 + r - 1, s, r });

function playRound(s: HState, rng: () => number) {
  if (s.phase === 'pass') doPass(s, [0, 1, 2, 3].map((p) => aiPass(s.hands[p], 'medium', rng)));
  while (s.phase === 'play') playCard(s, s.turn, aiPlay(s, s.turn, (['easy', 'medium', 'hard', 'medium'] as const)[s.turn], rng));
}

describe('hearts', () => {
  it('deals 13 each and passes left, right, across, then holds', () => {
    const s = newRound(mulberry32(1));
    expect(s.hands.map((h) => h.length)).toEqual([13, 13, 13, 13]);
    expect([1, 2, 3, 4].map((r) => passTarget(0, r))).toEqual([1, 3, 2, 0]);
    expect(newRound(mulberry32(1), undefined, 4).phase).toBe('play');
  });

  it('the 2♣ leads the first trick and no points may be dumped on it', () => {
    const s = newRound(mulberry32(3), undefined, 4);
    const p = s.turn;
    expect(legalPlays(s, p)).toEqual([expect.objectContaining({ s: 3, r: 2 })]);
    s.hands[(p + 1) % 4] = [C(1, 5), C(0, 12), C(2, 9)];
    playCard(s, p, s.hands[p].find((c) => c.s === 3 && c.r === 2)!);
    expect(legalPlays(s, (p + 1) % 4).map((c) => c.s)).toEqual([2]);
  });

  it('must follow suit; hearts cannot be led until broken', () => {
    const s = newRound(mulberry32(5), undefined, 4);
    s.tricks = 1;
    s.trick = [];
    s.turn = 0;
    s.hands[0] = [C(1, 3), C(2, 4)];
    expect(legalPlays(s, 0).map((c) => c.s)).toEqual([2]);
    s.broken = true;
    expect(legalPlays(s, 0)).toHaveLength(2);
    s.hands[0] = [C(1, 3), C(1, 9)];
    s.broken = false;
    expect(legalPlays(s, 0)).toHaveLength(2); // only hearts left
    s.trick = [{ p: 3, c: C(2, 10) }];
    s.hands[0] = [C(2, 2), C(1, 9)];
    expect(legalPlays(s, 0).map((c) => c.r)).toEqual([2]);
  });

  it('highest card of the led suit wins (aces high)', () => {
    expect(trickWinner([{ p: 0, c: C(3, 10) }, { p: 1, c: C(3, 1) }, { p: 2, c: C(1, 13) }, { p: 3, c: C(3, 12) }])).toBe(1);
  });

  it('scores points, and shooting the moon gives everyone else 26', () => {
    expect(points(C(0, 12))).toBe(13);
    expect(points(C(1, 2))).toBe(1);
    const s = newRound(mulberry32(1));
    s.taken = [26, 0, 0, 0];
    expect(scoreRound(s)).toEqual({ scores: [0, 26, 26, 26], moon: 0 });
    s.taken = [10, 3, 13, 0];
    expect(scoreRound(s).scores).toEqual([10, 3, 13, 0]);
  });

  it('AI passes the queen of spades and ducks under the winning card', () => {
    const hand = [C(0, 12), C(0, 2), C(1, 1), C(3, 4), C(3, 5), C(3, 6), C(2, 7), C(2, 8), C(2, 9), C(2, 10), C(3, 7), C(3, 8), C(3, 9)];
    expect(aiPass(hand, 'medium').some((c) => c.s === 0 && c.r === 12)).toBe(true);
    const s = newRound(mulberry32(5), undefined, 4);
    s.tricks = 2;
    s.turn = 1;
    s.trick = [{ p: 0, c: C(2, 9) }];
    s.hands[1] = [C(2, 3), C(2, 8), C(2, 13)];
    expect(aiPlay(s, 1, 'medium').r).toBe(8);
  });

  it('full rounds total 26 points', () => {
    for (let g = 0; g < 20; g++) {
      const rng = mulberry32(g);
      const s = newRound(rng, undefined, 1 + (g % 4));
      playRound(s, rng);
      expect(s.phase).toBe('done');
      expect(s.taken.reduce((a, b) => a + b, 0)).toBe(26);
    }
  });
});
