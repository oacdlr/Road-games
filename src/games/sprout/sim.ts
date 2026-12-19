/**
 * Sprout Siege — pure simulation (no DOM). Units: x in columns (0..9), time in seconds.
 * Enemies walk from the right edge toward x = 0. Defenders sit at integer columns 0..8.
 */
export const ROWS = 5;
export const COLS = 9;

export type DefKind = 'daisy' | 'berry' | 'coco' | 'frost' | 'boom' | 'cactus' | 'chili';
export type EnemyKind = 'snail' | 'grub' | 'beetle' | 'hopper' | 'shell' | 'king';

export interface DefSpec {
  kind: DefKind;
  name: string;
  icon: string;
  cost: number;
  cooldown: number;
  hp: number;
  /** Seconds between actions (shots / dew). */
  rate: number;
  damage: number;
  unlock: number; // level that unlocks it
  desc: string;
}

export const DEFS: Record<DefKind, DefSpec> = {
  daisy: { kind: 'daisy', name: 'Dew Daisy', icon: '🌼', cost: 50, cooldown: 6, hp: 120, rate: 11, damage: 0, unlock: 1, desc: 'Makes 25 dew every few seconds.' },
  berry: { kind: 'berry', name: 'Berry Blaster', icon: '🫐', cost: 100, cooldown: 6, hp: 140, rate: 1.4, damage: 20, unlock: 1, desc: 'Fires berries down its lane.' },
  coco: { kind: 'coco', name: 'Coco Wall', icon: '🥥', cost: 50, cooldown: 18, hp: 1400, rate: 0, damage: 0, unlock: 2, desc: 'Very tough. Blocks the way.' },
  frost: { kind: 'frost', name: 'Frost Fern', icon: '🌿', cost: 150, cooldown: 8, hp: 140, rate: 1.5, damage: 18, unlock: 3, desc: 'Icy shots slow enemies.' },
  boom: { kind: 'boom', name: 'Boom Puff', icon: '🍄', cost: 150, cooldown: 28, hp: 9999, rate: 1, damage: 900, unlock: 4, desc: 'Explodes after a second, hitting a 3×3 area.' },
  cactus: { kind: 'cactus', name: 'Spike Cactus', icon: '🌵', cost: 125, cooldown: 8, hp: 160, rate: 1.8, damage: 16, unlock: 6, desc: 'Spikes pierce every enemy in the lane.' },
  chili: { kind: 'chili', name: 'Chili Lobber', icon: '🌶️', cost: 175, cooldown: 10, hp: 140, rate: 2.2, damage: 45, unlock: 8, desc: 'Fiery shots splash nearby enemies.' },
};
export const DEF_ORDER: DefKind[] = ['daisy', 'berry', 'coco', 'frost', 'boom', 'cactus', 'chili'];

export interface EnemySpec {
  kind: EnemyKind;
  name: string;
  icon: string;
  hp: number;
  speed: number; // columns per second
  bite: number; // damage per second to defenders
  shield?: number;
  unlock: number;
}
export const ENEMIES: Record<EnemyKind, EnemySpec> = {
  snail: { kind: 'snail', name: 'Gloom Snail', icon: '🐌', hp: 190, speed: 0.2, bite: 40, unlock: 1 },
  grub: { kind: 'grub', name: 'Zip Grub', icon: '🐛', hp: 110, speed: 0.42, bite: 30, unlock: 2 },
  beetle: { kind: 'beetle', name: 'Tank Beetle', icon: '🪲', hp: 620, speed: 0.15, bite: 60, unlock: 3 },
  hopper: { kind: 'hopper', name: 'Hop Cricket', icon: '🦗', hp: 220, speed: 0.3, bite: 40, unlock: 5 },
  shell: { kind: 'shell', name: 'Shellback', icon: '🐢', hp: 260, speed: 0.17, bite: 50, shield: 380, unlock: 7 },
  king: { kind: 'king', name: 'Gloom King', icon: '🦂', hp: 3600, speed: 0.11, bite: 200, unlock: 10 },
};

