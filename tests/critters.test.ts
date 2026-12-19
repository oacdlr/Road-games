import { describe, it, expect } from 'vitest';
import { effectiveness, SPECIES, MOVES, TYPES, LADDER, speciesById, type Type } from '../src/games/critters/data';
import { newBattle, makeMon, baseDamage, damage, resolveTurn, chooseAction, pickReplacement, needsReplacement, replace, active, stageMul, order, type Battle } from '../src/games/critters/battle';
import { mulberry32 } from '../src/core/dom';

const fixed = (v: number) => () => v;

describe('critter clash type chart', () => {
  it('has the classic triangle and resistances', () => {
    expect(effectiveness('flame', 'leaf')).toBe(2);
    expect(effectiveness('leaf', 'tide')).toBe(2);
    expect(effectiveness('tide', 'flame')).toBe(2);
    expect(effectiveness('flame', 'tide')).toBe(0.5);
    expect(effectiveness('spark', 'stone')).toBe(0.5);
    expect(effectiveness('brawl', 'spirit')).toBe(0.5);
    expect(effectiveness('brawl', 'flame')).toBe(1);
  });
  it('only uses ×2, ×1 and ×0.5, and every type has a weakness', () => {
    const types = Object.keys(TYPES) as Type[];
    for (const a of types) for (const d of types) expect([0.5, 1, 2]).toContain(effectiveness(a, d));
    for (const d of types.filter((t) => t !== 'brawl')) expect(types.some((a) => effectiveness(a, d) === 2), d).toBe(true);
  });
  it('super-effective hits do double and resisted ones half', () => {
    const fox = makeMon('cindercub');
    const hog = makeMon('thornhog');
    const frog = makeMon('puddlepup');
    const neutral = { ...MOVES.flare, type: 'brawl' as Type };
    const base = baseDamage(fox, hog, neutral).dmg / 1.0; // no STAB on brawl
    const se = baseDamage(fox, hog, MOVES.flare).dmg; // STAB ×1.5, ×2
    expect(se / base).toBeCloseTo(3, 5);
    const nve = baseDamage(fox, { ...frog, def: hog.def }, MOVES.flare).dmg;
    expect(nve / base).toBeCloseTo(0.75, 5);
  });
  it('damage rolls stay within 85–100% (150% on crits)', () => {
    const a = makeMon('kindlewyrm');
    const d = makeMon('mossloth');
    const base = baseDamage(a, d, MOVES.flare).dmg;
    const lo = damage(a, d, MOVES.flare, fixed(0.07)); // crit (0.07 > 1/16 → no crit) min roll
    expect(lo.crit).toBe(false);
    expect(lo.dmg).toBeGreaterThanOrEqual(Math.floor(base * 0.85) - 1);
    expect(lo.dmg).toBeLessThanOrEqual(Math.ceil(base));
    const c = damage(a, d, MOVES.flare, fixed(0.01));
    expect(c.crit).toBe(true);
    expect(c.dmg).toBeGreaterThan(base * 1.2);
  });
  it('stat stages scale correctly', () => {
    expect(stageMul(0)).toBe(1);
    expect(stageMul(2)).toBe(2);
    expect(stageMul(-2)).toBe(0.5);
    expect(stageMul(1)).toBe(1.5);
  });
});

describe('critter clash roster', () => {
  it('has 18 creatures with 4 valid moves each and a usable ladder', () => {
    expect(SPECIES).toHaveLength(18);
    expect(new Set(SPECIES.map((s) => s.id)).size).toBe(18);
    for (const s of SPECIES) {
      expect(s.moves).toHaveLength(4);
      for (const m of s.moves) expect(MOVES[m], `${s.id}:${m}`).toBeDefined();
      expect(s.moves.some((m) => MOVES[m].type === s.type && MOVES[m].power > 0)).toBe(true);
    }
    for (const t of LADDER) for (const id of t.team) expect(speciesById(id)).toBeDefined();
  });
});

