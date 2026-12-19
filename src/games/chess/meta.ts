import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'chess',
  title: 'Chess',
  category: 'Board',
  icon: '♞',
  color: '#8a93d6',
  tagline: 'Classic chess vs AI or a friend',
  statKind: 'wins',
  players: '1–2',
  howTo: [
    'Tap one of your pieces to see its legal moves (dots), then tap a highlighted square to move.',
    'Checkmate the enemy king to win. Stalemate, repetition and the 50-move rule are draws.',
    'Special moves are all supported: <b>castling</b> (move the king two squares), <b>en passant</b> and <b>promotion</b>.',
    '<b>Undo</b> takes back your last move (and the AI reply). <b>Flip</b> turns the board around.',
    'Pass-and-play: the board turns to face whoever is moving.',
  ],
};
export default meta;
