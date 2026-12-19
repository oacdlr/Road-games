/** Critter Clash — original creatures, moves and the type chart. */

export type Type = 'flame' | 'tide' | 'leaf' | 'spark' | 'stone' | 'gust' | 'frost' | 'spirit' | 'brawl';

export const TYPES: Record<Type, { name: string; icon: string; color: string }> = {
  flame: { name: 'Flame', icon: '🔥', color: '#f3722c' },
  tide: { name: 'Tide', icon: '💧', color: '#4895ef' },
  leaf: { name: 'Leaf', icon: '🌿', color: '#52b788' },
  spark: { name: 'Spark', icon: '⚡', color: '#f9c74f' },
  stone: { name: 'Stone', icon: '🪨', color: '#a68a64' },
  gust: { name: 'Gust', icon: '🌪️', color: '#9bb1c9' },
  frost: { name: 'Frost', icon: '❄️', color: '#90e0ef' },
  spirit: { name: 'Spirit', icon: '👻', color: '#9d4edd' },
  brawl: { name: 'Brawl', icon: '👊', color: '#adb5bd' },
};

/** attacker type → defender types it hits for ×2 / ×0.5. Everything else is ×1. */
const STRONG: Partial<Record<Type, Type[]>> = {
  flame: ['leaf', 'frost'],
  tide: ['flame', 'stone'],
  leaf: ['tide', 'stone'],
  spark: ['tide', 'gust'],
  stone: ['flame', 'spark', 'frost'],
  gust: ['leaf', 'spirit'],
  frost: ['leaf', 'gust'],
  spirit: ['spirit', 'spark'],
};
const WEAK: Partial<Record<Type, Type[]>> = {
  flame: ['tide', 'stone', 'flame'],
  tide: ['tide', 'leaf'],
  leaf: ['flame', 'gust', 'leaf'],
  spark: ['stone', 'leaf', 'spark'],
  stone: ['stone'],
  gust: ['spark', 'stone', 'frost'],
  frost: ['flame', 'frost', 'tide'],
  spirit: ['stone'],
  brawl: ['spirit'],
};

export function effectiveness(move: Type, def: Type): number {
  if (STRONG[move]?.includes(def)) return 2;
  if (WEAK[move]?.includes(def)) return 0.5;
  return 1;
}

export type Status = 'burn' | 'poison' | 'para' | 'sleep' | 'freeze';
export const STATUS: Record<Status, { name: string; icon: string }> = {
  burn: { name: 'Burned', icon: '♨️' },
  poison: { name: 'Poisoned', icon: '☠️' },
  para: { name: 'Zapped', icon: '⚡' },
  sleep: { name: 'Asleep', icon: '💤' },
  freeze: { name: 'Frozen', icon: '🧊' },
};

export type Stat = 'atk' | 'def' | 'spd';

export interface Move {
  name: string;
  type: Type;
  /** 0 = status move. */
  power: number;
  acc: number;
  priority?: number;
  /** Chance (0..1) to inflict a status on the target; for status moves, chance is 1 (after accuracy). */
  inflict?: { status: Status; chance: number };
  /** Stage change: on the user (self) or the target. */
  boost?: { stat: Stat; stages: number; self: boolean; chance?: number };
  heal?: number;
  drain?: number;
  desc: string;
}

/** Uses per battle: heals are scarce, so no battle can stall forever. */
export const ppOf = (m: Move) => (m.power > 0 ? 12 : m.heal ? 2 : 5);

/** Used automatically when a critter has no PP left; hurts the user too. */
export const STRUGGLE: Move = { name: 'Last Stand', type: 'brawl', power: 50, acc: 100, desc: 'Out of moves! Hurts the user too.' };

