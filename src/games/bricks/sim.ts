/** Brick breaker simulation (pure, no DOM). Field is W×H logical units. */

export const W = 360;
export const H = 560;
export const COLS = 10;
const LEFT = 8;
const TOP = 56;
const GAP = 3;
export const BW = (W - LEFT * 2 - GAP * (COLS - 1)) / COLS;
export const BH = 15;
export const PADDLE_Y = H - 46;
export const PADDLE_H = 12;
export const BALL_R = 6;
const BASE_W = 66;
const BASE_SPEED = 300;
const MAX_SPEED = 540;

export type PowerKind = 'wide' | 'multi' | 'slow' | 'laser' | 'fire' | 'life';
export const POWER_ICON: Record<PowerKind, string> = { wide: '↔', multi: '⁂', slow: '🐢', laser: '⚡', fire: '🔥', life: '❤' };
export const POWER_COLOR: Record<PowerKind, string> = { wide: '#3a86ff', multi: '#9b5de5', slow: '#06d6a0', laser: '#ffd166', fire: '#ff6b35', life: '#ef476f' };

export interface Brick {
  x: number;
  y: number;
  hp: number; // 99 = steel
  maxHp: number;
  row: number;
  power?: PowerKind;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Offset from paddle center while resting on it. */
  stuck: number | null;
}

export interface Capsule {
  x: number;
  y: number;
  kind: PowerKind;
}

export interface Laser {
  x: number;
  y: number;
}

export interface BState {
  level: number;
  bricks: Brick[];
  balls: Ball[];
  caps: Capsule[];
  lasers: Laser[];
  paddleX: number;
  lives: number;
  score: number;
  hits: number;
  effects: { wide: number; slow: number; laser: number; fire: number };
  laserCd: number;
  over: boolean;
  cleared: boolean;
}

export type Ev = 'brick' | 'steel' | 'paddle' | 'wall' | 'lose' | 'power' | 'clear' | 'over' | 'laser';

// ------------------------------------------------------------------ levels

type Pattern = (r: number, c: number) => string;
const lv = (rows: number, f: Pattern): string[] => Array.from({ length: rows }, (_, r) => Array.from({ length: COLS }, (_, c) => f(r, c)).join(''));
const mirror = (c: number) => Math.min(c, COLS - 1 - c);

/** '.' empty, '1'-'3' hit points, '#' steel, '*' 1-hit brick with a power-up. */
export const LEVELS: string[][] = [
  lv(5, () => '1'),
  lv(6, (r, c) => (mirror(c) >= 4 - r ? (r === 0 ? '*' : '1') : '.')),
  lv(7, (r, c) => ((r + c) % 2 ? '1' : r % 3 === 0 ? '2' : '.')),
  lv(6, (r) => (r < 2 ? '2' : r === 3 ? '*' : '1')),
  lv(8, (r, c) => (Math.abs(mirror(c) - 4.5) + Math.abs(r - 3.5) < 5 ? (r === 3 || r === 4 ? '2' : '1') : '.')),
  lv(7, (r, c) => (r === 0 || r === 6 || c === 0 || c === 9 ? '2' : r === 3 && (c === 4 || c === 5) ? '*' : '1')),
  lv(8, (r, c) => (r % 2 === 0 ? (c % 3 === 0 ? '#' : '1') : c % 2 ? '2' : '1')),
  // Little invader
  ['..1....1..', '...1..1...', '..222222..', '.22.22.22.', '2222222222', '2.222222.2', '2.2....2.2', '...22.22..'],
  lv(8, (r, c) => (c === 4 || c === 5 ? (r % 2 ? '#' : '.') : (r + Math.floor(c / 2)) % 3 === 0 ? '3' : '1')),
  // Heart
  ['.11....11.', '1221..1221', '1222112221', '1222222221', '.12222221.', '..122221..', '...1221...', '....11....'],
  lv(9, (r, c) => (r === 4 ? (c === 0 || c === 9 ? '.' : '#') : r < 4 ? '2' : '1')),
  lv(9, (r, c) => ((c + r) % 4 === 0 ? '3' : (c - r + 20) % 4 === 0 ? '2' : '1')),
  lv(8, (r, c) => (mirror(c) === r % 5 ? '#' : r < 3 ? '3' : '1')),
  // Castle
  ['2.2.22.2.2', '2222222222', '2311111132', '2311**1132', '2311111132', '2333333332', '##......##'],
  lv(10, (r, c) => (r % 3 === 2 ? (c % 2 ? '#' : '.') : r < 5 ? '2' : '1')),
  lv(10, (r, c) => (Math.hypot(c - 4.5, r - 4.5) < 2 ? '3' : Math.hypot(c - 4.5, r - 4.5) < 3.2 ? '#' : Math.hypot(c - 4.5, r - 4.5) < 5 ? '2' : '.')),
  lv(10, (r, c) => ((r * 3 + c * 7) % 5 === 0 ? '*' : (r + c) % 2 ? '3' : '2')),
  // Skull
  ['..222222..', '.22222222.', '2233223322', '2.3.22.3.2', '2222222222', '.22.22.22.', '..2#22#2..', '..2.22.2..', '...3333...'],
  lv(11, (r, c) => (r === 2 || r === 6 ? (c === 0 || c === 9 ? '.' : '#') : r < 2 ? '3' : r < 6 ? '2' : '1')),
  lv(11, (r, c) => (mirror(c) + r === 9 || mirror(c) + r === 5 ? '#' : (r + c) % 3 === 0 ? '*' : '3')),
];

