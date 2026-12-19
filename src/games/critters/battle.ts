/** Critter Clash — pure battle engine and AI. */
import { MOVES, STRUGGLE, ppOf, speciesById, effectiveness, STATUS, TYPES, type Status, type Stat, type Move } from './data';

export type Rng = () => number;

export interface Mon {
  species: string;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  status: Status | null;
  sleep: number;
  stages: Record<Stat, number>;
  pp: number[];
}

export interface Side {
  name: string;
  team: Mon[];
  active: number;
  ai: 'easy' | 'medium' | 'hard' | null;
}

export interface Battle {
  sides: [Side, Side];
  turn: number;
  winner: 0 | 1 | null;
}

export type Action = { t: 'move'; i: number } | { t: 'switch'; to: number };

export type BattleEvent =
  | { k: 'msg'; text: string }
  | { k: 'hit'; side: 0 | 1; dmg: number; eff: number; crit: boolean }
  | { k: 'heal'; side: 0 | 1; amt: number }
  | { k: 'status'; side: 0 | 1; status: Status }
  | { k: 'faint'; side: 0 | 1 }
  | { k: 'switch'; side: 0 | 1; to: number }
  | { k: 'use'; side: 0 | 1; move: string };

/** Level-50 stat formula with perfect training, simplified. */
export function makeMon(species: string, boost = 1): Mon {
  const sp = speciesById(species);
  const stat = (b: number) => Math.round((b + 50) * boost);
  const maxHp = Math.round((sp.hp * 2 + 110) * boost);
  return { species, hp: maxHp, maxHp, atk: stat(sp.atk), def: stat(sp.def), spd: stat(sp.spd), status: null, sleep: 0, stages: { atk: 0, def: 0, spd: 0 }, pp: sp.moves.map((m) => ppOf(MOVES[m])) };
}

export function newBattle(a: { name: string; team: string[]; ai?: Side['ai']; boost?: number }, b: { name: string; team: string[]; ai?: Side['ai']; boost?: number }): Battle {
  const side = (x: typeof a): Side => ({ name: x.name, team: x.team.map((t) => makeMon(t, x.boost ?? 1)), active: 0, ai: x.ai ?? null });
  return { sides: [side(a), side(b)], turn: 1, winner: null };
}

export const stageMul = (n: number) => (n >= 0 ? (2 + n) / 2 : 2 / (2 - n));
export const active = (b: Battle, side: 0 | 1) => b.sides[side].team[b.sides[side].active];
const nameOf = (m: Mon) => speciesById(m.species).name;

export function effStat(m: Mon, stat: Stat): number {
  let v = m[stat] * stageMul(m.stages[stat]);
  if (stat === 'spd' && m.status === 'para') v *= 0.5;
  if (stat === 'atk' && m.status === 'burn') v *= 0.5;
  return v;
}

/** Damage before the random spread and crits: pure, for tests and the AI. */
export function baseDamage(att: Mon, def: Mon, move: Move): { dmg: number; eff: number } {
  if (!move.power) return { dmg: 0, eff: 1 };
  const eff = effectiveness(move.type, speciesById(def.species).type);
  const stab = speciesById(att.species).type === move.type ? 1.5 : 1;
  const raw = ((22 * move.power * effStat(att, 'atk')) / effStat(def, 'def') / 50 + 2) * stab * eff;
  return { dmg: raw, eff };
}

export function damage(att: Mon, def: Mon, move: Move, rng: Rng): { dmg: number; eff: number; crit: boolean } {
  const { dmg, eff } = baseDamage(att, def, move);
  const crit = rng() < 1 / 16;
  const roll = 0.85 + rng() * 0.15;
  return { dmg: Math.max(1, Math.floor(dmg * roll * (crit ? 1.5 : 1))), eff, crit };
}

export const alive = (s: Side) => s.team.filter((m) => m.hp > 0).length;
export const canSwitchTo = (s: Side, i: number) => i !== s.active && s.team[i] && s.team[i].hp > 0;
/** True when a side's active critter has fainted and it must send in another. */
export const needsReplacement = (b: Battle, side: 0 | 1) => b.winner == null && active(b, side).hp <= 0 && alive(b.sides[side]) > 0;

export function replace(b: Battle, side: 0 | 1, to: number, ev: BattleEvent[] = []): BattleEvent[] {
  const s = b.sides[side];
  if (!canSwitchTo(s, to)) throw new Error('bad replacement');
  s.active = to;
  ev.push({ k: 'switch', side, to }, { k: 'msg', text: `${s.name} sends out ${nameOf(active(b, side))}!` });
  return ev;
}

