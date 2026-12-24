import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'bubbles',
  title: 'Bubble Pop',
  category: 'Arcade',
  icon: '🫧',
  color: '#3a86ff',
  tagline: 'Aim, bounce, pop three of a color',
  statKind: 'score',
  howTo: [
    'Touch and drag to aim — a dotted guide shows the path, including bounces off the walls. Let go to shoot.',
    'Group <b>3 or more</b> of the same color to pop them. Bubbles left hanging with nothing above them fall for big bonus points.',
    'Every few misses the ceiling drops a new row (the dots bottom-left count down). Don’t let bubbles cross the red line!',
    'Tap the small “next” bubble to swap it with the one you’re holding. Drag back below the shooter to cancel a shot.',
    'Clear the board to reach the next level — more colors, faster ceiling.',
  ],
};
export default meta;
