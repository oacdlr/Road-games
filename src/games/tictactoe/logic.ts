import { negamax, type SearchGame } from '../../core/ai/minimax';

export type Mark = 0 | 1 | 2; // 0 empty
export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

/** Winner of a 3×3 board (1/2), 3 for a full board draw, 0 if undecided. */
export function lineWinner(b: ArrayLike<number>): { w: Mark; line: number[] | null } {
  for (const l of LINES) {
    const v = b[l[0]];
    if ((v === 1 || v === 2) && v === b[l[1]] && v === b[l[2]]) return { w: v as Mark, line: l };
  }
  return { w: 0, line: null };
}
const full = (b: ArrayLike<number>) => Array.from(b).every((x) => x !== 0);

// ---------------------------------------------------------------- classic
export interface Classic {
  cells: Mark[];
  turn: 1 | 2;
}

const classicGame: SearchGame<Classic, number> = {
  moves: (s) => (lineWinner(s.cells).w ? [] : s.cells.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0)),
  apply: (s, m) => {
    const cells = s.cells.slice();
    cells[m] = s.turn;
    return { cells, turn: s.turn === 1 ? 2 : 1 };
  },
  isTerminal: (s) => !!lineWinner(s.cells).w || full(s.cells),
  evaluate: (s) => {
    const { w } = lineWinner(s.cells);
    const depth = s.cells.filter((x) => x).length;
    return w ? (w === s.turn ? 1 : -1) * (20 - depth) : 0;
  },
};

export function classicAi(s: Classic, level: string, rng: () => number = Math.random): number {
  const moves = classicGame.moves(s);
  const noise = level === 'easy' ? 0.55 : level === 'medium' ? 0.2 : 0;
  if (rng() < noise) return moves[Math.floor(rng() * moves.length)];
  return negamax(classicGame, s, 9, { rng }).move ?? moves[0];
}

// ---------------------------------------------------------------- ultimate
export interface Ultimate {
  cells: Mark[]; // 81, index = board*9 + cell
  boards: number[]; // 9 local results: 0 open, 1/2 won, 3 drawn
  next: number; // board you must play in, -1 = any
  turn: 1 | 2;
}

export const newUltimate = (): Ultimate => ({ cells: Array(81).fill(0), boards: Array(9).fill(0), next: -1, turn: 1 });

export function ultimateMoves(s: Ultimate): number[] {
  if (ultimateWinner(s)) return [];
  const out: number[] = [];
  for (let b = 0; b < 9; b++) {
    if (s.boards[b] !== 0) continue;
    if (s.next !== -1 && s.next !== b) continue;
    for (let c = 0; c < 9; c++) if (!s.cells[b * 9 + c]) out.push(b * 9 + c);
  }
  return out;
}

export function ultimatePlay(s: Ultimate, m: number): Ultimate {
  const cells = s.cells.slice();
  cells[m] = s.turn;
  const b = Math.floor(m / 9);
  const boards = s.boards.slice();
  const local = cells.slice(b * 9, b * 9 + 9);
  const lw = lineWinner(local).w;
  if (lw) boards[b] = lw;
  else if (full(local)) boards[b] = 3;
  const target = m % 9;
  return { cells, boards, next: boards[target] === 0 ? target : -1, turn: s.turn === 1 ? 2 : 1 };
}

/** 1/2 winner, 3 draw, 0 ongoing. */
export function ultimateWinner(s: Ultimate): number {
  const w = lineWinner(s.boards.map((x) => (x === 3 ? 0 : x))).w;
  if (w) return w;
  if (s.boards.every((x) => x !== 0)) {
    // All boards decided with no line: most boards wins, else draw.
    const a = s.boards.filter((x) => x === 1).length;
    const b = s.boards.filter((x) => x === 2).length;
    return a > b ? 1 : b > a ? 2 : 3;
  }
  return 0;
}

function lineScore(vals: number[], me: number): number {
  let score = 0;
  for (const l of LINES) {
    const a = l.map((i) => vals[i]);
    const mine = a.filter((x) => x === me).length;
    const theirs = a.filter((x) => x && x !== me && x !== 3).length;
    const blocked = a.includes(3);
    if (blocked) continue;
    if (mine && !theirs) score += mine === 2 ? 6 : 1;
    if (theirs && !mine) score -= theirs === 2 ? 6 : 1;
  }
  return score;
}

const ultimateGame: SearchGame<Ultimate, number> = {
  moves: ultimateMoves,
  apply: ultimatePlay,
  isTerminal: (s) => ultimateWinner(s) !== 0,
  evaluate: (s) => {
    const me = s.turn;
    const w = ultimateWinner(s);
    if (w === 3) return 0;
    if (w) return w === me ? 10000 : -10000;
    let score = lineScore(s.boards, me) * 25;
    for (let b = 0; b < 9; b++) {
      if (s.boards[b] === me) score += b === 4 ? 30 : 20;
      else if (s.boards[b] && s.boards[b] !== 3) score -= b === 4 ? 30 : 20;
      else if (!s.boards[b]) score += lineScore(s.cells.slice(b * 9, b * 9 + 9), me);
    }
    // Sending the opponent to a free choice is bad.
    if (s.next === -1) score -= 8;
    return score;
  },
  orderScore: (s, m) => {
    const c = m % 9;
    return (c === 4 ? 2 : c % 2 === 0 ? 1 : 0) - (s.boards[c] !== 0 ? 3 : 0);
  },
};

export function ultimateAi(s: Ultimate, level: string, rng: () => number = Math.random): number {
  const moves = ultimateMoves(s);
  if (level === 'easy' && rng() < 0.5) return moves[Math.floor(rng() * moves.length)];
  const depth = level === 'easy' ? 1 : level === 'medium' ? 3 : 5;
  return negamax(ultimateGame, s, depth, { rng, deadline: performance.now() + 1500 }).move ?? moves[0];
}
