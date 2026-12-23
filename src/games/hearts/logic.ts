/** Hearts for 4 players: avoid hearts (1 point each) and the Queen of Spades (13). */
import { makeDeck, shuffled, type PCard } from '../../core/cards';

export const SPADES = 0;
export const HEARTS = 1;
export const CLUBS = 3;

export interface Play {
  p: number;
  c: PCard;
}

export interface HState {
  hands: PCard[][];
  phase: 'pass' | 'play' | 'done';
  round: number;
  trick: Play[];
  leader: number;
  turn: number;
  broken: boolean;
  tricks: number; // completed tricks this round
  taken: number[]; // points taken this round
  totals: number[];
  /** Cards already played this round (for the AI's memory). */
  seen: number[];
}

/** 0 = left, 1 = right, 2 = across, 3 = hold. */
export const passDir = (round: number) => (round - 1) % 4;
export const passTarget = (p: number, round: number) => {
  const d = passDir(round);
  return d === 0 ? (p + 1) % 4 : d === 1 ? (p + 3) % 4 : d === 2 ? (p + 2) % 4 : p;
};

export const points = (c: PCard) => (c.s === HEARTS ? 1 : c.s === SPADES && c.r === 12 ? 13 : 0);
/** Ace high for trick-taking. */
export const rank = (c: PCard) => (c.r === 1 ? 14 : c.r);
const isTwoOfClubs = (c: PCard) => c.s === CLUBS && c.r === 2;

export function sortHand(h: PCard[]): PCard[] {
  const order = [3, 2, 0, 1]; // ♣ ♦ ♠ ♥
  return [...h].sort((a, b) => order.indexOf(a.s) - order.indexOf(b.s) || rank(a) - rank(b));
}

export function newRound(rng: () => number, totals = [0, 0, 0, 0], round = 1): HState {
  const deck = shuffled(makeDeck(), rng);
  const hands = [0, 1, 2, 3].map((p) => sortHand(deck.slice(p * 13, p * 13 + 13)));
  const s: HState = { hands, phase: passDir(round) === 3 ? 'play' : 'pass', round, trick: [], leader: 0, turn: 0, broken: false, tricks: 0, taken: [0, 0, 0, 0], totals: [...totals], seen: [] };
  if (s.phase === 'play') startPlay(s);
  return s;
}

function startPlay(s: HState) {
  s.phase = 'play';
  const p = s.hands.findIndex((h) => h.some(isTwoOfClubs));
  s.leader = p;
  s.turn = p;
}

/** Exchange: picks[p] = 3 cards from player p's hand. */
export function doPass(s: HState, picks: PCard[][]): void {
  const incoming: PCard[][] = [[], [], [], []];
  for (let p = 0; p < 4; p++) {
    const ids = new Set(picks[p].map((c) => c.id));
    if (ids.size !== 3) throw new Error('pass exactly 3');
    s.hands[p] = s.hands[p].filter((c) => !ids.has(c.id));
    incoming[passTarget(p, s.round)].push(...picks[p]);
  }
  for (let p = 0; p < 4; p++) s.hands[p] = sortHand([...s.hands[p], ...incoming[p]]);
  startPlay(s);
}

export function legalPlays(s: HState, p: number): PCard[] {
  const hand = s.hands[p];
  if (s.phase !== 'play' || s.turn !== p) return [];
  const first = s.tricks === 0;
  if (!s.trick.length) {
    if (first) return hand.filter(isTwoOfClubs);
    const nonHearts = hand.filter((c) => c.s !== HEARTS);
    return s.broken || !nonHearts.length ? hand : nonHearts;
  }
  const led = s.trick[0].c.s;
  const follow = hand.filter((c) => c.s === led);
  if (follow.length) return follow;
  if (first) {
    const clean = hand.filter((c) => !points(c));
    if (clean.length) return clean;
  }
  return hand;
}

export function trickWinner(trick: Play[]): number {
  const led = trick[0].c.s;
  let best = trick[0];
  for (const t of trick) if (t.c.s === led && rank(t.c) > rank(best.c)) best = t;
  return best.p;
}

/** Play a card. Returns the trick winner when the trick completes. */
export function playCard(s: HState, p: number, c: PCard): number | null {
  if (!legalPlays(s, p).some((x) => x.id === c.id)) throw new Error('illegal card');
  s.hands[p] = s.hands[p].filter((x) => x.id !== c.id);
  s.trick.push({ p, c });
  s.seen.push(c.id);
  if (c.s === HEARTS) s.broken = true;
  if (s.trick.length < 4) {
    s.turn = (p + 1) % 4;
    return null;
  }
  const w = trickWinner(s.trick);
  s.taken[w] += s.trick.reduce((n, t) => n + points(t.c), 0);
  s.tricks++;
  s.trick = [];
  s.leader = w;
  s.turn = w;
  if (s.tricks === 13) s.phase = 'done';
  return w;
}

