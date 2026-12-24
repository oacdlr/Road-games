/** Tile Match: stacked tile-matching solitaire. Positions use half-tile units; a tile covers 2×2 units. */

export interface Pos {
  x: number;
  y: number;
  z: number;
}

export interface Tile extends Pos {
  id: number;
  face: number;
}

interface LayerDef {
  rows: string[];
  /** Offset in half-tile units. */
  ox: number;
  oy: number;
}

export interface LayoutDef {
  id: string;
  name: string;
  layers: LayerDef[];
}

const rect = (w: number, hh: number) => Array.from({ length: hh }, () => '#'.repeat(w));

export const LAYOUTS: LayoutDef[] = [
  {
    id: 'tower',
    name: '🗼 Tower',
    layers: [
      { rows: rect(6, 9), ox: 0, oy: 0 },
      { rows: rect(4, 7), ox: 2, oy: 2 },
      { rows: rect(2, 5), ox: 4, oy: 4 },
      { rows: rect(1, 2), ox: 5, oy: 7 },
    ],
  },
  {
    id: 'diamond',
    name: '💎 Diamond',
    layers: [
      { rows: ['..##..', '.####.', '######', '######', '######', '######', '######', '######', '.####.', '..##..'], ox: 0, oy: 0 },
      { rows: ['.##.', '####', '####', '####', '####', '####', '.##.'], ox: 2, oy: 3 },
      { rows: ['##', '##', '##', '##'], ox: 4, oy: 6 },
      { rows: ['#'], ox: 5, oy: 9 },
    ],
  },
  {
    id: 'twin',
    name: '🏰 Twin Keeps',
    layers: [
      { rows: ['###.###', '###.###', '###.###', '#######', '#######', '#######', '###.###', '###.###', '###.###', '#######'], ox: 0, oy: 0 },
      { rows: ['##...##', '##...##', '#######', '#######', '##...##', '##...##'], ox: 0, oy: 2 },
      { rows: ['#...#', '#...#', '#####', '#...#'], ox: 2, oy: 4 },
    ],
  },
  {
    id: 'steps',
    name: '🪜 Steps',
    layers: [
      { rows: ['####', '#####', '######', '######', '######', '######', '######', '#####', '####', '###'], ox: 0, oy: 0 },
      { rows: ['###', '####', '#####', '#####', '#####', '####', '###'], ox: 1, oy: 3 },
      { rows: ['##', '###', '###', '##'], ox: 2, oy: 6 },
    ],
  },
];

export function positions(def: LayoutDef): Pos[] {
  const out: Pos[] = [];
  def.layers.forEach((L, z) => {
    L.rows.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) if (row[c] === '#') out.push({ x: L.ox + c * 2, y: L.oy + r * 2, z });
    });
  });
  if (out.length % 2) out.pop();
  return out;
}

export const overlaps = (a: Pos, b: Pos) => Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;

export function isFree(t: Pos, all: Pos[]): boolean {
  let left = false;
  let right = false;
  for (const o of all) {
    if (o === t) continue;
    if (o.z === t.z + 1 && overlaps(o, t)) return false;
    if (o.z === t.z && Math.abs(o.y - t.y) < 2) {
      if (o.x === t.x - 2) left = true;
      if (o.x === t.x + 2) right = true;
    }
  }
  return !(left && right);
}

/**
 * Assign faces by playing the layout forward: repeatedly take two random free tiles and give them the same face.
 * The order of removal is then a guaranteed solution.
 */
export function assignFaces(pos: Pos[], kinds: number, rng: () => number): number[] | null {
  for (let attempt = 0; attempt < 200; attempt++) {
    const faces = new Array(pos.length).fill(-1);
    let remaining = pos.map((p, i) => ({ ...p, i }));
    // Shuffle face order so every kind appears in pairs.
    const pairFaces: number[] = [];
    for (let k = 0; k < pos.length / 2; k++) pairFaces.push(k % kinds);
    for (let i = pairFaces.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pairFaces[i], pairFaces[j]] = [pairFaces[j], pairFaces[i]];
    }
    let ok = true;
    for (const f of pairFaces) {
      const free = remaining.filter((t) => isFree(t, remaining));
      if (free.length < 2) {
        ok = false;
        break;
      }
      // Prefer picking from different areas/heights so the deal isn't trivially top-down.
      const a = free[Math.floor(rng() * free.length)];
      const rest = free.filter((t) => t !== a);
      const b = rest[Math.floor(rng() * rest.length)];
      faces[a.i] = f;
      faces[b.i] = f;
      remaining = remaining.filter((t) => t !== a && t !== b);
    }
    if (ok) return faces;
  }
  return null;
}

export function deal(layout: LayoutDef, kinds: number, rng: () => number): Tile[] {
  const pos = positions(layout);
  const faces = assignFaces(pos, kinds, rng);
  if (!faces) throw new Error('could not deal');
  return pos.map((p, i) => ({ ...p, id: i, face: faces[i] }));
}

export function freeTiles(tiles: Tile[]): Tile[] {
  return tiles.filter((t) => isFree(t, tiles));
}

/** A matching pair of free tiles, or null when stuck. */
export function findPair(tiles: Tile[]): [Tile, Tile] | null {
  const free = freeTiles(tiles);
  const byFace = new Map<number, Tile>();
  for (const t of free) {
    const o = byFace.get(t.face);
    if (o) return [o, t];
    byFace.set(t.face, t);
  }
  return null;
}

export function countMoves(tiles: Tile[]): number {
  const counts = new Map<number, number>();
  for (const t of freeTiles(tiles)) counts.set(t.face, (counts.get(t.face) ?? 0) + 1);
  let n = 0;
  for (const c of counts.values()) n += (c * (c - 1)) / 2;
  return n;
}

/** Reshuffle the faces of the remaining tiles into a solvable arrangement. */
export function reshuffle(tiles: Tile[], rng: () => number): Tile[] {
  const faces = tiles.map((t) => t.face);
  const pairsByFace = new Map<number, number>();
  for (const f of faces) pairsByFace.set(f, (pairsByFace.get(f) ?? 0) + 1);
  const facePairs: number[] = [];
  for (const [f, n] of pairsByFace) for (let k = 0; k < n / 2; k++) facePairs.push(f);
  for (let i = facePairs.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [facePairs[i], facePairs[j]] = [facePairs[j], facePairs[i]];
  }
  // Unique group id per pair, so we know which tiles must share a face.
  const groups = assignFaces(tiles, tiles.length / 2, rng);
  if (!groups) return tiles;
  return tiles.map((t, i) => ({ ...t, face: facePairs[groups[i]] }));
}
