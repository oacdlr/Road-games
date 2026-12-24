import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'bricks',
  title: 'Brick Blitz',
  category: 'Action',
  icon: '🧱',
  color: '#6366f1',
  tagline: 'Bounce the ball, smash every brick',
  statKind: 'score',
  howTo: [
    'Drag anywhere on the screen to slide the paddle — your finger doesn’t need to be on it. Tap to launch the ball.',
    'Break every colored brick to clear the level. Outlined bricks take extra hits; silver bricks can’t be broken.',
    'Bricks with a white dot drop power-ups: ↔ wider paddle, ⁂ multi-ball, 🐢 slow ball, ⚡ lasers, 🔥 fireball (smashes straight through), ❤ extra life.',
    'The ball speeds up the more you hit. 20 levels — your progress is saved, so you can start from any level you’ve reached.',
  ],
};
export default meta;