export const MOVES: Record<string, Move> = {
  ember: { name: 'Ember Flick', type: 'flame', power: 40, acc: 100, inflict: { status: 'burn', chance: 0.1 }, desc: 'May burn.' },
  flare: { name: 'Flare Burst', type: 'flame', power: 85, acc: 90, inflict: { status: 'burn', chance: 0.2 }, desc: 'Big blast. May burn.' },
  haze: { name: 'Heat Haze', type: 'flame', power: 0, acc: 85, inflict: { status: 'burn', chance: 1 }, desc: 'Burns the target.' },
  bubble: { name: 'Bubble Jet', type: 'tide', power: 40, acc: 100, desc: 'A quick splash.' },
  crash: { name: 'Tidal Crash', type: 'tide', power: 85, acc: 90, desc: 'A crushing wave.' },
  rain: { name: 'Soothing Rain', type: 'tide', power: 0, acc: 100, heal: 0.5, desc: 'Heal half your HP.' },
  leaf: { name: 'Leaf Toss', type: 'leaf', power: 40, acc: 100, desc: 'Sharp leaves.' },
  thorns: { name: 'Thorn Storm', type: 'leaf', power: 85, acc: 90, desc: 'A storm of thorns.' },
  spores: { name: 'Snooze Spores', type: 'leaf', power: 0, acc: 75, inflict: { status: 'sleep', chance: 1 }, desc: 'Puts the target to sleep.' },
  sap: { name: 'Sap Sip', type: 'leaf', power: 60, acc: 100, drain: 0.5, desc: 'Heals half the damage dealt.' },
  toxic: { name: 'Toxic Thorn', type: 'leaf', power: 0, acc: 90, inflict: { status: 'poison', chance: 1 }, desc: 'Poisons the target.' },
  nip: { name: 'Static Nip', type: 'spark', power: 40, acc: 100, inflict: { status: 'para', chance: 0.1 }, desc: 'May zap.' },
  thunder: { name: 'Thunderclap', type: 'spark', power: 90, acc: 85, inflict: { status: 'para', chance: 0.2 }, desc: 'Loud and strong. May zap.' },
  jolt: { name: 'Jolt Wave', type: 'spark', power: 0, acc: 90, inflict: { status: 'para', chance: 1 }, desc: 'Zaps the target (slow, may freeze up).' },
  pebble: { name: 'Pebble Shot', type: 'stone', power: 45, acc: 95, desc: 'Flings stones.' },
  slide: { name: 'Rockslide', type: 'stone', power: 80, acc: 90, desc: 'Boulders tumble down.' },
  harden: { name: 'Harden', type: 'stone', power: 0, acc: 100, boost: { stat: 'def', stages: 2, self: true }, desc: 'Sharply raises Defense.' },
  slash: { name: 'Gust Slash', type: 'gust', power: 40, acc: 100, desc: 'A cutting breeze.' },
  cyclone: { name: 'Cyclone', type: 'gust', power: 80, acc: 90, desc: 'A spinning gale.' },
  dart: { name: 'Quick Dart', type: 'gust', power: 35, acc: 100, priority: 1, desc: 'Always strikes first.' },
  tailwind: { name: 'Tailwind', type: 'gust', power: 0, acc: 100, boost: { stat: 'spd', stages: 2, self: true }, desc: 'Sharply raises Speed.' },
  shard: { name: 'Ice Shard', type: 'frost', power: 40, acc: 100, priority: 1, desc: 'Always strikes first.' },
  blizzard: { name: 'Blizzard Bite', type: 'frost', power: 80, acc: 90, inflict: { status: 'freeze', chance: 0.15 }, desc: 'May freeze.' },
  chill: { name: 'Chill Breath', type: 'frost', power: 0, acc: 95, boost: { stat: 'spd', stages: -2, self: false }, desc: 'Sharply lowers target Speed.' },
  haunt: { name: 'Haunt', type: 'spirit', power: 45, acc: 100, desc: 'A spooky touch.' },
  wail: { name: 'Shadow Wail', type: 'spirit', power: 80, acc: 95, boost: { stat: 'atk', stages: -1, self: false, chance: 0.2 }, desc: 'May lower target Attack.' },
  mist: { name: 'Curse Mist', type: 'spirit', power: 0, acc: 90, inflict: { status: 'poison', chance: 1 }, desc: 'Poisons the target.' },
  lullaby: { name: 'Moon Lullaby', type: 'spirit', power: 0, acc: 70, inflict: { status: 'sleep', chance: 1 }, desc: 'Sings the target to sleep.' },
  tackle: { name: 'Tackle', type: 'brawl', power: 45, acc: 100, desc: 'A plain hit.' },
  slam: { name: 'Body Slam', type: 'brawl', power: 75, acc: 95, inflict: { status: 'para', chance: 0.2 }, desc: 'May zap.' },
  bulk: { name: 'Bulk Up', type: 'brawl', power: 0, acc: 100, boost: { stat: 'atk', stages: 2, self: true }, desc: 'Sharply raises Attack.' },
  snack: { name: 'Snack Break', type: 'brawl', power: 0, acc: 100, heal: 0.5, desc: 'Heal half your HP.' },
  growl: { name: 'Growl', type: 'brawl', power: 0, acc: 100, boost: { stat: 'atk', stages: -1, self: false }, desc: 'Lowers target Attack.' },
};

export interface Species {
  id: string;
  name: string;
  icon: string;
  type: Type;
  hp: number;
  atk: number;
  def: number;
  spd: number;
  moves: [string, string, string, string];
}

const S = (id: string, name: string, icon: string, type: Type, hp: number, atk: number, def: number, spd: number, moves: [string, string, string, string]): Species => ({ id, name, icon, type, hp, atk, def, spd, moves });

