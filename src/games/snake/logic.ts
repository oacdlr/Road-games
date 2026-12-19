export type Dir = 'up' | 'down' | 'left' | 'right';
export type Pt = [number, number];
export interface SnakeState {
  w: number;
  h: number;
  snake: Pt[]; // head first
  dir: Dir;
  food: Pt;
  bonus: { at: Pt; ttl: number } | null;
  score: number;
  alive: boolean;
  wrap: boolean;
  grow: number;
}

const VEC: Record<Dir, Pt> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPP: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

export function newSnake(w: number, h: number, wrap: boolean, rng: () => number = Math.random): SnakeState {
  const y = Math.floor(h / 2);
  const s: SnakeState = { w, h, snake: [[4, y], [3, y], [2, y]], dir: 'right', food: [0, 0], bonus: null, score: 0, alive: true, wrap, grow: 0 };
  s.food = freeCell(s, rng);
  return s;
}

export function freeCell(s: SnakeState, rng: () => number): Pt {
  const taken = new Set(s.snake.map(([x, y]) => y * s.w + x));
  if (s.bonus) taken.add(s.bonus.at[1] * s.w + s.bonus.at[0]);
  const free: number[] = [];
  for (let i = 0; i < s.w * s.h; i++) if (!taken.has(i)) free.push(i);
  const i = free[Math.floor(rng() * free.length)] ?? 0;
  return [i % s.w, Math.floor(i / s.w)];
}

/** A turn is allowed unless it reverses straight into the neck. */
export const canTurn = (current: Dir, next: Dir) => next !== OPP[current];

export interface StepEvents {
  ate: boolean;
  bonus: boolean;
  died: boolean;
}

/** Advance one tick (mutates and returns events). */
export function step(s: SnakeState, want: Dir | null, rng: () => number = Math.random): StepEvents {
  const ev: StepEvents = { ate: false, bonus: false, died: false };
  if (!s.alive) return ev;
  if (want && canTurn(s.dir, want)) s.dir = want;
  const [dx, dy] = VEC[s.dir];
  let [x, y] = s.snake[0];
  x += dx;
  y += dy;
  if (s.wrap) {
    x = (x + s.w) % s.w;
    y = (y + s.h) % s.h;
  } else if (x < 0 || y < 0 || x >= s.w || y >= s.h) {
    s.alive = false;
    ev.died = true;
    return ev;
  }
  // The tail moves away this tick unless we're growing, so it's not an obstacle.
  const body = s.grow > 0 ? s.snake : s.snake.slice(0, -1);
  if (body.some(([bx, by]) => bx === x && by === y)) {
    s.alive = false;
    ev.died = true;
    return ev;
  }
  s.snake.unshift([x, y]);
  if (s.grow > 0) s.grow--;
  else s.snake.pop();
  if (x === s.food[0] && y === s.food[1]) {
    ev.ate = true;
    s.score += 1;
    s.grow += 1;
    s.food = freeCell(s, rng);
    if (!s.bonus && s.score % 5 === 0) s.bonus = { at: freeCell(s, rng), ttl: 40 };
  }
  if (s.bonus) {
    if (x === s.bonus.at[0] && y === s.bonus.at[1]) {
      ev.bonus = true;
      s.score += 5;
      s.grow += 2;
      s.bonus = null;
    } else if (--s.bonus.ttl <= 0) s.bonus = null;
  }
  return ev;
}
