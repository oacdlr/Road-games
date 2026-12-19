/** Kalah rules. pits[0..5] seat 0 pits, [6] seat 0 store, [7..12] seat 1 pits, [13] seat 1 store. */
export interface MState {
  pits: number[];
  turn: 0 | 1;
}
export const STORE = [6, 13] as const;

export function newMancala(seeds = 4): MState {
  const pits = Array(14).fill(seeds);
  pits[6] = 0;
  pits[13] = 0;
  return { pits, turn: 0 };
}

export const ownPits = (seat: 0 | 1) => (seat === 0 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12]);
export const legalMoves = (s: MState) => (isOver(s) ? [] : ownPits(s.turn).filter((i) => s.pits[i] > 0));
export const isOver = (s: MState) => ownPits(0).every((i) => !s.pits[i]) || ownPits(1).every((i) => !s.pits[i]);

export interface SowResult {
  state: MState;
  path: number[]; // pits that received a seed, in order
  extraTurn: boolean;
  captured: number; // seeds captured (incl. the landing seed)
}

export function sow(s: MState, pit: number): SowResult {
  const pits = s.pits.slice();
  let seeds = pits[pit];
  pits[pit] = 0;
  const skip = STORE[s.turn === 0 ? 1 : 0];
  let i = pit;
  const path: number[] = [];
  while (seeds > 0) {
    i = (i + 1) % 14;
    if (i === skip) continue;
    pits[i]++;
    path.push(i);
    seeds--;
  }
  let captured = 0;
  const mine = ownPits(s.turn);
  if (mine.includes(i) && pits[i] === 1) {
    const opposite = 12 - i;
    if (pits[opposite] > 0) {
      captured = pits[opposite] + 1;
      pits[STORE[s.turn]] += captured;
      pits[opposite] = 0;
      pits[i] = 0;
    }
  }
  const extraTurn = i === STORE[s.turn];
  let state: MState = { pits, turn: extraTurn ? s.turn : s.turn === 0 ? 1 : 0 };
  if (isOver(state)) state = sweep(state);
  return { state, path, extraTurn: extraTurn && !isOver(state), captured };
}

/** End of game: remaining seeds go to their owner's store. */
export function sweep(s: MState): MState {
  const pits = s.pits.slice();
  for (const seat of [0, 1] as const) {
    for (const i of ownPits(seat)) {
      pits[STORE[seat]] += pits[i];
      pits[i] = 0;
    }
  }
  return { pits, turn: s.turn };
}

export const score = (s: MState, seat: 0 | 1) => s.pits[STORE[seat]];

/** Minimax that understands extra turns (the same player may move twice). */
export function aiMove(s: MState, level: string, rng: () => number = Math.random): number {
  const moves = legalMoves(s);
  if (!moves.length) return -1;
  if (level === 'easy' && rng() < 0.45) return moves[Math.floor(rng() * moves.length)];
  const depth = level === 'easy' ? 1 : level === 'medium' ? 4 : 10;
  const me = s.turn;
  const deadline = performance.now() + 1500;
  let timedOut = false;
  const evalFor = (st: MState) => {
    const base = score(st, me) - score(st, me === 0 ? 1 : 0);
    if (isOver(st)) return base * 100;
    const side = ownPits(me).reduce((a, i) => a + st.pits[i], 0) - ownPits(me === 0 ? 1 : 0).reduce((a, i) => a + st.pits[i], 0);
    return base * 4 + side * 0.5;
  };
  function search(st: MState, d: number, alpha: number, beta: number): number {
    if (d <= 0 || isOver(st)) return evalFor(st);
    if (performance.now() > deadline) {
      timedOut = true;
      return evalFor(st);
    }
    const ms = legalMoves(st);
    if (st.turn === me) {
      let best = -Infinity;
      for (const m of ms) {
        const r = sow(st, m);
        const v = search(r.state, d - 1, alpha, beta);
        best = Math.max(best, v);
        alpha = Math.max(alpha, v);
        if (alpha >= beta) break;
      }
      return best;
    }
    let best = Infinity;
    for (const m of ms) {
      const r = sow(st, m);
      const v = search(r.state, d - 1, alpha, beta);
      best = Math.min(best, v);
      beta = Math.min(beta, v);
      if (alpha >= beta) break;
    }
    return best;
  }
  const searchT = (st: MState, d: number, a: number, b: number) => {
    if (performance.now() > deadline) timedOut = true;
    return search(st, d, a, b);
  };
  // Iterative deepening: only trust fully searched depths.
  let best: number[] = moves;
  for (let d = 1; d <= depth; d++) {
    let bestV = -Infinity;
    let cur: number[] = [];
    for (const m of moves) {
      const r = sow(s, m);
      const v = searchT(r.state, d - 1, -Infinity, Infinity);
      if (v > bestV) {
        bestV = v;
        cur = [m];
      } else if (v === bestV) cur.push(m);
    }
    if (timedOut) break;
    best = cur;
  }
  return best[Math.floor(rng() * best.length)];
}
