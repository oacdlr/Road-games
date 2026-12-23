import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'backgammon',
  title: 'Backgammon',
  category: 'Board',
  icon: '🎲',
  color: '#c08552',
  tagline: 'Race home, hit blots, double the stakes',
  statKind: 'wins',
  players: '1–2',
  howTo: [
    'You are ⚪. Move all 15 checkers around the board into your home (the bottom-right quarter), then bear them off. First to bear off all 15 wins.',
    'Tap <b>🎲 Roll</b>, then tap a checker (a yellow dot marks movable ones) and tap a glowing point to move it by one die. A checker with only one possible move goes there straight away.',
    'You cannot land on a point with 2+ enemy checkers. Landing on a single enemy checker (a <b>blot</b>) sends it to the bar — it must re-enter before anything else moves.',
    'Doubles are played four times. You must use both dice if you can (or the larger one).',
    'Before rolling you may <b>double</b> the stakes. The opponent takes (and owns the cube) or drops and loses. Gammons ×2, backgammons ×3.',
  ],
};
export default meta;
