import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'checkers',
  title: 'Checkers',
  category: 'Board',
  icon: '👑',
  color: '#e85d75',
  tagline: 'Jump, capture, crown kings',
  statKind: 'wins',
  players: '1–2',
  howTo: [
    'Tap one of your pieces, then tap a highlighted square. Men move diagonally <b>forward</b> one square.',
    'Capture by jumping over an enemy piece to the empty square beyond. <b>Captures are mandatory</b>, and you must keep jumping if you can.',
    'Reach the far row to be crowned a <b>king</b> 👑. Kings move and capture backwards too.',
    'Win by capturing or blocking all enemy pieces. 40 moves each without a capture or man move is a draw.',
  ],
};
export default meta;