export const LEVEL_COUNT = LEVELS.length;

const POWERS: PowerKind[] = ['wide', 'multi', 'slow', 'laser', 'fire', 'wide', 'multi', 'slow', 'life'];

export function makeLevel(level: number, rng: () => number, carry?: { lives: number; score: number }): BState {
  const rows = LEVELS[(level - 1) % LEVEL_COUNT];
  const bricks: Brick[] = [];
  rows.forEach((row, r) => {
    for (let c = 0; c < COLS; c++) {
      const ch = row[c];
      if (ch === '.' || !ch) continue;
      const hp = ch === '#' ? 99 : ch === '*' ? 1 : Number(ch);
      const b: Brick = { x: LEFT + c * (BW + GAP), y: TOP + r * (BH + GAP), hp, maxHp: hp, row: r };
      if (ch === '*') b.power = POWERS[Math.floor(rng() * (POWERS.length - 1))];
      else if (hp !== 99 && rng() < 0.09) b.power = POWERS[Math.floor(rng() * POWERS.length)];
      bricks.push(b);
    }
  });
  const s: BState = {
    level,
    bricks,
    balls: [],
    caps: [],
    lasers: [],
    paddleX: W / 2,
    lives: carry?.lives ?? 3,
    score: carry?.score ?? 0,
    hits: 0,
    effects: { wide: 0, slow: 0, laser: 0, fire: 0 },
    laserCd: 0,
    over: false,
    cleared: false,
  };
  resetBall(s);
  return s;
}

export function resetBall(s: BState) {
  s.balls = [{ x: s.paddleX, y: PADDLE_Y - BALL_R - 1, vx: 0, vy: 0, stuck: 0 }];
}

export const paddleW = (s: BState) => (s.effects.wide > 0 ? BASE_W * 1.6 : BASE_W);

export function movePaddle(s: BState, x: number) {
  const half = paddleW(s) / 2;
  s.paddleX = Math.max(half, Math.min(W - half, x));
}

export function speed(s: BState): number {
  const sp = Math.min(MAX_SPEED, BASE_SPEED + s.hits * 2.2 + (s.level - 1) * 6);
  return s.effects.slow > 0 ? sp * 0.65 : sp;
}

