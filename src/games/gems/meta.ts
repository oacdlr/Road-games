import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'gems',
  title: 'Gem Swap',
  category: 'Arcade',
  icon: '🍓',
  color: '#ef476f',
  tagline: 'Swipe to match three — chain the cascades',
  statKind: 'score',
  howTo: [
    'Swipe a fruit into a neighbour (or tap one, then tap next to it) to swap them. A swap must line up <b>3 or more</b> of a kind.',
    'Match <b>4 in a row</b> → striped piece that clears its whole row or column.',
    'Match in an <b>L or T</b> → bomb that blasts a 3×3 area. Match <b>5 in a row</b> → 🔮 orb: swap it with any piece to clear every piece of that kind.',
    'Falling pieces can chain combos for bonus points.',
    'Modes: 🎯 30 moves, ⏱ 90 seconds, or 🧘 Zen with no limit. If you stop for a few seconds a hint wiggles.',
  ],
};
export default meta;
