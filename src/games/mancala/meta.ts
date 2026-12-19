import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'mancala',
  title: 'Mancala',
  category: 'Board',
  icon: '🥜',
  color: '#c08552',
  tagline: 'Sow seeds, fill your store',
  statKind: 'wins',
  players: '1–2',
  howTo: [
    'Tap one of <b>your</b> pits to pick up all its seeds and sow them one by one counter-clockwise (skipping the opponent’s store).',
    'If your last seed lands in <b>your store</b>, you get another turn.',
    'If your last seed lands in one of your <b>empty</b> pits, you capture it plus all seeds in the pit directly opposite.',
    'When one side runs out of seeds, the other side’s seeds go to their owner. Most seeds in store wins.',
  ],
};
export default meta;