function doSwitch(b: Battle, side: 0 | 1, to: number, ev: BattleEvent[]) {
  const s = b.sides[side];
  const old = active(b, side);
  old.stages = { atk: 0, def: 0, spd: 0 };
  ev.push({ k: 'msg', text: `${s.name} calls back ${nameOf(old)}.` });
  replace(b, side, to, ev);
}

function tryStatus(b: Battle, side: 0 | 1, st: Status, ev: BattleEvent[], rng: Rng, loud: boolean): boolean {
  const m = active(b, side);
  if (m.hp <= 0) return false;
  if (m.status) {
    if (loud) ev.push({ k: 'msg', text: `${nameOf(m)} is already ${STATUS[m.status].name.toLowerCase()}.` });
    return false;
  }
  // Type immunities keep things intuitive.
  const t = speciesById(m.species).type;
  if ((st === 'burn' && t === 'flame') || (st === 'freeze' && t === 'frost') || (st === 'para' && t === 'spark')) {
    if (loud) ev.push({ k: 'msg', text: `It doesn’t affect ${nameOf(m)}…` });
    return false;
  }
  m.status = st;
  if (st === 'sleep') m.sleep = 1 + Math.floor(rng() * 3);
  ev.push({ k: 'status', side, status: st }, { k: 'msg', text: `${nameOf(m)} is ${STATUS[st].name.toLowerCase()}! ${STATUS[st].icon}` });
  return true;
}

const STAT_NAME: Record<Stat, string> = { atk: 'Attack', def: 'Defense', spd: 'Speed' };

function useMove(b: Battle, side: 0 | 1, mi: number, ev: BattleEvent[], rng: Rng) {
  const foe = (1 - side) as 0 | 1;
  const me = active(b, side);
  const them = active(b, foe);
  if (me.hp <= 0) return;
  // Status that can stop a move.
  if (me.status === 'sleep') {
    me.sleep--;
    if (me.sleep <= 0) {
      me.status = null;
      ev.push({ k: 'msg', text: `${nameOf(me)} woke up!` });
    } else {
      ev.push({ k: 'msg', text: `${nameOf(me)} is fast asleep. 💤` });
      return;
    }
  }
  if (me.status === 'freeze') {
    if (rng() < 0.25) {
      me.status = null;
      ev.push({ k: 'msg', text: `${nameOf(me)} thawed out!` });
    } else {
      ev.push({ k: 'msg', text: `${nameOf(me)} is frozen solid! 🧊` });
      return;
    }
  }
  if (me.status === 'para' && rng() < 0.25) {
    ev.push({ k: 'msg', text: `${nameOf(me)} is too zapped to move! ⚡` });
    return;
  }
  const outOfPp = me.pp.every((p) => p <= 0);
  if (!outOfPp && me.pp[mi] <= 0) mi = me.pp.findIndex((p) => p > 0);
  const id = outOfPp ? 'struggle' : speciesById(me.species).moves[mi];
  const mv = outOfPp ? STRUGGLE : MOVES[id];
  if (!outOfPp) me.pp[mi] = Math.max(0, me.pp[mi] - 1);
  ev.push({ k: 'use', side, move: id }, { k: 'msg', text: `${nameOf(me)} used ${mv.name}!` });
  const targetsFoe = mv.power > 0 || mv.inflict || (mv.boost && !mv.boost.self);
  if (targetsFoe && them.hp <= 0) {
    ev.push({ k: 'msg', text: 'But there was no target…' });
    return;
  }
  if (targetsFoe && rng() * 100 >= mv.acc) {
    ev.push({ k: 'msg', text: `${nameOf(them)} dodged it!` });
    return;
  }
  if (mv.power > 0) {
    const d = damage(me, them, mv, rng);
    const dealt = Math.min(them.hp, d.dmg);
    them.hp -= dealt;
    ev.push({ k: 'hit', side: foe, dmg: dealt, eff: d.eff, crit: d.crit });
    if (d.crit) ev.push({ k: 'msg', text: 'A critical hit!' });
    if (d.eff > 1) ev.push({ k: 'msg', text: 'It’s super effective!' });
    else if (d.eff < 1) ev.push({ k: 'msg', text: 'It’s not very effective…' });
    if (mv.drain && me.hp < me.maxHp) {
      const amt = Math.min(me.maxHp - me.hp, Math.max(1, Math.floor(dealt * mv.drain)));
      me.hp += amt;
      ev.push({ k: 'heal', side, amt }, { k: 'msg', text: `${nameOf(me)} sipped some energy.` });
    }
    if (outOfPp) {
      const recoil = Math.min(me.hp, Math.max(1, Math.floor(me.maxHp / 4)));
      me.hp -= recoil;
      ev.push({ k: 'hit', side, dmg: recoil, eff: 1, crit: false }, { k: 'msg', text: `${nameOf(me)} is worn out by the effort!` });
      if (me.hp <= 0) ev.push({ k: 'faint', side }, { k: 'msg', text: `${nameOf(me)} fainted!` });
    }
    if (them.hp <= 0) {
      ev.push({ k: 'faint', side: foe }, { k: 'msg', text: `${nameOf(them)} fainted!` });
      return;
    }
    if (mv.inflict && rng() < mv.inflict.chance) tryStatus(b, foe, mv.inflict.status, ev, rng, false);
  } else if (mv.inflict) {
    tryStatus(b, foe, mv.inflict.status, ev, rng, true);
  }
  if (mv.heal) {
    const amt = Math.min(me.maxHp - me.hp, Math.floor(me.maxHp * mv.heal));
    if (amt <= 0) ev.push({ k: 'msg', text: `${nameOf(me)} is already full of energy.` });
    else {
      me.hp += amt;
      ev.push({ k: 'heal', side, amt }, { k: 'msg', text: `${nameOf(me)} feels refreshed!` });
    }
  }
  if (mv.boost && (mv.boost.chance == null || rng() < mv.boost.chance)) {
    const tgt = mv.boost.self ? me : them;
    const before = tgt.stages[mv.boost.stat];
    tgt.stages[mv.boost.stat] = Math.max(-2, Math.min(2, before + mv.boost.stages));
    const diff = tgt.stages[mv.boost.stat] - before;
    const who = nameOf(tgt);
    if (!diff) ev.push({ k: 'msg', text: `${who}’s ${STAT_NAME[mv.boost.stat]} won’t go any ${mv.boost.stages > 0 ? 'higher' : 'lower'}!` });
    else ev.push({ k: 'msg', text: `${who}’s ${STAT_NAME[mv.boost.stat]} ${diff > 0 ? 'rose' : 'fell'}${Math.abs(diff) > 1 ? ' sharply' : ''}!` });
  }
}

