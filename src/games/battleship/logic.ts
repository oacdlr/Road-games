export const SIZE = 10;
export const FLEET = [
  { id: 'carrier', name: 'Carrier', len: 5 },
  { id: 'battleship', name: 'Battleship', len: 4 },
  { id: 'cruiser', name: 'Cruiser', len: 3 },
  { id: 'sub', name: 'Submarine', len: 3 },
  { id: 'destroyer', name: 'Destroyer', len: 2 },
] as const;

export interface Ship {
  id: string;
  len: number;
  r: number;
  c: number;
  horiz: boolean;
}

/** 0 = untouched, 1 = miss, 2 = hit. Indexed r*SIZE+c. */
export type Shots = number[];
export type ShotResult = 'miss' | 'hit' | 'sunk' | 'repeat';

export const key = (r: number, c: number) => r * SIZE + c;
export const inBounds = (r: number, c: number) => r >= 0 && c >= 0 && r < SIZE && c < SIZE;

export function shipCells(s: Pick<Ship, 'r' | 'c' | 'len' | 'horiz'>): [number, number][] {
  return Array.from({ length: s.len }, (_, i) => (s.horiz ? [s.r, s.c + i] : [s.r + i, s.c]) as [number, number]);
}

/** Valid if in bounds and not overlapping other ships (ships may touch). */
export function canPlace(ships: Ship[], cand: Ship): boolean {
  const occupied = new Set(ships.filter((s) => s.id !== cand.id).flatMap((s) => shipCells(s).map(([r, c]) => key(r, c))));
  return shipCells(cand).every(([r, c]) => inBounds(r, c) && !occupied.has(key(r, c)));
}

export function randomFleet(rng: () => number = Math.random): Ship[] {
  for (;;) {
    const ships: Ship[] = [];
    let ok = true;
    for (const f of FLEET) {
      let placed = false;
      for (let tries = 0; tries < 200 && !placed; tries++) {
        const horiz = rng() < 0.5;
        const s: Ship = { id: f.id, len: f.len, horiz, r: Math.floor(rng() * (horiz ? SIZE : SIZE - f.len + 1)), c: Math.floor(rng() * (horiz ? SIZE - f.len + 1 : SIZE)) };
        if (canPlace(ships, s)) {
          ships.push(s);
          placed = true;
        }
      }
      if (!placed) ok = false;
    }
    if (ok) return ships;
  }
}

export const emptyShots = (): Shots => Array(SIZE * SIZE).fill(0);

export function shipAt(ships: Ship[], r: number, c: number): Ship | undefined {
  return ships.find((s) => shipCells(s).some(([rr, cc]) => rr === r && cc === c));
}

export const isSunk = (s: Ship, shots: Shots) => shipCells(s).every(([r, c]) => shots[key(r, c)] === 2);

/** Mutates `shots`. */
export function fire(ships: Ship[], shots: Shots, r: number, c: number): { result: ShotResult; ship?: Ship } {
  const k = key(r, c);
  if (shots[k]) return { result: 'repeat' };
  const ship = shipAt(ships, r, c);
  if (!ship) {
    shots[k] = 1;
    return { result: 'miss' };
  }
  shots[k] = 2;
  return { result: isSunk(ship, shots) ? 'sunk' : 'hit', ship };
}

export const allSunk = (ships: Ship[], shots: Shots) => ships.every((s) => isSunk(s, shots));

// ---------------------------------------------------------------- AI

export type Level = 'easy' | 'medium' | 'hard';

/**
 * Stateless AI: everything it needs is what a human opponent would also know —
 * the shot grid, and which ships have been sunk (and where).
 */
export function aiShot(shots: Shots, sunk: Ship[], level: Level, rng: () => number = Math.random): [number, number] {
  const sunkCells = new Set(sunk.flatMap((s) => shipCells(s).map(([r, c]) => key(r, c))));
  const open: [number, number][] = [];
  const hits: [number, number][] = [];
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      const v = shots[key(r, c)];
      if (!v) open.push([r, c]);
      else if (v === 2 && !sunkCells.has(key(r, c))) hits.push([r, c]);
    }
  const randomOf = <T>(a: T[]) => a[Math.floor(rng() * a.length)];
  if (level === 'easy') {
    if (hits.length && rng() < 0.5) {
      const n = neighbors(hits, shots);
      if (n.length) return randomOf(n);
    }
    return randomOf(open);
  }
  if (level === 'medium') {
    if (hits.length) {
      const line = lineTargets(hits, shots);
      if (line.length) return randomOf(line);
      const n = neighbors(hits, shots);
      if (n.length) return randomOf(n);
    }
    const parity = open.filter(([r, c]) => (r + c) % 2 === 0);
    return randomOf(parity.length ? parity : open);
  }
  // hard: probability density over all placements of remaining ships.
  const remaining = FLEET.filter((f) => !sunk.some((s) => s.id === f.id)).map((f) => f.len);
  const heat = Array(SIZE * SIZE).fill(0);
  const hitSet = new Set(hits.map(([r, c]) => key(r, c)));
  for (const len of remaining) {
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++)
        for (const horiz of [true, false]) {
          const cells = shipCells({ r, c, len, horiz });
          if (!cells.every(([rr, cc]) => inBounds(rr, cc) && shots[key(rr, cc)] !== 1 && !sunkCells.has(key(rr, cc)))) continue;
          const covered = cells.filter(([rr, cc]) => hitSet.has(key(rr, cc))).length;
          if (hits.length && !covered) continue;
          const w = hits.length ? Math.pow(30, covered) : 1;
          for (const [rr, cc] of cells) if (!shots[key(rr, cc)]) heat[key(rr, cc)] += w;
        }
  }
  let best = -1;
  let cands: [number, number][] = [];
  for (const [r, c] of open) {
    const v = heat[key(r, c)];
    if (v > best) {
      best = v;
      cands = [[r, c]];
    } else if (v === best) cands.push([r, c]);
  }
  return randomOf(cands.length ? cands : open);
}

function neighbors(hits: [number, number][], shots: Shots): [number, number][] {
  const out: [number, number][] = [];
  for (const [r, c] of hits)
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr;
      const cc = c + dc;
      if (inBounds(rr, cc) && !shots[key(rr, cc)]) out.push([rr, cc]);
    }
  return out;
}

/** If two or more hits are lined up, extend that line at either end. */
function lineTargets(hits: [number, number][], shots: Shots): [number, number][] {
  const set = new Set(hits.map(([r, c]) => key(r, c)));
  const out: [number, number][] = [];
  for (const [r, c] of hits) {
    for (const [dr, dc] of [[0, 1], [1, 0]]) {
      if (!set.has(key(r + dr, c + dc)) || !inBounds(r + dr, c + dc)) continue;
      // walk both directions
      let rr = r;
      let cc = c;
      while (inBounds(rr - dr, cc - dc) && set.has(key(rr - dr, cc - dc))) {
        rr -= dr;
        cc -= dc;
      }
      if (inBounds(rr - dr, cc - dc) && !shots[key(rr - dr, cc - dc)]) out.push([rr - dr, cc - dc]);
      rr = r;
      cc = c;
      while (inBounds(rr + dr, cc + dc) && set.has(key(rr + dr, cc + dc))) {
        rr += dr;
        cc += dc;
      }
      if (inBounds(rr + dr, cc + dc) && !shots[key(rr + dr, cc + dc)]) out.push([rr + dr, cc + dc]);
    }
  }
  return out;
}
