import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'freecell',
  title: 'FreeCell',
  category: 'Cards & Tiles',
  icon: '🂡',
  color: '#2a9d8f',
  tagline: 'Numbered deals, almost all solvable',
  statKind: 'wins',
  players: '1',
  howTo: [
    'Goal: move all 52 cards to the four <b>foundations</b> (top right), building each suit up from Ace to King.',
    'In the tableau, stack cards <b>down in alternating colours</b> (red 7 on black 8). Any card can go into an empty column.',
    'The four <b>free cells</b> (top left) each hold one card.',
    '<b>Tap</b> a card to send it to the best spot, or <b>drag</b> it (or an ordered run) where you want. Long runs need free cells or empty columns.',
    'Safe cards fly to the foundations automatically. Every deal has a number — ⟲ replays it.',
  ],
};
export default meta;
