/**
 * Compact 0x88 chess engine used only for the AI search (chess.js stays the rules authority in the UI).
 * Pieces: P=1 N=2 B=3 R=4 Q=5 K=6, positive = white, negative = black.
 */
export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const FLAG_EP = 1, FLAG_CASTLE = 2, FLAG_DOUBLE = 4;
const KN = [33, 31, 18, 14, -33, -31, -18, -14];
const BD = [15, 17, -15, -17];
const RD = [1, -1, 16, -16];
const KD = [1, -1, 16, -16, 15, 17, -15, -17];
const VAL = [0, 100, 320, 330, 500, 900, 20000];
export const MATE = 100000;

// Piece-square tables (white's view, a8..h8 first row). "Simplified evaluation function".
const PST: number[][] = [
  [],
  [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
];
const KING_END = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];

const CASTLE_MASK = new Uint8Array(128).fill(15);
CASTLE_MASK[4] = 15 & ~3;
CASTLE_MASK[7] = 15 & ~1;
CASTLE_MASK[0] = 15 & ~2;
CASTLE_MASK[116] = 15 & ~12;
CASTLE_MASK[119] = 15 & ~4;
CASTLE_MASK[112] = 15 & ~8;

export const sqName = (sq: number) => 'abcdefgh'[sq & 7] + ((sq >> 4) + 1);
export const sqFromName = (n: string) => (n.charCodeAt(0) - 97) + (Number(n[1]) - 1) * 16;
export const mFrom = (m: number) => m & 127;
export const mTo = (m: number) => (m >> 7) & 127;
export const mPromo = (m: number) => (m >> 14) & 7;
const mFlag = (m: number) => (m >> 17) & 7;
const enc = (from: number, to: number, promo = 0, flag = 0) => from | (to << 7) | (promo << 14) | (flag << 17);

export class Position {
  b = new Int8Array(128);
  side = 1;
  castle = 0;
  ep = -1;
  king = [0, 0]; // [white, black]
  private hist: { m: number; cap: number; castle: number; ep: number }[] = [];

  static fromFen(fen: string): Position {
    const p = new Position();
    const [board, side, castle, ep] = fen.trim().split(/\s+/);
    let rank = 7;
    let file = 0;
    for (const ch of board) {
      if (ch === '/') {
        rank--;
        file = 0;
      } else if (/\d/.test(ch)) {
        file += Number(ch);
      } else {
        const t = ' pnbrqk'.indexOf(ch.toLowerCase());
        const sq = rank * 16 + file;
        p.b[sq] = ch === ch.toUpperCase() ? t : -t;
        if (t === K) p.king[ch === ch.toUpperCase() ? 0 : 1] = sq;
        file++;
      }
    }
    p.side = side === 'b' ? -1 : 1;
    p.castle = (castle?.includes('K') ? 1 : 0) | (castle?.includes('Q') ? 2 : 0) | (castle?.includes('k') ? 4 : 0) | (castle?.includes('q') ? 8 : 0);
    p.ep = ep && ep !== '-' ? sqFromName(ep) : -1;
    return p;
  }

  attacked(sq: number, by: number): boolean {
    const b = this.b;
    // pawns
    if (by > 0) {
      if (!((sq - 15) & 0x88) && b[sq - 15] === P) return true;
      if (!((sq - 17) & 0x88) && b[sq - 17] === P) return true;
    } else {
      if (!((sq + 15) & 0x88) && b[sq + 15] === -P) return true;
      if (!((sq + 17) & 0x88) && b[sq + 17] === -P) return true;
    }
    for (const d of KN) {
      const t = sq + d;
      if (!(t & 0x88) && b[t] === N * by) return true;
    }
    for (const d of KD) {
      const t = sq + d;
      if (!(t & 0x88) && b[t] === K * by) return true;
    }
    for (const d of BD) {
      let t = sq + d;
      while (!(t & 0x88)) {
        const x = b[t];
        if (x) {
          if (x === B * by || x === Q * by) return true;
          break;
        }
        t += d;
      }
    }
    for (const d of RD) {
      let t = sq + d;
      while (!(t & 0x88)) {
        const x = b[t];
        if (x) {
          if (x === R * by || x === Q * by) return true;
          break;
        }
        t += d;
      }
    }
    return false;
  }

