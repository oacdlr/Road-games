import { describe, it, expect } from 'vitest';
import { LEVELS, LEVEL_COUNT, COLS, makeLevel, launch, step, movePaddle, remaining, paddleW, W, H, PADDLE_Y, BALL_R } from '../src/games/bricks/sim';
import { mulberry32 } from '../src/core/dom';

describe('brick breaker', () => {
  it('has 20 well-formed levels, each with breakable bricks', () => {
    expect(LEVEL_COUNT).toBe(20);
    LEVELS.forEach((rows) => rows.forEach((r) => expect(r.length).toBe(COLS)));
    for (let l = 1; l <= 20; l++) expect(remaining(makeLevel(l, mulberry32(l)))).toBeGreaterThan(10);
  });

  it('ball rests on the paddle until launched', () => {
    const s = makeLevel(1, mulberry32(1));
    movePaddle(s, 100);
    step(s, 0.02);
    expect(s.balls[0].x).toBeCloseTo(100);
    expect(launch(s)).toBe(true);
    expect(s.balls[0].vy).toBeLessThan(0);
  });

  it('bounces off walls', () => {
    const s = makeLevel(1, mulberry32(1));
    s.bricks = [{ x: 0, y: 0, hp: 99, maxHp: 99, row: 0 }, { x: 300, y: 0, hp: 1, maxHp: 1, row: 0 }];
    s.bricks = s.bricks.slice(1);
    s.bricks[0].y = -100; // out of the way
    s.balls = [{ x: W - 10, y: 300, vx: 300, vy: -10, stuck: null }];
    step(s, 0.05);
    expect(s.balls[0].vx).toBeLessThan(0);
  });

  it('breaks bricks and scores', () => {
    const s = makeLevel(1, mulberry32(1));
    const before = s.bricks.length;
    const target = s.bricks[s.bricks.length - 1];
    s.balls = [{ x: target.x + 10, y: target.y + 40, vx: 0, vy: -300, stuck: null }];
    for (let i = 0; i < 10; i++) step(s, 0.02);
    expect(s.bricks.length).toBe(before - 1);
    expect(s.score).toBeGreaterThan(0);
    expect(s.balls[0].vy).toBeGreaterThan(0);
  });

  it('losing the last ball costs a life; zero lives ends the game', () => {
    const s = makeLevel(1, mulberry32(1));
    s.balls = [{ x: 50, y: H - 5, vx: 0, vy: 400, stuck: null }];
    const ev = step(s, 0.05);
    expect(ev).toContain('lose');
    expect(s.lives).toBe(2);
    expect(s.balls[0].stuck).toBe(0);
    s.lives = 1;
    s.balls = [{ x: 50, y: H - 5, vx: 0, vy: 400, stuck: null }];
    expect(step(s, 0.05)).toContain('over');
    expect(s.over).toBe(true);
  });

  it('paddle reflects the ball upward and catches power-ups', () => {
    const s = makeLevel(1, mulberry32(1));
    movePaddle(s, 180);
    s.balls = [{ x: 180, y: PADDLE_Y - BALL_R - 2, vx: 0, vy: 300, stuck: null }];
    s.caps = [{ x: 180, y: PADDLE_Y - 2, kind: 'wide' }];
    const w0 = paddleW(s);
    const ev = step(s, 0.02);
    expect(ev).toContain('paddle');
    expect(ev).toContain('power');
    expect(s.balls[0].vy).toBeLessThan(0);
    expect(paddleW(s)).toBeGreaterThan(w0);
  });

  it('multi-ball splits active balls', () => {
    const s = makeLevel(1, mulberry32(1));
    movePaddle(s, 180);
    s.balls = [{ x: 60, y: 400, vx: 100, vy: -280, stuck: null }];
    s.caps = [{ x: 180, y: PADDLE_Y, kind: 'multi' }];
    step(s, 0.01);
    expect(s.balls.length).toBe(3);
  });

  it('a long autoplay never loses the ball through bricks or walls', () => {
    const s = makeLevel(5, mulberry32(2));
    launch(s);
    let lost = 0;
    for (let i = 0; i < 6000 && !s.cleared; i++) {
      // Perfect paddle: track the lowest descending ball.
      const b = s.balls.filter((x) => x.vy > 0).sort((a, c) => c.y - a.y)[0] ?? s.balls[0];
      if (b) movePaddle(s, b.x);
      if (step(s, 1 / 60).includes('lose')) lost++;
      for (const x of s.balls) {
        expect(x.x).toBeGreaterThanOrEqual(BALL_R - 0.01);
        expect(x.x).toBeLessThanOrEqual(W - BALL_R + 0.01);
      }
      if (s.balls.some((x) => x.stuck != null)) launch(s);
    }
    expect(lost).toBe(0);
    expect(s.bricks.length).toBeLessThan(makeLevel(5, mulberry32(2)).bricks.length);
  });
});
