/** Match-3 rules: swaps, match groups, special gems, cascades. Board is N×N, row-major. */

export const N = 8;
export const KINDS = 6;

export type Special = '' | 'h' | 'v' | 'bomb' | 'rainbow';

export interface Gem {
  id: number;
  /** Color 0..KINDS-1, or -1 for a rainbow gem. */
  k: number;
  sp: Special;
}

export type Board = (Gem | null)[];

export interface Step {
  /** Gem ids removed in this step. */
  cleared: number[];
  /** Specials created this step (already on the board). */
  created: number[];
  /** Board after gravity + refill. */
  board: Board;
  /** For new gems: how many rows above the board they fall from. */
  dropFrom: Record<number, number>;
  points: number;
}

export interface Ctx {
  rng: () => number;
  nextId: number;
}

const rc = (i: number) => [Math.floor(i / N), i % N] as const;
export const adjacentCells = (a: number, b: number) => {
  const [ar, ac] = rc(a);
  const [br, bc] = rc(b);
  return Math.abs(ar - br) + Math.abs(ac - bc) === 1;
};

const gem = (c: Ctx, k: number, sp: Special = ''): Gem => ({ id: c.nextId++, k, sp });

interface Group {
  cells: number[];
  k: number;
  special: Special;
}

/** Find match groups (runs of 3+, merged when they share cells so L/T shapes become one group). */
export function findGroups(b: Board): Group[] {
  const runs: { cells: number[]; dir: 'h' | 'v' }[] = [];
  const same = (i: number, j: number) => b[i] && b[j] && b[i]!.k >= 0 && b[i]!.k === b[j]!.k;
  for (let r = 0; r < N; r++) {
    let start = 0;
    for (let c = 1; c <= N; c++) {
      if (c < N && same(r * N + c, r * N + c - 1)) continue;
      if (c - start >= 3) runs.push({ cells: Array.from({ length: c - start }, (_, k) => r * N + start + k), dir: 'h' });
      start = c;
    }
  }
  for (let c = 0; c < N; c++) {
    let start = 0;
    for (let r = 1; r <= N; r++) {
      if (r < N && same(r * N + c, (r - 1) * N + c)) continue;
      if (r - start >= 3) runs.push({ cells: Array.from({ length: r - start }, (_, k) => (start + k) * N + c), dir: 'v' });
      start = r;
    }
  }
  // Union runs sharing a cell.
  const parent = runs.map((_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const owner = new Map<number, number>();
  runs.forEach((run, i) =>
    run.cells.forEach((cell) => {
      const o = owner.get(cell);
      if (o != null) parent[find(i)] = find(o);
      else owner.set(cell, i);
    }),
  );
  const groups = new Map<number, { cells: Set<number>; runs: typeof runs }>();
  runs.forEach((run, i) => {
    const g = groups.get(find(i)) ?? { cells: new Set<number>(), runs: [] };
    run.cells.forEach((c) => g.cells.add(c));
    g.runs.push(run);
    groups.set(find(i), g);
  });
  return [...groups.values()].map((g) => {
    const longest = Math.max(...g.runs.map((r) => r.cells.length));
    const dirs = new Set(g.runs.map((r) => r.dir));
    let special: Special = '';
    if (longest >= 5) special = 'rainbow';
    else if (dirs.size === 2) special = 'bomb';
    else if (longest === 4) special = g.runs[0].dir; // a horizontal four makes a row-clearing gem
    const cells = [...g.cells];
    return { cells, k: b[cells[0]]!.k, special };
  });
}

/** Clear cells, triggering any specials caught in the blast. Returns all cleared cell indexes. */
export function blast(b: Board, start: Iterable<number>, rng: () => number): Set<number> {
  const out = new Set<number>();
  const queue = [...start];
  while (queue.length) {
    const i = queue.pop()!;
    if (out.has(i) || !b[i]) continue;
    out.add(i);
    const g = b[i]!;
    const [r, c] = rc(i);
    if (g.sp === 'h') for (let x = 0; x < N; x++) queue.push(r * N + x);
    if (g.sp === 'v') for (let y = 0; y < N; y++) queue.push(y * N + c);
    if (g.sp === 'bomb')
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr >= 0 && cc >= 0 && rr < N && cc < N) queue.push(rr * N + cc);
        }
    if (g.sp === 'rainbow') {
      const kinds = [...new Set(b.filter((x) => x && x.k >= 0).map((x) => x!.k))];
      const k = kinds[Math.floor(rng() * kinds.length)];
      b.forEach((x, j) => x && x.k === k && queue.push(j));
    }
  }
  return out;
}

/** Gravity + refill. Mutates b; returns drop distances for new gems. */
export function settle(b: Board, c: Ctx): Record<number, number> {
  const dropFrom: Record<number, number> = {};
  for (let col = 0; col < N; col++) {
    const stack: Gem[] = [];
    for (let r = N - 1; r >= 0; r--) if (b[r * N + col]) stack.push(b[r * N + col]!);
    const missing = N - stack.length;
    for (let r = N - 1, k = 0; r >= 0; r--, k++) {
      if (k < stack.length) b[r * N + col] = stack[k];
      else {
        const g = gem(c, Math.floor(c.rng() * KINDS));
        dropFrom[g.id] = missing;
        b[r * N + col] = g;
      }
    }
  }
  return dropFrom;
}

