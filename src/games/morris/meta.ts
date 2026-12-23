import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'morris',
  title: "Nine Men's Morris",
  category: 'Board',
  icon: '⭕',
  color: '#a99bc4',
  tagline: 'Make mills, capture pieces',
  statKind: 'wins',
  players: '1–2',
  howTo: [
    'Each player has 9 pieces. First take turns <b>placing</b> them on empty points.',
    'Three of your pieces in a straight line along a board line is a <b>mill</b>: you then remove one enemy piece (not one in a mill, unless they all are).',
    'Once all pieces are placed, <b>move</b> one piece per turn to a neighbouring empty point. Tap a piece, then a yellow spot.',
    'When you are down to 3 pieces you may <b>fly</b> 🕊️ to any empty point.',
    'You lose with fewer than 3 pieces or no legal move.',
  ],
};
export default meta;
