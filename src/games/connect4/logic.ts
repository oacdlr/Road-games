import { negamax, type SearchGame } from '../../core/ai/minimax';

export const ROWS = 6;
export const COLS = 7;
export type Cell = 0 | 1 | 2;
export interface C4State {
  cells: Cell[]; // row-major, row 0 = top
  turn: 1 | 2;
}

export const idx = (r: number, c: number) => r * COLS + c;
export const newState = (): C4State => ({ cells: Array(ROWS * COLS).fill(0), turn: 1 });

/** Row the disc lands in, or -1 when the column is full. */
export function dropRow(cells: Cell[], col: number): number {
  for (let r = ROWS - 1; r >= 0; r--) if (cells[idx(r, col)] === 0) return r;
  return -1;
}

export function play(s: C4State, col: number): C4State | null {
  const r = dropRow(s.cells, col);
  if (r < 0) return null;
  const cells = s.cells.slice();
  cells[idx(r, col)] = s.turn;
  return { cells, turn: s.turn === 1 ? 2 : 1 };
}

export const validCols = (s: C4State) => [3, 2, 4, 1, 5, 0, 6].filter((c) => s.cells[idx(0, c)] === 0);

const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

/** Returns the winner and the four winning cells, or null. */
export function winner(cells: Cell[]): { player: 1 | 2; line: number[] } | null {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = cells[idx(r, c)];
      if (!p) continue;
      for (const [dr, dc] of DIRS) {
        const line = [idx(r, c)];
        for (let k = 1; k < 4; k++) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS || cells[idx(rr, cc)] !== p) break;
          line.push(idx(rr, cc));
        }
        if (line.length === 4) return { player: p, line };
      }
    }
  }
  return null;
}

export const isFull = (cells: Cell[]) => cells.every((x) => x !== 0);

function scoreWindow(w: Cell[], me: Cell): number {
  const opp = me === 1 ? 2 : 1;
  const mine = w.filter((x) => x === me).length;
  const theirs = w.filter((x) => x === opp).length;
  const empty = 4 - mine - theirs;
  if (mine && theirs) return 0;
  if (mine === 3 && empty === 1) return 5;
  if (mine === 2 && empty === 2) return 2;
  if (theirs === 3 && empty === 1) return -4;
  if (theirs === 2 && empty === 2) return -1;
  return 0;
}

/** Heuristic for the side to move. */
export function evaluate(s: C4State): number {
  const w = winner(s.cells);
  const me = s.turn;
  if (w) return w.player === me ? 100000 : -100000;
  let score = 0;
  for (let r = 0; r < ROWS; r++) if (s.cells[idx(r, 3)] === me) score += 3;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      for (const [dr, dc] of DIRS) {
        const er = r + dr * 3;
        const ec = c + dc * 3;
        if (er < 0 || er >= ROWS || ec < 0 || ec >= COLS) continue;
        const win: Cell[] = [];
        for (let k = 0; k < 4; k++) win.push(s.cells[idx(r + dr * k, c + dc * k)]);
        score += scoreWindow(win, me);
      }
    }
  }
  return score;
}

const game: SearchGame<C4State, number> = {
  moves: (s) => (winner(s.cells) ? [] : validCols(s)),
  apply: (s, m) => play(s, m)!,
  isTerminal: (s) => !!winner(s.cells) || isFull(s.cells),
  evaluate: (s) => {
    const w = winner(s.cells);
    // Prefer faster wins / slower losses.
    const filled = s.cells.filter((x) => x).length;
    if (w) return (w.player === s.turn ? 1 : -1) * (100000 - filled);
    if (isFull(s.cells)) return 0;
    return evaluate(s);
  },
};

export const LEVELS = { easy: { depth: 2, noise: 0.35 }, medium: { depth: 4, noise: 0.08 }, hard: { depth: 8, noise: 0 } } as const;

export function aiMove(s: C4State, level: keyof typeof LEVELS, rng: () => number = Math.random): number {
  const { depth, noise } = LEVELS[level];
  const cols = validCols(s);
  // Always take an immediate win, and (above easy) always block an immediate loss.
  for (const c of cols) if (winner(play(s, c)!.cells)) return c;
  if (level !== 'easy') {
    const opp: C4State = { ...s, turn: s.turn === 1 ? 2 : 1 };
    for (const c of cols) if (winner(play(opp, c)!.cells)) return c;
  }
  if (rng() < noise) return cols[Math.floor(rng() * cols.length)];
  return negamax(game, s, depth, { rng, deadline: performance.now() + 2500 }).move ?? cols[0];
}
