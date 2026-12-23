/** Dots & Boxes rules and AI. Edges are numbered horizontals first, then verticals. */

export interface DBState {
  rows: number; // boxes
  cols: number;
  /** 0 = undrawn, 1/2 = drawn by player. */
  edges: number[];
  /** 0 = open, 1/2 = owner. */
  boxes: number[];
  turn: 1 | 2;
  score: [number, number];
}

export const hCount = (s: { rows: number; cols: number }) => (s.rows + 1) * s.cols;
export const edgeCount = (s: { rows: number; cols: number }) => hCount(s) + s.rows * (s.cols + 1);
export const H = (s: { cols: number }, r: number, c: number) => r * s.cols + c;
export const V = (s: { rows: number; cols: number }, r: number, c: number) => hCount(s) + r * (s.cols + 1) + c;

export function newGame(rows: number, cols: number): DBState {
  const s = { rows, cols };
  return { rows, cols, edges: new Array(edgeCount(s)).fill(0), boxes: new Array(rows * cols).fill(0), turn: 1, score: [0, 0] };
}

export function boxEdges(s: DBState, b: number): [number, number, number, number] {
  const r = Math.floor(b / s.cols);
  const c = b % s.cols;
  return [H(s, r, c), H(s, r + 1, c), V(s, r, c), V(s, r, c + 1)];
}

/** Boxes on either side of an edge. */
export function edgeBoxes(s: DBState, e: number): number[] {
  const hc = hCount(s);
  const out: number[] = [];
  if (e < hc) {
    const r = Math.floor(e / s.cols);
    const c = e % s.cols;
    if (r > 0) out.push((r - 1) * s.cols + c);
    if (r < s.rows) out.push(r * s.cols + c);
  } else {
    const k = e - hc;
    const r = Math.floor(k / (s.cols + 1));
    const c = k % (s.cols + 1);
    if (c > 0) out.push(r * s.cols + c - 1);
    if (c < s.cols) out.push(r * s.cols + c);
  }
  return out;
}

export const sides = (s: DBState, b: number) => boxEdges(s, b).filter((e) => s.edges[e]).length;
export const freeEdges = (s: DBState) => s.edges.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);

export function clone(s: DBState): DBState {
  return { ...s, edges: [...s.edges], boxes: [...s.boxes], score: [...s.score] as [number, number] };
}

/** Draw an edge. Returns the boxes completed (the same player moves again if any). */
export function play(s: DBState, e: number): number[] {
  if (s.edges[e]) throw new Error('edge taken');
  s.edges[e] = s.turn;
  const done: number[] = [];
  for (const b of edgeBoxes(s, e)) {
    if (sides(s, b) === 4 && !s.boxes[b]) {
      s.boxes[b] = s.turn;
      s.score[s.turn - 1]++;
      done.push(b);
    }
  }
  if (!done.length) s.turn = s.turn === 1 ? 2 : 1;
  return done;
}

export const isOver = (s: DBState) => s.boxes.every((b) => b);

export function winner(s: DBState): 0 | 1 | 2 {
  return s.score[0] > s.score[1] ? 1 : s.score[1] > s.score[0] ? 2 : 0;
}

export const completes = (s: DBState, e: number) => edgeBoxes(s, e).some((b) => sides(s, b) === 3);
/** A safe edge neither completes a box nor gives one away (no box reaches 3 sides). */
export const isSafe = (s: DBState, e: number) => edgeBoxes(s, e).every((b) => sides(s, b) < 2);

/** How many boxes the opponent could grab in a row after we draw `e`. */
export function giveaway(s: DBState, e: number): number {
  const t = clone(s);
  play(t, e);
  let n = 0;
  for (;;) {
    const cap = freeEdges(t).find((x) => completes(t, x));
    if (cap == null) break;
    n += play(t, cap).length;
    if (n > 100) break;
  }
  return n;
}

export type Level = 'easy' | 'medium' | 'hard';

export function aiMove(s: DBState, level: Level, rng: () => number = Math.random): number {
  const free = freeEdges(s);
  const pick = <T,>(a: T[]) => a[Math.floor(rng() * a.length)];
  const caps = free.filter((e) => completes(s, e));
  const safe = free.filter((e) => isSafe(s, e) && !completes(s, e));
  if (level === 'easy') {
    if (caps.length && rng() < 0.75) return pick(caps);
    if (safe.length && rng() < 0.6) return pick(safe);
    return pick(free);
  }
  if (caps.length) {
    if (level === 'hard') {
      const dd = doubleDeal(s, caps);
      if (dd != null) return dd;
    }
    // Prefer captures that don't open new chains for the opponent: any capture is fine.
    return pick(caps);
  }
  if (safe.length) return pick(safe);
  // Forced to give something away: give the least.
  let best: number[] = [];
  let bestN = Infinity;
  for (const e of free) {
    const n = giveaway(s, e);
    if (n < bestN) {
      bestN = n;
      best = [e];
    } else if (n === bestN) best.push(e);
  }
  return pick(best);
}

/**
 * The "double-dealing" trick: at the end of a captured chain, leave the last two boxes
 * to the opponent so they must open the next long chain for us.
 */
export function doubleDeal(s: DBState, caps: number[]): number | null {
  if (caps.length !== 1) return null;
  const e = caps[0];
  // After all captures there must be no safe moves left (endgame) for this to pay off.
  const t = clone(s);
  // Grab everything except possibly the last two to inspect the structure.
  const a = edgeBoxes(t, e).find((b) => sides(t, b) === 3);
  if (a == null) return null;
  const others = edgeBoxes(t, e).filter((b) => b !== a);
  if (others.length !== 1) return null;
  const bx = others[0];
  if (t.boxes[bx] || sides(t, bx) !== 2) return null;
  const bFree = boxEdges(t, bx).filter((x) => !t.edges[x] && x !== e);
  if (bFree.length !== 1) return null;
  const e2 = bFree[0];
  const beyond = edgeBoxes(t, e2).filter((b) => b !== bx);
  if (beyond.length && sides(t, beyond[0]) >= 2 && !t.boxes[beyond[0]]) return null; // chain continues
  // What is left once these two boxes are gone?
  const u = clone(t);
  u.edges[e] = 1;
  u.edges[e2] = 1;
  const left = u.boxes.filter((b, i) => !b && i !== a && i !== bx).length;
  const safeLeft = freeEdges(u).some((x) => isSafe(u, x) && !completes(u, x));
  if (safeLeft || left < 3) return null;
  return e2;
}
