/** Pipe Link: connect same-colored dots with non-crossing pipes that fill the whole grid. */

export interface Level {
  n: number;
  /** Endpoints per color: [cellA, cellB]. */
  dots: [number, number][];
  /** One full solution (path per color), used for hints. */
  solution: number[][];
}

export const neighbors = (n: number, i: number): number[] => {
  const r = Math.floor(i / n);
  const c = i % n;
  const out: number[] = [];
  if (r > 0) out.push(i - n);
  if (r < n - 1) out.push(i + n);
  if (c > 0) out.push(i - 1);
  if (c < n - 1) out.push(i + 1);
  return out;
};

export const adjacent = (n: number, a: number, b: number) => neighbors(n, a).includes(b);

/** Random Hamiltonian path via "backbite" moves on a zig-zag start. */
export function hamiltonian(n: number, rng: () => number, steps = n * n * 40): number[] {
  let path: number[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) path.push(r * n + (r % 2 ? n - 1 - c : c));
  const pos = new Array(n * n);
  const reindex = () => path.forEach((v, i) => (pos[v] = i));
  reindex();
  for (let s = 0; s < steps; s++) {
    if (rng() < 0.5) {
      path.reverse();
      reindex();
    }
    const head = path[0];
    const opts = neighbors(n, head).filter((x) => x !== path[1]);
    const x = opts[Math.floor(rng() * opts.length)];
    const i = pos[x];
    // Connect head to x: reverse the prefix before x.
    const pre = path.slice(0, i).reverse();
    path = [...pre, ...path.slice(i)];
    for (let k = 0; k < i; k++) pos[path[k]] = k;
  }
  return path;
}

/** Cut a Hamiltonian path into `k` segments of at least 3 cells: each becomes one pipe. */
export function generate(n: number, rng: () => number): Level {
  const k = Math.max(3, Math.round(n * 1.1 - 1));
  for (let tries = 0; tries < 50; tries++) {
    const path = hamiltonian(n, rng);
    const total = path.length;
    // Random cut points with min length 3.
    const lens = new Array(k).fill(3);
    let left = total - 3 * k;
    while (left > 0) {
      lens[Math.floor(rng() * k)]++;
      left--;
    }
    const solution: number[][] = [];
    let at = 0;
    for (const L of lens) {
      solution.push(path.slice(at, at + L));
      at += L;
    }
    // Reject pipes whose ends touch (too trivial) when we can.
    const trivial = solution.filter((p) => adjacent(n, p[0], p[p.length - 1])).length;
    if (trivial > 1 && tries < 40) continue;
    shuffle(solution, rng);
    return { n, dots: solution.map((p) => [p[0], p[p.length - 1]]), solution };
  }
  throw new Error('unreachable');
}

function shuffle<T>(a: T[], rng: () => number) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
}

// ------------------------------------------------------------------ play state

export interface Board {
  level: Level;
  /** Current path for each color, starting at one of its dots (may be empty). */
  paths: number[][];
}

export const dotColor = (lv: Level, cell: number) => lv.dots.findIndex(([a, b]) => a === cell || b === cell);

export function owner(b: Board, cell: number): number {
  for (let c = 0; c < b.paths.length; c++) if (b.paths[c].includes(cell)) return c;
  return -1;
}

export const isConnected = (b: Board, c: number) => {
  const p = b.paths[c];
  const [a, z] = b.level.dots[c];
  return p.length >= 2 && ((p[0] === a && p[p.length - 1] === z) || (p[0] === z && p[p.length - 1] === a));
};

/** Start drawing from a cell: a dot (restarts that color) or the end/middle of an existing path (truncates). */
export function begin(b: Board, cell: number): number {
  const d = dotColor(b.level, cell);
  if (d >= 0) {
    b.paths[d] = [cell];
    return d;
  }
  const o = owner(b, cell);
  if (o >= 0) {
    const p = b.paths[o];
    b.paths[o] = p.slice(0, p.indexOf(cell) + 1);
    return o;
  }
  return -1;
}

/**
 * Extend color c's path into `cell` (must be adjacent to its end). Backtracking over itself truncates;
 * crossing another pipe cuts that pipe. Returns false when the move is not allowed.
 */
export function extend(b: Board, c: number, cell: number): boolean {
  const p = b.paths[c];
  if (!p.length) return false;
  const end = p[p.length - 1];
  if (cell === end) return true;
  const back = p.indexOf(cell);
  if (back >= 0) {
    b.paths[c] = p.slice(0, back + 1);
    return true;
  }
  if (!adjacent(b.level.n, end, cell)) return false;
  if (isConnected(b, c)) return false; // finished pipes stop at their dot
  const d = dotColor(b.level, cell);
  if (d >= 0 && d !== c) return false;
  const o = owner(b, cell);
  if (o >= 0 && o !== c) {
    const op = b.paths[o];
    b.paths[o] = op.slice(0, op.indexOf(cell));
  }
  // Reaching our own starting dot again (the other end is fine).
  if (d === c && cell === p[0]) return false;
  p.push(cell);
  return true;
}

export function filled(b: Board): number {
  const n = b.level.n;
  const seen = new Set<number>();
  for (const p of b.paths) for (const x of p) seen.add(x);
  for (const [a, z] of b.level.dots) {
    seen.add(a);
    seen.add(z);
  }
  return seen.size / (n * n);
}

export const connectedCount = (b: Board) => b.paths.filter((_, c) => isConnected(b, c)).length;
export const isSolved = (b: Board) => connectedCount(b) === b.level.dots.length && filled(b) === 1;

export const emptyBoard = (level: Level): Board => ({ level, paths: level.dots.map(() => []) });
