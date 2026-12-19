import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'reversi',
  title: 'Reversi',
  category: 'Board',
  icon: '⚫',
  color: '#2ec4b6',
  tagline: 'Flip discs, own the board',
  statKind: 'wins',
  players: '1–2',
  howTo: [
    'Tap a highlighted square to place a disc. It must <b>sandwich</b> at least one line of enemy discs between it and another of yours.',
    'Every sandwiched disc flips to your color.',
    'If you have no legal move your turn is skipped automatically.',
    'When neither player can move, the player with the most discs wins. Corners can never be flipped — grab them!',
  ],
};
export default meta;
