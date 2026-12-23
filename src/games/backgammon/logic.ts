/**
 * Backgammon rules. Each player's checkers are addressed by "pip" from that player's
 * point of view: 1..24 on the board, 25 = bar, 0 = borne off.
 * Board storage: points[0..23] in white's numbering (point index i = white pip i+1),
 * positive counts = white (player 0), negative = black (player 1).
 */

export type Player = 0 | 1;

export interface BGState {
  points: number[];
  bar: [number, number];
  off: [number, number];
  turn: Player;
  /** Dice still to be played this turn (doubles give four). Empty before rolling. */
  dice: number[];
  cube: number;
  /** -1 = centred. */
  cubeOwner: -1 | Player;
}

export interface Step {
  from: number; // pip of the mover, 25 = bar
  to: number; // pip, 0 = off
  die: number;
  hit?: boolean;
}

export function newGame(): BGState {
  const points = new Array(24).fill(0);
  // White: 2 on 24, 5 on 13, 3 on 8, 5 on 6.
  points[23] = 2;
  points[12] = 5;
  points[7] = 3;
  points[5] = 5;
  // Black mirrored.
  points[0] = -2;
  points[11] = -5;
  points[16] = -3;
  points[18] = -5;
  return { points, bar: [0, 0], off: [0, 0], turn: 0, dice: [], cube: 1, cubeOwner: -1 };
}

export const clone = (s: BGState): BGState => ({ ...s, points: [...s.points], bar: [...s.bar] as [number, number], off: [...s.off] as [number, number], dice: [...s.dice] });

/** Board index of a player's pip (1..24). */
export const idxOf = (p: Player, pip: number) => (p === 0 ? pip - 1 : 24 - pip);
/** Player's pip for a board index. */
export const pipOf = (p: Player, idx: number) => (p === 0 ? idx + 1 : 24 - idx);

/** Checkers of player p on their pip (0 if none / opponent's). */
export function mine(s: BGState, p: Player, pip: number): number {
  if (pip === 25) return s.bar[p];
  const v = s.points[idxOf(p, pip)];
  return p === 0 ? Math.max(0, v) : Math.max(0, -v);
}
/** Opponent checkers on player p's pip. */
export function theirs(s: BGState, p: Player, pip: number): number {
  const v = s.points[idxOf(p, pip)];
  return p === 0 ? Math.max(0, -v) : Math.max(0, v);
}

export function allHome(s: BGState, p: Player): boolean {
  if (s.bar[p]) return false;
  for (let pip = 7; pip <= 24; pip++) if (mine(s, p, pip)) return false;
  return true;
}

/** All single-checker moves for one die value. */
export function singleMoves(s: BGState, p: Player, die: number): Step[] {
  const out: Step[] = [];
  const tryTo = (from: number, to: number) => {
    if (to >= 1) {
      const opp = theirs(s, p, to);
      if (opp >= 2) return;
      out.push({ from, to, die, hit: opp === 1 });
    } else out.push({ from, to: 0, die });
  };
  if (s.bar[p]) {
    tryTo(25, 25 - die);
    return out;
  }
  const home = allHome(s, p);
  for (let pip = 24; pip >= 1; pip--) {
    if (!mine(s, p, pip)) continue;
    const to = pip - die;
    if (to >= 1) tryTo(pip, to);
    else if (home) {
      if (to === 0) tryTo(pip, 0);
      else {
        // Overshoot only from the highest occupied point.
        let higher = false;
        for (let q = pip + 1; q <= 6; q++) if (mine(s, p, q)) higher = true;
        if (!higher) tryTo(pip, 0);
      }
    }
  }
  return out;
}

export function applyStep(s: BGState, st: Step): BGState {
  const n = clone(s);
  const p = n.turn;
  const sign = p === 0 ? 1 : -1;
  if (st.from === 25) n.bar[p]--;
  else n.points[idxOf(p, st.from)] -= sign;
  if (st.to === 0) n.off[p]++;
  else {
    const i = idxOf(p, st.to);
    if (theirs(n, p, st.to) === 1) {
      n.points[i] = 0;
      n.bar[(1 - p) as Player]++;
    }
    n.points[i] += sign;
  }
  const k = n.dice.indexOf(st.die);
  if (k >= 0) n.dice.splice(k, 1);
  return n;
}

const sameStep = (a: Step, b: Step) => a.from === b.from && a.to === b.to && a.die === b.die;

/**
 * Every legal full sequence for the remaining dice, applying the
 * "use as many dice as possible, and the larger die if only one" rules.
 */
export function legalSequences(s: BGState, unique = false): Step[][] {
  const p = s.turn;
  let seqs: { path: Step[]; key: string }[] = [];
  const rec = (st: BGState, path: Step[]) => {
    const dice = [...new Set(st.dice)];
    let moved = false;
    for (const d of dice) {
      for (const m of singleMoves(st, p, d)) {
        moved = true;
        rec(applyStep(st, m), [...path, m]);
      }
    }
    if (!moved) seqs.push({ path, key: posKey(st) });
  };
  rec(s, []);
  const maxLen = Math.max(...seqs.map((q) => q.path.length));
  seqs = seqs.filter((q) => q.path.length === maxLen);
  if (maxLen === 1 && s.dice.length === 2 && s.dice[0] !== s.dice[1]) {
    const hi = Math.max(...s.dice);
    if (seqs.some((q) => q.path[0].die === hi)) seqs = seqs.filter((q) => q.path[0].die === hi);
  }
  if (unique) {
    const seen = new Set<string>();
    seqs = seqs.filter((q) => (seen.has(q.key) ? false : (seen.add(q.key), true)));
  }
  return seqs.map((q) => q.path);
}

