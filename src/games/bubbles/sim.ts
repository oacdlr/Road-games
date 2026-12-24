/** Bubble shooter: hex grid (odd/even offset rows), trajectories with wall bounces, pops and drops. */

export const W = 360;
export const COLS = 9;
export const D = W / COLS; // bubble diameter
export const R = D / 2;
export const RH = D * 0.866; // row height
export const ROWS = 13; // bubble reaching this row = game over
export const H = R + ROWS * RH + 90; // field height incl. shooter area
export const SHOOTER = { x: W / 2, y: H - 46 };
export const COLORS = ['#ef476f', '#ffd166', '#06d6a0', '#3a86ff', '#9b5de5', '#ff8c42'];

export interface BState {
  /** grid[r][c] = color index or -1. Indented rows only use COLS-1 cells. */
  grid: number[][];
  /** Flips each time a row is pushed in from the top. */
  parity: number;
  current: number;
  next: number;
  score: number;
  shots: number;
  /** Shots left before the ceiling drops a new row. */
  untilPush: number;
  level: number;
  colors: number;
  over: boolean;
}

export const indented = (s: Pick<BState, 'parity'>, r: number) => (r + s.parity) % 2 === 1;
export const rowLen = (s: Pick<BState, 'parity'>, r: number) => (indented(s, r) ? COLS - 1 : COLS);

export function center(s: Pick<BState, 'parity'>, r: number, c: number): [number, number] {
  return [R + c * D + (indented(s, r) ? R : 0), R + r * RH];
}

export function neighbors(s: Pick<BState, 'parity'>, r: number, c: number): [number, number][] {
  const out: [number, number][] = [
    [r, c - 1],
    [r, c + 1],
  ];
  const d = indented(s, r) ? [0, 1] : [-1, 0];
  for (const dr of [-1, 1]) for (const dc of d) out.push([r + dr, c + dc]);
  return out.filter(([rr, cc]) => rr >= 0 && rr < ROWS + 2 && cc >= 0 && cc < rowLen(s, rr));
}

const get = (s: BState, r: number, c: number) => s.grid[r]?.[c] ?? -1;

function ensureRows(s: BState, n: number) {
  while (s.grid.length < n) s.grid.push(new Array(rowLen(s, s.grid.length)).fill(-1));
}

export function colorsPresent(s: BState): number[] {
  const set = new Set<number>();
  for (const row of s.grid) for (const v of row) if (v >= 0) set.add(v);
  return [...set];
}

function pickColor(s: BState, rng: () => number): number {
  const present = colorsPresent(s);
  const pool = present.length ? present : Array.from({ length: s.colors }, (_, i) => i);
  return pool[Math.floor(rng() * pool.length)];
}

export function newLevel(level: number, rng: () => number, score = 0): BState {
  const colors = Math.min(COLORS.length, 3 + Math.floor((level - 1) / 2));
  const rows = Math.min(9, 4 + Math.floor(level / 2));
  const s: BState = { grid: [], parity: 0, current: 0, next: 0, score, shots: 0, untilPush: pushEvery(level), level, colors, over: false };
  ensureRows(s, rows);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < rowLen(s, r); c++) {
      // Clumpy colors: often copy a neighbour above/left.
      const nb = neighbors(s, r, c).filter(([rr, cc]) => (rr < r || (rr === r && cc < c)) && get(s, rr, cc) >= 0);
      s.grid[r][c] = nb.length && rng() < 0.45 ? get(s, ...nb[Math.floor(rng() * nb.length)]) : Math.floor(rng() * colors);
    }
  s.current = pickColor(s, rng);
  s.next = pickColor(s, rng);
  return s;
}

export const pushEvery = (level: number) => Math.max(4, 8 - Math.floor(level / 2));

/** Path of a shot: polyline points ending where the bubble stops, plus the cell it snaps to. */
export function trace(s: BState, angle: number): { path: [number, number][]; cell: [number, number] } {
  let x = SHOOTER.x;
  let y = SHOOTER.y;
  const dx0 = Math.cos(angle);
  const dy0 = Math.sin(angle);
  let dx = dx0;
  const dy = dy0;
  const path: [number, number][] = [[x, y]];
  const stepLen = 3;
  for (let i = 0; i < 2000; i++) {
    x += dx * stepLen;
    y += dy * stepLen;
    if (x < R) {
      x = R + (R - x);
      dx = Math.abs(dx);
      path.push([R, y]);
    } else if (x > W - R) {
      x = W - R - (x - (W - R));
      dx = -Math.abs(dx);
      path.push([W - R, y]);
    }
    if (y <= R) {
      y = R;
      break;
    }
    // Hit test against nearby bubbles.
    const r0 = Math.max(0, Math.floor((y - R) / RH) - 1);
    let hit = false;
    for (let r = r0; r <= r0 + 2 && r < s.grid.length; r++)
      for (let c = 0; c < rowLen(s, r); c++) {
        if (get(s, r, c) < 0) continue;
        const [cx, cy] = center(s, r, c);
        if ((cx - x) ** 2 + (cy - y) ** 2 < (D * 0.82) ** 2) hit = true;
      }
    if (hit) break;
  }
  path.push([x, y]);
  return { path, cell: snap(s, x, y) };
}

