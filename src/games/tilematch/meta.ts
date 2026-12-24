import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'tilematch',
  title: 'Tile Match',
  category: 'Cards & Tiles',
  icon: '🀄',
  color: '#c08a00',
  tagline: 'Clear the stacked tiles in matching pairs',
  statKind: 'time',
  howTo: [
    'Tap two <b>matching free tiles</b> to remove them. Clear the whole stack to win.',
    'A tile is free when nothing sits on top of it <b>and</b> its left or right side is open. Blocked tiles look darker.',
    'Every deal can be solved — but the order you choose matters! Use ↶ Undo to back out of a dead end.',
    '💡 Hint shows a pair. 🔀 Shuffle rearranges the remaining tiles (always into a solvable position).',
  ],
};
export default meta;