/**
 * Legal sequences that are consistent with the steps already played this turn.
 * The UI keeps the full sequence list from the roll and narrows it.
 */
export function narrow(seqs: Step[][], played: Step[]): Step[][] {
  return seqs.filter((q) => played.every((st, i) => q[i] && sameStep(q[i], st)));
}

/** Distinct next steps available after `played`. */
export function nextSteps(seqs: Step[][], played: Step[]): Step[] {
  const out: Step[] = [];
  for (const q of narrow(seqs, played)) {
    const st = q[played.length];
    if (st && !out.some((o) => sameStep(o, st))) out.push(st);
  }
  return out;
}

export function posKey(s: BGState): string {
  return `${s.points.join(',')}/${s.bar}/${s.off}`;
}

export function roll(rng: () => number = Math.random): number[] {
  const a = 1 + Math.floor(rng() * 6);
  const b = 1 + Math.floor(rng() * 6);
  return a === b ? [a, a, a, a] : [a, b];
}

export function pipCount(s: BGState, p: Player): number {
  let n = s.bar[p] * 25;
  for (let pip = 1; pip <= 24; pip++) n += mine(s, p, pip) * pip;
  return n;
}

export function winner(s: BGState): Player | null {
  if (s.off[0] === 15) return 0;
  if (s.off[1] === 15) return 1;
  return null;
}

/** 1 = single, 2 = gammon, 3 = backgammon (before the cube). */
export function winKind(s: BGState, w: Player): 1 | 2 | 3 {
  const l = (1 - w) as Player;
  if (s.off[l] > 0) return 1;
  if (s.bar[l]) return 3;
  // Loser checkers in the winner's home board (winner pips 1..6 = loser pips 19..24).
  for (let pip = 19; pip <= 24; pip++) if (mine(s, l, pip)) return 3;
  return 2;
}

// ------------------------------------------------------------------ AI

/** Number of the 36 rolls on which player `by` can hit a checker on (their) pip `target`. Ignores blocking. */
export function shots(s: BGState, by: Player, targetPip: number): number {
  const dists: number[] = [];
  for (let pip = targetPip + 1; pip <= 25; pip++) {
    if (pip === 25 ? s.bar[by] : mine(s, by, pip)) dists.push(pip - targetPip);
  }
  if (!dists.length) return 0;
  let n = 0;
  for (let a = 1; a <= 6; a++)
    for (let b = 1; b <= 6; b++) {
      const reach = a === b ? [a, 2 * a, 3 * a, 4 * a] : [a, b, a + b];
      if (dists.some((d) => reach.includes(d))) n++;
    }
  return n;
}

/** Static evaluation for player p (higher = better for p). */
export function evaluate(s: BGState, p: Player, hard = true): number {
  const o = (1 - p) as Player;
  const w = winner(s);
  if (w != null) return w === p ? 1000 : -1000;
  let v = (pipCount(s, o) - pipCount(s, p)) * 1.0;
  v += (s.off[p] - s.off[o]) * 4;
  v += (s.bar[o] - s.bar[p]) * 8;
  const contact = racingContact(s);
  for (let pip = 1; pip <= 24; pip++) {
    const n = mine(s, p, pip);
    if (n >= 2) {
      v += pip <= 6 ? 4 : pip <= 9 ? 2.5 : 1; // made points, home board most valuable
      if (pip <= 7 && mine(s, p, pip + 1) >= 2) v += 1.5; // primes
    }
    if (n === 1 && contact) {
      // Opponent's pip numbering for that spot is 25 - pip.
      const risk = hard ? shots(s, o, 25 - pip) / 36 : pip > 6 ? 0.3 : 0.2;
      v -= risk * (6 + (25 - pip) * 0.35);
    }
  }
  return v;
}

/** Whether the players' checkers can still meet. */
export function racingContact(s: BGState): boolean {
  if (s.bar[0] || s.bar[1]) return true;
  // White's rearmost checker (highest white pip) vs black's rearmost (lowest white index for black).
  let whiteBack = 0;
  let blackBack = 25;
  for (let i = 0; i < 24; i++) {
    if (s.points[i] > 0) whiteBack = Math.max(whiteBack, i + 1);
    if (s.points[i] < 0) blackBack = Math.min(blackBack, i + 1);
  }
  return whiteBack > blackBack;
}

export type Level = 'easy' | 'medium' | 'hard';

export function aiSequence(s: BGState, level: Level, rng: () => number = Math.random): Step[] {
  const seqs = legalSequences(s, true);
  if (seqs.length <= 1) return seqs[0] ?? [];
  const p = s.turn;
  let best = seqs[0];
  let bestV = -Infinity;
  for (const q of seqs) {
    let st = s;
    for (const m of q) st = applyStep(st, m);
    let v = evaluate(st, p, level === 'hard');
    if (level === 'easy') v += (rng() - 0.5) * 40;
    else if (level === 'medium') v += (rng() - 0.5) * 6;
    if (v > bestV) {
      bestV = v;
      best = q;
    }
  }
  return best;
}

/** Simple cube logic: double with a clear lead, take unless far behind. */
export function aiShouldDouble(s: BGState, p: Player, level: Level): boolean {
  if (level === 'easy' || s.cube >= 64) return false;
  if (s.cubeOwner !== -1 && s.cubeOwner !== p) return false;
  const lead = evaluate(s, p, true);
  const race = pipCount(s, (1 - p) as Player);
  return lead > Math.max(14, race * 0.12) && lead < 120;
}

export function aiShouldTake(s: BGState, p: Player): boolean {
  const lead = evaluate(s, p, true);
  return lead > -Math.max(22, pipCount(s, p) * 0.2);
}
