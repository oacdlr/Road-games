/** Five in a Row (freestyle gomoku): five or more in a line wins. */

export interface GState {
  n: number;
  cells: number[]; // 0 empty, 1 black (first), 2 white
  turn: 1 | 2;
  moves: number[];
}

export const DIRS: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

export function newGame(n = 13): GState {
  return { n, cells: new Array(n * n).fill(0), turn: 1, moves: [] };
}

export function play(s: GState, i: number): GState {
  if (s.cells[i]) throw new Error('occupied');
  const cells = [...s.cells];
  cells[i] = s.turn;
  return { n: s.n, cells, turn: s.turn === 1 ? 2 : 1, moves: [...s.moves, i] };
}

/** The winning line through cell i (if the stone there makes 5+), else null. */
export function lineAt(s: GState, i: number): number[] | null {
  const p = s.cells[i];
  if (!p) return null;
  const n = s.n;
  const r0 = Math.floor(i / n);
  const c0 = i % n;
  for (const [dr, dc] of DIRS) {
    const line = [i];
    for (const sgn of [1, -1]) {
      let r = r0 + dr * sgn;
      let c = c0 + dc * sgn;
      while (r >= 0 && r < n && c >= 0 && c < n && s.cells[r * n + c] === p) {
        line.push(r * n + c);
        r += dr * sgn;
        c += dc * sgn;
      }
    }
    if (line.length >= 5) return line.sort((a, b) => a - b);
  }
  return null;
}

export function winnerLine(s: GState): { player: 1 | 2; line: number[] } | null {
  const last = s.moves[s.moves.length - 1];
  if (last == null) return null;
  const line = lineAt(s, last);
  return line ? { player: s.cells[last] as 1 | 2, line } : null;
}

export const isFull = (s: GState) => s.moves.length >= s.n * s.n;

// ------------------------------------------------------------------ AI

/** Pattern value for a run of `len` stones with `open` free ends (after placing). */
function runValue(len: number, open: number): number {
  if (len >= 5) return 1_000_000;
  if (open === 0) return 0;
  if (len === 4) return open === 2 ? 100_000 : 12_000;
  if (len === 3) return open === 2 ? 6_000 : 600;
  if (len === 2) return open === 2 ? 250 : 40;
  return open === 2 ? 12 : 2;
}

/** How good it is for player p to put a stone on empty cell i. */
export function cellValue(s: GState, i: number, p: number): number {
  const n = s.n;
  const r0 = Math.floor(i / n);
  const c0 = i % n;
  let total = 0;
  let strongLines = 0;
  for (const [dr, dc] of DIRS) {
    let len = 1;
    let open = 0;
    let gapBonus = 0;
    for (const sgn of [1, -1]) {
      let r = r0 + dr * sgn;
      let c = c0 + dc * sgn;
      while (r >= 0 && r < n && c >= 0 && c < n && s.cells[r * n + c] === p) {
        len++;
        r += dr * sgn;
        c += dc * sgn;
      }
      if (r >= 0 && r < n && c >= 0 && c < n && s.cells[r * n + c] === 0) {
        open++;
        // Split patterns like X X _ X count a little.
        const r2 = r + dr * sgn;
        const c2 = c + dc * sgn;
        if (r2 >= 0 && r2 < n && c2 >= 0 && c2 < n && s.cells[r2 * n + c2] === p) gapBonus += 1;
      }
    }
    const v = runValue(len, open) + (gapBonus && len + gapBonus >= 4 ? 3000 : gapBonus ? 120 : 0);
    if (v >= 6000) strongLines++;
    total += v;
  }
  // Two strong threats at once (double three / four-three) are nearly winning.
  if (strongLines >= 2) total += 40_000;
  return total;
}

export function candidates(s: GState, radius = 2): number[] {
  const n = s.n;
  if (!s.moves.length) return [Math.floor(n / 2) * n + Math.floor(n / 2)];
  const set = new Set<number>();
  for (const m of s.moves) {
    const r0 = Math.floor(m / n);
    const c0 = m % n;
    for (let dr = -radius; dr <= radius; dr++)
      for (let dc = -radius; dc <= radius; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r >= 0 && r < n && c >= 0 && c < n && !s.cells[r * n + c]) set.add(r * n + c);
      }
  }
  return [...set];
}

export type Level = 'easy' | 'medium' | 'hard';

export function aiMove(s: GState, level: Level, rng: () => number = Math.random): number {
  const me = s.turn;
  const them = me === 1 ? 2 : 1;
  const cands = candidates(s);
  const scored = cands.map((i) => {
    const att = cellValue(s, i, me);
    const def = cellValue(s, i, them);
    const wDef = level === 'easy' ? 0.5 : level === 'medium' ? 0.6 : 0.95;
    let v = att + def * wDef;
    if (att >= 1_000_000) v = 1e9; // win now
    else if (def >= 1_000_000) v = 5e8; // must block
    else if (level === 'hard' && att >= 100_000) v = 2e8; // open four
    if (level === 'easy') v *= 0.5 + rng();
    else if (level === 'medium') v *= 0.75 + rng() * 0.5;
    else v += rng();
    return { i, v };
  });
  scored.sort((a, b) => b.v - a.v);
  if (level === 'hard' && scored[0].v < 5e8) {
    const forced = vcf(s, me, 7);
    if (forced != null) return forced;
  }
  if (level === 'easy' && scored[0].v < 5e8 && rng() < 0.5) return scored[Math.floor(rng() * Math.min(8, scored.length))].i;
  return scored[0].i;
}

function makesFive(s: GState, j: number, p: 1 | 2): boolean {
  if (s.cells[j]) return false;
  s.cells[j] = p;
  const ok = lineAt(s, j) != null;
  s.cells[j] = 0;
  return ok;
}

/** Victory by continuous fours: a forcing sequence of fours ending in five (or a double four). */
export function vcf(s: GState, p: 1 | 2, depth: number): number | null {
  if (depth <= 0) return null;
  const opp = p === 1 ? 2 : 1;
  const cands = candidates(s, 1);
  for (const i of cands) if (makesFive(s, i, p)) return i;
  // If the opponent already threatens five, fours don't force anything.
  if (cands.some((i) => makesFive(s, i, opp))) return null;
  for (const i of cands) {
    if (cellValue(s, i, p) < 12_000) continue;
    const next = play({ ...s, turn: p }, i);
    const wins = candidates(next, 1).filter((j) => makesFive(next, j, p));
    if (wins.length >= 2) return i;
    if (wins.length === 1) {
      const blocked = play(next, wins[0]);
      // The block must not give the opponent a five-threat counter... keep it simple: recurse.
      if (vcf({ ...blocked, turn: p }, p, depth - 1) != null) return i;
    }
  }
  return null;
}