  inCheck(side = this.side): boolean {
    return this.attacked(this.king[side > 0 ? 0 : 1], -side);
  }

  /** Pseudo-legal moves (captures only when capturesOnly). */
  gen(capturesOnly = false): number[] {
    const out: number[] = [];
    const b = this.b;
    const s = this.side;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) {
        sq += 7;
        continue;
      }
      const pc = b[sq] * s;
      if (pc <= 0) continue;
      if (pc === P) {
        const fwd = 16 * s;
        const lastRank = s > 0 ? 7 : 0;
        const startRank = s > 0 ? 1 : 6;
        const one = sq + fwd;
        const addPawn = (to: number, flag = 0) => {
          if (to >> 4 === lastRank) for (const pr of [Q, N, R, B]) out.push(enc(sq, to, pr, flag));
          else out.push(enc(sq, to, 0, flag));
        };
        if (!(one & 0x88) && !b[one]) {
          if (!capturesOnly || one >> 4 === lastRank) addPawn(one);
          const two = one + fwd;
          if (!capturesOnly && sq >> 4 === startRank && !b[two]) out.push(enc(sq, two, 0, FLAG_DOUBLE));
        }
        for (const d of [fwd - 1, fwd + 1]) {
          const t = sq + d;
          if (t & 0x88) continue;
          if (b[t] * s < 0) addPawn(t);
          else if (t === this.ep) out.push(enc(sq, t, 0, FLAG_EP));
        }
      } else if (pc === N || pc === K) {
        for (const d of pc === N ? KN : KD) {
          const t = sq + d;
          if (t & 0x88) continue;
          const x = b[t] * s;
          if (x > 0) continue;
          if (capturesOnly && x === 0) continue;
          out.push(enc(sq, t));
        }
        if (pc === K && !capturesOnly) this.genCastle(sq, out);
      } else {
        const dirs = pc === B ? BD : pc === R ? RD : KD;
        for (const d of dirs) {
          let t = sq + d;
          while (!(t & 0x88)) {
            const x = b[t] * s;
            if (x > 0) break;
            if (x < 0) {
              out.push(enc(sq, t));
              break;
            }
            if (!capturesOnly) out.push(enc(sq, t));
            t += d;
          }
        }
      }
    }
    return out;
  }

  private genCastle(sq: number, out: number[]) {
    const s = this.side;
    const b = this.b;
    const home = s > 0 ? 4 : 116;
    if (sq !== home) return;
    const kBit = s > 0 ? 1 : 4;
    const qBit = s > 0 ? 2 : 8;
    if (this.castle & kBit && !b[home + 1] && !b[home + 2] && b[home + 3] === R * s) {
      if (!this.attacked(home, -s) && !this.attacked(home + 1, -s) && !this.attacked(home + 2, -s)) out.push(enc(home, home + 2, 0, FLAG_CASTLE));
    }
    if (this.castle & qBit && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4] === R * s) {
      if (!this.attacked(home, -s) && !this.attacked(home - 1, -s) && !this.attacked(home - 2, -s)) out.push(enc(home, home - 2, 0, FLAG_CASTLE));
    }
  }

  /** Makes the move; returns false (and leaves it made) if it leaves the mover in check. */
  make(m: number): boolean {
    const b = this.b;
    const from = mFrom(m);
    const to = mTo(m);
    const promo = mPromo(m);
    const flag = mFlag(m);
    const s = this.side;
    const piece = b[from];
    let cap = b[to];
    this.hist.push({ m, cap, castle: this.castle, ep: this.ep });
    if (flag & FLAG_EP) {
      const capSq = to - 16 * s;
      cap = b[capSq];
      b[capSq] = 0;
      this.hist[this.hist.length - 1].cap = cap;
    }
    b[to] = promo ? promo * s : piece;
    b[from] = 0;
    if (flag & FLAG_CASTLE) {
      if (to > from) {
        b[from + 1] = b[from + 3];
        b[from + 3] = 0;
      } else {
        b[from - 1] = b[from - 4];
        b[from - 4] = 0;
      }
    }
    this.ep = flag & FLAG_DOUBLE ? from + 16 * s : -1;
    this.castle &= CASTLE_MASK[from] & CASTLE_MASK[to];
    if (piece * s === K) this.king[s > 0 ? 0 : 1] = to;
    this.side = -s;
    return !this.attacked(this.king[s > 0 ? 0 : 1], -s);
  }

  unmake(): void {
    const h = this.hist.pop()!;
    const { m } = h;
    const b = this.b;
    const from = mFrom(m);
    const to = mTo(m);
    const flag = mFlag(m);
    const s = -this.side; // the side that made the move
    this.side = s;
    this.castle = h.castle;
    this.ep = h.ep;
    const moved = mPromo(m) ? P * s : b[to];
    b[from] = moved;
    if (flag & FLAG_EP) {
      b[to] = 0;
      b[to - 16 * s] = h.cap;
    } else {
      b[to] = h.cap;
    }
    if (flag & FLAG_CASTLE) {
      if (to > from) {
        b[from + 3] = b[from + 1];
        b[from + 1] = 0;
      } else {
        b[from - 4] = b[from - 1];
        b[from - 1] = 0;
      }
    }
    if (moved * s === K) this.king[s > 0 ? 0 : 1] = from;
  }

  legalMoves(): number[] {
    const res: number[] = [];
    for (const m of this.gen()) {
      if (this.make(m)) res.push(m);
      this.unmake();
    }
    return res;
  }

  /** Evaluation from the side to move's point of view. */
  evaluate(): number {
    const b = this.b;
    let score = 0;
    let nonPawn = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) {
        sq += 7;
        continue;
      }
      const x = b[sq];
      if (!x) continue;
      const t = Math.abs(x);
      if (t !== P && t !== K) nonPawn += VAL[t];
    }
    const endgame = nonPawn <= 1600;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) {
        sq += 7;
        continue;
      }
      const x = b[sq];
      if (!x) continue;
      const t = Math.abs(x);
      const r = sq >> 4;
      const f = sq & 7;
      const idx = x > 0 ? (7 - r) * 8 + f : r * 8 + f;
      const table = t === K && endgame ? KING_END : PST[t];
      const v = VAL[t] + table[idx];
      score += x > 0 ? v : -v;
    }
    return score * this.side;
  }
}

