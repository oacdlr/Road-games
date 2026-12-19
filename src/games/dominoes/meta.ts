import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'dominoes',
  title: 'Dominoes',
  category: 'Cards & Tiles',
  icon: '<svg viewBox="0 0 40 40"><rect x="10" y="2" width="20" height="36" rx="4" fill="#fbf7ee" stroke="#2a2a3a" stroke-width="2"/><line x1="13" y1="20" x2="27" y2="20" stroke="#888" stroke-width="2"/><g fill="#1b1d2e"><circle cx="20" cy="11" r="2.6"/><circle cx="15.5" cy="25" r="2.4"/><circle cx="24.5" cy="25" r="2.4"/><circle cx="15.5" cy="32" r="2.4"/><circle cx="24.5" cy="32" r="2.4"/></g></svg>',
  color: '#e9c46a',
  tagline: 'Draw game vs 1–3 computer players',
  statKind: 'wins',
  players: '1 vs AI',
  howTo: [
    'Match a tile from your hand to either <b>open end</b> of the line. Playable tiles glow — tap one to play it.',
    'If a tile fits both ends you choose which side.',
    'No match? <b>Draw</b> from the boneyard until you can play. If the boneyard is empty you <b>pass</b>.',
    'First to empty their hand wins the round and scores the pips left in everyone else’s hands. If nobody can play, the lightest hand wins.',
    'Reach the target score to win the match.',
  ],
};
export default meta;