export interface Defender {
  id: number;
  kind: DefKind;
  row: number;
  col: number;
  hp: number;
  t: number; // time until next action
}
export interface Enemy {
  id: number;
  kind: EnemyKind;
  row: number;
  x: number;
  hp: number;
  maxHp: number;
  shield: number;
  slow: number; // seconds of slow left
  jumped: boolean;
  eating: boolean;
}
export interface Shot {
  id: number;
  row: number;
  x: number;
  kind: 'berry' | 'frost' | 'spike' | 'fire';
  damage: number;
  hit: number[]; // enemies already hit (piercing)
}
export interface Drop {
  id: number;
  x: number; // column units
  y: number; // row units (fractional)
  targetY: number;
  value: number;
  age: number;
}
export interface Spawn {
  t: number;
  kind: EnemyKind;
  row: number;
}
export interface Fx {
  id: number;
  kind: 'boom' | 'splash' | 'bee' | 'pop';
  row: number;
  x: number;
  age: number;
}

export interface LaneState {
  level: number;
  time: number;
  dew: number;
  defenders: Defender[];
  enemies: Enemy[];
  shots: Shot[];
  drops: Drop[];
  fx: Fx[];
  spawns: Spawn[]; // remaining scheduled spawns (sorted by t)
  total: number; // total enemies in the level
  cooldowns: Partial<Record<DefKind, number>>;
  bees: boolean[]; // one-time lane savers still available
  nextDrop: number;
  nextId: number;
  lanes: number[]; // active lanes
  hugeWaveAt: number;
  status: 'playing' | 'won' | 'lost';
}

export const LEVEL_COUNT = 10;

/** Deterministic level script. Difficulty grows with level. */
export function levelScript(level: number, rng: () => number): { spawns: Spawn[]; lanes: number[]; hugeWaveAt: number } {
  const lanes = level === 1 ? [1, 2, 3] : [0, 1, 2, 3, 4];
  const kinds = (Object.values(ENEMIES) as EnemySpec[]).filter((e) => e.unlock <= level && e.kind !== 'king').map((e) => e.kind);
  const count = 7 + level * 4;
  const spawns: Spawn[] = [];
  let t = 22;
  const mainCount = Math.round(count * 0.7);
  const weight = (k: EnemyKind) => (k === 'snail' ? 4 : k === 'grub' ? 2.2 : k === 'beetle' ? 1 + level * 0.12 : k === 'hopper' ? 1.4 : 1.2);
  const pickKind = (): EnemyKind => {
    const total = kinds.reduce((a, k) => a + weight(k), 0);
    let r = rng() * total;
    for (const k of kinds) {
      r -= weight(k);
      if (r <= 0) return k;
    }
    return 'snail';
  };
  for (let i = 0; i < mainCount; i++) {
    // Early enemies are snails; spacing shrinks as the level goes on.
    const kind = i < 2 ? 'snail' : pickKind();
    spawns.push({ t, kind, row: lanes[Math.floor(rng() * lanes.length)] });
    t += Math.max(3.2, 14 - level * 0.7 - i * 0.35) * (0.75 + rng() * 0.5);
  }
  const hugeWaveAt = t + 6;
  t = hugeWaveAt;
  for (let i = mainCount; i < count; i++) {
    spawns.push({ t, kind: pickKind(), row: lanes[Math.floor(rng() * lanes.length)] });
    t += 0.8 + rng() * 1.6;
  }
  if (level >= 10) spawns.push({ t: hugeWaveAt + 4, kind: 'king', row: 2 });
  spawns.sort((a, b) => a.t - b.t);
  return { spawns, lanes, hugeWaveAt };
}

export function newLevel(level: number, rng: () => number = Math.random): LaneState {
  const { spawns, lanes, hugeWaveAt } = levelScript(level, rng);
  return {
    level,
    time: 0,
    dew: 150,
    defenders: [],
    enemies: [],
    shots: [],
    drops: [],
    fx: [],
    spawns,
    total: spawns.length,
    cooldowns: {},
    bees: Array(ROWS).fill(true),
    nextDrop: 5,
    nextId: 1,
    lanes,
    hugeWaveAt,
    status: 'playing',
  };
}

export const unlockedDefs = (level: number) => DEF_ORDER.filter((k) => DEFS[k].unlock <= level);

export function canPlace(s: LaneState, kind: DefKind, row: number, col: number): string | null {
  if (!s.lanes.includes(row)) return 'That lane is closed';
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return 'Out of the garden';
  if (s.defenders.some((d) => d.row === row && d.col === col)) return 'Spot taken';
  if (s.dew < DEFS[kind].cost) return 'Not enough dew';
  if ((s.cooldowns[kind] ?? 0) > 0) return 'Still recharging';
  return null;
}

