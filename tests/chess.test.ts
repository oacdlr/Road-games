import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { Position, perft, searchBest } from '../src/games/chess/engine';
import { gameResult } from '../src/games/chess/rules';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const KIWIPETE = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';

describe('chess engine move generation (perft)', () => {
  it('start position', () => {
    const p = Position.fromFen(START);
    expect(perft(p, 1)).toBe(20);
    expect(perft(p, 2)).toBe(400);
    expect(perft(p, 3)).toBe(8902);
  });
  it('kiwipete (castling, en passant, promotion edge cases)', () => {
    const p = Position.fromFen(KIWIPETE);
    expect(perft(p, 1)).toBe(48);
    expect(perft(p, 2)).toBe(2039);
    expect(perft(p, 3)).toBe(97862);
  });
  it('position 3 (en passant pins)', () => {
    const p = Position.fromFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1');
    expect(perft(p, 3)).toBe(2812);
    expect(perft(p, 4)).toBe(43238);
  });
  it('position 4 (promotions, castling through check)', () => {
    const p = Position.fromFen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1');
    expect(perft(p, 3)).toBe(9467);
  });
});

describe('chess AI', () => {
  it('finds mate in one', () => {
    // Scholar's mate pattern: Qxf7#
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
    const m = searchBest(fen, { maxDepth: 3, timeMs: 2000 });
    expect(m).toEqual({ from: 'h5', to: 'f7', promotion: undefined });
  });
  it('captures a hanging queen', () => {
    const fen = 'rnb1kbnr/pppp1ppp/8/4p3/7q/5N2/PPPPPPPP/RNBQKB1R w KQkq - 0 1';
    const m = searchBest(fen, { maxDepth: 3, timeMs: 2000 });
    expect(m).toMatchObject({ from: 'f3', to: 'h4' });
    const c = new Chess(fen);
    expect(() => c.move({ from: m!.from, to: m!.to, promotion: m!.promotion })).not.toThrow();
  });
  it('finds a knight fork winning the queen', () => {
    // Nc7+ forks king e8 and queen a8.
    const fen = 'q3k3/8/8/1N6/8/8/8/4K3 w - - 0 1';
    const m = searchBest(fen, { maxDepth: 4, timeMs: 3000 });
    expect(m).toMatchObject({ from: 'b5', to: 'c7' });
  });
  it('promotes a pawn', () => {
    const m = searchBest('8/P6k/8/8/8/8/8/K7 w - - 0 1', { maxDepth: 3, timeMs: 2000 });
    expect(m).toMatchObject({ from: 'a7', to: 'a8', promotion: 'q' });
  });
});

describe('chess rules (chess.js wrapper)', () => {
  it('detects checkmate, stalemate and draws', () => {
    expect(gameResult(new Chess('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'))).toEqual({ over: true, winner: 'b', reason: 'checkmate' });
    expect(gameResult(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'))).toEqual({ over: true, winner: null, reason: 'stalemate' });
    expect(gameResult(new Chess('8/8/8/8/8/8/k7/K7 w - - 0 1')).reason).toBe('insufficient material');
    expect(gameResult(new Chess()).over).toBe(false);
  });
  it('supports castling, en passant and promotion', () => {
    const c = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    expect(c.move('O-O').san).toBe('O-O');
    expect(c.move('O-O-O').san).toBe('O-O-O');
    const ep = new Chess('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
    expect(ep.move({ from: 'e5', to: 'd6' }).isEnPassant()).toBe(true);
    const pr = new Chess('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    expect(pr.move({ from: 'a7', to: 'a8', promotion: 'n' }).san).toBe('a8=N');
  });
});
