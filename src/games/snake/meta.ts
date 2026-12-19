import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'snake',
  title: 'Snake',
  category: 'Arcade',
  icon: '🐍',
  color: '#80ed99',
  tagline: 'Swipe to slither and grow',
  statKind: 'score',
  players: '1',
  howTo: [
    '<b>Swipe</b> anywhere to steer (or use the on-screen arrows / keyboard arrows).',
    'Eat 🍎 to grow. Every 5 apples a ⭐ appears for a few seconds — worth 5 points!',
    'Don’t bite yourself. In <b>Walls</b> mode the edges are deadly; in <b>Wrap</b> mode you come out the other side.',
    'The snake speeds up a little as you grow.',
  ],
};
export default meta;