/** Resolve matches until the board is stable. `focus` = swapped cells (where specials appear). */
export function cascade(b: Board, c: Ctx, focus: number[] = []): Step[] {
  const steps: Step[] = [];
  let combo = 1;
  for (let guard = 0; guard < 50; guard++) {
    const groups = findGroups(b);
    if (!groups.length) break;
    const toClear = new Set<number>();
    const makes: { at: number; k: number; sp: Special }[] = [];
    for (const g of groups) {
      g.cells.forEach((x) => toClear.add(x));
      if (g.special) {
        const at = g.cells.find((x) => focus.includes(x)) ?? g.cells[Math.floor(g.cells.length / 2)];
        makes.push({ at, k: g.special === 'rainbow' ? -1 : g.k, sp: g.special });
      }
    }
    const cleared = blast(b, toClear, c.rng);
    const clearedIds = [...cleared].map((i) => b[i]!.id);
    for (const i of cleared) b[i] = null;
    const created: number[] = [];
    for (const m of makes) {
      const g = gem(c, m.k, m.sp);
      b[m.at] = g;
      created.push(g.id);
    }
    const points = cleared.size * 10 * combo + created.length * 30;
    const dropFrom = settle(b, c);
    steps.push({ cleared: clearedIds, created, board: [...b], dropFrom, points });
    combo++;
    focus = [];
  }
  return steps;
}

/**
 * Try swapping a and b. Returns the cascade steps (first step includes the swap's own effect),
 * or null when the swap is not allowed (board unchanged).
 */
export function trySwap(b: Board, a: number, d: number, c: Ctx): Step[] | null {
  if (!adjacentCells(a, d) || !b[a] || !b[d]) return null;
  const ga = b[a]!;
  const gd = b[d]!;
  if (ga.sp === 'rainbow' || gd.sp === 'rainbow') {
    // Rainbow: clears every gem of the other gem's color (two rainbows clear the board).
    const other = ga.sp === 'rainbow' ? gd : ga;
    const start: number[] = [a, d];
    b.forEach((x, i) => x && (other.sp === 'rainbow' || x.k === other.k) && start.push(i));
    const cleared = blast(b, start, c.rng);
    const ids = [...cleared].map((i) => b[i]!.id);
    for (const i of cleared) b[i] = null;
    const dropFrom = settle(b, c);
    const first: Step = { cleared: ids, created: [], board: [...b], dropFrom, points: cleared.size * 15 };
    return [first, ...cascade(b, c)];
  }
  b[a] = gd;
  b[d] = ga;
  if (!findGroups(b).length) {
    b[a] = ga;
    b[d] = gd;
    return null;
  }
  return cascade(b, c, [a, d]);
}

/** A valid swap if one exists. */
export function findMove(b: Board): [number, number] | null {
  for (let i = 0; i < N * N; i++) {
    if (b[i]?.sp === 'rainbow') return [i, i % N < N - 1 ? i + 1 : i - 1];
    for (const j of [i + 1, i + N]) {
      if (j >= N * N || (j === i + 1 && i % N === N - 1)) continue;
      const t = b[i];
      b[i] = b[j];
      b[j] = t;
      const ok = findGroups(b).length > 0;
      b[j] = b[i];
      b[i] = t;
      if (ok) return [i, j];
    }
  }
  return null;
}

/** A fresh board with no matches and at least one move. */
export function newBoard(c: Ctx): Board {
  for (;;) {
    const b: Board = [];
    for (let i = 0; i < N * N; i++) {
      const [r, col] = rc(i);
      let k: number;
      do k = Math.floor(c.rng() * KINDS);
      while ((col >= 2 && b[i - 1]!.k === k && b[i - 2]!.k === k) || (r >= 2 && b[i - N]!.k === k && b[i - 2 * N]!.k === k));
      b.push(gem(c, k));
    }
    if (findMove(b)) return b;
  }
}

/** Shuffle colors in place (keeping specials) until there are no matches and a move exists. */
export function reshuffle(b: Board, c: Ctx): void {
  for (let t = 0; t < 200; t++) {
    const gems = b.filter(Boolean) as Gem[];
    for (let i = gems.length - 1; i > 0; i--) {
      const j = Math.floor(c.rng() * (i + 1));
      [gems[i], gems[j]] = [gems[j], gems[i]];
    }
    let k = 0;
    for (let i = 0; i < b.length; i++) if (b[i]) b[i] = gems[k++];
    if (!findGroups(b).length && findMove(b)) return;
  }
  const fresh = newBoard(c);
  for (let i = 0; i < b.length; i++) b[i] = fresh[i];
}
