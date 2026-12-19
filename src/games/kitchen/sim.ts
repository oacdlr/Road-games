/**
 * Kitchen Kerfuffle — pure kitchen simulation.
 * One pair of hands: grab from bins, drop on stations, plate up, serve tickets.
 */

export type Prep = 'raw' | 'chopped' | 'cooked' | 'burnt';
export type Process = 'chop' | 'cook' | 'none';

export interface Ingredient {
  name: string;
  icon: string;
  process: Process;
}

export const INGREDIENTS: Record<string, Ingredient> = {
  lettuce: { name: 'Lettuce', icon: '🥬', process: 'chop' },
  tomato: { name: 'Tomato', icon: '🍅', process: 'chop' },
  bread: { name: 'Bun', icon: '🍞', process: 'none' },
  patty: { name: 'Patty', icon: '🥩', process: 'cook' },
  noodles: { name: 'Noodles', icon: '🍝', process: 'cook' },
  egg: { name: 'Egg', icon: '🥚', process: 'cook' },
  onion: { name: 'Onion', icon: '🧅', process: 'chop' },
  mushroom: { name: 'Mushroom', icon: '🍄', process: 'chop' },
  shrimp: { name: 'Shrimp', icon: '🦐', process: 'cook' },
  rice: { name: 'Rice', icon: '🍚', process: 'cook' },
  fish: { name: 'Fish', icon: '🐟', process: 'chop' },
  cucumber: { name: 'Cucumber', icon: '🥒', process: 'chop' },
  avocado: { name: 'Avocado', icon: '🥑', process: 'chop' },
  tortilla: { name: 'Tortilla', icon: '🫓', process: 'none' },
  cheese: { name: 'Cheese', icon: '🧀', process: 'chop' },
  pepper: { name: 'Pepper', icon: '🫑', process: 'chop' },
  corn: { name: 'Corn', icon: '🌽', process: 'cook' },
};

export interface Item {
  ing: string;
  prep: Prep;
}

/** The finished state an ingredient must reach before it can go on a plate. */
export function readyPrep(ing: string): Prep {
  const p = INGREDIENTS[ing].process;
  return p === 'chop' ? 'chopped' : p === 'cook' ? 'cooked' : 'raw';
}
export const isReady = (it: Item) => it.prep === readyPrep(it.ing);

export interface Recipe {
  id: string;
  name: string;
  icon: string;
  items: string[];
}

export interface Kitchen {
  id: number;
  name: string;
  icon: string;
  bins: string[];
  recipes: Recipe[];
  boards: number;
  stoves: number;
  counters: number;
  /** Seconds between new tickets at the start and the end of the round. */
  spawn: [number, number];
  maxOrders: number;
  /** Score needed for 1, 2 and 3 stars. */
  stars: [number, number, number];
}

const R = (id: string, name: string, icon: string, items: string[]): Recipe => ({ id, name, icon, items });