export function perft(p: Position, depth: number): number {
  if (depth === 0) return 1;
  let n = 0;
  for (const m of p.gen()) {
    if (p.make(m)) n += perft(p, depth - 1);
    p.unmake();
  }
  return n;
}

export interface SearchOptions {
  maxDepth: number;
  timeMs: number;
  /** Pick randomly among root moves within this many centipawns of the best. */
  margin?: number;
  rng?: () => number;
}

export interface EngineMove {
  from: string;
  to: string;
  promotion?: 'q' | 'r' | 'b' | 'n';
}

export function toUci(m: number): EngineMove {
  const pr = mPromo(m);
  return { from: sqName(mFrom(m)), to: sqName(mTo(m)), promotion: pr ? (' pnbrqk'[pr] as EngineMove['promotion']) : undefined };
}

/** Iterative-deepening alpha-beta with quiescence search. */
export function searchBest(fen: string, opts: SearchOptions): EngineMove | null {
  const pos = Position.fromFen(fen);
  const rng = opts.rng ?? Math.random;
  const deadline = performance.now() + opts.timeMs;
  let stop = false;
  let nodes = 0;
  const killers: number[][] = Array.from({ length: 64 }, () => [0, 0]);

  const mvvlva = (m: number) => {
    const cap = Math.abs(pos.b[mTo(m)]);
    return (cap ? VAL[cap] * 10 - VAL[Math.abs(pos.b[mFrom(m)])] / 10 : 0) + (mPromo(m) === Q ? 8000 : 0);
  };

  function quiesce(alpha: number, beta: number, qd: number): number {
    nodes++;
    const stand = pos.evaluate();
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (qd > 6) return stand;
    const ms = pos.gen(true).sort((a, b) => mvvlva(b) - mvvlva(a));
    for (const m of ms) {
      if (!pos.make(m)) {
        pos.unmake();
        continue;
      }
      const v = -quiesce(-beta, -alpha, qd + 1);
      pos.unmake();
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }

  function search(depth: number, alpha: number, beta: number, ply: number): number {
    if ((++nodes & 2047) === 0 && performance.now() > deadline) stop = true;
    if (stop) return 0;
    const check = pos.inCheck();
    if (check && ply < 30) depth++;
    if (depth <= 0) return quiesce(alpha, beta, 0);
    const k = killers[Math.min(ply, 63)];
    const ms = pos.gen().sort((a, b) => order(b) - order(a));
    function order(m: number) {
      const s = mvvlva(m);
      if (s) return s + 10000;
      return m === k[0] ? 5000 : m === k[1] ? 4000 : 0;
    }
    let legal = 0;
    let best = -MATE * 2;
    for (const m of ms) {
      if (!pos.make(m)) {
        pos.unmake();
        continue;
      }
      legal++;
      const v = -search(depth - 1, -beta, -alpha, ply + 1);
      pos.unmake();
      if (stop) return 0;
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (!pos.b[mTo(m)] && m !== k[0]) {
          k[1] = k[0];
          k[0] = m;
        }
        break;
      }
    }
    if (legal === 0) return check ? -MATE + ply : 0;
    return best;
  }

  const root = pos.legalMoves();
  if (root.length === 0) return null;
  if (root.length === 1) return toUci(root[0]);
  let scored: { m: number; v: number }[] = root.map((m) => ({ m, v: 0 }));
  const margin = opts.margin ?? 0;
  for (let depth = 1; depth <= opts.maxDepth; depth++) {
    const results: { m: number; v: number }[] = [];
    let alpha = -MATE * 2;
    for (const { m } of scored) {
      pos.make(m);
      // With a margin we need exact-ish scores for near-best moves, so widen the window by the margin.
      const v = -search(depth - 1, -MATE * 2, -(alpha - margin - 1), 1);
      pos.unmake();
      if (stop) break;
      results.push({ m, v });
      if (v > alpha) alpha = v;
    }
    if (stop && results.length < scored.length) {
      // Partial iteration: only trust it if its best beats the previous best move.
      if (results.length && results.sort((a, b) => b.v - a.v)[0].m !== scored[0].m && results[0].v > scored[0].v) {
        scored = [results[0], ...scored.filter((x) => x.m !== results[0].m)];
      }
      break;
    }
    scored = results.sort((a, b) => b.v - a.v);
    if (Math.abs(scored[0].v) > MATE - 100) break; // forced mate found
    if (performance.now() > deadline) break;
  }
  const bestV = scored[0].v;
  const pool = margin > 0 ? scored.filter((x) => x.v >= bestV - margin) : [scored[0]];
  return toUci(pool[Math.floor(rng() * pool.length)].m);
}

export const LEVELS: Record<string, SearchOptions> = {
  easy: { maxDepth: 1, timeMs: 300, margin: 140 },
  medium: { maxDepth: 3, timeMs: 900, margin: 25 },
  hard: { maxDepth: 12, timeMs: 1800, margin: 0 },
};
