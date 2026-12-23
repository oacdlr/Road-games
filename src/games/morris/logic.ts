/** Nine Men's Morris. 24 points on three rings: index = ring * 8 + k (k clockwise from top-left). */
import { negamax, type SearchGame } from '../../core/ai/minimax';

export interface MState {
  board: number[]; // 0 empty, 1, 2
  turn: 1 | 2;
  hand: [number, number]; // pieces still to place
  quiet: number; // plies since the last capture
}

export interface MMove {
  from: number; // -1 = place from hand
  to: number;
  remove: number; // -1 = no capture
}

/** Grid coordinates (0..6) for drawing. */
export const COORDS: [number, number][] = [];
{
  for (let r = 0; r < 3; r++) {
    const a = r;
    const b = 6 - r;
    const m = 3;
    COORDS.push([a, a], [m, a], [b, a], [b, m], [b, b], [m, b], [a, b], [a, m]);
  }
}

export const ADJ: number[][] = Array.from({ length: 24 }, () => []);
for (let r = 0; r < 3; r++)
  for (let k = 0; k < 8; k++) {
    const i = r * 8 + k;
    ADJ[i].push(r * 8 + ((k + 1) % 8), r * 8 + ((k + 7) % 8));
    if (k % 2 === 1) {
      if (r > 0) ADJ[i].push((r - 1) * 8 + k);
      if (r < 2) ADJ[i].push((r + 1) * 8 + k);
    }
  }

export const MILLS: number[][] = [];
for (let r = 0; r < 3; r++) for (const k of [0, 2, 4, 6]) MILLS.push([r * 8 + k, r * 8 + k + 1, r * 8 + ((k + 2) % 8)]);
for (const k of [1, 3, 5, 7]) MILLS.push([k, 8 + k, 16 + k]);

export const MILLS_OF: number[][][] = Array.from({ length: 24 }, (_, i) => MILLS.filter((m) => m.includes(i)));

export function newGame(): MState {
  return { board: new Array(24).fill(0), turn: 1, hand: [9, 9], quiet: 0 };
}

export const count = (s: MState, p: 1 | 2) => s.board.filter((v) => v === p).length;
export const total = (s: MState, p: 1 | 2) => count(s, p) + s.hand[p - 1];
export const inMill = (board: number[], i: number) => board[i] !== 0 && MILLS_OF[i].some((m) => m.every((j) => board[j] === board[i]));

/** Points the opponent of p may remove after p closes a mill. */
export function removable(board: number[], p: 1 | 2): number[] {
  const opp = p === 1 ? 2 : 1;
  const theirs = board.map((v, i) => (v === opp ? i : -1)).filter((i) => i >= 0);
  const free = theirs.filter((i) => !inMill(board, i));
  return free.length ? free : theirs;
}

export const phase = (s: MState, p: 1 | 2): 'place' | 'move' | 'fly' => (s.hand[p - 1] > 0 ? 'place' : count(s, p) === 3 ? 'fly' : 'move');

/** Piece movements without the capture part. */
export function stepMoves(s: MState): { from: number; to: number }[] {
  const p = s.turn;
  const ph = phase(s, p);
  const out: { from: number; to: number }[] = [];
  if (ph === 'place') {
    for (let i = 0; i < 24; i++) if (!s.board[i]) out.push({ from: -1, to: i });
    return out;
  }
  for (let i = 0; i < 24; i++) {
    if (s.board[i] !== p) continue;
    const targets = ph === 'fly' ? s.board.map((v, j) => (v ? -1 : j)).filter((j) => j >= 0) : ADJ[i].filter((j) => !s.board[j]);
    for (const j of targets) out.push({ from: i, to: j });
  }
  return out;
}

/** Does moving/placing to `to` close a mill? */
export function closesMill(s: MState, from: number, to: number): boolean {
  const b = [...s.board];
  if (from >= 0) b[from] = 0;
  b[to] = s.turn;
  return MILLS_OF[to].some((m) => m.every((j) => b[j] === s.turn));
}

export function legalMoves(s: MState): MMove[] {
  const out: MMove[] = [];
  for (const { from, to } of stepMoves(s)) {
    if (closesMill(s, from, to)) {
      const b = [...s.board];
      if (from >= 0) b[from] = 0;
      b[to] = s.turn;
      for (const r of removable(b, s.turn)) out.push({ from, to, remove: r });
    } else out.push({ from, to, remove: -1 });
  }
  return out;
}

export function apply(s: MState, m: MMove): MState {
  const board = [...s.board];
  const hand: [number, number] = [...s.hand];
  if (m.from < 0) hand[s.turn - 1]--;
  else board[m.from] = 0;
  board[m.to] = s.turn;
  if (m.remove >= 0) board[m.remove] = 0;
  return { board, hand, turn: s.turn === 1 ? 2 : 1, quiet: m.remove >= 0 ? 0 : s.quiet + 1 };
}

/** Winner (or 0 = draw), null while playing. The side to move loses if it has <3 pieces or no moves. */
export function result(s: MState): 0 | 1 | 2 | null {
  const p = s.turn;
  const opp = p === 1 ? 2 : 1;
  if (total(s, p) < 3) return opp;
  if (total(s, opp) < 3) return p;
  if (!stepMoves(s).length) return opp;
  if (s.quiet >= 100) return 0;
  return null;
}

function evaluate(s: MState): number {
  const r = result(s);
  const p = s.turn;
  const opp = p === 1 ? 2 : 1;
  if (r != null) return r === 0 ? 0 : r === p ? 10000 : -10000;
  let v = (total(s, p) - total(s, opp)) * 100;
  // Mills and two-in-a-row with an empty third (open mills).
  for (const m of MILLS) {
    let mine = 0;
    let theirs = 0;
    let empty = 0;
    for (const j of m) {
      if (s.board[j] === p) mine++;
      else if (s.board[j] === opp) theirs++;
      else empty++;
    }
    if (mine === 3) v += 12;
    if (theirs === 3) v -= 12;
    if (mine === 2 && empty === 1) v += 9;
    if (theirs === 2 && empty === 1) v -= 11;
  }
  // Mobility in the moving phase.
  if (!s.hand[0] && !s.hand[1]) {
    const mob = (q: 1 | 2) => s.board.reduce((n, v, i) => n + (v === q ? ADJ[i].filter((j) => !s.board[j]).length : 0), 0);
    v += (mob(p) - mob(opp)) * 3;
  }
  return v;
}

const GAME: SearchGame<MState, MMove> = {
  moves: (s) => (result(s) != null ? [] : legalMoves(s)),
  apply,
  isTerminal: (s) => result(s) != null,
  evaluate,
  orderScore: (_s, m) => (m.remove >= 0 ? 10 : 0),
};

export type Level = 'easy' | 'medium' | 'hard';

export function aiMove(s: MState, level: Level, rng: () => number = Math.random): MMove {
  const moves = legalMoves(s);
  if (level === 'easy') {
    if (rng() < 0.35) return moves[Math.floor(rng() * moves.length)];
    return negamax(GAME, s, 1, { rng }).move ?? moves[0];
  }
  const depth = level === 'medium' ? 3 : 6;
  const deadline = performance.now() + (level === 'medium' ? 500 : 1500);
  let best = negamax(GAME, s, Math.min(2, depth), { rng }).move ?? moves[0];
  for (let d = 3; d <= depth; d++) {
    const r = negamax(GAME, s, d, { rng, deadline });
    if (performance.now() > deadline) break;
    if (r.move) best = r.move;
  }
  return best;
}
