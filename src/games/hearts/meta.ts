import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'hearts',
  title: 'Hearts',
  category: 'Cards & Tiles',
  icon: '♥️',
  color: '#d62839',
  tagline: 'Dodge hearts and the Queen of Spades',
  statKind: 'wins',
  players: '1 vs 3 AI',
  howTo: [
    'Four players, 13 tricks per round. Each heart you take is <b>1 point</b>, the <b>Queen of Spades is 13</b>. Lowest total wins when someone reaches the limit.',
    'Before each round pass 3 cards (left, right, across — every 4th round nobody passes).',
    'The 2♣ leads the first trick. You must follow the suit that was led if you can; the highest card of that suit wins the trick. Aces are high.',
    'You can’t lead hearts until one has been played on another suit (“hearts are broken”), and nobody may dump points on the very first trick.',
    '🌙 Take <b>all 26 points</b> in a round to “shoot the moon”: you score 0 and everyone else gets 26!',
  ],
};
export default meta;
