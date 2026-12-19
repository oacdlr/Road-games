import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'tictactoe',
  title: 'Tic-Tac-Toe',
  category: 'Board',
  icon: '❌',
  color: '#4cc9f0',
  tagline: 'Classic & Ultimate (9 boards)',
  statKind: 'wins',
  players: '1–2',
  howTo: [
    '<b>Classic:</b> take turns placing ✕ and ◯. Three in a row (any direction) wins.',
    '<b>Ultimate:</b> nine small boards make one big board. Win a small board to claim it, and win three small boards in a row to win the game.',
    'The twist: the square you play in decides which small board your opponent must play in next (it is highlighted).',
    'If that board is already finished, your opponent may play anywhere.',
  ],
};
export default meta;