export function launch(s: BState): boolean {
  let any = false;
  for (const b of s.balls) {
    if (b.stuck == null) continue;
    const a = (-Math.PI / 2) + (b.stuck / (paddleW(s) / 2)) * 0.5 + 0.12;
    const sp = speed(s);
    b.vx = Math.cos(a) * sp;
    b.vy = Math.sin(a) * sp;
    b.stuck = null;
    any = true;
  }
  return any;
}

const breakable = (b: Brick) => b.hp < 99;
export const remaining = (s: BState) => s.bricks.filter(breakable).length;

function hitBrick(s: BState, br: Brick, evs: Ev[], force = false) {
  if (!breakable(br)) {
    evs.push('steel');
    return;
  }
  br.hp = force ? 0 : br.hp - 1;
  s.hits++;
  s.score += 10 * br.maxHp;
  evs.push('brick');
  if (br.hp <= 0) {
    s.bricks.splice(s.bricks.indexOf(br), 1);
    s.score += 10;
    if (br.power) s.caps.push({ x: br.x + BW / 2, y: br.y + BH / 2, kind: br.power });
  }
}

function applyPower(s: BState, k: PowerKind) {
  s.score += 50;
  if (k === 'life') s.lives = Math.min(9, s.lives + 1);
  else if (k === 'multi') {
    const extra: Ball[] = [];
    for (const b of s.balls.slice(0, 4)) {
      if (b.stuck != null) continue;
      const sp = Math.hypot(b.vx, b.vy) || speed(s);
      for (const da of [-0.45, 0.45]) {
        const a = Math.atan2(b.vy, b.vx) + da;
        extra.push({ x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, stuck: null });
      }
    }
    s.balls.push(...extra);
  } else {
    s.effects[k] = k === 'slow' ? 10 : k === 'fire' ? 7 : 12;
    if (k === 'wide') movePaddle(s, s.paddleX);
  }
}

/** Keep the ball from going too flat. */
function normalize(b: Ball, sp: number) {
  const cur = Math.hypot(b.vx, b.vy) || 1;
  b.vx *= sp / cur;
  b.vy *= sp / cur;
  const minSin = Math.sin(0.3);
  if (Math.abs(b.vy) < sp * minSin) {
    b.vy = (b.vy < 0 ? -1 : 1) * sp * minSin;
    b.vx = (b.vx < 0 ? -1 : 1) * sp * Math.cos(0.3);
  }
}

