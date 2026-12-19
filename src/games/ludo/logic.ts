/**
 * Ludo rules. Token progress: -1 in base, 0..50 main track (relative to own start),
 * 51..55 home column, 56 home (finished).
 */
export const FINISH = 56;
export const START = [0, 13, 26, 39]; // absolute track index of each colour's start
export const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const COLORS = ['red', 'green', 'yellow', 'blue'] as const;

export interface LState {
  seats: number[]; // colours in play, in turn order
  kinds: ('human' | 'ai')[]; // per seat
  tokens: number[][]; // per colour (index 0..3), 4 progress values
  turn: number; // index into seats
  dice: number | null;
  sixes: number;
  winner: number | null; // colour
  level: string;
}

export function newLudo(players: number, kinds: ('human' | 'ai')[], level: string): LState {
  const seats = players === 2 ? [0, 2] : players === 3 ? [0, 1, 2] : [0, 1, 2, 3];
  return { seats, kinds, tokens: [0, 1, 2, 3].map(() => [-1, -1, -1, -1]), turn: 0, dice: null, sixes: 0, winner: null, level };
}

export const absIndex = (color: number, p: number) => (START[color] + p) % 52;
export const onTrack = (p: number) => p >= 0 && p <= 50;

export function canMove(s: LState, color: number, t: number, roll: number): boolean {
  const p = s.tokens[color][t];
  if (p === FINISH) return false;
  if (p === -1) return roll === 6;
  return p + roll <= FINISH;
}

export const movable = (s: LState, color: number, roll: number) => [0, 1, 2, 3].filter((t) => canMove(s, color, t, roll));

export interface MoveResult {
  from: number;
  to: number;
  captured: { color: number; token: number }[];
  finished: boolean;
  extraTurn: boolean;
}

/** Apply a move (mutates). Does not advance the turn. */
export function moveToken(s: LState, color: number, t: number, roll: number): MoveResult {
  const from = s.tokens[color][t];
  const to = from === -1 ? 0 : from + roll;
  s.tokens[color][t] = to;
  const captured: MoveResult['captured'] = [];
  if (onTrack(to)) {
    const a = absIndex(color, to);
    if (!SAFE.has(a)) {
      for (const c of s.seats) {
        if (c === color) continue;
        s.tokens[c].forEach((op, i) => {
          if (onTrack(op) && absIndex(c, op) === a) {
            s.tokens[c][i] = -1;
            captured.push({ color: c, token: i });
          }
        });
      }
    }
  }
  const finished = to === FINISH;
  if (s.tokens[color].every((p) => p === FINISH)) s.winner = color;
  return { from, to, captured, finished, extraTurn: roll === 6 || captured.length > 0 || finished };
}

/** Advance to the next seat (or the same seat on an extra turn). */
export function endTurn(s: LState, extra: boolean): void {
  s.dice = null;
  if (extra && s.winner === null && s.sixes < 3) return;
  s.sixes = 0;
  s.turn = (s.turn + 1) % s.seats.length;
}

/** Roll for the current seat. Three sixes in a row forfeits the turn. */
export function roll(s: LState, rng: () => number = Math.random): number {
  const d = 1 + Math.floor(rng() * 6);
  s.dice = d;
  if (d === 6) s.sixes++;
  return d;
}

/** Opponent tokens that could hit absolute square `a` next turn (1–6 behind it). */
function threatsTo(s: LState, color: number, a: number): number {
  if (SAFE.has(a)) return 0;
  let n = 0;
  for (const c of s.seats) {
    if (c === color) continue;
    for (const op of s.tokens[c]) {
      if (!onTrack(op)) continue;
      const d = (a - absIndex(c, op) + 52) % 52;
      if (d >= 1 && d <= 6) n++;
    }
  }
  return n;
}

export function aiPick(s: LState, color: number, r: number, rng: () => number = Math.random): number {
  const opts = movable(s, color, r);
  if (opts.length <= 1 || s.level === 'easy') return opts[Math.floor(rng() * opts.length)] ?? -1;
  const score = (t: number) => {
    const p = s.tokens[color][t];
    const to = p === -1 ? 0 : p + r;
    let v = to / 4;
    if (p === -1) v += 30;
    if (to === FINISH) v += 45;
    if (p <= 50 && to > 50) v += 20; // into the safe home column
    if (onTrack(to)) {
      const a = absIndex(color, to);
      if (!SAFE.has(a)) {
        for (const c of s.seats) if (c !== color) for (const op of s.tokens[c]) if (onTrack(op) && absIndex(c, op) === a) v += 60;
      } else v += 12;
      v -= threatsTo(s, color, a) * 18;
    }
    if (onTrack(p)) v += threatsTo(s, color, absIndex(color, p)) * 14; // escape danger
    return v + (s.level === 'medium' ? rng() * 20 : rng());
  };
  return opts.sort((a, b) => score(b) - score(a))[0];
}

// ---------------------------------------------------------------- board geometry (15×15)
const TRACK: [number, number][] = [];
{
  const push = (cells: [number, number][]) => TRACK.push(...cells);
  const range = (a: number, b: number) => (a <= b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : Array.from({ length: a - b + 1 }, (_, i) => a - i));
  push(range(1, 5).map((c) => [6, c]));
  push(range(5, 0).map((r) => [r, 6]));
  push([[0, 7], [0, 8]]);
  push(range(1, 5).map((r) => [r, 8]));
  push(range(9, 14).map((c) => [6, c]));
  push([[7, 14], [8, 14]]);
  push(range(13, 9).map((c) => [8, c]));
  push(range(9, 14).map((r) => [r, 8]));
  push([[14, 7], [14, 6]]);
  push(range(13, 9).map((r) => [r, 6]));
  push(range(5, 0).map((c) => [8, c]));
  push([[7, 0], [6, 0]]);
}
export { TRACK };

const HOME_COL: [number, number][][] = [
  [1, 2, 3, 4, 5].map((c) => [7, c] as [number, number]),
  [1, 2, 3, 4, 5].map((r) => [r, 7] as [number, number]),
  [13, 12, 11, 10, 9].map((c) => [7, c] as [number, number]),
  [13, 12, 11, 10, 9].map((r) => [r, 7] as [number, number]),
];
export { HOME_COL };
const BASE_ORIGIN: [number, number][] = [[0, 0], [0, 9], [9, 9], [9, 0]];
const FINISH_POS: [number, number][] = [[7, 6.1], [6.1, 7], [7, 7.9], [7.9, 7]];

/** Cell coordinates (row, col; fractional allowed) of a token's centre. */
export function tokenCell(color: number, t: number, p: number): [number, number] {
  if (p === -1) {
    const [r0, c0] = BASE_ORIGIN[color];
    return [r0 + (t < 2 ? 2 : 4), c0 + (t % 2 === 0 ? 2 : 4)];
  }
  if (p === FINISH) return FINISH_POS[color].map((x) => x + 0.5) as [number, number];
  if (p > 50) {
    const [r, c] = HOME_COL[color][p - 51];
    return [r + 0.5, c + 0.5];
  }
  const [r, c] = TRACK[absIndex(color, p)];
  return [r + 0.5, c + 0.5];
}
