import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'pipes',
  title: 'Pipe Link',
  category: 'Puzzle',
  icon: '🔗',
  color: '#06d6a0',
  tagline: 'Link matching dots, fill every square',
  statKind: 'score',
  howTo: [
    'Drag from a dot to draw a pipe. Connect each pair of <b>same-colored dots</b>.',
    'Pipes can’t cross or branch. Drawing through another pipe cuts it.',
    'To finish a level every pair must be linked <b>and every square filled</b>.',
    'Drag back along a pipe to shorten it, or start from a dot again to redraw. 💡 Hint lays down one correct pipe.',
    'Link every pipe in one stroke each for a ⭐ Perfect. Levels go on forever — five grid sizes to master.',
  ],
};
export default meta;
