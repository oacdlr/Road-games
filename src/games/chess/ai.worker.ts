import { searchBest, LEVELS } from './engine';

self.onmessage = (e: MessageEvent<{ id: number; fen: string; level: string }>) => {
  const { id, fen, level } = e.data;
  const move = searchBest(fen, LEVELS[level] ?? LEVELS.medium);
  (self as unknown as Worker).postMessage({ id, move });
};
