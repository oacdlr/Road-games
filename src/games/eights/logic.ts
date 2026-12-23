/** Crazy Eights: match the suit or rank of the top card; eights are wild. */
import { makeDeck, shuffled, type PCard } from '../../core/cards';

export interface C8State {
  hands: PCard[][];
  pile: PCard[];
  discard: PCard[];
  /** Active suit (differs from the top card after an eight). */
  suit: number;
  turn: number;
  /** The player has drawn this turn and may now only play the drawn card or pass. */
  drawn: PCard | null;
  scores: number[];
  round: number;
  /** For the hard AI: suits each player could not follow (cleared when they play that suit). */
  voids: number[][];
  passes: number;
}

export function newRound(players: number, rng: () => number, scores?: number[], round = 1): C8State {
  const deck = shuffled(makeDeck(), rng);
  const n = players === 2 ? 7 : 5;
  const hands = Array.from({ length: players }, (_, p) => deck.slice(p * n, p * n + n));
  let pile = deck.slice(players * n);
  // Never start on an eight.
  const k = pile.findIndex((c) => c.r !== 8);
  const first = pile[k];
  pile = [...pile.slice(0, k), ...pile.slice(k + 1)];
  return { hands, pile, discard: [first], suit: first.s, turn: (round - 1) % players, drawn: null, scores: scores ?? new Array(players).fill(0), round, voids: hands.map(() => []), passes: 0 };
}

export const top = (s: C8State) => s.discard[s.discard.length - 1];
export const canPlay = (s: C8State, c: PCard) => c.r === 8 || c.s === s.suit || c.r === top(s).r;

export function playable(s: C8State, p: number): PCard[] {
  if (s.drawn && p === s.turn) return canPlay(s, s.drawn) ? [s.drawn] : [];
  return s.hands[p].filter((c) => canPlay(s, c));
}

export function clone(s: C8State): C8State {
  return { ...s, hands: s.hands.map((h) => [...h]), pile: [...s.pile], discard: [...s.discard], scores: [...s.scores], voids: s.voids.map((v) => [...v]) };
}

const next = (s: C8State) => (s.turn + 1) % s.hands.length;

/** Play a card (suit = chosen suit for an eight). Mutates and returns the state. */
export function play(s: C8State, card: PCard, suit?: number): C8State {
  const hand = s.hands[s.turn];
  const i = hand.findIndex((c) => c.id === card.id);
  if (i < 0 || !canPlay(s, card)) throw new Error('illegal play');
  if (s.drawn && s.drawn.id !== card.id) throw new Error('must play the drawn card or pass');
  hand.splice(i, 1);
  s.discard.push(card);
  s.suit = card.r === 8 ? (suit ?? card.s) : card.s;
  s.voids[s.turn] = s.voids[s.turn].filter((v) => v !== card.s);
  s.drawn = null;
  s.passes = 0;
  if (hand.length) s.turn = next(s);
  return s;
}

/** Draw one card (reshuffling the discards if needed). Returns the card or null if none left. */
export function draw(s: C8State, rng: () => number): PCard | null {
  if (s.drawn) return null;
  if (!s.pile.length && s.discard.length > 1) {
    const t = s.discard.pop()!;
    s.pile = shuffled(s.discard, rng);
    s.discard = [t];
  }
  const c = s.pile.shift() ?? null;
  if (!s.voids[s.turn].includes(s.suit)) s.voids[s.turn].push(s.suit);
  if (c) {
    s.hands[s.turn].push(c);
    s.drawn = c;
  }
  return c;
}

export function pass(s: C8State): C8State {
  s.drawn = null;
  s.passes++;
  s.turn = next(s);
  return s;
}

export const cardPoints = (c: PCard) => (c.r === 8 ? 50 : c.r >= 11 ? 10 : c.r === 1 ? 1 : c.r);
export const handPoints = (h: PCard[]) => h.reduce((n, c) => n + cardPoints(c), 0);

/** Round winner: someone with no cards, or (when everybody is stuck) the lowest hand. */
export function roundWinner(s: C8State): number | null {
  const out = s.hands.findIndex((h) => !h.length);
  if (out >= 0) return out;
  if (s.passes >= s.hands.length && !s.pile.length) {
    let best = 0;
    s.hands.forEach((h, p) => {
      if (handPoints(h) < handPoints(s.hands[best])) best = p;
    });
    return best;
  }
  return null;
}

/** Points won by the round winner: everything left in the other hands. */
export function settle(s: C8State, w: number): number {
  const pts = s.hands.reduce((n, h, p) => (p === w ? n : n + handPoints(h)), 0);
  s.scores[w] += pts;
  return pts;
}

export type Level = 'easy' | 'medium' | 'hard';

export function bestSuit(hand: PCard[], exclude?: PCard): number {
  const counts = [0, 0, 0, 0];
  for (const c of hand) if (c !== exclude && c.r !== 8) counts[c.s] += 1 + c.r / 100;
  return counts.indexOf(Math.max(...counts));
}

/** The AI's choice: a card + suit to play, or null to draw/pass. */
export function aiChoice(s: C8State, level: Level, rng: () => number = Math.random): { card: PCard; suit: number } | null {
  const p = s.turn;
  const opts = playable(s, p);
  if (!opts.length) return null;
  const hand = s.hands[p];
  if (level === 'easy') {
    const c = opts[Math.floor(rng() * opts.length)];
    return { card: c, suit: c.r === 8 ? Math.floor(rng() * 4) : c.s };
  }
  const nxt = (p + 1) % s.hands.length;
  const danger = s.hands[nxt].length <= 2;
  let best = opts[0];
  let bestV = -Infinity;
  for (const c of opts) {
    const rest = hand.filter((x) => x !== c);
    const newSuit = c.r === 8 ? bestSuit(rest) : c.s;
    // Keep cards that can follow afterwards.
    let v = rest.filter((x) => x.r === 8 || x.s === newSuit).length * 2;
    v += cardPoints(c) / 10; // shed points
    if (c.r === 8) v -= rest.length > 1 && !danger ? 12 : 0; // save eights for emergencies
    if (level === 'hard') {
      if (danger && s.voids[nxt].includes(newSuit)) v += 8;
      if (danger) v += cardPoints(c) / 5;
      if (rest.length === 0) v += 100;
    }
    v += rng() * 0.5;
    if (v > bestV) {
      bestV = v;
      best = c;
    }
  }
  let suit = best.r === 8 ? bestSuit(hand, best) : best.s;
  if (level === 'hard' && best.r === 8 && danger) {
    const voids = s.voids[nxt].filter((v) => hand.some((c) => c !== best && c.s === v));
    if (voids.length) suit = voids[0];
  }
  return { card: best, suit };
}
