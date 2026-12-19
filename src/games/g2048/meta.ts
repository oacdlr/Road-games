import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'g2048',
  title: '2048',
  category: 'Puzzle',
  icon: '🔢',
  color: '#f4a259',
  tagline: 'Slide and merge to 2048',
  statKind: 'score',
  players: '1',
  howTo: [
    '<b>Swipe</b> anywhere (or use arrow keys) to slide every tile in that direction.',
    'Two tiles with the same number merge into one: 2+2 → 4, 4+4 → 8…',
    'After every move a new 2 (or sometimes 4) appears.',
    'Reach the <b>2048</b> tile to win — then keep going for a high score. The game ends when no moves are left.',
    '<b>Undo</b> takes back your last move.',
  ],
};
export default meta;