export function place(s: LaneState, kind: DefKind, row: number, col: number): boolean {
  if (canPlace(s, kind, row, col)) return false;
  const spec = DEFS[kind];
  s.dew -= spec.cost;
  s.cooldowns[kind] = spec.cooldown;
  s.defenders.push({ id: s.nextId++, kind, row, col, hp: spec.hp, t: kind === 'daisy' ? 5 : kind === 'boom' ? 1 : 0.4 });
  return true;
}

export function dig(s: LaneState, row: number, col: number): boolean {
  const i = s.defenders.findIndex((d) => d.row === row && d.col === col);
  if (i < 0) return false;
  s.defenders.splice(i, 1);
  return true;
}

/** Collect the dew drop closest to (x, y) within `radius` cells. */
export function collectAt(s: LaneState, x: number, y: number, radius = 0.8): number {
  let best = -1;
  let bd = radius;
  s.drops.forEach((d, i) => {
    const dist = Math.hypot(d.x - x, d.y - y);
    if (dist < bd) {
      bd = dist;
      best = i;
    }
  });
  if (best < 0) return 0;
  const [d] = s.drops.splice(best, 1);
  s.dew += d.value;
  return d.value;
}

export interface TickEvents {
  shots: number;
  hits: number;
  kills: number;
  eaten: number;
  booms: number;
  bees: number;
  spawned: number;
  dewMade: number;
  huge: boolean;
}

function damageEnemy(e: Enemy, dmg: number) {
  if (e.shield > 0) {
    const absorbed = Math.min(e.shield, dmg);
    e.shield -= absorbed;
    dmg -= absorbed;
  }
  e.hp -= dmg;
}