/** Who acts first: switches, then priority, then speed (ties random). */
export function order(b: Battle, a0: Action, a1: Action, rng: Rng): [0 | 1, 0 | 1] {
  const pri = (side: 0 | 1, a: Action) => (a.t === 'switch' ? 10 : MOVES[speciesById(active(b, side).species).moves[a.i]].priority ?? 0);
  const p0 = pri(0, a0);
  const p1 = pri(1, a1);
  if (p0 !== p1) return p0 > p1 ? [0, 1] : [1, 0];
  const s0 = effStat(active(b, 0), 'spd');
  const s1 = effStat(active(b, 1), 'spd');
  if (s0 !== s1) return s0 > s1 ? [0, 1] : [1, 0];
  return rng() < 0.5 ? [0, 1] : [1, 0];
}

function checkWinner(b: Battle) {
  const a = alive(b.sides[0]);
  const c = alive(b.sides[1]);
  if (!a || !c) b.winner = !a && !c ? 1 : a ? 0 : 1;
}

export function resolveTurn(b: Battle, a0: Action, a1: Action, rng: Rng = Math.random): BattleEvent[] {
  const ev: BattleEvent[] = [];
  if (b.winner != null) return ev;
  const acts: [Action, Action] = [a0, a1];
  for (const side of order(b, a0, a1, rng)) {
    const a = acts[side];
    if (a.t === 'switch') doSwitch(b, side, a.to, ev);
    else useMove(b, side, a.i, ev, rng);
    checkWinner(b);
    if (b.winner != null) return ev;
  }
  // End of turn: burn and poison.
  for (const side of [0, 1] as const) {
    const m = active(b, side);
    if (m.hp <= 0 || (m.status !== 'burn' && m.status !== 'poison')) continue;
    const dmg = Math.min(m.hp, Math.max(1, Math.floor(m.maxHp / (m.status === 'burn' ? 16 : 8))));
    m.hp -= dmg;
    ev.push({ k: 'hit', side, dmg, eff: 1, crit: false }, { k: 'msg', text: `${nameOf(m)} is hurt by ${m.status === 'burn' ? 'its burn' : 'poison'}!` });
    if (m.hp <= 0) ev.push({ k: 'faint', side }, { k: 'msg', text: `${nameOf(m)} fainted!` });
  }
  checkWinner(b);
  b.turn++;
  return ev;
}

// ---------------------------------------------------------------- AI

