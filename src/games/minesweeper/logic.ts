export interface MSBoard {
  w: number;
  h: number;
  mines: number;
  /** null until the first reveal (first tap is always safe). */
  mine: boolean[] | null;
  open: boolean[];
  flag: boolean[];
  lost: boolean;
}

export function newBoard(w: number, h: number, mines: number): MSBoard {
  return { w, h, mines, mine: null, open: Array(w * h).fill(false), flag: Array(w * h).fill(false), lost: false };
}

export function neighbors(b: Pick<MSBoard, 'w' | 'h'>, i: number): number[] {
  const x = i % b.w;
  const y = Math.floor(i / b.w);
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < b.w && ny < b.h) out.push(ny * b.w + nx);
    }
  return out;
}

/** Place mines avoiding the first tapped cell and its neighbours. */
export function layMines(b: MSBoard, safe: number, rng: () => number = Math.random): boolean[] {
  const n = b.w * b.h;
  const banned = new Set([safe, ...neighbors(b, safe)]);
  // If the board is too dense to keep the whole neighbourhood clear, only protect the tapped cell.
  const pool = Array.from({ length: n }, (_, i) => i).filter((i) => (n - banned.size >= b.mines ? !banned.has(i) : i !== safe));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const mine = Array(n).fill(false);
  for (const i of pool.slice(0, b.mines)) mine[i] = true;
  return mine;
}

export const count = (b: MSBoard, i: number) => neighbors(b, i).filter((j) => b.mine?.[j]).length;

/** Reveal a cell (flood-filling zeros). Returns the newly opened cells. Mutates b. */
export function reveal(b: MSBoard, i: number, rng?: () => number): number[] {
  if (b.lost || b.open[i] || b.flag[i]) return [];
  if (!b.mine) b.mine = layMines(b, i, rng);
  if (b.mine[i]) {
    b.open[i] = true;
    b.lost = true;
    return [i];
  }
  const opened: number[] = [];
  const stack = [i];
  while (stack.length) {
    const c = stack.pop()!;
    if (b.open[c] || b.flag[c]) continue;
    b.open[c] = true;
    opened.push(c);
    if (count(b, c) === 0) for (const n of neighbors(b, c)) if (!b.open[n] && !b.mine[n]) stack.push(n);
  }
  return opened;
}

/** Tap on an opened number whose flags are satisfied: open all other neighbours. */
export function chord(b: MSBoard, i: number): number[] {
  if (!b.open[i] || !b.mine) return [];
  const ns = neighbors(b, i);
  const flags = ns.filter((n) => b.flag[n]).length;
  if (flags !== count(b, i) || flags === 0) return [];
  const out: number[] = [];
  for (const n of ns) if (!b.open[n] && !b.flag[n]) out.push(...reveal(b, n));
  return out;
}

export function toggleFlag(b: MSBoard, i: number): boolean {
  if (b.open[i] || b.lost) return false;
  b.flag[i] = !b.flag[i];
  return true;
}

export const isWon = (b: MSBoard) => !!b.mine && !b.lost && b.open.every((o, i) => o || b.mine![i]);
export const flagsLeft = (b: MSBoard) => b.mines - b.flag.filter(Boolean).length;