describe('critter clash battles', () => {
  const duel = (a: string[], b: string[]): Battle => newBattle({ name: 'A', team: a }, { name: 'B', team: b });

  it('faster critters move first, priority beats speed, switches go first', () => {
    const b = duel(['buzzwatt'], ['boulderhorn']);
    expect(order(b, { t: 'move', i: 0 }, { t: 'move', i: 0 }, fixed(0.5))).toEqual([0, 1]);
    const c = duel(['tidalshell'], ['galehawk']);
    expect(order(c, { t: 'move', i: 0 }, { t: 'move', i: 0 }, fixed(0.5))).toEqual([1, 0]);
    const d = duel(['frostwaddle'], ['buzzwatt']); // Ice Shard has priority
    expect(order(d, { t: 'move', i: 1 }, { t: 'move', i: 0 }, fixed(0.5))).toEqual([0, 1]);
    const e = duel(['tidalshell', 'cindercub'], ['buzzwatt']);
    expect(order(e, { t: 'switch', to: 1 }, { t: 'move', i: 0 }, fixed(0.5))).toEqual([0, 1]);
  });

  it('a knock-out asks for a replacement and finishing the team ends the battle', () => {
    const b = duel(['thornhog', 'cragclaw'], ['cindercub']);
    active(b, 0).hp = 1;
    const ev = resolveTurn(b, { t: 'move', i: 0 }, { t: 'move', i: 1 }, fixed(0.5));
    expect(ev.some((e) => e.k === 'faint' && e.side === 0)).toBe(true);
    expect(needsReplacement(b, 0)).toBe(true);
    expect(pickReplacement(b, 0)).toBe(1);
    replace(b, 0, 1);
    expect(active(b, 0).species).toBe('cragclaw');
    active(b, 1).hp = 1;
    resolveTurn(b, { t: 'move', i: 0 }, { t: 'move', i: 0 }, fixed(0.5));
    expect(b.winner).toBe(0);
  });

  it('status effects: sleep blocks moves, poison chips, burn halves attack', () => {
    const b = duel(['mossloth'], ['cindercub']);
    // Snooze Spores with a roll that hits.
    resolveTurn(b, { t: 'move', i: 1 }, { t: 'move', i: 0 }, fixed(0.2));
    expect(active(b, 1).status).toBe('sleep');
    const hp = active(b, 0).hp;
    active(b, 1).sleep = 2;
    resolveTurn(b, { t: 'move', i: 1 }, { t: 'move', i: 0 }, fixed(0.5));
    expect(active(b, 0).hp).toBe(hp); // still asleep, no damage taken
    const p = duel(['wispling'], ['tidalshell']);
    resolveTurn(p, { t: 'move', i: 2 }, { t: 'move', i: 2 }, fixed(0.5));
    expect(active(p, 1).status).toBe('poison');
    expect(active(p, 1).hp).toBe(active(p, 1).maxHp - Math.floor(active(p, 1).maxHp / 8));
    const m = makeMon('kindlewyrm');
    const before = baseDamage(m, makeMon('tidalshell'), MOVES.slide).dmg;
    m.status = 'burn';
    expect(baseDamage(m, makeMon('tidalshell'), MOVES.slide).dmg).toBeLessThan(before * 0.6);
  });

  it('PP runs out, then Last Stand hurts the user, so battles cannot stall', () => {
    const b = duel(['tidalshell'], ['mossloth']);
    active(b, 0).pp = [0, 0, 0, 0];
    const before = active(b, 0).hp;
    const ev = resolveTurn(b, { t: 'move', i: 3 }, { t: 'move', i: 3 }, fixed(0.5));
    expect(ev.some((e) => e.k === 'use' && e.move === 'struggle')).toBe(true);
    expect(active(b, 0).hp).toBeLessThan(before);
    const c = duel(['tidalshell'], ['mossloth']);
    resolveTurn(c, { t: 'move', i: 3 }, { t: 'move', i: 0 }, fixed(0.5));
    expect(active(c, 0).pp[3]).toBe(1);
    // Every pairing of critters finishes within 200 turns between two medium AIs.
    const rng = mulberry32(9);
    for (const a of SPECIES) for (const d of SPECIES) {
      const g = duel([a.id], [d.id]);
      let n = 0;
      while (g.winner == null && n++ < 200) resolveTurn(g, chooseAction(g, 0, 'medium', rng), chooseAction(g, 1, 'medium', rng), rng);
      expect(g.winner, `${a.id} vs ${d.id}`).not.toBe(null);
    }
  });

  it('flame critters cannot be burned', () => {
    const b = duel(['emberhen'], ['kindlewyrm']);
    resolveTurn(b, { t: 'move', i: 2 }, { t: 'move', i: 2 }, fixed(0.3));
    expect(active(b, 1).status).toBe(null);
  });

  it('hard AI picks super-effective moves and the battle always finishes', () => {
    const b = duel(['puddlepup'], ['cindercub']);
    // Cindercub's best answer to a Tide critter is not a Flame move.
    const a = chooseAction(b, 1, 'hard', fixed(0.5));
    expect(a.t).toBe('move');
    const c = duel(['cindercub'], ['puddlepup']);
    const a2 = chooseAction(c, 1, 'hard', fixed(0.5));
    expect(a2).toEqual({ t: 'move', i: 1 }); // Tidal Crash
    for (let seed = 1; seed <= 20; seed++) {
      const rng = mulberry32(seed);
      const t1 = LADDER[seed % LADDER.length].team;
      const t2 = LADDER[(seed + 3) % LADDER.length].team;
      const g = newBattle({ name: 'X', team: [...t1], ai: 'hard' }, { name: 'Y', team: [...t2], ai: 'medium' });
      let guard = 0;
      while (g.winner == null && guard++ < 300) {
        resolveTurn(g, chooseAction(g, 0, 'hard', rng), chooseAction(g, 1, 'medium', rng), rng);
        for (const s of [0, 1] as const) if (needsReplacement(g, s)) replace(g, s, pickReplacement(g, s));
      }
      expect(g.winner).not.toBe(null);
    }
  });

  it('hard AI usually beats easy AI with the same teams', () => {
    let hardWins = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const rng = mulberry32(seed * 7);
      const team = LADDER[seed % LADDER.length].team;
      const g = newBattle({ name: 'H', team: [...team], ai: 'hard' }, { name: 'E', team: [...team], ai: 'easy' });
      let guard = 0;
      while (g.winner == null && guard++ < 300) {
        resolveTurn(g, chooseAction(g, 0, 'hard', rng), chooseAction(g, 1, 'easy', rng), rng);
        for (const s of [0, 1] as const) if (needsReplacement(g, s)) replace(g, s, pickReplacement(g, s, s === 0 ? 'hard' : 'easy'));
      }
      if (g.winner === 0) hardWins++;
    }
    expect(hardWins).toBeGreaterThan(26);
  });
});
