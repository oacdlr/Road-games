import type { Chess } from 'chess.js';

export interface ChessResult {
  over: boolean;
  winner: 'w' | 'b' | null;
  reason: string;
}

export function gameResult(c: Chess): ChessResult {
  if (c.isCheckmate()) return { over: true, winner: c.turn() === 'w' ? 'b' : 'w', reason: 'checkmate' };
  if (c.isStalemate()) return { over: true, winner: null, reason: 'stalemate' };
  if (c.isInsufficientMaterial()) return { over: true, winner: null, reason: 'insufficient material' };
  if (c.isThreefoldRepetition()) return { over: true, winner: null, reason: 'threefold repetition' };
  if (c.isDrawByFiftyMoves()) return { over: true, winner: null, reason: '50-move rule' };
  return { over: false, winner: null, reason: '' };
}

const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Pieces captured by each side, derived from the move history. */
export function capturedPieces(c: Chess): { w: string[]; b: string[]; diff: number } {
  const out = { w: [] as string[], b: [] as string[], diff: 0 };
  for (const m of c.history({ verbose: true })) {
    if (m.captured) {
      out[m.color].push(m.captured);
      out.diff += (m.color === 'w' ? 1 : -1) * VALUES[m.captured];
    }
  }
  const order = 'qrbnp';
  out.w.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  out.b.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return out;
}
