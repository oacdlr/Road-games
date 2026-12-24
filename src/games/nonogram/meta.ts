import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'nonogram',
  title: 'Pixel Logic',
  category: 'Puzzle',
  icon: '🖼️',
  color: '#118ab2',
  tagline: 'Paint the hidden picture from number clues',
  statKind: 'time',
  howTo: [
    'Each number is a run of filled squares in that row or column, in order. <b>2 1</b> means two filled, at least one gap, then one filled.',
    'Tap a square to fill it, or drag along a row or column to fill many at once.',
    'Switch to <b>✕ Mark</b> to cross out squares you know are empty — it helps you think.',
    'Every puzzle has exactly one answer and can be solved by logic alone, no guessing. Finished clues fade out.',
    'Try the 📅 Daily puzzle — everyone gets the same one each day.',
  ],
};
export default meta;
