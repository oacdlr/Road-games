/** Sudoku generator + solver using bitmasks. Grids are 81-length arrays, 0 = empty. */
export type Grid = number[];

const ROW = (i: number) => Math.floor(i / 9);
const COL = (i: number) => i % 9;
const BOX = (i: number) => Math.floor(ROW(i) / 3) * 3 + Math.floor(COL(i) / 3);

/** Indices sharing a row, column or box with i (excluding i). */
export const PEERS: number[][] = Array.from({ length: 81 }, (_, i) => {
  const s = new Set<number>();
  for (let j = 0; j < 81; j++) if (j !== i && (ROW(j) === ROW(i) || COL(j) === COL(i) || BOX(j) === BOX(i))) s.add(j);
  return [...s];
});

/** Count solutions up to `limit`, optionally writing the first solution into `out`. */
export function countSolutions(grid: Grid, limit = 2, out?: Grid, rng?: () => number): number {
  const g = grid.slice();
  const rows = Array(9).fill(0);
  const cols = Array(9).fill(0);
  const boxes = Array(9).fill(0);
  for (let i = 0; i < 81; i++) {
    const v = g[i];
    if (!v) continue;
    const bit = 1 << v;
    if (rows[ROW(i)] & bit || cols[COL(i)] & bit || boxes[BOX(i)] & bit) return 0;
    rows[ROW(i)] |= bit;
    cols[COL(i)] |= bit;
    boxes[BOX(i)] |= bit;
  }
  let found = 0;
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  function solve(): boolean {
    // Pick the empty cell with the fewest candidates.
    let best = -1;
    let bestMask = 0;
    let bestCount = 10;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      const used = rows[ROW(i)] | cols[COL(i)] | boxes[BOX(i)];
      let c = 0;
      for (let d = 1; d <= 9; d++) if (!(used & (1 << d))) c++;
      if (c < bestCount) {
        bestCount = c;
        best = i;
        bestMask = used;
        if (c <= 1) break;
      }
    }
    if (best === -1) {
      found++;
      if (out && found === 1) for (let i = 0; i < 81; i++) out[i] = g[i];
      return found >= limit;
    }
    if (bestCount === 0) return false;
    const order = rng ? digits.slice().sort(() => rng() - 0.5) : digits;
    for (const d of order) {
      const bit = 1 << d;
      if (bestMask & bit) continue;
      g[best] = d;
      rows[ROW(best)] |= bit;
      cols[COL(best)] |= bit;
      boxes[BOX(best)] |= bit;
      if (solve()) return true;
      g[best] = 0;
      rows[ROW(best)] &= ~bit;
      cols[COL(best)] &= ~bit;
      boxes[BOX(best)] &= ~bit;
    }
    return false;
  }
  solve();
  return found;
}

export function solve(grid: Grid): Grid | null {
  const out = Array(81).fill(0);
  return countSolutions(grid, 1, out) ? out : null;
}

export const LEVELS = {
  easy: { clues: 40, label: 'Easy' },
  medium: { clues: 32, label: 'Medium' },
  hard: { clues: 27, label: 'Hard' },
  expert: { clues: 23, label: 'Expert' },
} as const;
export type Level = keyof typeof LEVELS;

/** Generate a puzzle with a unique solution and about `clues` givens. */
export function generate(level: Level, rng: () => number = Math.random): { puzzle: Grid; solution: Grid } {
  const solution = Array(81).fill(0);
  countSolutions(Array(81).fill(0), 1, solution, rng);
  const puzzle = solution.slice();
  const order = Array.from({ length: 81 }, (_, i) => i).sort(() => rng() - 0.5);
  let filled = 81;
  const target = LEVELS[level].clues;
  for (const i of order) {
    if (filled <= target) break;
    const keep = puzzle[i];
    puzzle[i] = 0;
    if (countSolutions(puzzle, 2) !== 1) puzzle[i] = keep;
    else filled--;
  }
  return { puzzle, solution };
}

/** Cells that conflict with another cell holding the same value. */
export function conflicts(grid: Grid): Set<number> {
  const out = new Set<number>();
  for (let i = 0; i < 81; i++) {
    if (!grid[i]) continue;
    for (const p of PEERS[i]) if (grid[p] === grid[i]) out.add(i);
  }
  return out;
}

export const isSolved = (grid: Grid, solution: Grid) => grid.every((v, i) => v === solution[i]);
