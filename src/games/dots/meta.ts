import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'dots',
  title: 'Dots & Boxes',
  category: 'Board',
  icon: '🔳',
  color: '#ff6b6b',
  tagline: 'Draw lines, close boxes',
  statKind: 'wins',
  players: '1–2',
  howTo: [
    'Take turns tapping between two dots to draw a line.',
    'Draw the <b>fourth side of a box</b> to claim it — and then you must move again.',
    'When all boxes are claimed, whoever has more wins.',
    'Tip: avoid drawing the third side of a box — that hands it to your opponent. Late in the game, giving away a short chain to win a long one is the key trick.',
  ],
};
export default meta;
