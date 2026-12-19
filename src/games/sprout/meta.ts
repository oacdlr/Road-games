import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'sprout',
  title: 'Sprout Siege',
  category: 'Action',
  icon: '🌼',
  color: '#90be6d',
  tagline: 'Garden lane defense · 10 levels',
  statKind: 'score',
  players: '1',
  howTo: [
    'The Gloomies 🐌🐛🪲 are marching through your garden! Stop them reaching the far end of any lane.',
    'Tap a <b>defender card</b>, then tap a square to plant it. Each costs 💧 dew.',
    'Collect dew by tapping the 💧 drops that fall from the sky and pop out of 🌼 Dew Daisies (they also collect themselves after a few seconds).',
    'Each lane has one 🐝 bee: if a Gloomy slips through, the bee clears that lane once. A second leak loses the level.',
    'Use ⛏ to dig up a defender. New defenders and tougher Gloomies unlock as you go. ⏩ speeds things up.',
  ],
};
export default meta;
