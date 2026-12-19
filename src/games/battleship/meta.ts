import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'battleship',
  title: 'Sea Battle',
  category: 'Board',
  icon: '🚢',
  color: '#4cc9f0',
  tagline: 'Hide your fleet, sink theirs',
  statKind: 'wins',
  players: '1–2',
  howTo: [
    '<b>Place your fleet:</b> drag ships onto the grid, or tap a ship in the dock then tap a square. Tap a placed ship to rotate it. 🎲 places everything randomly.',
    '<b>Battle:</b> tap a square on the enemy grid to fire. 💥 is a hit, a dot is a miss.',
    'Sink all five enemy ships (5, 4, 3, 3 and 2 squares long) before they sink yours.',
    'Your own fleet and the enemy’s shots are shown on the small map below.',
    'Pass & play: the game hides each board behind a “pass the phone” screen.',
  ],
};
export default meta;