/** Nearest empty cell to a point (that is attached to the ceiling or a bubble). */
export function snap(s: BState, x: number, y: number): [number, number] {
  const rGuess = Math.max(0, Math.round((y - R) / RH));
  let best: [number, number] = [rGuess, 0];
  let bestD = Infinity;
  for (let r = Math.max(0, rGuess - 1); r <= rGuess + 1; r++) {
    for (let c = 0; c < rowLen(s, r); c++) {
      if (get(s, r, c) >= 0) continue;
      const attached = r === 0 || neighbors(s, r, c).some(([rr, cc]) => get(s, rr, cc) >= 0);
      if (!attached) continue;
      const [cx, cy] = center(s, r, c);
      const d = (cx - x) ** 2 + (cy - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = [r, c];
      }
    }
  }
  return best;
}

export interface ShotResult {
  placed: [number, number];
  popped: [number, number, number][]; // r, c, color
  dropped: [number, number, number][];
  pushed: boolean;
  cleared: boolean;
  points: number;
}

function cluster(s: BState, r: number, c: number): [number, number][] {
  const color = get(s, r, c);
  const seen = new Set<string>([`${r},${c}`]);
  const out: [number, number][] = [[r, c]];
  for (let i = 0; i < out.length; i++)
    for (const [rr, cc] of neighbors(s, ...out[i])) {
      const k = `${rr},${cc}`;
      if (!seen.has(k) && get(s, rr, cc) === color) {
        seen.add(k);
        out.push([rr, cc]);
      }
    }
  return out;
}

/** Bubbles no longer connected to the ceiling. */
export function floating(s: BState): [number, number][] {
  const seen = new Set<string>();
  const queue: [number, number][] = [];
  for (let c = 0; c < rowLen(s, 0); c++) if (get(s, 0, c) >= 0) queue.push([0, c]), seen.add(`0,${c}`);
  for (let i = 0; i < queue.length; i++)
    for (const [rr, cc] of neighbors(s, ...queue[i])) {
      const k = `${rr},${cc}`;
      if (!seen.has(k) && get(s, rr, cc) >= 0) {
        seen.add(k);
        queue.push([rr, cc]);
      }
    }
  const out: [number, number][] = [];
  s.grid.forEach((row, r) => row.forEach((v, c) => v >= 0 && !seen.has(`${r},${c}`) && out.push([r, c])));
  return out;
}

export const isEmpty = (s: BState) => s.grid.every((row) => row.every((v) => v < 0));

/** Push a new random row in from the top. */
export function pushRow(s: BState, rng: () => number) {
  s.parity ^= 1;
  const row = new Array(rowLen(s, 0)).fill(0).map(() => pickColorFromAll(s, rng));
  s.grid.unshift(row);
  // Row lengths change with parity: rebuild each row to its new length.
  for (let r = 1; r < s.grid.length; r++) {
    const want = rowLen(s, r);
    if (s.grid[r].length > want) s.grid[r] = s.grid[r].slice(0, want);
    while (s.grid[r].length < want) s.grid[r].push(-1);
  }
}

function pickColorFromAll(s: BState, rng: () => number) {
  const present = colorsPresent(s);
  const pool = present.length ? present : Array.from({ length: s.colors }, (_, i) => i);
  return pool[Math.floor(rng() * pool.length)];
}

export const lowestRow = (s: BState) => {
  for (let r = s.grid.length - 1; r >= 0; r--) if (s.grid[r].some((v) => v >= 0)) return r;
  return -1;
};

/** Place the current bubble at the traced cell and resolve. */
export function shoot(s: BState, angle: number, rng: () => number): ShotResult {
  const { cell } = trace(s, angle);
  const [r, c] = cell;
  ensureRows(s, r + 1);
  s.grid[r][c] = s.current;
  s.shots++;
  const res: ShotResult = { placed: cell, popped: [], dropped: [], pushed: false, cleared: false, points: 0 };
  const cl = cluster(s, r, c);
  if (cl.length >= 3) {
    for (const [rr, cc] of cl) {
      res.popped.push([rr, cc, s.grid[rr][cc]]);
      s.grid[rr][cc] = -1;
    }
    for (const [rr, cc] of floating(s)) {
      res.dropped.push([rr, cc, s.grid[rr][cc]]);
      s.grid[rr][cc] = -1;
    }
    res.points = res.popped.length * 10 + (res.dropped.length ? 20 * 2 ** Math.min(res.dropped.length, 10) : 0);
    s.score += res.points;
  } else {
    s.untilPush--;
    if (s.untilPush <= 0) {
      pushRow(s, rng);
      s.untilPush = pushEvery(s.level);
      res.pushed = true;
    }
  }
  while (s.grid.length && s.grid[s.grid.length - 1].every((v) => v < 0)) s.grid.pop();
  res.cleared = isEmpty(s);
  if (res.cleared) s.score += 500;
  if (lowestRow(s) >= ROWS) s.over = true;
  s.current = s.next;
  // Next bubble only uses colors still on the board.
  const present = colorsPresent(s);
  if (present.length && !present.includes(s.current)) s.current = present[Math.floor(rng() * present.length)];
  s.next = pickColor(s, rng);
  return res;
}

/** Clamp aim so shots always go upward. */
export const clampAngle = (a: number) => Math.max(-Math.PI + 0.12, Math.min(-0.12, a));