/** Expected fraction of the target's current HP a move takes (capped at 1). */
function moveValue(b: Battle, side: 0 | 1, mi: number): number {
  const me = active(b, side);
  const them = active(b, (1 - side) as 0 | 1);
  const mv = MOVES[speciesById(me.species).moves[mi]];
  if (me.pp[mi] <= 0) return -1;
  const acc = mv.acc / 100;
  if (mv.power > 0) {
    const { dmg } = baseDamage(me, them, mv);
    const frac = Math.min(1, (dmg * 0.925) / Math.max(1, them.hp));
    let v = frac * acc + (frac >= 1 ? 0.4 : 0);
    if (mv.priority && frac >= 1) v += 0.3;
    if (mv.drain) v += Math.min(0.2, (1 - me.hp / me.maxHp) * 0.3);
    if (mv.inflict && !them.status) v += mv.inflict.chance * 0.15;
    return v;
  }
  if (mv.inflict) {
    if (them.status) return 0;
    const t = speciesById(them.species).type;
    if ((mv.inflict.status === 'burn' && t === 'flame') || (mv.inflict.status === 'para' && t === 'spark')) return 0;
    const worth = mv.inflict.status === 'sleep' ? 0.55 : mv.inflict.status === 'para' ? 0.4 : 0.35;
    return worth * acc * (them.hp / them.maxHp);
  }
  if (mv.heal) {
    const missing = 1 - me.hp / me.maxHp;
    return missing > 0.45 ? missing * 0.9 : 0;
  }
  if (mv.boost) {
    const tgt = mv.boost.self ? me : them;
    const room = mv.boost.stages > 0 ? tgt.stages[mv.boost.stat] < 2 : tgt.stages[mv.boost.stat] > -2;
    if (!room) return 0;
    return me.hp / me.maxHp > 0.6 && b.turn < 8 ? 0.3 : 0.08;
  }
  return 0;
}

/** How badly `att` threatens `def`: best expected fraction of def's max HP per hit. */
function threat(att: Mon, def: Mon): number {
  let best = 0;
  for (const id of speciesById(att.species).moves) {
    const mv = MOVES[id];
    if (!mv.power) continue;
    best = Math.max(best, baseDamage(att, def, mv).dmg / def.maxHp);
  }
  return best;
}

export function pickReplacement(b: Battle, side: 0 | 1, level: Side['ai'] = 'hard'): number {
  const s = b.sides[side];
  const foe = active(b, (1 - side) as 0 | 1);
  const opts = s.team.map((m, i) => ({ m, i })).filter(({ m, i }) => m.hp > 0 && i !== s.active);
  if (level === 'easy' || foe.hp <= 0) return opts[0].i;
  opts.sort((x, y) => threat(y.m, foe) - threat(foe, y.m) - (threat(x.m, foe) - threat(foe, x.m)));
  return opts[0].i;
}

export function chooseAction(b: Battle, side: 0 | 1, level: Side['ai'] = 'medium', rng: Rng = Math.random): Action {
  const me = active(b, side);
  const foe = active(b, (1 - side) as 0 | 1);
  const vals = [0, 1, 2, 3].map((i) => moveValue(b, side, i));
  const usable = [0, 1, 2, 3].filter((i) => me.pp[i] > 0);
  if (level === 'easy' && usable.length) {
    if (rng() < 0.6) return { t: 'move', i: usable[Math.floor(rng() * usable.length)] };
  }
  if (level === 'hard') {
    // Switch out of a terrible matchup when a teammate handles it much better.
    const s = b.sides[side];
    const danger = threat(foe, me);
    const myBest = Math.max(...vals);
    if (danger >= 0.55 && myBest < 0.5 && me.hp / me.maxHp > 0.3) {
      const alt = s.team.map((m, i) => ({ m, i })).filter(({ m, i }) => m.hp > 0 && i !== s.active).map(({ m, i }) => ({ i, score: threat(m, foe) - threat(foe, m) }));
      alt.sort((x, y) => y.score - x.score);
      if (alt.length && alt[0].score > 0.15 && rng() < 0.8) return { t: 'switch', to: alt[0].i };
    }
  }
  const noise = level === 'hard' ? 0.03 : level === 'medium' ? 0.25 : 0.5;
  let best = 0;
  let bestV = -1;
  vals.forEach((v, i) => {
    const vv = v * (1 + (rng() * 2 - 1) * noise);
    if (vv > bestV) {
      bestV = vv;
      best = i;
    }
  });
  return { t: 'move', i: best };
}

export function typeLine(species: string): string {
  const t = TYPES[speciesById(species).type];
  return `${t.icon} ${t.name}`;
}
