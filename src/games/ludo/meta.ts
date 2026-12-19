import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'ludo',
  title: 'Ludo',
  category: 'Board',
  icon: '🎲',
  color: '#f28482',
  tagline: '2–4 players, race your tokens home',
  statKind: 'wins',
  players: '1–4',
  howTo: [
    'Tap <b>Roll</b>, then tap the token you want to move (it hops automatically if only one can move).',
    'Roll a <b>6</b> to bring a token out of your base. A 6 also gives you another roll — but three 6s in a row ends your turn.',
    'Land on an enemy token to send it back to its base (and roll again). Starred ★ and start squares are safe.',
    'After a full lap, tokens enter your coloured home column. You need the exact roll to reach the centre.',
    'First to bring all four tokens home wins!',
  ],
};
export default meta;
