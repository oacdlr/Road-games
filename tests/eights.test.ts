import { describe, it, expect } from 'vitest';
import { newRound, canPlay, play, draw, pass, playable, roundWinner, settle, cardPoints, aiChoice, top, type C8State } from '../src/games/eights/logic';
import { mulberry32 } from '../src/core/dom';

const card = (s: number, r: number, id = s * 100 + r) => ({ id, s, r });

describe('crazy eights', () => {
  it('deals 7 cards for two players, 5 for more, never starting on an eight', () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = newRound(2, mulberry32(seed));
      expect(s.hands.map((h) => h.length)).toEqual([7, 7]);
      expect(top(s).r).not.toBe(8);
      expect(s.pile.length + s.discard.length + 14).toBe(52);
    }
    expect(newRound(4, mulberry32(2)).hands.map((h) => h.length)).toEqual([5, 5, 5, 5]);
  });

  it('matches suit or rank; eights are wild and set the suit', () => {
    const s = newRound(2, mulberry32(1));
    s.discard = [card(1, 5)];
    s.suit = 1;
    expect(canPlay(s, card(1, 12))).toBe(true);
    expect(canPlay(s, card(3, 5))).toBe(true);
    expect(canPlay(s, card(0, 9))).toBe(false);
    expect(canPlay(s, card(0, 8))).toBe(true);
    s.turn = 0;
    s.hands[0] = [card(0, 8), card(2, 2)];
    play(s, s.hands[0][0], 3);
    expect(s.suit).toBe(3);
    expect(s.turn).toBe(1);
  });

  it('after drawing only the drawn card may be played', () => {
    const s = newRound(2, mulberry32(4));
    s.turn = 0;
    s.discard = [card(1, 5)];
    s.suit = 1;
    s.hands[0] = [card(0, 9)];
    s.pile = [card(1, 7), card(2, 3)];
    const c = draw(s, mulberry32(1))!;
    expect(c.r).toBe(7);
    expect(playable(s, 0).map((x) => x.r)).toEqual([7]);
    expect(draw(s, mulberry32(1))).toBe(null);
    pass(s);
    expect(s.turn).toBe(1);
  });

  it('reshuffles the discards into the pile', () => {
    const s = newRound(2, mulberry32(4));
    s.pile = [];
    s.discard = [card(0, 2), card(0, 3), card(0, 4)];
    s.turn = 0;
    expect(draw(s, mulberry32(1))).not.toBe(null);
    expect(s.discard).toHaveLength(1);
    expect(top(s).r).toBe(4);
  });

  it('scores the cards left in losing hands', () => {
    expect(cardPoints(card(0, 8))).toBe(50);
    expect(cardPoints(card(0, 13))).toBe(10);
    expect(cardPoints(card(0, 1))).toBe(1);
    const s = newRound(3, mulberry32(1));
    s.hands = [[], [card(0, 8), card(1, 3)], [card(2, 12)]];
    expect(roundWinner(s)).toBe(0);
    expect(settle(s, 0)).toBe(63);
    expect(s.scores[0]).toBe(63);
  });

  it('AI keeps its eights when it has a normal play', () => {
    const s = newRound(2, mulberry32(1));
    s.turn = 1;
    s.discard = [card(1, 5)];
    s.suit = 1;
    s.hands[1] = [card(0, 8), card(1, 9), card(1, 2), card(3, 4)];
    const c = aiChoice(s, 'medium', mulberry32(2))!;
    expect(c.card.r).not.toBe(8);
    expect(c.card.s).toBe(1);
  });

  it('full AI games finish', () => {
    for (let g = 0; g < 20; g++) {
      const rng = mulberry32(g);
      const s: C8State = newRound(3, rng);
      let n = 0;
      while (roundWinner(s) == null && n++ < 2000) {
        const lvl = (['easy', 'medium', 'hard'] as const)[s.turn];
        let c = aiChoice(s, lvl, rng);
        if (!c) {
          draw(s, rng);
          c = aiChoice(s, lvl, rng);
          if (!c) {
            pass(s);
            continue;
          }
        }
        play(s, c.card, c.suit);
      }
      expect(roundWinner(s)).not.toBe(null);
    }
  });
});
