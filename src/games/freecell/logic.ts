/** FreeCell rules. Deals use the classic numbered-deal generator so "Deal #1" is the well-known one. */
import { isRed, type PCard } from '../../core/cards';

export interface FCState {
  cols: PCard[][];
  cells: (PCard | null)[];
  found: number[]; // top rank per suit (0 = empty)
  deal: number;
  moves: number;
}

export type Loc = { t: 'col'; i: number } | { t: 'cell'; i: number } | { t: 'found'; i: number };

/** The classic numbered deals (linear congruential generator). Suits ♣♦♥♠ in that order. */
export function dealNumbered(n: number): FCState {
  let seed = n >>> 0;
  const rand = () => {
    seed = (seed * 214013 + 2531011) >>> 0;
    return (seed >>> 16) & 0x7fff;
  };
  // Deck order: A♣ A♦ A♥ A♠ 2♣ … (index = rank*4 + suit).
  const suitMap = [3, 2, 1, 0]; // ♣ ♦ ♥ ♠ → our suit ids
  const deck: PCard[] = [];
  for (let r = 1; r <= 13; r++) for (let k = 0; k < 4; k++) deck.push({ id: (r - 1) * 4 + k, s: suitMap[k], r });
  const cols: PCard[][] = Array.from({ length: 8 }, () => []);
  let left = 52;
  for (let i = 0; i < 52; i++) {
    const j = rand() % left;
    cols[i % 8].push(deck[j]);
    deck[j] = deck[left - 1];
    left--;
  }
  return { cols, cells: [null, null, null, null], found: [0, 0, 0, 0], deal: n, moves: 0 };
}

export function clone(s: FCState): FCState {
  return { ...s, cols: s.cols.map((c) => [...c]), cells: [...s.cells], found: [...s.found] };
}

export const stacksOn = (a: PCard, b: PCard) => b.r === a.r + 1 && isRed(a) !== isRed(b);
export const toFoundation = (s: FCState, c: PCard) => s.found[c.s] === c.r - 1;

/** Length of the ordered run at the bottom of a column. */
export function runLength(col: PCard[]): number {
  if (!col.length) return 0;
  let n = 1;
  for (let i = col.length - 1; i > 0; i--) {
    if (stacksOn(col[i], col[i - 1])) n++;
    else break;
  }
  return n;
}

/** Max cards movable at once: (free cells + 1) × 2^(empty columns), not counting the target column. */
export function maxMove(s: FCState, toEmptyCol: boolean): number {
  const free = s.cells.filter((c) => !c).length;
  const empty = s.cols.filter((c) => !c.length).length - (toEmptyCol ? 1 : 0);
  return (free + 1) * 2 ** Math.max(0, empty);
}

/** Can `n` cards from the bottom of `from` go to `to`? */
export function canMove(s: FCState, from: Loc, n: number, to: Loc): boolean {
  const cards = take(s, from, n);
  if (!cards) return false;
  const first = cards[0];
  if (to.t === 'found') return n === 1 && toFoundation(s, first);
  if (to.t === 'cell') return n === 1 && !s.cells[to.i] && from.t !== 'cell';
  if (from.t === 'col' && from.i === to.i) return false;
  const col = s.cols[to.i];
  if (n > maxMove(s, col.length === 0)) return false;
  if (!col.length) return true;
  return stacksOn(first, col[col.length - 1]);
}

/** The cards that would move (bottom n of a column, or a cell card). */
export function take(s: FCState, from: Loc, n: number): PCard[] | null {
  if (from.t === 'cell') return s.cells[from.i] && n === 1 ? [s.cells[from.i]!] : null;
  if (from.t === 'found') return null;
  const col = s.cols[from.i];
  if (n < 1 || n > runLength(col)) return null;
  return col.slice(col.length - n);
}

export function move(s: FCState, from: Loc, n: number, to: Loc): FCState {
  const t = clone(s);
  let cards: PCard[];
  if (from.t === 'cell') {
    cards = [t.cells[from.i]!];
    t.cells[from.i] = null;
  } else cards = t.cols[from.i].splice(t.cols[from.i].length - n, n);
  if (to.t === 'found') t.found[cards[0].s] = cards[0].r;
  else if (to.t === 'cell') t.cells[to.i] = cards[0];
  else t.cols[to.i].push(...cards);
  t.moves++;
  return t;
}

/** Best destination when a card is tapped: foundation, a real stack, an empty column, a free cell. */
export function autoDest(s: FCState, from: Loc, n: number): Loc | null {
  const opts: Loc[] = [];
  if (n === 1) opts.push({ t: 'found', i: 0 });
  for (let i = 0; i < 8; i++) if (s.cols[i].length) opts.push({ t: 'col', i });
  const free = s.cells.findIndex((c) => !c);
  if (n === 1 && from.t === 'col' && free >= 0) opts.push({ t: 'cell', i: free });
  // Moving a whole column into an empty one achieves nothing.
  const wholeCol = from.t === 'col' && s.cols[from.i].length === n;
  if (!wholeCol) for (let i = 0; i < 8; i++) if (!s.cols[i].length) opts.push({ t: 'col', i });
  return opts.find((o) => canMove(s, from, n, o)) ?? null;
}

/** Safe automatic moves to the foundations (a card is safe when both opposite-colour foundations are close behind). */
export function autoPlay(s: FCState): { s: FCState; moved: number } {
  let cur = s;
  let moved = 0;
  for (;;) {
    let did = false;
    const safe = (c: PCard) => {
      if (!toFoundation(cur, c)) return false;
      if (c.r <= 2) return true;
      const opp = isRed(c) ? [0, 3] : [1, 2];
      return opp.every((o) => cur.found[o] >= c.r - 1);
    };
    for (let i = 0; i < 4 && !did; i++) {
      const c = cur.cells[i];
      if (c && safe(c)) {
        cur = move(cur, { t: 'cell', i }, 1, { t: 'found', i: 0 });
        cur.moves--;
        did = true;
      }
    }
    for (let i = 0; i < 8 && !did; i++) {
      const col = cur.cols[i];
      const c = col[col.length - 1];
      if (c && safe(c)) {
        cur = move(cur, { t: 'col', i }, 1, { t: 'found', i: 0 });
        cur.moves--;
        did = true;
      }
    }
    if (!did) break;
    moved++;
  }
  return { s: cur, moved };
}

export const isWon = (s: FCState) => s.found.every((f) => f === 13);

/** True when no move at all is possible (a dead end). */
export function isStuck(s: FCState): boolean {
  const froms: Loc[] = [...s.cells.map((_, i) => ({ t: 'cell', i }) as Loc), ...s.cols.map((_, i) => ({ t: 'col', i }) as Loc)];
  const tos: Loc[] = [{ t: 'found', i: 0 }, ...s.cells.map((_, i) => ({ t: 'cell', i }) as Loc), ...s.cols.map((_, i) => ({ t: 'col', i }) as Loc)];
  for (const f of froms) {
    const max = f.t === 'cell' ? 1 : runLength(s.cols[f.i]);
    for (let n = 1; n <= max; n++) for (const t of tos) if (canMove(s, f, n, t)) return false;
  }
  return true;
}
