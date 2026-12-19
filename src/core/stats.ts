import { storage } from './storage';
import type { EndReport } from './types';

export interface GameStats {
  played: number;
  wins: number;
  losses: number;
  draws: number;
  /** Best score per score key ('' = default). */
  best: Record<string, number>;
  last?: number;
}

const empty = (): GameStats => ({ played: 0, wins: 0, losses: 0, draws: 0, best: {} });

export function getStats(id: string): GameStats {
  return { ...empty(), ...storage.get<Partial<GameStats>>(`stats:${id}`, {}) };
}

/** Pure reducer so it can be unit tested. */
export function applyReport(s: GameStats, r: EndReport, lowerIsBetter: boolean, now = Date.now()): GameStats {
  const next: GameStats = { ...s, best: { ...s.best }, played: s.played + 1, last: now };
  if (r.outcome === 'win') next.wins++;
  else if (r.outcome === 'loss') next.losses++;
  else if (r.outcome === 'draw') next.draws++;
  if (typeof r.score === 'number' && Number.isFinite(r.score)) {
    const k = r.scoreKey ?? '';
    const prev = next.best[k];
    const better = prev === undefined || (lowerIsBetter ? r.score < prev : r.score > prev);
    if (better) next.best[k] = r.score;
  }
  return next;
}

export function recordEnd(id: string, r: EndReport, lowerIsBetter = false): GameStats {
  const next = applyReport(getStats(id), r, lowerIsBetter);
  storage.set(`stats:${id}`, next);
  return next;
}

export function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}
