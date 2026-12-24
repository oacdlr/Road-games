/** Pixel Logic (nonograms): generator + line solver that guarantees a unique, logic-solvable picture. */

/** Cell knowledge: -1 unknown, 0 empty, 1 filled. */
export type Cell = -1 | 0 | 1;

export function clues(line: number[]): number[] {
  const out: number[] = [];
  let run = 0;
  for (const v of line) {
    if (v === 1) run++;
    else if (run) {
      out.push(run);
      run = 0;
    }
  }
  if (run) out.push(run);
  return out.length ? out : [0];
}

/**
 * For one line: which cells are forced filled/empty given the clues and current knowledge.
 * Returns null if the line is contradictory.
 */
export function solveLine(cl: number[], known: Cell[]): Cell[] | null {
  const n = known.length;
  const blocks = cl[0] === 0 ? [] : cl;
  const k = blocks.length;
  // canFill[i] / canEmpty[i]: some valid arrangement has cell i filled / empty.
  const canFill = new Array(n).fill(false);
  const canEmpty = new Array(n).fill(false);
  // memo[pos][b] = can we place blocks b.. starting at pos.
  const memo = new Map<number, boolean>();
  const fits = (pos: number, len: number) => {
    if (pos + len > n) return false;
    for (let i = pos; i < pos + len; i++) if (known[i] === 0) return false;
    if (pos + len < n && known[pos + len] === 1) return false;
    return true;
  };
  const rec = (pos: number, b: number): boolean => {
    const key = pos * 64 + b;
    const m = memo.get(key);
    if (m !== undefined) return m;
    let ok = false;
    if (b === k) {
      ok = true;
      for (let i = pos; i < n; i++) if (known[i] === 1) ok = false;
      memo.set(key, ok);
      return ok;
    }
    for (let p = pos; p + blocks[b] <= n; p++) {
      if (fits(p, blocks[b]) && rec(Math.min(n, p + blocks[b] + 1), b + 1)) ok = true;
      if (known[p] === 1) break; // can't skip a filled cell
    }
    memo.set(key, ok);
    return ok;
  };
  if (!rec(0, 0)) return null;
  // Second pass: mark which cells take which values in valid arrangements.
  const mark = (pos: number, b: number) => {
    if (b === k) {
      for (let i = pos; i < n; i++) canEmpty[i] = true;
      return;
    }
    for (let p = pos; p + blocks[b] <= n; p++) {
      const next = Math.min(n, p + blocks[b] + 1);
      if (fits(p, blocks[b]) && rec(next, b + 1)) {
        for (let i = pos; i < p; i++) canEmpty[i] = true;
        for (let i = p; i < p + blocks[b]; i++) canFill[i] = true;
        if (p + blocks[b] < n) canEmpty[p + blocks[b]] = true;
        markOnce(next, b + 1);
      }
      if (known[p] === 1) break;
    }
  };
  const done = new Set<number>();
  const markOnce = (pos: number, b: number) => {
    const key = pos * 64 + b;
    if (done.has(key)) return;
    done.add(key);
    mark(pos, b);
  };
  markOnce(0, 0);
  return known.map((v, i) => (v !== -1 ? v : canFill[i] && !canEmpty[i] ? 1 : !canFill[i] && canEmpty[i] ? 0 : -1)) as Cell[];
}

export interface Puzzle {
  w: number;
  h: number;
  sol: number[]; // row-major 0/1
  rows: number[][];
  cols: number[][];
}

export function makePuzzle(sol: number[], w: number, h: number): Puzzle {
  const rows = Array.from({ length: h }, (_, r) => clues(sol.slice(r * w, r * w + w)));
  const cols = Array.from({ length: w }, (_, c) => clues(Array.from({ length: h }, (_, r) => sol[r * w + c])));
  return { w, h, sol, rows, cols };
}

/** Run the line solver to a fixpoint. Returns the grid (cells may stay unknown). */
export function solve(p: Puzzle): Cell[] | null {
  const g: Cell[] = new Array(p.w * p.h).fill(-1);
  let changed = true;
  while (changed) {
    changed = false;
    for (let r = 0; r < p.h; r++) {
      const line = g.slice(r * p.w, r * p.w + p.w);
      const res = solveLine(p.rows[r], line);
      if (!res) return null;
      res.forEach((v, c) => {
        if (g[r * p.w + c] !== v) {
          g[r * p.w + c] = v;
          changed = true;
        }
      });
    }
    for (let c = 0; c < p.w; c++) {
      const line = Array.from({ length: p.h }, (_, r) => g[r * p.w + c]);
      const res = solveLine(p.cols[c], line);
      if (!res) return null;
      res.forEach((v, r) => {
        if (g[r * p.w + c] !== v) {
          g[r * p.w + c] = v;
          changed = true;
        }
      });
    }
  }
  return g;
}

export const isLogicSolvable = (p: Puzzle) => {
  const g = solve(p);
  return !!g && g.every((v) => v !== -1);
};

/** Random blobby picture, retried until line logic alone solves it. */
export function generate(w: number, h: number, rng: () => number): Puzzle {
  for (let attempt = 0; attempt < 400; attempt++) {
    let g = Array.from({ length: w * h }, () => (rng() < 0.56 ? 1 : 0));
    // One smoothing pass makes shapes instead of noise.
    g = g.map((v, i) => {
      const r = Math.floor(i / w);
      const c = i % w;
      let n = 0;
      let t = 0;
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= h || cc >= w) continue;
          t++;
          n += g[rr * w + cc];
        }
      return n * 2 > t ? 1 : n * 2 < t ? 0 : v;
    });
    if (g.every((v) => v === 0) || g.every((v) => v === 1)) continue;
    const p = makePuzzle(g, w, h);
    if (isLogicSolvable(p)) return p;
  }
  // Fallback that is always solvable: a framed diagonal.
  const g = Array.from({ length: w * h }, (_, i) => {
    const r = Math.floor(i / w);
    const c = i % w;
    return r === 0 || c === 0 || r === h - 1 || c === w - 1 || r === c ? 1 : 0;
  });
  return makePuzzle(g, w, h);
}

/** Is a line of the player's grid consistent with its clue (filled cells exactly)? */
export const lineDone = (cl: number[], line: number[]) => clues(line.map((v) => (v === 1 ? 1 : 0))).join(',') === cl.join(',');

export function isSolved(p: Puzzle, grid: number[]): boolean {
  for (let r = 0; r < p.h; r++) if (!lineDone(p.rows[r], grid.slice(r * p.w, r * p.w + p.w))) return false;
  for (let c = 0; c < p.w; c++) if (!lineDone(p.cols[c], Array.from({ length: p.h }, (_, r) => grid[r * p.w + c]))) return false;
  return true;
}

/** Seed for a calendar day (local date). */
export function daySeed(d = new Date()): number {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
