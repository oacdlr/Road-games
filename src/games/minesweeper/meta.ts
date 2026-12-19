import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'minesweeper',
  title: 'Minesweeper',
  category: 'Puzzle',
  icon: '💣',
  color: '#8d99ae',
  tagline: 'Clear the field, flag the mines',
  statKind: 'time',
  players: '1',
  howTo: [
    '<b>Tap</b> a square to reveal it. Your first tap is always safe.',
    'Numbers show how many mines touch that square (including diagonals).',
    '<b>Long-press</b> to plant a 🚩 flag — or switch the 🚩 mode button on to flag with a simple tap.',
    'Tap a revealed number whose mines are all flagged to open all its other neighbours at once.',
    'Reveal every safe square to win. Best times are kept per difficulty.',
  ],
};
export default meta;
