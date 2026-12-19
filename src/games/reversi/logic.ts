import { negamax, type SearchGame } from '../../core/ai/minimax';

export type Disc = 0 | 1 | 2; // 1 = dark (moves first), 2 = light
export interface RState {
  cells: Disc[]; // 64
  turn: 1 | 2;
}
const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

export function newReversi(): RState {
  const cells: Disc[] = Array(64).fill(0);
  cells[27] = 2;
  cells[28] = 1;
  cells[35] = 1;
  cells[36] = 2;
  return { cells, turn: 1 };
}

const opp = (p: 1 | 2): 1 | 2 => (p === 1 ? 2 : 1);

/** Squares flipped if `p` plays at `i` (empty array = illegal). */
export function flipsFor(cells: Disc[], i: number, p: 1 | 2): number[] {
  if (cells[i]) return [];
  const out: number[] = [];
  const r0 = i >> 3;
  const c0 = i & 7;
  for (const [dr, dc] of DIRS) {
    const line: number[] = [];
    let r = r0 + dr;
    let c = c0 + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8 && cells[r * 8 + c] === opp(p)) {
      line.push(r * 8 + c);
      r += dr;
      c += dc;
    }
    if (line.length && r >= 0 && r < 8 && c >= 0 && c < 8 && cells[r * 8 + c] === p) out.push(...line);
  }
  return out;
}

export function legalMoves(s: RState, p: 1 | 2 = s.turn): number[] {
  const out: number[] = [];
  for (let i = 0; i < 64; i++) if (!s.cells[i] && flipsFor(s.cells, i, p).length) out.push(i);
  return out;
}

/** Plays a move (or a pass with m = -1). Hands the turn back automatically if the opponent must pass. */
export function playMove(s: RState, m: number): RState {
  const cells = s.cells.slice();
  if (m >= 0) {
    const f = flipsFor(cells, m, s.turn);
    cells[m] = s.turn;
    for (const x of f) cells[x] = s.turn;
  }
  const next: RState = { cells, turn: opp(s.turn) };
  if (!legalMoves(next).length && legalMoves(next, s.turn).length) next.turn = s.turn;
  return next;
}

export const isOver = (s: RState) => !legalMoves(s, 1).length && !legalMoves(s, 2).length;
export const count = (s: RState, p: 1 | 2) => s.cells.filter((x) => x === p).length;

const W = [
  120, -20, 20, 5, 5, 20, -20, 120,
  -20, -40, -5, -5, -5, -5, -40, -20,
  20, -5, 15, 3, 3, 15, -5, 20,
  5, -5, 3, 3, 3, 3, -5, 5,
  5, -5, 3, 3, 3, 3, -5, 5,
  20, -5, 15, 3, 3, 15, -5, 20,
  -20, -40, -5, -5, -5, -5, -40, -20,
  120, -20, 20, 5, 5, 20, -20, 120,
];

export function evaluate(s: RState): number {
  const me = s.turn;
  const them = opp(me);
  if (isOver(s)) {
    const d = count(s, me) - count(s, them);
    return d > 0 ? 10000 + d : d < 0 ? -10000 + d : 0;
  }
  let pos = 0;
  for (let i = 0; i < 64; i++) {
    let w = W[i];
    // Squares next to a taken corner are no longer dangerous.
    if (w < 0) {
      const corner = [0, 7, 56, 63].find((c) => Math.abs((c >> 3) - (i >> 3)) <= 1 && Math.abs((c & 7) - (i & 7)) <= 1);
      if (corner !== undefined && s.cells[corner]) w = 5;
    }
    if (s.cells[i] === me) pos += w;
    else if (s.cells[i] === them) pos -= w;
  }
  const mob = legalMoves(s, me).length - legalMoves(s, them).length;
  return pos + mob * 8;
}

const game: SearchGame<RState, number> = {
  moves: (s) => {
    if (isOver(s)) return [];
    const m = legalMoves(s);
    return m.length ? m : [-1];
  },
  apply: (s, m) => {
    const before = s.turn;
    const n = playMove(s, m);
    // negamax assumes alternating turns: if the opponent must pass, let them play an explicit pass (-1).
    if (n.turn === before && !isOver(n)) return { cells: n.cells, turn: opp(before) };
    return n;
  },
  isTerminal: isOver,
  evaluate,
  orderScore: (_s, m) => (m >= 0 ? W[m] : -999),
};

export function aiMove(s: RState, level: string, rng: () => number = Math.random): number {
  const moves = legalMoves(s);
  if (!moves.length) return -1;
  if (level === 'easy' && rng() < 0.4) return moves[Math.floor(rng() * moves.length)];
  const empties = s.cells.filter((x) => !x).length;
  let depth = level === 'easy' ? 1 : level === 'medium' ? 3 : 5;
  if (level === 'hard' && empties <= 10) depth = 10; // solve the endgame
  return negamax(game, s, depth, { rng, deadline: performance.now() + 1800 }).move ?? moves[0];
}
