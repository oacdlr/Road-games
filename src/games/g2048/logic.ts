export type Dir = 'up' | 'down' | 'left' | 'right';
export interface Tile {
  id: number;
  v: number;
  r: number;
  c: number;
}
export interface Board {
  size: number;
  tiles: Tile[];
  score: number;
  nextId: number;
}
export interface MoveResult {
  board: Board;
  moved: boolean;
  gained: number;
  /** Tiles absorbed into a merge: animate them to (r,c) then remove. */
  absorbed: Tile[];
  mergedIds: number[];
}

export function emptyBoard(size = 4): Board {
  return { size, tiles: [], score: 0, nextId: 1 };
}

export function emptyCells(b: Board): [number, number][] {
  const taken = new Set(b.tiles.map((t) => t.r * b.size + t.c));
  const out: [number, number][] = [];
  for (let r = 0; r < b.size; r++) for (let c = 0; c < b.size; c++) if (!taken.has(r * b.size + c)) out.push([r, c]);
  return out;
}

export function spawn(b: Board, rng: () => number = Math.random): { board: Board; tile: Tile | null } {
  const cells = emptyCells(b);
  if (!cells.length) return { board: b, tile: null };
  const [r, c] = cells[Math.floor(rng() * cells.length)];
  const tile: Tile = { id: b.nextId, v: rng() < 0.9 ? 2 : 4, r, c };
  return { board: { ...b, tiles: [...b.tiles, tile], nextId: b.nextId + 1 }, tile };
}

export function move(b: Board, dir: Dir): MoveResult {
  const n = b.size;
  const grid: (Tile | null)[][] = Array.from({ length: n }, () => Array(n).fill(null));
  for (const t of b.tiles) grid[t.r][t.c] = t;
  const out: Tile[] = [];
  const absorbed: Tile[] = [];
  const mergedIds: number[] = [];
  let gained = 0;
  let moved = false;

  for (let line = 0; line < n; line++) {
    // Cells of this line, ordered from the edge we're moving toward.
    const coords: [number, number][] = [];
    for (let k = 0; k < n; k++) {
      if (dir === 'left') coords.push([line, k]);
      else if (dir === 'right') coords.push([line, n - 1 - k]);
      else if (dir === 'up') coords.push([k, line]);
      else coords.push([n - 1 - k, line]);
    }
    const items = coords.map(([r, c]) => grid[r][c]).filter((t): t is Tile => !!t);
    let pos = 0;
    let last: Tile | null = null;
    let lastMerged = false;
    for (const t of items) {
      if (last && !lastMerged && last.v === t.v) {
        last.v *= 2;
        gained += last.v;
        mergedIds.push(last.id);
        absorbed.push({ ...t, r: last.r, c: last.c });
        lastMerged = true;
        moved = true;
        continue;
      }
      const [r, c] = coords[pos++];
      if (r !== t.r || c !== t.c) moved = true;
      last = { ...t, r, c };
      lastMerged = false;
      out.push(last);
    }
  }
  return { board: { ...b, tiles: out, score: b.score + gained }, moved, gained, absorbed, mergedIds };
}

export function canMove(b: Board): boolean {
  if (b.tiles.length < b.size * b.size) return true;
  return (['up', 'down', 'left', 'right'] as Dir[]).some((d) => move(b, d).moved);
}

export const maxTile = (b: Board) => b.tiles.reduce((m, t) => Math.max(m, t.v), 0);
