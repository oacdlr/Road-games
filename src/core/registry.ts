import type { Category, GameMeta, GameModule } from './types';

export interface RegistryEntry extends GameMeta {
  load: () => Promise<GameModule>;
}

/**
 * Central game registry. To add a game: create src/games/<id>/ with meta.ts + index.ts
 * (exporting `create`), then add one line below.
 */
import chess from '../games/chess/meta';
import connect4 from '../games/connect4/meta';
import g2048 from '../games/g2048/meta';
import battleship from '../games/battleship/meta';
import tictactoe from '../games/tictactoe/meta';
import reversi from '../games/reversi/meta';
import checkers from '../games/checkers/meta';
import mancala from '../games/mancala/meta';
import minesweeper from '../games/minesweeper/meta';
import sudoku from '../games/sudoku/meta';
import snake from '../games/snake/meta';
import solitaire from '../games/solitaire/meta';
import sprout from '../games/sprout/meta';
import kitchen from '../games/kitchen/meta';
import critters from '../games/critters/meta';
import dominoes from '../games/dominoes/meta';
import ludo from '../games/ludo/meta';
import backgammonMeta from '../games/backgammon/meta';
import dotsMeta from '../games/dots/meta';
import gomokuMeta from '../games/gomoku/meta';
import morrisMeta from '../games/morris/meta';
import freecellMeta from '../games/freecell/meta';
import spiderMeta from '../games/spider/meta';
import eightsMeta from '../games/eights/meta';
import heartsMeta from '../games/hearts/meta';
import nonogramMeta from '../games/nonogram/meta';
import letterlockMeta from '../games/letterlock/meta';
import pipesMeta from '../games/pipes/meta';
import tilematchMeta from '../games/tilematch/meta';
import bricksMeta from '../games/bricks/meta';
import gemsMeta from '../games/gems/meta';
import bubblesMeta from '../games/bubbles/meta';

export const GAMES: RegistryEntry[] = [
  { ...chess, load: () => import('../games/chess/index') },
  { ...battleship, load: () => import('../games/battleship/index') },
  { ...connect4, load: () => import('../games/connect4/index') },
  { ...checkers, load: () => import('../games/checkers/index') },
  { ...reversi, load: () => import('../games/reversi/index') },
  { ...ludo, load: () => import('../games/ludo/index') },
  { ...mancala, load: () => import('../games/mancala/index') },
  { ...tictactoe, load: () => import('../games/tictactoe/index') },
  { ...solitaire, load: () => import('../games/solitaire/index') },
  { ...dominoes, load: () => import('../games/dominoes/index') },
  { ...g2048, load: () => import('../games/g2048/index') },
  { ...minesweeper, load: () => import('../games/minesweeper/index') },
  { ...sudoku, load: () => import('../games/sudoku/index') },
  { ...snake, load: () => import('../games/snake/index') },
  { ...sprout, load: () => import('../games/sprout/index') },
  { ...kitchen, load: () => import('../games/kitchen/index') },
  { ...critters, load: () => import('../games/critters/index') },
  { ...backgammonMeta, load: () => import('../games/backgammon/index') },
  { ...dotsMeta, load: () => import('../games/dots/index') },
  { ...gomokuMeta, load: () => import('../games/gomoku/index') },
  { ...morrisMeta, load: () => import('../games/morris/index') },
  { ...freecellMeta, load: () => import('../games/freecell/index') },
  { ...spiderMeta, load: () => import('../games/spider/index') },
  { ...eightsMeta, load: () => import('../games/eights/index') },
  { ...heartsMeta, load: () => import('../games/hearts/index') },
  { ...nonogramMeta, load: () => import('../games/nonogram/index') },
  { ...letterlockMeta, load: () => import('../games/letterlock/index') },
  { ...pipesMeta, load: () => import('../games/pipes/index') },
  { ...tilematchMeta, load: () => import('../games/tilematch/index') },
  { ...bricksMeta, load: () => import('../games/bricks/index') },
  { ...gemsMeta, load: () => import('../games/gems/index') },
  { ...bubblesMeta, load: () => import('../games/bubbles/index') },
];

export const CATEGORIES: Category[] = ['Board', 'Cards & Tiles', 'Puzzle', 'Arcade', 'Action'];

export const findGame = (id: string) => GAMES.find((g) => g.id === id);
