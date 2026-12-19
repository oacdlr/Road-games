import { describe, it, expect } from 'vitest';
import { newRound, tapBin, tapStation, tapTrash, serve, tick, addOrder, plateMatches, starsFor, kitchenById, recipeById, KITCHENS, INGREDIENTS, ROUND_TIME, CHOP_TIME, COOK_TIME, BURN_TIME, type KitchenState } from '../src/games/kitchen/sim';

const run = (s: KitchenState, sec: number) => {
  for (let t = 0; t < sec; t += 0.05) tick(s, 0.05);
};
const idx = (s: KitchenState, kind: 'board' | 'stove' | 'counter', n = 0) => s.stations.map((st, i) => (st.kind === kind ? i : -1)).filter((i) => i >= 0)[n];

describe('kitchen kerfuffle', () => {
  it('chops on boards and cooks (then burns) on stoves', () => {
    const s = newRound(1, 1);
    expect(tapBin(s, 'tomato').ok).toBe(true);
    expect(tapStation(s, idx(s, 'stove')).ok).toBe(false); // tomatoes are chopped
    expect(tapStation(s, idx(s, 'board')).ok).toBe(true);
    tapBin(s, 'patty');
    expect(tapStation(s, idx(s, 'board', 1)).ok).toBe(false);
    expect(tapStation(s, idx(s, 'stove')).ok).toBe(true);
    run(s, CHOP_TIME + 0.1);
    expect(s.stations[idx(s, 'board')].item!.prep).toBe('chopped');
    run(s, COOK_TIME - CHOP_TIME);
    expect(s.stations[idx(s, 'stove')].item!.prep).toBe('cooked');
    run(s, BURN_TIME + 0.2);
    expect(s.stations[idx(s, 'stove')].item!.prep).toBe('burnt');
  });

  it('only accepts ready food on plates and matches recipes in any order', () => {
    const s = newRound(1, 1);
    tapBin(s, 'plate');
    expect(tapStation(s, idx(s, 'counter')).ok).toBe(true);
    tapBin(s, 'lettuce');
    const r = tapStation(s, idx(s, 'counter'));
    expect(r.ok).toBe(false);
    const k = kitchenById(1);
    expect(plateMatches([{ ing: 'tomato', prep: 'chopped' }, { ing: 'lettuce', prep: 'chopped' }], recipeById(k, 'salad'))).toBe(true);
    expect(plateMatches([{ ing: 'tomato', prep: 'raw' }, { ing: 'lettuce', prep: 'chopped' }], recipeById(k, 'salad'))).toBe(false);
    expect(plateMatches([{ ing: 'lettuce', prep: 'chopped' }], recipeById(k, 'salad'))).toBe(false);
    expect(tapTrash(s).ok).toBe(true);
    expect(s.hand).toBe(null);
  });

  it('serves a burger for points plus a tip', () => {
    const s = newRound(1, 1);
    s.nextOrder = 999;
    const o = addOrder(s, 'burger');
    tapBin(s, 'patty');
    tapStation(s, idx(s, 'stove'));
    run(s, COOK_TIME + 0.1);
    tapBin(s, 'plate');
    expect(tapBin(s, 'bread').ok).toBe(true); // bun goes straight on the plate
    expect(tapStation(s, idx(s, 'stove')).ok).toBe(true); // scoop the patty
    const res = serve(s);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.order.id).toBe(o.id);
      expect(res.points).toBeGreaterThan(30);
      expect(res.points).toBeLessThanOrEqual(45);
    }
    expect(s.served).toBe(1);
    expect(s.orders).toHaveLength(0);
  });

  it('wrong dishes are refused and expired tickets cost points', () => {
    const s = newRound(1, 1);
    s.nextOrder = 999;
    addOrder(s, 'salad');
    tapBin(s, 'plate');
    tapBin(s, 'bread');
    expect(serve(s).ok).toBe(false);
    s.score = 25;
    run(s, 120);
    expect(s.missed).toBe(1);
    expect(s.score).toBe(15);
  });

  it('the round ends after the timer and orders keep coming', () => {
    const s = newRound(2, 7);
    run(s, 30);
    expect(s.orders.length).toBeGreaterThan(0);
    run(s, ROUND_TIME);
    expect(s.status).toBe('over');
    expect(tapBin(s, 'egg').ok).toBe(false);
  });

  it('every recipe uses only that kitchen’s bins, and stars are reachable', () => {
    for (const k of KITCHENS) {
      for (const r of k.recipes) for (const ing of r.items) expect(k.bins).toContain(ing);
      for (const ing of k.bins) expect(INGREDIENTS[ing]).toBeDefined();
      expect(starsFor(k.id, 0)).toBe(0);
      expect(starsFor(k.id, k.stars[2])).toBe(3);
    }
  });

  it('a simple one-dish-at-a-time bot earns two stars in every kitchen', () => {
    for (const k of KITCHENS) {
      const s = newRound(k.id, 42);
      // Very naive: take the most urgent order, prep each ingredient serially.
      while (s.status === 'playing') {
        const o = [...s.orders].sort((a, b) => a.left - b.left)[0];
        if (!o) {
          tick(s, 0.25);
          continue;
        }
        const r = recipeById(k, o.recipe);
        const counter = idx(s, 'counter');
        tapBin(s, 'plate');
        tapStation(s, counter);
        for (const ing of r.items) {
          const proc = INGREDIENTS[ing].process;
          tapBin(s, ing);
          if (proc !== 'none') {
            const st = idx(s, proc === 'chop' ? 'board' : 'stove');
            tapStation(s, st);
            run(s, (proc === 'chop' ? CHOP_TIME : COOK_TIME) + 0.1);
            tapStation(s, st);
          }
          tapStation(s, counter);
          run(s, 1); // walking about
        }
        tapStation(s, counter);
        serve(s);
        s.hand = null;
      }
      expect(starsFor(k.id, s.score), `kitchen ${k.id} scored ${s.score}`).toBeGreaterThanOrEqual(2);
      expect(s.missed).toBe(0);
    }
  });
});
