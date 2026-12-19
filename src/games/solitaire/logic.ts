export interface Card {
  id: number; // 0..51
  s: number; // suit 0 ♠ 1 ♥ 2 ♦ 3 ♣
  r: number; // 1..13
  up: boolean;
}
export interface Klondike {
  stock: Card[];
  waste: Card[];
  found: Card[][]; // 4
  tab: Card[][]; // 7
  draw: 1 | 3;
  moves: number;
  passes: number;
}
export type PileRef = { t: 'waste' } | { t: 'found'; i: number } | { t: 'tab'; i: number } | { t: 'stock' };

export const SUITS = ['♠', '♥', '♦', '♣'];
export const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const isRed = (c: Pick<Card, 's'>) => c.s === 1 || c.s === 2;

export function deal(draw: 1 | 3, rng: () => number = Math.random): Klondike {
  const deck: Card[] = [];
  for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) deck.push({ id: s * 13 + r - 1, s, r, up: false });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const tab: Card[][] = [];
  for (let i = 0; i < 7; i++) {
    const col = deck.splice(0, i + 1);
    col[col.length - 1].up = true;
    tab.push(col);
  }
  return { stock: deck, waste: [], found: [[], [], [], []], tab, draw, moves: 0, passes: 0 };
}

export const clone = (k: Klondike): Klondike => ({
  ...k,
  stock: k.stock.map((c) => ({ ...c })),
  waste: k.waste.map((c) => ({ ...c })),
  found: k.found.map((p) => p.map((c) => ({ ...c }))),
  tab: k.tab.map((p) => p.map((c) => ({ ...c }))),
});

export function canOnFoundation(card: Card, pile: Card[]): boolean {
  const top = pile[pile.length - 1];
  return top ? top.s === card.s && card.r === top.r + 1 : card.r === 1;
}

export function canOnTableau(card: Card, pile: Card[]): boolean {
  const top = pile[pile.length - 1];
  if (!top) return card.r === 13;
  return top.up && isRed(top) !== isRed(card) && card.r === top.r - 1;
}

export function pile(k: Klondike, p: PileRef): Card[] {
  if (p.t === 'waste') return k.waste;
  if (p.t === 'stock') return k.stock;
  if (p.t === 'found') return k.found[p.i];
  return k.tab[p.i];
}

/** Draw from stock (or recycle the waste). Mutates. Returns false if nothing happened. */
export function drawStock(k: Klondike): boolean {
  if (k.stock.length) {
    const n = Math.min(k.draw, k.stock.length);
    for (let i = 0; i < n; i++) {
      const c = k.stock.pop()!;
      c.up = true;
      k.waste.push(c);
    }
    k.moves++;
    return true;
  }
  if (!k.waste.length) return false;
  k.stock = k.waste.reverse().map((c) => ({ ...c, up: false }));
  k.waste = [];
  k.passes++;
  k.moves++;
  return true;
}

/** Move `count` cards from the end of `from` to `to`. Mutates when legal. */
export function moveCards(k: Klondike, from: PileRef, count: number, to: PileRef): boolean {
  if (to.t === 'stock' || to.t === 'waste' || from.t === 'stock') return false;
  const src = pile(k, from);
  if (count < 1 || count > src.length) return false;
  const moving = src.slice(src.length - count);
  if (!moving[0].up) return false;
  if (from.t !== 'tab' && count !== 1) return false;
  const dst = pile(k, to);
  if (to.t === 'found') {
    if (count !== 1 || !canOnFoundation(moving[0], dst)) return false;
  } else if (!canOnTableau(moving[0], dst)) return false;
  if (from.t === to.t && (from as { i: number }).i === (to as { i: number }).i) return false;
  src.splice(src.length - count, count);
  dst.push(...moving);
  if (from.t === 'tab' && src.length && !src[src.length - 1].up) src[src.length - 1].up = true;
  k.moves++;
  return true;
}

/** Best destination for a tap: foundation first, then a tableau column (prefer non-empty). */
export function autoTarget(k: Klondike, from: PileRef, count: number): PileRef | null {
  const src = pile(k, from);
  const card = src[src.length - count];
  if (!card?.up) return null;
  if (count === 1 && from.t !== 'found') {
    for (let i = 0; i < 4; i++) if (canOnFoundation(card, k.found[i])) return { t: 'found', i };
  }
  const order = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => Number(!k.tab[a].length) - Number(!k.tab[b].length));
  for (const i of order) {
    if (from.t === 'tab' && from.i === i) continue;
    // Don't shuffle a king that's already alone at the bottom of a column into another empty one.
    if (card.r === 13 && !k.tab[i].length && from.t === 'tab' && src.length === count) continue;
    if (canOnTableau(card, k.tab[i])) return { t: 'tab', i };
  }
  return null;
}

export const isWon = (k: Klondike) => k.found.every((p) => p.length === 13);
export const canAutoFinish = (k: Klondike) => !k.stock.length && !k.waste.length && k.tab.every((p) => p.every((c) => c.up));

/** One automatic step toward finishing (lowest card to its foundation). */
export function autoStep(k: Klondike): boolean {
  let best: { from: PileRef; r: number } | null = null;
  const cands: PileRef[] = [{ t: 'waste' }, ...[0, 1, 2, 3, 4, 5, 6].map((i) => ({ t: 'tab', i }) as PileRef)];
  for (const from of cands) {
    const p = pile(k, from);
    const c = p[p.length - 1];
    if (!c) continue;
    if (k.found.some((f) => canOnFoundation(c, f)) && (!best || c.r < best.r)) best = { from, r: c.r };
  }
  if (!best) return false;
  return moveCards(k, best.from, 1, autoTarget(k, best.from, 1)!);
}
