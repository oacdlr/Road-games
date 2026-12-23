import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'spider',
  title: 'Spider',
  category: 'Cards & Tiles',
  icon: '🕷️',
  color: '#6a4c93',
  tagline: 'Solitaire with 1, 2 or 4 suits',
  statKind: 'wins',
  players: '1',
  howTo: [
    'Build complete runs from <b>King down to Ace in one suit</b>. Finished runs leave the table — clear all 8 to win.',
    'Any card can go on a card one rank higher, whatever its suit. But only <b>same-suit</b> runs move together.',
    'Tap a card (or the top of a run) to move it to the best spot, or drag it. Face-down cards flip when uncovered.',
    'Stuck? Tap the stock (top left) to deal one more card onto every column — you can only deal when no column is empty.',
    '1 suit is relaxing, 4 suits is a real challenge. 💡 gives a hint.',
  ],
};
export default meta;
