import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'gomoku',
  title: 'Five in a Row',
  category: 'Board',
  icon: '⚫',
  color: '#d9a55b',
  tagline: 'Line up five stones first',
  statKind: 'wins',
  players: '1–2',
  howTo: [
    'Players take turns placing a stone on an empty intersection. ⚫ goes first.',
    'Get <b>five (or more) stones in a row</b> — across, down or diagonally — to win.',
    'The stones are small, so by default you tap once to aim (a yellow crosshair appears) and tap the same spot again to place. You can switch to single-tap placing in the setup.',
    'Watch out for open threes (three in a row with both ends free) — they become unstoppable fours!',
  ],
};
export default meta;
