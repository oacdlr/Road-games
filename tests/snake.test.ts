import { describe, it, expect } from 'vitest';
import { newSnake, step, canTurn, type SnakeState } from '../src/games/snake/logic';
import { mulberry32 } from '../src/core/dom';

const mk = (wrap = false): SnakeState => {
  const s = newSnake(10, 10, wrap, mulberry32(1));
  s.food = [9, 9];
  return s;
};

describe('snake', () => {
  it('moves forward and keeps its length', () => {
    const s = mk();
    step(s, null);
    expect(s.snake[0]).toEqual([5, 5]);
    expect(s.snake).toHaveLength(3);
  });
  it('cannot reverse into itself', () => {
    expect(canTurn('right', 'left')).toBe(false);
    expect(canTurn('right', 'up')).toBe(true);
    const s = mk();
    step(s, 'left');
    expect(s.dir).toBe('right');
  });
  it('grows after eating', () => {
    const s = mk();
    s.food = [5, 5];
    const ev = step(s, null, mulberry32(2));
    expect(ev.ate).toBe(true);
    expect(s.score).toBe(1);
    step(s, null);
    expect(s.snake).toHaveLength(4);
  });
  it('dies on walls, wraps in wrap mode', () => {
    const a = mk(false);
    for (let i = 0; i < 6; i++) step(a, null);
    expect(a.alive).toBe(false);
    const b = mk(true);
    for (let i = 0; i < 6; i++) step(b, null);
    expect(b.alive).toBe(true);
    expect(b.snake[0][0]).toBe(0);
  });
  it('dies when biting itself, but may chase its own tail', () => {
    const s = mk();
    s.snake = [[5, 5], [5, 6], [4, 6], [4, 5], [4, 4], [5, 4]];
    s.dir = 'up';
    step(s, 'left'); // into [4,5]: body
    expect(s.alive).toBe(false);
    const t = mk();
    t.snake = [[5, 5], [5, 6], [4, 6], [4, 5]];
    t.dir = 'up';
    step(t, 'left'); // [4,5] is the tail which moves away
    expect(t.alive).toBe(true);
  });
});
