export type Tile = [number, number];
export interface Placed {
  t: Tile; // oriented left→right as it sits in the line
  by: number;
}
export interface DState {
  hands: Tile[][];
  bone: Tile[];
  line: Placed[];
  turn: number;
  passes: number; // consecutive passes
  scores: number[];
  target: number; // points to win the match (0 = single round)
  round: number;
  lastPassed: number[][]; // per player: end values they couldn't match (AI memory)
}

export function fullSet(): Tile[] {
  const out: Tile[] = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) out.push([a, b]);
  return out;
}

export const pips = (t: Tile) => t[0] + t[1];
export const handPips = (h: Tile[]) => h.reduce((s, t) => s + pips(t), 0);
export const sameTile = (a: Tile, b: Tile) => (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);

export function newRound(players: number, scores: number[], target: number, round: number, rng: () => number = Math.random): DState {
  const set = fullSet();
  for (let i = set.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [set[i], set[j]] = [set[j], set[i]];
  }
  const per = players === 2 ? 7 : 5;
  const hands = Array.from({ length: players }, (_, p) => set.slice(p * per, p * per + per));
  const bone = set.slice(players * per);
  // Highest double starts; otherwise highest pip tile.
  let start = 0;
  let best = -1;
  hands.forEach((h, p) =>
    h.forEach((t) => {
      const v = t[0] === t[1] ? 100 + t[0] : pips(t);
      if (v > best) {
        best = v;
        start = p;
      }
    }),
  );
  return { hands, bone, line: [], turn: start, passes: 0, scores: scores.slice(), target, round, lastPassed: hands.map(() => []) };
}

export function ends(s: DState): [number, number] | null {
  if (!s.line.length) return null;
  return [s.line[0].t[0], s.line[s.line.length - 1].t[1]];
}

export type Side = 'L' | 'R';

/** Which sides a tile can be played on. */
export function fits(s: DState, t: Tile): Side[] {
  const e = ends(s);
  if (!e) return ['R'];
  const out: Side[] = [];
  if (t[0] === e[0] || t[1] === e[0]) out.push('L');
  if (t[0] === e[1] || t[1] === e[1]) out.push('R');
  return out;
}

export const playable = (s: DState, p: number) => s.hands[p].filter((t) => fits(s, t).length);

/** Play tile from the current player's hand. Mutates. */
export function play(s: DState, t: Tile, side: Side): boolean {
  const hand = s.hands[s.turn];
  const idx = hand.findIndex((x) => sameTile(x, t));
  if (idx < 0 || !fits(s, t).includes(side)) return false;
  hand.splice(idx, 1);
  const e = ends(s);
  let o: Tile = [t[0], t[1]];
  if (e) {
    if (side === 'L') o = t[1] === e[0] ? [t[0], t[1]] : [t[1], t[0]];
    else o = t[0] === e[1] ? [t[0], t[1]] : [t[1], t[0]];
  }
  const placed: Placed = { t: o, by: s.turn };
  if (side === 'L') s.line.unshift(placed);
  else s.line.push(placed);
  s.passes = 0;
  s.turn = (s.turn + 1) % s.hands.length;
  return true;
}

/** Draw one tile from the boneyard into the current hand. */
export function draw(s: DState): Tile | null {
  const t = s.bone.pop() ?? null;
  if (t) s.hands[s.turn].push(t);
  return t;
}

export function pass(s: DState): void {
  const e = ends(s);
  if (e) s.lastPassed[s.turn] = [...new Set([...s.lastPassed[s.turn], ...e])];
  s.passes++;
  s.turn = (s.turn + 1) % s.hands.length;
}

/** Round result: winner index and points won, or null if still going. */
export function roundResult(s: DState): { winner: number; points: number; blocked: boolean } | null {
  const out = s.hands.findIndex((h) => h.length === 0);
  if (out >= 0) {
    const points = s.hands.reduce((a, h, i) => (i === out ? a : a + handPips(h)), 0);
    return { winner: out, points, blocked: false };
  }
  if (s.passes >= s.hands.length && !s.bone.length) {
    const totals = s.hands.map(handPips);
    const min = Math.min(...totals);
    const winner = totals.indexOf(min);
    const points = totals.reduce((a, v, i) => (i === winner ? a : a + v), 0) - min;
    return { winner, points: Math.max(0, points), blocked: true };
  }
  return null;
}

/** Choose a move for player `p`; null means draw/pass. */
export function aiChoose(s: DState, level: string, rng: () => number = Math.random): { t: Tile; side: Side } | null {
  const opts = playable(s, s.turn);
  if (!opts.length) return null;
  const moves = opts.flatMap((t) => fits(s, t).map((side) => ({ t, side })));
  if (level === 'easy') return moves[Math.floor(rng() * moves.length)];
  const hand = s.hands[s.turn];
  const scoreMove = (m: { t: Tile; side: Side }) => {
    let v = pips(m.t) * 2;
    if (m.t[0] === m.t[1]) v += 6; // shed doubles early
    if (level === 'hard') {
      // Resulting open end value: keep ends we hold many of, and that opponents have passed on.
      const e = ends(s);
      const newEnd = !e ? m.t[1] : m.side === 'L' ? (m.t[0] === e[0] ? m.t[1] : m.t[0]) : m.t[0] === e[1] ? m.t[1] : m.t[0];
      const holdCount = hand.filter((x) => !sameTile(x, m.t) && (x[0] === newEnd || x[1] === newEnd)).length;
      v += holdCount * 5;
      const next = (s.turn + 1) % s.hands.length;
      if (s.lastPassed[next].includes(newEnd)) v += 12;
    }
    return v + rng() * 0.5;
  };
  return moves.sort((a, b) => scoreMove(b) - scoreMove(a))[0];
}