/** Advance the simulation by dt seconds. Mutates state. */
export function tick(s: LaneState, dt: number, rng: () => number = Math.random): TickEvents {
  const ev: TickEvents = { shots: 0, hits: 0, kills: 0, eaten: 0, booms: 0, bees: 0, spawned: 0, dewMade: 0, huge: false };
  if (s.status !== 'playing') return ev;
  const prevTime = s.time;
  s.time += dt;
  if (prevTime < s.hugeWaveAt && s.time >= s.hugeWaveAt) ev.huge = true;

  for (const k of Object.keys(s.cooldowns) as DefKind[]) s.cooldowns[k] = Math.max(0, (s.cooldowns[k] ?? 0) - dt);

  // Sky dew.
  s.nextDrop -= dt;
  if (s.nextDrop <= 0) {
    s.nextDrop = 8 + rng() * 4;
    const lane = s.lanes[Math.floor(rng() * s.lanes.length)];
    s.drops.push({ id: s.nextId++, x: 0.5 + rng() * (COLS - 1), y: -0.5, targetY: lane + 0.5, value: 25, age: 0 });
  }
  for (const d of s.drops) {
    d.age += dt;
    if (d.y < d.targetY) d.y = Math.min(d.targetY, d.y + dt * 1.2);
  }
  // Uncollected drops fade after a while.
  s.drops = s.drops.filter((d) => d.age < 14);

  // Spawns.
  while (s.spawns.length && s.spawns[0].t <= s.time) {
    const sp = s.spawns.shift()!;
    const spec = ENEMIES[sp.kind];
    s.enemies.push({ id: s.nextId++, kind: sp.kind, row: sp.row, x: COLS + 0.4, hp: spec.hp, maxHp: spec.hp, shield: spec.shield ?? 0, slow: 0, jumped: false, eating: false });
    ev.spawned++;
  }

  // Defenders act.
  for (const d of s.defenders) {
    const spec = DEFS[d.kind];
    d.t -= dt;
    if (d.t > 0) continue;
    if (d.kind === 'daisy') {
      d.t = spec.rate;
      s.drops.push({ id: s.nextId++, x: d.col + 0.5 + (rng() - 0.5) * 0.4, y: d.row + 0.3, targetY: d.row + 0.45, value: 25, age: 0 });
      ev.dewMade += 25;
    } else if (d.kind === 'boom') {
      for (const e of s.enemies) if (Math.abs(e.row - d.row) <= 1 && Math.abs(e.x - (d.col + 0.5)) <= 1.6) damageEnemy(e, spec.damage);
      s.fx.push({ id: s.nextId++, kind: 'boom', row: d.row, x: d.col + 0.5, age: 0 });
      d.hp = 0;
      ev.booms++;
    } else if (spec.rate > 0) {
      const target = s.enemies.some((e) => e.row === d.row && e.x > d.col + 0.2 && e.x < COLS + 0.3);
      if (!target) {
        d.t = 0.2;
        continue;
      }
      d.t = spec.rate;
      const kind = d.kind === 'frost' ? 'frost' : d.kind === 'cactus' ? 'spike' : d.kind === 'chili' ? 'fire' : 'berry';
      s.shots.push({ id: s.nextId++, row: d.row, x: d.col + 0.7, kind, damage: spec.damage, hit: [] });
      ev.shots++;
    }
  }

  // Shots fly.
  for (const sh of s.shots) {
    sh.x += dt * 5;
    for (const e of s.enemies) {
      if (e.row !== sh.row || e.hp <= 0 || sh.hit.includes(e.id)) continue;
      if (Math.abs(e.x - sh.x) > 0.35) continue;
      damageEnemy(e, sh.damage);
      sh.hit.push(e.id);
      ev.hits++;
      if (sh.kind === 'frost') e.slow = 3;
      if (sh.kind === 'fire') {
        for (const o of s.enemies) if (o !== e && o.row === e.row && Math.abs(o.x - e.x) < 0.9) damageEnemy(o, sh.damage * 0.5);
        s.fx.push({ id: s.nextId++, kind: 'splash', row: e.row, x: e.x, age: 0 });
      }
      if (sh.kind !== 'spike') {
        sh.x = 99; // consumed
        break;
      }
    }
  }
  s.shots = s.shots.filter((sh) => sh.x < COLS + 0.6);

  // Enemies move / eat.
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    const spec = ENEMIES[e.kind];
    e.slow = Math.max(0, e.slow - dt);
    const speed = spec.speed * (e.slow > 0 ? 0.5 : 1);
    const blocker = s.defenders.find((d) => d.row === e.row && d.hp > 0 && e.x - (d.col + 0.5) < 0.55 && e.x - (d.col + 0.5) > -0.2);
    if (blocker) {
      if (e.kind === 'hopper' && !e.jumped && blocker.kind !== 'coco') {
        e.jumped = true;
        e.x = blocker.col - 0.1;
        continue;
      }
      e.eating = true;
      blocker.hp -= spec.bite * (e.slow > 0 ? 0.5 : 1) * dt;
      if (blocker.hp <= 0) ev.eaten++;
    } else {
      e.eating = false;
      e.x -= speed * dt;
    }
    if (e.x < -0.2) {
      if (s.bees[e.row]) {
        s.bees[e.row] = false;
        ev.bees++;
        s.fx.push({ id: s.nextId++, kind: 'bee', row: e.row, x: 0, age: 0 });
        for (const o of s.enemies) if (o.row === e.row && o.x < COLS) o.hp = 0;
      } else {
        s.status = 'lost';
      }
    }
  }
  s.defenders = s.defenders.filter((d) => d.hp > 0);
  const before = s.enemies.length;
  for (const e of s.enemies) if (e.hp <= 0) s.fx.push({ id: s.nextId++, kind: 'pop', row: e.row, x: e.x, age: 0 });
  s.enemies = s.enemies.filter((e) => e.hp > 0);
  ev.kills = before - s.enemies.length;

  for (const f of s.fx) f.age += dt;
  s.fx = s.fx.filter((f) => f.age < (f.kind === 'bee' ? 1.6 : 0.6));

  if (s.status === 'playing' && !s.spawns.length && !s.enemies.length) s.status = 'won';
  return ev;
}

/** Fraction of the level done (for the progress bar). */
export function progress(s: LaneState): number {
  return 1 - (s.spawns.length + s.enemies.length) / Math.max(1, s.total);
}

/** Stars: 3 = no bees used, 2 = one or two, 1 = more. */
export function stars(s: LaneState): number {
  const used = s.bees.filter((b, i) => !b && s.lanes.includes(i)).length;
  return used === 0 ? 3 : used <= 2 ? 2 : 1;
}
