import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'connect4',
  title: 'Four in a Row',
  category: 'Board',
  icon: '🔴',
  color: '#ff5d73',
  tagline: 'Drop discs, line up four',
  statKind: 'wins',
  players: '1–2',
  howTo: [
    'Tap a column to drop a disc. It falls to the lowest empty spot.',
    'Line up <b>four of your discs</b> horizontally, vertically or diagonally to win.',
    'If the board fills up with no line of four, it is a draw.',
    'Tip: the middle column is the strongest — and watch out for your opponent’s threes!',
  ],
};
export default meta;