export const KITCHENS: Kitchen[] = [
  {
    id: 1,
    name: 'Sunny Snack Shack',
    icon: '🥗',
    bins: ['lettuce', 'tomato', 'bread', 'patty'],
    recipes: [R('salad', 'Garden Salad', '🥗', ['lettuce', 'tomato']), R('burger', 'Plain Burger', '🍔', ['bread', 'patty']), R('deluxe', 'Deluxe Burger', '🍔', ['bread', 'patty', 'lettuce', 'tomato'])],
    boards: 2,
    stoves: 2,
    counters: 3,
    spawn: [20, 13],
    maxOrders: 4,
    stars: [200, 380, 580],
  },
  {
    id: 2,
    name: 'Noodle Nook',
    icon: '🍜',
    bins: ['noodles', 'egg', 'onion', 'mushroom', 'shrimp'],
    recipes: [R('ramen', 'Egg Ramen', '🍜', ['noodles', 'egg', 'onion']), R('shroom', 'Mushroom Noodles', '🍝', ['noodles', 'mushroom']), R('shrimp', 'Shrimp Stir-fry', '🥘', ['noodles', 'shrimp', 'onion'])],
    boards: 2,
    stoves: 3,
    counters: 3,
    spawn: [19, 12],
    maxOrders: 4,
    stars: [150, 270, 420],
  },
  {
    id: 3,
    name: 'Rolling Sushi Raft',
    icon: '🍣',
    bins: ['rice', 'fish', 'cucumber', 'avocado'],
    recipes: [R('nigiri', 'Fish Nigiri', '🍣', ['rice', 'fish']), R('veg', 'Veggie Roll', '🍙', ['rice', 'cucumber', 'avocado']), R('combo', 'Big Roll', '🍱', ['rice', 'fish', 'avocado', 'cucumber'])],
    boards: 2,
    stoves: 2,
    counters: 3,
    spawn: [18, 11],
    maxOrders: 4,
    stars: [180, 330, 500],
  },
  {
    id: 4,
    name: 'Midnight Taco Cart',
    icon: '🌮',
    bins: ['tortilla', 'patty', 'cheese', 'pepper', 'avocado', 'corn'],
    recipes: [R('taco', 'Classic Taco', '🌮', ['tortilla', 'patty', 'cheese']), R('veggie', 'Veggie Taco', '🌮', ['tortilla', 'pepper', 'avocado']), R('elote', 'Street Corn', '🌽', ['corn', 'cheese']), R('burrito', 'Mega Burrito', '🌯', ['tortilla', 'patty', 'cheese', 'pepper'])],
    boards: 2,
    stoves: 2,
    counters: 4,
    spawn: [16, 10],
    maxOrders: 5,
    stars: [210, 390, 600],
  },
];

export const ROUND_TIME = 150;
export const CHOP_TIME = 2;
export const COOK_TIME = 5;
/** Extra seconds a cooked item can sit on the stove before it burns. */
export const BURN_TIME = 7;

export type Hand = { t: 'item'; item: Item } | { t: 'plate'; items: Item[] } | null;

export interface Station {
  kind: 'board' | 'stove' | 'counter';
  /** Either an item, a plate, or nothing. */
  item: Item | null;
  plate: Item[] | null;
  /** Board: 0..1 chop; stove: 0..1 cooking, 1..2 overcooking. */
  progress: number;
}

export interface Order {
  id: number;
  recipe: string;
  left: number;
  total: number;
}

export interface KitchenState {
  kitchen: number;
  time: number;
  hand: Hand;
  stations: Station[];
  orders: Order[];
  score: number;
  served: number;
  missed: number;
  nextOrder: number;
  nextId: number;
  status: 'playing' | 'over';
  seed: number;
}

export const kitchenById = (id: number) => KITCHENS[id - 1];
export const recipeById = (k: Kitchen, id: string) => k.recipes.find((r) => r.id === id)!;

export function newRound(kitchen: number, seed = Math.floor(Math.random() * 1e9)): KitchenState {
  const k = kitchenById(kitchen);
  const stations: Station[] = [];
  const add = (kind: Station['kind'], n: number) => {
    for (let i = 0; i < n; i++) stations.push({ kind, item: null, plate: null, progress: 0 });
  };
  add('board', k.boards);
  add('stove', k.stoves);
  add('counter', k.counters);
  return { kitchen, time: 0, hand: null, stations, orders: [], score: 0, served: 0, missed: 0, nextOrder: 1, nextId: 1, status: 'playing', seed };
}

