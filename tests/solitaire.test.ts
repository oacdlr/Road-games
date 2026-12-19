import { describe, it, expect } from 'vitest';
import { deal, canOnFoundation, canOnTableau, moveCards, drawStock, autoTarget, isWon, autoStep, canAutoFinish, type Card, type Klondike } from '../src/games/solitaire/logic';
import { mulberry32 } from '../src/core/dom';

const c = (s: number, r: number, up = true): Card => ({ id: s * 13 + r - 1, s, r, up });
const emptyGame = (): Klondike => ({ stock: [], waste: [], found: [[], [], [], []], tab: [[], [], [], [], [], [], []], draw: 1, moves: 0, passes: 0 });

describe('klondike', () => {
  it('deals 28 tableau cards with the top of each column face up', () => {
    const k = deal(1, mulberry32(5));
    expect(k.tab.map((p) => p.length)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(k.tab.every((p) => p[p.length - 1].up && p.slice(0, -1).every((x) => !x.up))).toBe(true);
    expect(k.stock).toHaveLength(24);
    const ids = [...k.stock, ...k.tab.flat()].map((x) => x.id);
    expect(new Set(ids).size).toBe(52);
  });
  it('foundation rules: same suit ascending from Ace', () => {
    expect(canOnFoundation(c(0, 1), [])).toBe(true);
    expect(canOnFoundation(c(0, 2), [])).toBe(false);
    expect(canOnFoundation(c(0, 2), [c(0, 1)])).toBe(true);
    expect(canOnFoundation(c(1, 2), [c(0, 1)])).toBe(false);
  });
  it('tableau rules: alternating colour, descending, kings on empty', () => {
    expect(canOnTableau(c(1, 6), [c(0, 7)])).toBe(true); // red 6 on black 7
    expect(canOnTableau(c(3, 6), [c(0, 7)])).toBe(false); // black on black
    expect(canOnTableau(c(1, 5), [c(0, 7)])).toBe(false);
    expect(canOnTableau(c(0, 13), [])).toBe(true);
    expect(canOnTableau(c(0, 12), [])).toBe(false);
  });
  it('moves a run and flips the uncovered card', () => {
    const k = emptyGame();
    k.tab[0] = [c(2, 9, false), c(0, 8), c(1, 7)];
    k.tab[1] = [c(1, 9)];
    expect(moveCards(k, { t: 'tab', i: 0 }, 2, { t: 'tab', i: 1 })).toBe(true);
    expect(k.tab[1].map((x) => x.r)).toEqual([9, 8, 7]);
    expect(k.tab[0][0].up).toBe(true);
    expect(moveCards(k, { t: 'tab', i: 1 }, 3, { t: 'tab', i: 0 })).toBe(false);
  });
  it('draws and recycles the stock', () => {
    const k = deal(3, mulberry32(1));
    for (let i = 0; i < 8; i++) drawStock(k);
    expect(k.stock).toHaveLength(0);
    expect(k.waste).toHaveLength(24);
    drawStock(k);
    expect(k.stock).toHaveLength(24);
    expect(k.passes).toBe(1);
    expect(k.stock.every((x) => !x.up)).toBe(true);
  });
  it('tap-to-move prefers the foundation', () => {
    const k = emptyGame();
    k.waste = [c(0, 1)];
    expect(autoTarget(k, { t: 'waste' }, 1)).toEqual({ t: 'found', i: 0 });
  });
  it('auto-finishes a fully revealed game', () => {
    const k = emptyGame();
    for (let s = 0; s < 4; s++) for (let r = 13; r >= 1; r--) k.tab[s].push(c(s, r));
    expect(canAutoFinish(k)).toBe(true);
    let guard = 0;
    while (!isWon(k) && autoStep(k) && guard++ < 60);
    expect(isWon(k)).toBe(true);
  });
});
