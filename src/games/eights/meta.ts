import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'eights',
  title: 'Crazy Eights',
  category: 'Cards & Tiles',
  icon: '🎴',
  color: '#e76f51',
  tagline: 'Match suit or rank — eights are wild',
  statKind: 'wins',
  players: '1 vs 1–3 AI',
  howTo: [
    'Get rid of all your cards first. Play one card on the pile that matches its <b>suit</b> or its <b>rank</b> (raised cards are playable).',
    'An <b>8 is wild</b>: play it on anything and choose the next suit.',
    'Can’t play? Tap the draw pile. If the card you draw fits you may play it, otherwise your turn passes.',
    'When someone goes out they score the cards left in everyone else’s hands: 8 = 50, J/Q/K = 10, A = 1, others face value.',
  ],
};
export default meta;
