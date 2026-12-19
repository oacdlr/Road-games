import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'solitaire',
  title: 'Solitaire',
  category: 'Cards & Tiles',
  icon: '🃏',
  color: '#3a86ff',
  tagline: 'Klondike, draw 1 or draw 3',
  statKind: 'wins',
  players: '1',
  howTo: [
    'Build four <b>foundations</b> (top right) from Ace to King, one per suit.',
    'On the table, stack cards in <b>descending order</b> with <b>alternating colours</b>. Only a King can go in an empty column.',
    '<b>Tap</b> a card to send it to the best spot automatically, or <b>drag</b> it (and the cards on top of it) where you want.',
    'Tap the deck to draw. When it runs out, tap it again to recycle the discard pile.',
    'Once every card is face up, the game finishes itself.',
  ],
};
export default meta;
