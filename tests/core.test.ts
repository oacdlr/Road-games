import { describe, it, expect } from 'vitest';
import { applyReport, formatTime, type GameStats } from '../src/core/stats';
import { negamax, type SearchGame } from '../src/core/ai/minimax';

const empty: GameStats = { played: 0, wins: 0, losses: 0, draws: 0, best: {} };

describe('stats reducer', () => {
  it('counts outcomes', () => {
    let s = applyReport(empty, { outcome: 'win' }, false);
    s = applyReport(s, { outcome: 'loss' }, false);
    s = applyReport(s, { outcome: 'draw' }, false);
    s = applyReport(s, {}, false);
    expect(s).toMatchObject({ played: 4, wins: 1, losses: 1, draws: 1 });
  });
  it('keeps the best score (higher or lower is better)', () => {
    let s = applyReport(empty, { score: 100 }, false);
    s = applyReport(s, { score: 50 }, false);
    expect(s.best['']).toBe(100);
    let t = applyReport(empty, { score: 300, scoreKey: 'easy' }, true);
    t = applyReport(t, { score: 200, scoreKey: 'easy' }, true);
    t = applyReport(t, { score: 400, scoreKey: 'hard' }, true);
    expect(t.best).toEqual({ easy: 200, hard: 400 });
  });
  it('formats times', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(125.7)).toBe('2:05');
  });
});

describe('generic negamax', () => {
  // Nim: take 1-3 from a pile; taking the last stone wins.
  const nim: SearchGame<{ n: number }, number> = {
    moves: (s) => [1, 2, 3].filter((k) => k <= s.n),
    apply: (s, m) => ({ n: s.n - m }),
    isTerminal: (s) => s.n === 0,
    evaluate: (s) => (s.n === 0 ? -1 : 0),
  };
  it('plays perfect Nim', () => {
    for (const n of [5, 6, 7, 9, 10, 11]) {
      const r = negamax(nim, { n }, 12);
      expect((n - (r.move as number)) % 4).toBe(0);
      expect(r.score).toBe(1);
    }
  });
});
