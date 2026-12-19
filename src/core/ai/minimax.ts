/** Generic negamax search with alpha-beta pruning, used by several board-game AIs. */
export interface SearchGame<S, M> {
  /** Legal moves for the side to move. */
  moves(s: S): M[];
  apply(s: S, m: M): S;
  /** Terminal positions must be detected here (or moves() returns []). */
  isTerminal(s: S): boolean;
  /** Static evaluation from the perspective of the side to move. */
  evaluate(s: S): number;
  /** Optional move ordering hint (higher first). */
  orderScore?(s: S, m: M): number;
}

export interface SearchResult<M> {
  move: M | null;
  score: number;
  nodes: number;
}

export function negamax<S, M>(
  game: SearchGame<S, M>,
  state: S,
  depth: number,
  opts: { deadline?: number; rng?: () => number } = {},
): SearchResult<M> {
  let nodes = 0;
  const rng = opts.rng ?? Math.random;
  const deadline = opts.deadline ?? Infinity;

  const order = (s: S, ms: M[]) => {
    if (!game.orderScore) return ms;
    return ms
      .map((m) => ({ m, k: game.orderScore!(s, m) }))
      .sort((a, b) => b.k - a.k)
      .map((x) => x.m);
  };

  function search(s: S, d: number, alpha: number, beta: number): number {
    nodes++;
    if (d === 0 || game.isTerminal(s)) return game.evaluate(s);
    const ms = game.moves(s);
    if (ms.length === 0) return game.evaluate(s);
    let best = -Infinity;
    for (const m of order(s, ms)) {
      const v = -search(game.apply(s, m), d - 1, -beta, -alpha);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
      if ((nodes & 1023) === 0 && performance.now() > deadline) break;
    }
    return best;
  }

  const rootMoves = order(state, game.moves(state));
  if (rootMoves.length === 0) return { move: null, score: game.evaluate(state), nodes };
  let bestScore = -Infinity;
  let best: M[] = [];
  let alpha = -Infinity;
  for (const m of rootMoves) {
    // Window slightly wider than alpha so equal-scoring moves are evaluated exactly (for random tie-breaks).
    const v = -search(game.apply(state, m), depth - 1, -Infinity, -(alpha - 1e-6));
    if (v > bestScore + 1e-9) {
      bestScore = v;
      best = [m];
    } else if (Math.abs(v - bestScore) <= 1e-9) {
      best.push(m);
    }
    if (v > alpha) alpha = v;
    if (performance.now() > deadline) break;
  }
  return { move: best[Math.floor(rng() * best.length)], score: bestScore, nodes };
}

export type Difficulty = 'easy' | 'medium' | 'hard';

/** Helper: pick a random move with probability `noise`, otherwise the search result. */
export function withNoise<M>(moves: M[], searched: () => M | null, noise: number, rng: () => number = Math.random): M | null {
  if (moves.length === 0) return null;
  if (rng() < noise) return moves[Math.floor(rng() * moves.length)];
  return searched() ?? moves[0];
}
