import type { Category, GameMeta, GameModule } from './types';

export interface RegistryEntry extends GameMeta {
  load: () => Promise<GameModule>;
}

/**
 * Central game registry. To add a game: create src/games/<id>/ with meta.ts + index.ts
 * (exporting `create`), then add one line below.
 */
import chess from '../games/chess/meta';

export const GAMES: RegistryEntry[] = [
  { ...chess, load: () => import('../games/chess/index') },
];

export const CATEGORIES: Category[] = ['Board', 'Cards & Tiles', 'Puzzle', 'Arcade', 'Action'];

export const findGame = (id: string) => GAMES.find((g) => g.id === id);