export const SPECIES: Species[] = [
  S('cindercub', 'Cindercub', '🦊', 'flame', 70, 85, 60, 95, ['ember', 'flare', 'dart', 'haze']),
  S('kindlewyrm', 'Kindlewyrm', '🐉', 'flame', 90, 95, 75, 55, ['flare', 'slide', 'bulk', 'ember']),
  S('emberhen', 'Emberhen', '🐓', 'flame', 75, 80, 65, 85, ['flare', 'slash', 'haze', 'snack']),
  S('puddlepup', 'Puddlepup', '🐸', 'tide', 80, 70, 70, 80, ['bubble', 'crash', 'leaf', 'rain']),
  S('splashfin', 'Splashfin', '🐬', 'tide', 75, 85, 60, 95, ['crash', 'shard', 'dart', 'bubble']),
  S('tidalshell', 'Tidalshell', '🐢', 'tide', 100, 65, 100, 35, ['crash', 'pebble', 'harden', 'rain']),
  S('thornhog', 'Thornhog', '🦔', 'leaf', 75, 85, 80, 60, ['thorns', 'pebble', 'toxic', 'sap']),
  S('mossloth', 'Mossloth', '🦥', 'leaf', 105, 65, 85, 30, ['sap', 'spores', 'slam', 'thorns']),
  S('buzzwatt', 'Buzzwatt', '🐝', 'spark', 60, 80, 55, 110, ['nip', 'thunder', 'jolt', 'dart']),
  S('voltgecko', 'Voltgecko', '🦎', 'spark', 75, 90, 65, 85, ['thunder', 'leaf', 'nip', 'bulk']),
  S('boulderhorn', 'Boulderhorn', '🦏', 'stone', 95, 95, 95, 30, ['slide', 'slam', 'harden', 'pebble']),
  S('cragclaw', 'Cragclaw', '🦀', 'stone', 70, 90, 100, 50, ['slide', 'crash', 'bulk', 'pebble']),
  S('galehawk', 'Galehawk', '🦅', 'gust', 70, 90, 60, 105, ['cyclone', 'dart', 'tailwind', 'slam']),
  S('breezewing', 'Breezewing', '🦋', 'gust', 65, 70, 65, 95, ['cyclone', 'spores', 'slash', 'snack']),
  S('frostwaddle', 'Frostwaddle', '🐧', 'frost', 80, 80, 75, 70, ['blizzard', 'shard', 'bubble', 'chill']),
  S('glacierpup', 'Glacierpup', '🦭', 'frost', 100, 75, 85, 45, ['blizzard', 'crash', 'chill', 'snack']),
  S('wispling', 'Wispling', '👻', 'spirit', 65, 80, 60, 100, ['wail', 'haunt', 'mist', 'lullaby']),
  S('hootshade', 'Hootshade', '🦉', 'spirit', 85, 80, 75, 65, ['wail', 'cyclone', 'lullaby', 'growl']),
];

export const speciesById = (id: string) => SPECIES.find((s) => s.id === id)!;

export interface Trainer {
  name: string;
  icon: string;
  level: 'easy' | 'medium' | 'hard';
  team: [string, string, string];
  /** Stat multiplier for the trainer's critters. */
  boost: number;
  quote: string;
}

export const LADDER: Trainer[] = [
  { name: 'Rookie Remy', icon: '🧒', level: 'easy', team: ['puddlepup', 'cindercub', 'thornhog'], boost: 0.9, quote: 'I just got my first critters!' },
  { name: 'Camper Juno', icon: '🏕️', level: 'easy', team: ['mossloth', 'breezewing', 'emberhen'], boost: 0.95, quote: 'Nature is on my side!' },
  { name: 'Fisher Oona', icon: '🎣', level: 'medium', team: ['splashfin', 'tidalshell', 'frostwaddle'], boost: 1, quote: 'Hope you can swim.' },
  { name: 'Sparky Lu', icon: '🔋', level: 'medium', team: ['buzzwatt', 'voltgecko', 'galehawk'], boost: 1, quote: 'Fully charged and ready!' },
  { name: 'Ranger Tavi', icon: '🥾', level: 'medium', team: ['boulderhorn', 'cragclaw', 'thornhog'], boost: 1.03, quote: 'Solid as a mountain.' },
  { name: 'Mystic Ines', icon: '🔮', level: 'hard', team: ['wispling', 'hootshade', 'breezewing'], boost: 1.05, quote: 'I saw this battle in a dream…' },
  { name: 'Ace Bruno', icon: '🥇', level: 'hard', team: ['galehawk', 'kindlewyrm', 'glacierpup'], boost: 1.08, quote: 'Only the best get this far.' },
  { name: 'Champion Vex', icon: '👑', level: 'hard', team: ['kindlewyrm', 'splashfin', 'boulderhorn'], boost: 1.12, quote: 'So you want the crown? Earn it.' },
];