/** Deterministic per-state random (so saves resume the same ticket stream). */
function rand(s: KitchenState): number {
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const recipeValue = (r: Recipe) => 10 + r.items.length * 10;
export const patienceFor = (r: Recipe) => 35 + r.items.length * 12;

export function addOrder(s: KitchenState, recipe?: string): Order {
  const k = kitchenById(s.kitchen);
  // Bigger dishes show up a little later in the round.
  const pool = s.time < 30 ? k.recipes.filter((r) => r.items.length <= 3) : k.recipes;
  const r = recipe ? recipeById(k, recipe) : pool[Math.floor(rand(s) * pool.length)];
  const total = patienceFor(r);
  const o: Order = { id: s.nextId++, recipe: r.id, left: total, total };
  s.orders.push(o);
  return o;
}

/** Order-insensitive comparison of a plate against a recipe. */
export function plateMatches(plate: Item[], r: Recipe): boolean {
  if (plate.length !== r.items.length) return false;
  if (!plate.every(isReady)) return false;
  const a = plate.map((i) => i.ing).sort();
  const b = [...r.items].sort();
  return a.every((x, i) => x === b[i]);
}

export type ActionResult = { ok: true; sound?: 'tap' | 'chop' | 'sizzle' | 'place' | 'whoosh' } | { ok: false; why: string };
const ok = (sound?: 'tap' | 'chop' | 'sizzle' | 'place' | 'whoosh'): ActionResult => ({ ok: true, sound });
const no = (why: string): ActionResult => ({ ok: false, why });

function canAddToPlate(plate: Item[], it: Item): string | null {
  if (it.prep === 'burnt') return 'That’s burnt — bin it 🗑️';
  if (!isReady(it)) return INGREDIENTS[it.ing].process === 'chop' ? 'Chop it first 🔪' : 'Cook it first 🔥';
  if (plate.length >= 5) return 'Plate is full';
  return null;
}

export function tapBin(s: KitchenState, ing: string): ActionResult {
  if (s.status !== 'playing') return no('');
  if (ing === 'plate') {
    if (s.hand) return no('Hands full');
    s.hand = { t: 'plate', items: [] };
    return ok('tap');
  }
  const it: Item = { ing, prep: 'raw' };
  if (!s.hand) {
    s.hand = { t: 'item', item: it };
    return ok('tap');
  }
  // Shortcut: ingredients that need no prep go straight onto a held plate.
  if (s.hand.t === 'plate' && isReady(it)) {
    const why = canAddToPlate(s.hand.items, it);
    if (why) return no(why);
    s.hand.items.push(it);
    return ok('place');
  }
  return no('Hands full');
}

export function tapStation(s: KitchenState, idx: number): ActionResult {
  if (s.status !== 'playing') return no('');
  const st = s.stations[idx];
  const hand = s.hand;
  // Empty hands: pick up whatever is there.
  if (!hand) {
    if (st.item) {
      s.hand = { t: 'item', item: st.item };
      st.item = null;
      st.progress = 0;
      return ok('tap');
    }
    if (st.plate) {
      s.hand = { t: 'plate', items: st.plate };
      st.plate = null;
      return ok('tap');
    }
    return no(st.kind === 'board' ? 'Bring something to chop' : st.kind === 'stove' ? 'Bring something to cook' : 'Nothing here');
  }
  if (hand.t === 'item') {
    const it = hand.item;
    if (st.plate) {
      const why = canAddToPlate(st.plate, it);
      if (why) return no(why);
      st.plate.push(it);
      s.hand = null;
      return ok('place');
    }
    if (st.item) return no('Spot taken');
    if (st.kind === 'board') {
      if (it.prep !== 'raw' || INGREDIENTS[it.ing].process !== 'chop') return no('Can’t chop that');
    } else if (st.kind === 'stove') {
      if (it.prep !== 'raw' || INGREDIENTS[it.ing].process !== 'cook') return no('Can’t cook that');
    }
    st.item = it;
    st.progress = 0;
    s.hand = null;
    return ok(st.kind === 'board' ? 'chop' : st.kind === 'stove' ? 'sizzle' : 'place');
  }
  // Holding a plate.
  if (st.item) {
    const why = canAddToPlate(hand.items, st.item);
    if (why) return no(why);
    hand.items.push(st.item);
    st.item = null;
    st.progress = 0;
    return ok('place');
  }
  if (st.plate) return no('Spot taken');
  if (st.kind !== 'counter') return no('Put plates on a counter');
  st.plate = hand.items;
  s.hand = null;
  return ok('place');
}

export function tapTrash(s: KitchenState): ActionResult {
  if (s.status !== 'playing' || !s.hand) return no('Nothing to throw away');
  if (s.hand.t === 'plate' && s.hand.items.length) s.hand.items = [];
  else s.hand = null;
  return ok('whoosh');
}

export type ServeResult = { ok: true; points: number; order: Order } | { ok: false; why: string };

/** Serve the held plate, to a chosen ticket or the most urgent one it matches. */
export function serve(s: KitchenState, orderId?: number): ServeResult {
  if (s.status !== 'playing') return { ok: false, why: '' };
  if (!s.hand || s.hand.t !== 'plate') return { ok: false, why: 'Serve food on a plate 🍽️' };
  if (!s.hand.items.length) return { ok: false, why: 'The plate is empty' };
  const k = kitchenById(s.kitchen);
  const plate = s.hand.items;
  const candidates = s.orders.filter((o) => plateMatches(plate, recipeById(k, o.recipe))).sort((a, b) => a.left - b.left);
  const target = orderId != null ? candidates.find((o) => o.id === orderId) ?? candidates[0] : candidates[0];
  if (!target) return { ok: false, why: 'Nobody ordered that 🤔' };
  const r = recipeById(k, target.recipe);
  const tip = Math.round((recipeValue(r) / 2) * (target.left / target.total));
  const points = recipeValue(r) + tip;
  s.score += points;
  s.served++;
  s.orders.splice(s.orders.indexOf(target), 1);
  s.hand = null;
  // Next ticket comes quickly when the pass is empty.
  if (!s.orders.length) s.nextOrder = Math.min(s.nextOrder, s.time + 2);
  return { ok: true, points, order: target };
}

export interface TickEvents {
  done: number;
  burnt: number;
  warn: boolean;
  newOrder: boolean;
  missed: number;
  over: boolean;
}

export function spawnInterval(s: KitchenState): number {
  const k = kitchenById(s.kitchen);
  const f = Math.min(1, s.time / ROUND_TIME);
  return k.spawn[0] + (k.spawn[1] - k.spawn[0]) * f;
}

export function tick(s: KitchenState, dt: number): TickEvents {
  const ev: TickEvents = { done: 0, burnt: 0, warn: false, newOrder: false, missed: 0, over: false };
  if (s.status !== 'playing') return ev;
  s.time += dt;
  for (const st of s.stations) {
    if (!st.item) continue;
    if (st.kind === 'board' && st.item.prep === 'raw') {
      st.progress += dt / CHOP_TIME;
      if (st.progress >= 1) {
        st.item.prep = 'chopped';
        st.progress = 1;
        ev.done++;
      }
    } else if (st.kind === 'stove') {
      const before = st.progress;
      if (st.item.prep === 'raw') st.progress += dt / COOK_TIME;
      else if (st.item.prep === 'cooked') st.progress += dt / BURN_TIME;
      if (st.item.prep === 'raw' && st.progress >= 1) {
        st.item.prep = 'cooked';
        ev.done++;
      } else if (st.item.prep === 'cooked' && st.progress >= 2) {
        st.item.prep = 'burnt';
        st.progress = 2;
        ev.burnt++;
      }
      if (before < 1.6 && st.progress >= 1.6 && st.item.prep === 'cooked') ev.warn = true;
    }
  }
  const k = kitchenById(s.kitchen);
  for (const o of [...s.orders]) {
    o.left -= dt;
    if (o.left <= 0) {
      s.orders.splice(s.orders.indexOf(o), 1);
      s.missed++;
      s.score = Math.max(0, s.score - 10);
      ev.missed++;
    }
  }
  if (s.time >= s.nextOrder && s.time < ROUND_TIME - 10) {
    if (s.orders.length < k.maxOrders) {
      addOrder(s);
      ev.newOrder = true;
    }
    s.nextOrder = s.time + spawnInterval(s);
  }
  if (s.time >= ROUND_TIME) {
    s.status = 'over';
    ev.over = true;
  }
  return ev;
}

export function starsFor(kitchen: number, score: number): number {
  const t = kitchenById(kitchen).stars;
  return score >= t[2] ? 3 : score >= t[1] ? 2 : score >= t[0] ? 1 : 0;
}
