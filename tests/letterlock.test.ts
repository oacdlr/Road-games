import { describe, it, expect } from 'vitest';
import { score, isWord, keyStates, hardModeError, dailyAnswer, dayNumber, answers, shareGrid } from '../src/games/letterlock/logic';

describe('letter lock', () => {
  it('has a sane offline word list', () => {
    expect(answers.length).toBeGreaterThan(1500);
    expect(answers.every((w) => /^[a-z]{5}$/.test(w))).toBe(true);
    for (const w of ['crane', 'house', 'apple', 'zebra', 'tiger']) expect(isWord(w)).toBe(true);
    expect(isWord('xqzzt')).toBe(false);
  });

  it('scores hits, near misses and misses', () => {
    expect(score('crane', 'cater')).toEqual(['hit', 'near', 'near', 'miss', 'near']);
    expect(score('hello', 'hello').every((m) => m === 'hit')).toBe(true);
  });

  it('handles repeated letters', () => {
    // Only one L in the answer: the exact one is green, the other two gray.
    expect(score('lolly', 'world')).toEqual(['miss', 'hit', 'miss', 'hit', 'miss']);
    expect(score('eerie', 'there')).toEqual(['near', 'miss', 'near', 'miss', 'hit']);
    expect(score('speed', 'abide')).toEqual(['miss', 'miss', 'near', 'miss', 'near']);
  });

  it('keyboard keeps the best state', () => {
    const k = keyStates(['crane', 'cater'], 'cater');
    expect(k.c).toBe('hit');
    expect(k.n).toBe('miss');
  });

  it('hard mode enforces revealed letters', () => {
    expect(hardModeError('stone', ['crane'], 'cater')).toMatch(/C/);
    expect(hardModeError('caret', ['crane'], 'cater')).toBe(null);
  });

  it('daily answers are stable and differ day to day', () => {
    const d = dayNumber(new Date(2026, 5, 1));
    expect(dailyAnswer(d)).toBe(dailyAnswer(d));
    const week = new Set(Array.from({ length: 30 }, (_, i) => dailyAnswer(d + i)));
    expect(week.size).toBe(30);
    expect(shareGrid(['crane'], 'cater')).toBe('🟩🟨🟨⬛🟨');
  });
});
