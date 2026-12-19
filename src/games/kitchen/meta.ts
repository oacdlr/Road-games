import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'kitchen',
  title: 'Kitchen Kerfuffle',
  category: 'Action',
  icon: '🍳',
  color: '#f4a261',
  tagline: 'Cook, plate, serve · 4 kitchens',
  statKind: 'score',
  players: '1',
  howTo: [
    'Customers pin <b>tickets</b> at the top. Cook what they ask for before their patience bar runs out!',
    'You have one pair of hands. Tap a <b>bin</b> to grab an ingredient, then tap a station: <b>🔪 Chop</b> boards for veg, fish and cheese, <b>🔥 Cook</b> stoves for meat, eggs, noodles and rice.',
    'Grab a 🍽️ <b>plate</b>, put it on a counter, and tap it with ready food (or tap ready food while holding the plate). Buns and tortillas go straight on.',
    'Take the plate and tap 🛎️ (or the ticket) to serve. Faster service = bigger tips. Don’t leave food on the stove — it burns! 🗑️ throws things away.',
    'Rounds last 2½ minutes. Earn ⭐ to unlock the next kitchen.',
  ],
};
export default meta;