export function step(s: BState, dt: number): Ev[] {
  const evs: Ev[] = [];
  if (s.over || s.cleared) return evs;
  for (const k of ['wide', 'slow', 'laser', 'fire'] as const) {
    if (s.effects[k] > 0) {
      s.effects[k] = Math.max(0, s.effects[k] - dt);
      if (k === 'wide' && s.effects.wide === 0) movePaddle(s, s.paddleX);
    }
  }
  const pw = paddleW(s);
  const sp = speed(s);
  // Balls, sub-stepped so they never tunnel through a brick.
  for (const b of [...s.balls]) {
    if (b.stuck != null) {
      b.x = s.paddleX + b.stuck;
      b.y = PADDLE_Y - BALL_R - 1;
      continue;
    }
    // Keep speed in line with the current target speed.
    const cur = Math.hypot(b.vx, b.vy) || 1;
    b.vx *= sp / cur;
    b.vy *= sp / cur;
    const dist = sp * dt;
    const n = Math.max(1, Math.ceil(dist / 4));
    for (let i = 0; i < n; i++) {
      b.x += (b.vx * dt) / n;
      b.y += (b.vy * dt) / n;
      if (b.x < BALL_R) {
        b.x = BALL_R;
        b.vx = Math.abs(b.vx);
        evs.push('wall');
      } else if (b.x > W - BALL_R) {
        b.x = W - BALL_R;
        b.vx = -Math.abs(b.vx);
        evs.push('wall');
      }
      if (b.y < BALL_R) {
        b.y = BALL_R;
        b.vy = Math.abs(b.vy);
        evs.push('wall');
      }
      // Paddle
      if (b.vy > 0 && b.y + BALL_R >= PADDLE_Y && b.y + BALL_R <= PADDLE_Y + PADDLE_H + 6 && Math.abs(b.x - s.paddleX) <= pw / 2 + BALL_R) {
        const rel = Math.max(-1, Math.min(1, (b.x - s.paddleX) / (pw / 2)));
        const a = -Math.PI / 2 + rel * 1.05;
        b.vx = Math.cos(a) * sp;
        b.vy = Math.sin(a) * sp;
        b.y = PADDLE_Y - BALL_R;
        evs.push('paddle');
      }
      // Bricks
      for (const br of s.bricks) {
        const cx = Math.max(br.x, Math.min(b.x, br.x + BW));
        const cy = Math.max(br.y, Math.min(b.y, br.y + BH));
        const dx = b.x - cx;
        const dy = b.y - cy;
        if (dx * dx + dy * dy > BALL_R * BALL_R) continue;
        const fire = s.effects.fire > 0 && breakable(br);
        if (!fire) {
          // Reflect along the axis of least penetration.
          const penX = Math.min(Math.abs(b.x + BALL_R - br.x), Math.abs(br.x + BW - (b.x - BALL_R)));
          const penY = Math.min(Math.abs(b.y + BALL_R - br.y), Math.abs(br.y + BH - (b.y - BALL_R)));
          if (penX < penY) {
            b.vx = b.x < br.x + BW / 2 ? -Math.abs(b.vx) : Math.abs(b.vx);
            b.x += b.vx > 0 ? penX : -penX;
          } else {
            b.vy = b.y < br.y + BH / 2 ? -Math.abs(b.vy) : Math.abs(b.vy);
            b.y += b.vy > 0 ? penY : -penY;
          }
        }
        hitBrick(s, br, evs, fire);
        normalize(b, sp);
        break;
      }
      if (b.y > H + BALL_R) {
        s.balls.splice(s.balls.indexOf(b), 1);
        break;
      }
    }
  }
  // Capsules
  for (const c of [...s.caps]) {
    c.y += 130 * dt;
    if (c.y + 7 >= PADDLE_Y && c.y - 7 <= PADDLE_Y + PADDLE_H && Math.abs(c.x - s.paddleX) <= pw / 2 + 10) {
      s.caps.splice(s.caps.indexOf(c), 1);
      applyPower(s, c.kind);
      evs.push('power');
    } else if (c.y > H + 10) s.caps.splice(s.caps.indexOf(c), 1);
  }
  // Lasers
  if (s.effects.laser > 0) {
    s.laserCd -= dt;
    if (s.laserCd <= 0) {
      s.laserCd = 0.35;
      s.lasers.push({ x: s.paddleX - pw / 2 + 6, y: PADDLE_Y }, { x: s.paddleX + pw / 2 - 6, y: PADDLE_Y });
      evs.push('laser');
    }
  }
  for (const l of [...s.lasers]) {
    l.y -= 520 * dt;
    const br = s.bricks.find((b) => l.x >= b.x && l.x <= b.x + BW && l.y <= b.y + BH && l.y >= b.y - 8);
    if (br) {
      hitBrick(s, br, evs);
      s.lasers.splice(s.lasers.indexOf(l), 1);
    } else if (l.y < 0) s.lasers.splice(s.lasers.indexOf(l), 1);
  }
  if (!remaining(s)) {
    s.cleared = true;
    s.score += 100 + s.lives * 50;
    evs.push('clear');
    return evs;
  }
  if (!s.balls.length) {
    s.lives--;
    s.caps = [];
    s.lasers = [];
    s.effects = { wide: 0, slow: 0, laser: 0, fire: 0 };
    movePaddle(s, s.paddleX);
    evs.push('lose');
    if (s.lives <= 0) {
      s.over = true;
      evs.push('over');
    } else resetBall(s);
  }
  return evs;
}