/** Add the round to the totals (handling shooting the moon). Returns the round scores. */
export function scoreRound(s: HState): { scores: number[]; moon: number } {
  const moon = s.taken.findIndex((t) => t === 26);
  const scores = moon >= 0 ? [0, 1, 2, 3].map((p) => (p === moon ? 0 : 26)) : [...s.taken];
  for (let p = 0; p < 4; p++) s.totals[p] += scores[p];
  return { scores, moon };
}

export const gameOver = (totals: number[], target: number) => totals.some((t) => t >= target);

// ------------------------------------------------------------------ AI

export type Level = 'easy' | 'medium' | 'hard';

export function aiPass(hand: PCard[], level: Level, rng: () => number = Math.random): PCard[] {
  if (level === 'easy') return shuffled(hand, rng).slice(0, 3);
  const count = (s: number) => hand.filter((c) => c.s === s).length;
  const spades = count(SPADES);
  const danger = (c: PCard) => {
    let v = rank(c);
    if (c.s === SPADES) v = c.r === 12 ? 40 : rank(c) >= 13 ? (spades <= 3 ? 30 : 8) : rank(c) / 3;
    if (c.s === HEARTS) v += 6;
    // Shedding a short suit makes a void.
    if (c.s !== SPADES && c.s !== HEARTS && count(c.s) <= 2) v += 7;
    return v;
  };
  return [...hand].sort((a, b) => danger(b) - danger(a)).slice(0, 3);
}

export function aiPlay(s: HState, p: number, level: Level, rng: () => number = Math.random): PCard {
  const legal = legalPlays(s, p);
  if (legal.length === 1 || level === 'easy') return legal[Math.floor(rng() * legal.length)];
  const queenOut = s.seen.some((id) => queenId(s) === id) || s.hands[p].some((c) => c.s === SPADES && c.r === 12);
  const hiFirst = (a: PCard, b: PCard) => rank(b) - rank(a);
  const loFirst = (a: PCard, b: PCard) => rank(a) - rank(b);
  if (!s.trick.length) {
    // Lead: lowest card of the suit with the most low cards; keep spades low if the queen is still out there.
    const opts = [...legal].sort((a, b) => {
      const pa = (a.s === SPADES && !queenOut && rank(a) >= 12 ? 20 : 0) + (a.s === HEARTS ? 4 : 0) + rank(a);
      const pb = (b.s === SPADES && !queenOut && rank(b) >= 12 ? 20 : 0) + (b.s === HEARTS ? 4 : 0) + rank(b);
      return pa - pb;
    });
    return opts[0];
  }
  const led = s.trick[0].c.s;
  const following = legal[0].s === led;
  const winCard = s.trick.filter((t) => t.c.s === led).sort((a, b) => rank(b.c) - rank(a.c))[0].c;
  const trickPts = s.trick.reduce((n, t) => n + points(t.c), 0);
  const last = s.trick.length === 3;
  if (following) {
    const under = legal.filter((c) => rank(c) < rank(winCard)).sort(hiFirst);
    if (led === SPADES) {
      // Never take the queen yourself; dump it if someone else is winning with a higher spade.
      const q = legal.find((c) => c.r === 12);
      if (q && rank(winCard) > 12) return q;
      if (under.length) return under.find((c) => c.r !== 12) ?? under[0];
    }
    if (under.length) return under[0];
    if (last && trickPts === 0) return [...legal].sort(hiFirst).find((c) => !(c.s === SPADES && c.r === 12)) ?? legal[0];
    // Must win anyway: win as cheaply as possible... or as high as possible to keep low cards for later.
    return [...legal].sort(level === 'hard' && trickPts === 0 && !last ? loFirst : hiFirst)[0];
  }
  // Can't follow: dump the worst card.
  const q = legal.find((c) => c.s === SPADES && c.r === 12);
  if (q) return q;
  if (!queenOut) {
    const bigSpade = legal.filter((c) => c.s === SPADES && rank(c) > 12).sort(hiFirst)[0];
    if (bigSpade) return bigSpade;
  }
  const hearts = legal.filter((c) => c.s === HEARTS).sort(hiFirst);
  if (hearts.length && (level !== 'hard' || !moonRisk(s, s.trick.length ? trickWinner(s.trick) : -1))) return hearts[0];
  return [...legal].sort(hiFirst)[0];
}

function queenId(s: HState): number {
  // Our deck ids are s*13 + (r-1) via makeDeck order.
  void s;
  return SPADES * 13 + 11;
}

/** True when one player may be shooting the moon (they hold all points so far, and plenty of them). */
function moonRisk(s: HState, winner: number): boolean {
  const total = s.taken.reduce((a, b) => a + b, 0);
  return winner >= 0 && total >= 14 && s.taken[winner] === total;
}
