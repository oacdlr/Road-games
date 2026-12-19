import { negamax, type SearchGame } from '../../core/ai/minimax';

/** 1 red man, 2 red king (red moves up, first); -1 black man, -2 black king. */
export type Piece = number;
export interface CState {
  cells: Piece[]; // 64, only dark squares ((r+c) odd) used
  turn: 1 | -1;
  /** Plies since the last capture or man move (draw at 80). */
  quiet: number;
}
export interface CMove {
  path: number[]; // start square then each landing square
  captures: number[];
}

export function newCheckers(): CState {
  const cells: Piece[] = Array(64).fill(0);
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 0) continue;
      if (r < 3) cells[r * 8 + c] = -1;
      else if (r > 4) cells[r * 8 + c] = 1;
    }
  return { cells, turn: 1, quiet: 0 };
}

const owner = (p: Piece) => Math.sign(p);
const dirsFor = (p: Piece): [number, number][] =>
  Math.abs(p) === 2 ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : p > 0 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];
const on = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;

function jumpsFrom(cells: Piece[], sq: number, piece: Piece, path: number[], caps: number[], out: CMove[]) {
  const r = sq >> 3;
  const c = sq & 7;
  let extended = false;
  for (const [dr, dc] of dirsFor(piece)) {
    const mr = r + dr, mc = c + dc, lr = r + 2 * dr, lc = c + 2 * dc;
    if (!on(lr, lc)) continue;
    const mid = mr * 8 + mc;
    const land = lr * 8 + lc;
    if (owner(cells[mid]) !== -owner(piece) || cells[land] !== 0 || caps.includes(mid)) continue;
    extended = true;
    const promotes = Math.abs(piece) === 1 && (piece > 0 ? lr === 0 : lr === 7);
    const next = cells.slice();
    next[sq] = 0;
    next[land] = piece;
    if (promotes) out.push({ path: [...path, land], captures: [...caps, mid] }); // promotion ends the turn
    else jumpsFrom(next, land, piece, [...path, land], [...caps, mid], out);
  }
  if (!extended && caps.length) out.push({ path, captures: caps });
}

export function legalMoves(s: CState): CMove[] {
  const jumps: CMove[] = [];
  const steps: CMove[] = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = s.cells[sq];
    if (owner(p) !== s.turn) continue;
    jumpsFrom(s.cells, sq, p, [sq], [], jumps);
    if (jumps.length) continue;
    const r = sq >> 3, c = sq & 7;
    for (const [dr, dc] of dirsFor(p)) {
      if (on(r + dr, c + dc) && s.cells[(r + dr) * 8 + c + dc] === 0) steps.push({ path: [sq, (r + dr) * 8 + c + dc], captures: [] });
    }
  }
  return jumps.length ? jumps : steps;
}

export function applyMove(s: CState, m: CMove): CState {
  const cells = s.cells.slice();
  const from = m.path[0];
  const to = m.path[m.path.length - 1];
  let p = cells[from];
  const wasMan = Math.abs(p) === 1;
  cells[from] = 0;
  for (const x of m.captures) cells[x] = 0;
  if (wasMan && (p > 0 ? to >> 3 === 0 : to >> 3 === 7)) p *= 2;
  cells[to] = p;
  return { cells, turn: s.turn === 1 ? -1 : 1, quiet: m.captures.length || wasMan ? 0 : s.quiet + 1 };
}

/** 1 / -1 winner, 0 draw, null ongoing. */
export function result(s: CState): 1 | -1 | 0 | null {
  if (!legalMoves(s).length) return s.turn === 1 ? -1 : 1;
  if (s.quiet >= 80) return 0;
  return null;
}

export function evaluate(s: CState): number {
  let score = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = s.cells[sq];
    if (!p) continue;
    const r = sq >> 3;
    const c = sq & 7;
    let v = Math.abs(p) === 2 ? 165 : 100;
    if (Math.abs(p) === 1) {
      const adv = p > 0 ? 7 - r : r;
      v += adv * 3;
      if ((p > 0 && r === 7) || (p < 0 && r === 0)) v += 8; // back row guard
    }
    if (c >= 2 && c <= 5 && r >= 2 && r <= 5) v += 4;
    score += owner(p) * v;
  }
  return score * s.turn;
}

const game: SearchGame<CState, CMove> = {
  moves: (s) => (s.quiet >= 80 ? [] : legalMoves(s)),
  apply: applyMove,
  isTerminal: (s) => result(s) !== null,
  evaluate: (s) => {
    const r = result(s);
    if (r === 0) return 0;
    if (r !== null) return r === s.turn ? 100000 : -100000;
    return evaluate(s);
  },
  orderScore: (_s, m) => m.captures.length * 10,
};

export function aiMove(s: CState, level: string, rng: () => number = Math.random): CMove | null {
  const moves = legalMoves(s);
  if (!moves.length) return null;
  if (moves.length === 1) return moves[0];
  if (level === 'easy' && rng() < 0.35) return moves[Math.floor(rng() * moves.length)];
  const depth = level === 'easy' ? 2 : level === 'medium' ? 4 : 8;
  return negamax(game, s, depth, { rng, deadline: performance.now() + 1500 }).move ?? moves[0];
}
