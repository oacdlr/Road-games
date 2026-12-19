import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'sudoku',
  title: 'Sudoku',
  category: 'Puzzle',
  icon: '9️⃣',
  color: '#06d6a0',
  tagline: 'Fresh puzzles, 4 difficulty levels',
  statKind: 'time',
  players: '1',
  howTo: [
    'Fill the grid so every <b>row</b>, <b>column</b> and <b>3×3 box</b> contains the digits 1–9 exactly once.',
    'Tap a square, then tap a number below. Tap ✏️ to switch to pencil notes.',
    'Clashing digits turn red. 💡 Hint fills in the selected square (or a random one).',
    'Every puzzle is freshly generated and has exactly one solution.',
  ],
};
export default meta;
