/** Spider solitaire: 104 cards, 10 columns, build same-suit runs King→Ace. */
import { makeDeck, shuffled, type PCard } from '../../core/cards';

export interface SCard {
  c: PCard;
  up: boolean;
}

export interface SpState {
  cols: SCard[][];
  stock: PCard[];
  /** Suits of completed runs, in order. */
  done: number[];
  moves: number;
  score: number;
  suits: 1 | 2 | 4;
}

export function deal(suits: 1 | 2 | 4, rng: () => number): SpState {
  const suitList = suits === 1 ? [0] : suits === 2 ? [0, 1] : [0, 1, 2, 3];
  const deck = shuffled(makeDeck(2, suitList), rng);
  const cols: SCard[][] = Array.from({ length: 10 }, () => []);
  let k = 0;
  for (let i = 0; i < 54; i++) cols[i % 10].push({ c: deck[k++], up: false });
  for (const col of cols) col[col.length - 1].up = true;
  return { cols, stock: deck.slice(k), done: [], moves: 0, score: 500, suits };
}

export function clone(s: SpState): SpState {
  return { ...s, cols: s.cols.map((c) => c.map((x) => ({ ...x }))), stock: [...s.stock], done: [...s.done] };
}

/** Can the cards from index k to the end of column i move together (face up, same suit, descending)? */
export function isRun(col: SCard[], k: number): boolean {
  if (k < 0 || k >= col.length || !col[k].up) return false;
  for (let j = k + 1; j < col.length; j++) {
    const a = col[j - 1].c;
    const b = col[j].c;
    if (!col[j].up || a.s !== b.s || a.r !== b.r + 1) return false;
  }
  return true;
}

export function canMove(s: SpState, from: number, k: number, to: number): boolean {
  if (from === to) return false;
  const col = s.cols[from];
  if (!isRun(col, k)) return false;
  const dest = s.cols[to];
  if (!dest.length) return true;
  const top = dest[dest.length - 1];
  return top.up && top.c.r === col[k].c.r + 1;
}

/** Remove finished K→A runs and flip newly exposed cards. */
function settle(s: SpState): number {
  let completed = 0;
  for (const col of s.cols) {
    if (col.length >= 13) {
      const k = col.length - 13;
      if (col[k].c.r === 13 && isRun(col, k)) {
        s.done.push(col[k].c.s);
        col.splice(k, 13);
        s.score += 100;
        completed++;
      }
    }
    if (col.length && !col[col.length - 1].up) col[col.length - 1].up = true;
  }
  return completed;
}

export function move(s: SpState, from: number, k: number, to: number): { s: SpState; completed: number } {
  const t = clone(s);
  const cards = t.cols[from].splice(k);
  t.cols[to].push(...cards);
  t.moves++;
  t.score--;
  const completed = settle(t);
  return { s: t, completed };
}

export function canDeal(s: SpState): string | null {
  if (!s.stock.length) return 'The stock is empty';
  if (s.cols.some((c) => !c.length)) return 'Fill every empty column before dealing';
  return null;
}

export function dealRow(s: SpState): { s: SpState; completed: number } {
  const t = clone(s);
  for (const col of t.cols) col.push({ c: t.stock.shift()!, up: true });
  t.moves++;
  t.score--;
  return { s: t, completed: settle(t) };
}

/** Where a tapped run should go: same-suit target, then any matching rank, then an empty column. */
export function autoDest(s: SpState, from: number, k: number): number | null {
  const col = s.cols[from];
  if (!isRun(col, k)) return null;
  const first = col[k].c;
  let best: number | null = null;
  let bestScore = -1;
  for (let to = 0; to < 10; to++) {
    if (!canMove(s, from, k, to)) continue;
    const dest = s.cols[to];
    let score: number;
    if (!dest.length) score = k === 0 ? -1 : 1; // moving a whole column into an empty one is pointless
    else score = dest[dest.length - 1].c.s === first.s ? 4 : 2;
    if (score > bestScore) {
      bestScore = score;
      best = to;
    }
  }
  return bestScore >= 0 ? best : null;
}

export const isWon = (s: SpState) => s.done.length === 8;

/** A move hint: the first sensible run move (same-suit preferred). */
export function hint(s: SpState): { from: number; k: number; to: number } | null {
  let fallback: { from: number; k: number; to: number } | null = null;
  for (let from = 0; from < 10; from++) {
    const col = s.cols[from];
    for (let k = 0; k < col.length; k++) {
      if (!isRun(col, k)) continue;
      for (let to = 0; to < 10; to++) {
        if (!canMove(s, from, k, to)) continue;
        const dest = s.cols[to];
        if (!dest.length) continue;
        const exposes = k > 0 && (col[k - 1].c.s !== col[k].c.s || col[k - 1].c.r !== col[k].c.r + 1);
        if (dest[dest.length - 1].c.s === col[k].c.s && (exposes || k === 0)) return { from, k, to };
        if (exposes && !fallback) fallback = { from, k, to };
      }
      break; // only the longest run from each column
    }
  }
  return fallback;
}
