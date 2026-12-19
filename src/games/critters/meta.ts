import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'critters',
  title: 'Critter Clash',
  category: 'Action',
  icon: '🦔',
  color: '#9d4edd',
  tagline: '18 critters · trainer ladder · 2P',
  statKind: 'wins',
  players: '1–2',
  howTo: [
    'Pick a team of <b>3 critters</b> (long-press any critter to see its stats and moves). The first one leads.',
    'Each turn, choose one of 4 moves or switch to a teammate. Faster critters act first; switching always goes first.',
    '<b>Types matter:</b> 🔥 beats 🌿 ❄️ · 💧 beats 🔥 🪨 · 🌿 beats 💧 🪨 · ⚡ beats 💧 🌪️ · 🪨 beats 🔥 ⚡ ❄️ · 🌪️ beats 🌿 👻 · ❄️ beats 🌿 🌪️ · 👻 beats 👻 ⚡. Same-type moves get a 1.5× boost. 💥 on a move = super effective, 🛡️ = resisted.',
    'Status: ♨️ burn (chip damage, weaker hits), ☠️ poison (bigger chip), ⚡ zapped (slow, may skip turn), 💤 sleep and 🧊 freeze (can’t move). Moves have limited PP.',
    'Climb the <b>Trainer Ladder</b> to face the Champion, play a quick battle, or pass the phone for a secret-team 2-player duel.',
  ],
};
export default meta;
