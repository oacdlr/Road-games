import { h, clear, svgEl, sleep } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { newGame, clone, legalSequences, nextSteps, applyStep, roll, pipCount, winner, winKind, aiSequence, aiShouldDouble, aiShouldTake, type BGState, type Step, type Player, type Level } from './logic';
import './backgammon.css';

interface Saved {
  s: BGState;
  snap: BGState | null;
  played: Step[];
  mode: 'ai' | 'pvp';
  level: Level;
}

// Landscape geometry (board units). Portrait transposes x and y.
const W = 15;
const H = 11;
const R = 0.45;

/** Centre x of a board index and whether it is on the bottom row (landscape, white's view). */
function pointPos(i: number): { x: number; bottom: boolean } {
  if (i < 6) return { x: 12.8 - i, bottom: true };
  if (i < 12) return { x: 5.8 - (i - 6), bottom: true };
  if (i < 18) return { x: 0.8 + (i - 12), bottom: false };
  return { x: 7.8 + (i - 18), bottom: false };
}

export function create(ctx: GameContext): Game {
  let s = newGame();
  let snap: BGState | null = null;
  let played: Step[] = [];
  let seqs: Step[][] = [];
  let selected: number | null = null;
  let mode: Saved['mode'] = 'ai';
  let level: Level = 'medium';
  let busy = false;
  let over = false;
  let gen = 0;
  let portrait = true;
  let wrap: HTMLElement;
  let svg: SVGSVGElement;
  let diceEl: HTMLElement;
  let rollBtn: HTMLButtonElement;
  let doubleBtn: HTMLButtonElement;
  let undoBtn: HTMLButtonElement;
  let infoEl: HTMLElement;
  let ro: ResizeObserver | null = null;

  const human = (p: Player) => mode === 'pvp' || p === 0;
  const name = (p: Player) => (mode === 'ai' ? (p === 0 ? 'You' : 'AI') : p === 0 ? 'White' : 'Black');
  const pt = (x: number, y: number): [number, number] => (portrait ? [y, x] : [x, y]);

  function save() {
    if (!over) ctx.save({ s, snap, played, mode, level } satisfies Saved);
  }

  // ------------------------------------------------------------ drawing

  function draw() {
    clear(svg);
    const [vw, vh] = portrait ? [H, W] : [W, H];
    svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    const rect = (x: number, y: number, w: number, hh: number, attrs: Record<string, string | number>) => {
      const [a, b] = pt(x, y);
      const [c, d] = portrait ? [hh, w] : [w, hh];
      svg.appendChild(svgEl('rect', { x: a, y: b, width: c, height: d, ...attrs }));
    };
    rect(0, 0, W, H, { fill: '#5a3d24', rx: 0.3 });
    rect(0.3, 0.3, 6, H - 0.6, { fill: '#2f5d3a' });
    rect(7.3, 0.3, 6, H - 0.6, { fill: '#2f5d3a' });
    rect(13.5, 0.3, 1.2, H - 0.6, { fill: '#3e2a18', rx: 0.15 });
    const steps = busy || over ? [] : nextSteps(seqs, played);
    const sources = new Set(steps.map((m) => m.from));
    const dests = new Set(selected != null ? steps.filter((m) => m.from === selected).map((m) => m.to) : []);
    const p = s.turn;
    // Points.
    for (let i = 0; i < 24; i++) {
      const { x, bottom } = pointPos(i);
      const base = bottom ? H - 0.3 : 0.3;
      const tip = bottom ? 6.2 : 4.8;
      const pts = [pt(x - 0.5, base), pt(x + 0.5, base), pt(x, tip)].map((q) => q.join(',')).join(' ');
      const pip = p === 0 ? i + 1 : 24 - i;
      const isDest = dests.has(pip);
      const isSrc = selected == null ? sources.has(pip) : selected === pip;
      svg.appendChild(svgEl('polygon', { points: pts, fill: i % 2 ? '#d9b26f' : '#a83c2c', class: isDest ? 'bgdest' : '' }));
      if (isSrc) {
        const [a, b] = pt(x, bottom ? H - 0.12 : 0.12);
        svg.appendChild(svgEl('circle', { cx: a, cy: b, r: 0.16, fill: '#ffd166' }));
      }
      const n = s.points[i];
      const count = Math.abs(n);
      for (let k = 0; k < Math.min(count, 5); k++) {
        const cy = bottom ? H - 0.3 - R - k * 0.9 : 0.3 + R + k * 0.9;
        checker(x, cy, n > 0 ? 0 : 1, selected === pip && k === Math.min(count, 5) - 1 && (n > 0 ? 0 : 1) === p);
      }
      if (count > 5) label(x, bottom ? H - 0.3 - R - 4 * 0.9 : 0.3 + R + 4 * 0.9, String(count), n > 0 ? '#222' : '#fff');
      // Hit target over the whole point.
      const [ha, hb] = pt(x - 0.5, bottom ? 5.5 : 0);
      const [hw, hh] = portrait ? [5.5, 1] : [1, 5.5];
      const hit = svgEl('rect', { x: ha, y: hb, width: hw, height: hh, fill: 'transparent' });
      hit.addEventListener('click', () => onPip(pip));
      svg.appendChild(hit);
    }
    // Bar.
    rect(6.3, 0.3, 1, H - 0.6, { fill: '#4a3220' });
    for (const who of [0, 1] as Player[]) {
      const n = s.bar[who];
      for (let k = 0; k < Math.min(n, 4); k++) checker(6.8, who === 0 ? 4.2 - k * 0.9 : 6.8 + k * 0.9, who, selected === 25 && who === p && k === 0);
      if (n > 4) label(6.8, who === 0 ? 4.2 - 3 * 0.9 : 6.8 + 3 * 0.9, String(n), who === 0 ? '#222' : '#fff');
    }
    if (sources.has(25) && selected == null) {
      const [a, b] = pt(6.8, p === 0 ? 5.1 : 5.9);
      svg.appendChild(svgEl('circle', { cx: a, cy: b, r: 0.12, fill: '#ffd166' }));
    }
    const [ba, bb] = pt(6.3, 0.3);
    const [bw, bh] = portrait ? [H - 0.6, 1] : [1, H - 0.6];
    const barHit = svgEl('rect', { x: ba, y: bb, width: bw, height: bh, fill: 'transparent' });
    barHit.addEventListener('click', () => onPip(25));
    svg.appendChild(barHit);
    // Borne-off trays: white bottom, black top.
    for (const who of [0, 1] as Player[]) {
      const n = s.off[who];
      for (let k = 0; k < n; k++) {
        const y = who === 0 ? H - 0.45 - k * 0.3 : 0.45 + k * 0.3;
        rect(13.6, y - 0.12, 1, 0.24, { fill: who === 0 ? '#f4f1ea' : '#2b2d42', stroke: '#0006', 'stroke-width': 0.03, rx: 0.06 });
      }
    }
    if (dests.has(0)) {
      const trayY = p === 0 ? 6 : 0.3;
      rect(13.5, trayY, 1.2, 4.7, { fill: '#ffd16655', class: 'bgdest' });
    }
    const [ta, tb] = pt(13.5, 0.3);
    const [tw, th] = portrait ? [H - 0.6, 1.2] : [1.2, H - 0.6];
    const trayHit = svgEl('rect', { x: ta, y: tb, width: tw, height: th, fill: 'transparent' });
    trayHit.addEventListener('click', () => onPip(0));
    svg.appendChild(trayHit);
    // Cube.
    const cubeY = s.cubeOwner === 0 ? 8.6 : s.cubeOwner === 1 ? 2.4 : H / 2;
    rect(13.65, cubeY - 0.45, 0.9, 0.9, { fill: '#fff', rx: 0.12, stroke: '#0008', 'stroke-width': 0.04 });
    label(14.1, cubeY, String(s.cube === 1 ? 64 : s.cube), '#222', 0.42);
    hud();
  }

  function checker(x: number, y: number, who: Player, lifted = false) {
    const [a, b] = pt(x, y);
    svg.appendChild(
      svgEl('circle', {
        cx: a,
        cy: b,
        r: R - 0.02,
        fill: who === 0 ? '#f4f1ea' : '#2b2d42',
        stroke: lifted ? '#ffd166' : who === 0 ? '#b9b2a2' : '#6b6f8a',
        'stroke-width': lifted ? 0.12 : 0.06,
      }),
    );
  }

  function label(x: number, y: number, text: string, color: string, size = 0.48) {
    const [a, b] = pt(x, y);
    const t = svgEl('text', { x: a, y: b, fill: color, 'font-size': size, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-weight': 700 });
    t.textContent = text;
    svg.appendChild(t);
  }

  function hud() {
    clear(diceEl);
    const all = snap?.dice ?? [];
    const left = [...s.dice];
    for (const d of all) {
      const k = left.indexOf(d);
      const used = k < 0;
      if (!used) left.splice(k, 1);
      const die = h('span', { class: `bgdie${used ? ' used' : ''}${s.turn === 1 ? ' dark' : ''}`, 'data-v': String(d) });
      for (let i = 0; i < d; i++) die.appendChild(h('i'));
      diceEl.appendChild(die);
    }
    const myTurn = !over && !busy && human(s.turn);
    const canRoll = myTurn && !s.dice.length && !snap;
    rollBtn.hidden = !canRoll;
    doubleBtn.hidden = !(canRoll && s.cube < 64 && (s.cubeOwner === -1 || s.cubeOwner === s.turn));
    doubleBtn.textContent = `Double ×${s.cube * 2}`;
    undoBtn.disabled = !myTurn || !played.length;
    infoEl.textContent = `Pips ⚪ ${pipCount(s, 0)} · ⚫ ${pipCount(s, 1)}`;
    if (!over) {
      ctx.ui.setStatus(
        busy && !human(s.turn) ? 'AI is playing…' : `${name(s.turn)}${mode === 'ai' && s.turn === 0 ? '' : ''} ${s.turn === 0 ? '⚪' : '⚫'} · ${canRoll ? 'roll the dice' : s.dice.length ? 'move' : '…'}`,
      );
    }
  }

  // ------------------------------------------------------------ turn flow

  function onPip(pip: number) {
    if (busy || over || !human(s.turn) || !snap) return;
    const steps = nextSteps(seqs, played);
    if (selected != null) {
      const st = steps.find((m) => m.from === selected && m.to === pip);
      if (st) {
        doStep(st);
        return;
      }
    }
    if (steps.some((m) => m.from === pip)) {
      selected = selected === pip ? null : pip;
      // A single possible destination: move straight away.
      const opts = steps.filter((m) => m.from === pip);
      if (selected != null && new Set(opts.map((o) => o.to)).size === 1 && opts.length === 1) {
        doStep(opts[0]);
        return;
      }
      ctx.sound('tap');
    } else if (selected != null) {
      selected = null;
    } else ctx.sound('error');
    draw();
  }

  function doStep(st: Step) {
    s = applyStep(s, st);
    played.push(st);
    selected = null;
    ctx.sound(st.hit ? 'capture' : st.to === 0 ? 'coin' : 'move');
    ctx.vibrate(st.hit ? 30 : 10);
    if (winner(s) != null) {
      draw();
      finish(winner(s)!);
      return;
    }
    save();
    draw();
    if (!nextSteps(seqs, played).length) {
      const myGen = gen;
      busy = true;
      draw();
      setTimeout(() => {
        if (myGen !== gen) return;
        busy = false;
        endTurn();
      }, 450);
    }
  }

  function undo() {
    if (!snap || !played.length || busy) return;
    s = clone(snap);
    played = [];
    selected = null;
    ctx.sound('whoosh');
    save();
    draw();
  }

  function endTurn() {
    s = clone(s);
    s.dice = [];
    s.turn = (1 - s.turn) as Player;
    snap = null;
    played = [];
    seqs = [];
    selected = null;
    save();
    draw();
    if (!human(s.turn)) void aiTurn();
  }

  function startRoll(dice: number[]) {
    s = clone(s);
    s.dice = dice;
    snap = clone(s);
    played = [];
    seqs = legalSequences(s);
    ctx.sound('tap');
    ctx.vibrate(15);
    save();
    draw();
    if (!seqs[0].length) {
      ctx.ui.toast(`${name(s.turn)}: no legal moves`, 1300);
      const myGen = gen;
      busy = true;
      draw();
      setTimeout(() => {
        if (myGen !== gen) return;
        busy = false;
        endTurn();
      }, 1300);
    }
  }

  async function offerDouble(by: Player): Promise<boolean> {
    const other = (1 - by) as Player;
    const value = s.cube * 2;
    let take: boolean;
    if (!human(other)) {
      take = aiShouldTake(s, other);
      ctx.ui.toast(take ? `AI takes — cube is now ${value}` : 'AI drops!', 1500);
      await sleep(700);
    } else {
      const v = await ctx.ui.overlay({
        title: `${name(by)} doubles to ${value}`,
        body: mode === 'pvp' ? `${name(other)}: take the cube and play for ${value} points, or drop and lose ${s.cube}?` : `Take and play for ${value} points, or drop and lose ${s.cube}?`,
        buttons: [{ label: '✅ Take', value: 'take' }, { label: '🏳️ Drop', value: 'drop', kind: 'ghost' }],
      });
      take = v === 'take';
    }
    if (!take) {
      over = true;
      endGame(by, s.cube, 'dropped the cube');
      return false;
    }
    s = clone(s);
    s.cube = value;
    s.cubeOwner = other;
    ctx.sound('ding');
    save();
    draw();
    return true;
  }

  async function humanDouble() {
    if (busy || over) return;
    const myGen = gen;
    busy = true;
    draw();
    const ok = await offerDouble(s.turn);
    if (myGen !== gen) return;
    busy = false;
    draw();
    if (ok) ctx.ui.toast('Now roll!', 900);
  }

  async function aiTurn() {
    const myGen = gen;
    busy = true;
    draw();
    await sleep(500);
    if (myGen !== gen) return;
    if (s.cube < 64 && aiShouldDouble(s, s.turn, level)) {
      const ok = await offerDouble(s.turn);
      if (myGen !== gen || !ok) return;
    }
    busy = false;
    startRoll(roll());
    if (!seqs[0].length) return;
    busy = true;
    draw();
    await sleep(600);
    const seq = aiSequence(s, level);
    // Re-derive the steps through the full legal list so `played` stays consistent.
    for (const st of seq) {
      if (myGen !== gen) return;
      s = applyStep(s, st);
      played.push(st);
      ctx.sound(st.hit ? 'capture' : 'move');
      draw();
      if (winner(s) != null) {
        busy = false;
        finish(winner(s)!);
        return;
      }
      await sleep(520);
    }
    if (myGen !== gen) return;
    busy = false;
    endTurn();
  }

  function finish(w: Player) {
    over = true;
    const kind = winKind(s, w);
    endGame(w, s.cube * kind, kind === 3 ? 'Backgammon! ×3' : kind === 2 ? 'Gammon! ×2' : 'Single game');
  }

  function endGame(w: Player, points: number, how: string) {
    over = true;
    busy = false;
    draw();
    const title = mode === 'ai' ? (w === 0 ? 'You win! 🎉' : 'AI wins') : `${name(w)} wins! 🎉`;
    ctx.reportEnd({ outcome: mode === 'ai' ? (w === 0 ? 'win' : 'loss') : undefined });
    ctx.sound(mode === 'ai' && w === 1 ? 'lose' : 'win');
    ctx.ui.setStatus(title);
    setTimeout(() => void ctx.ui.gameOver(title, `${how} · worth <b>${points}</b> point${points > 1 ? 's' : ''}`), 600);
  }

  async function newGameFlow() {
    gen++;
    const myGen = gen;
    s = newGame();
    snap = null;
    played = [];
    seqs = [];
    selected = null;
    over = false;
    busy = true;
    draw();
    const o = await ctx.ui.setup([
      { key: 'mode', label: 'Opponent', default: 'ai', options: [{ value: 'ai', label: '🤖 Computer' }, { value: 'pvp', label: '👥 Pass & play' }] },
      { key: 'level', label: 'Difficulty', default: 'medium', showIf: (v) => v.mode === 'ai', options: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
    ]);
    if (myGen !== gen) return;
    mode = o.mode as Saved['mode'];
    level = o.level as Level;
    busy = false;
    // Opening roll: one die each, higher die starts and plays both.
    let a = 0;
    let b = 0;
    while (a === b) {
      a = 1 + Math.floor(Math.random() * 6);
      b = 1 + Math.floor(Math.random() * 6);
    }
    s.turn = a > b ? 0 : 1;
    ctx.ui.toast(`Opening roll: ⚪ ${a} vs ⚫ ${b} — ${name(s.turn)} start${mode === 'ai' && s.turn === 0 ? '' : 's'}!`, 1800);
    if (human(s.turn)) startRoll([a, b]);
    else {
      busy = true;
      draw();
      await sleep(1200);
      if (myGen !== gen) return;
      busy = false;
      startRoll([a, b]);
      busy = true;
      const seq = aiSequence(s, level);
      for (const st of seq) {
        await sleep(520);
        if (myGen !== gen) return;
        s = applyStep(s, st);
        played.push(st);
        ctx.sound(st.hit ? 'capture' : 'move');
        draw();
      }
      await sleep(400);
      if (myGen !== gen) return;
      busy = false;
      endTurn();
    }
  }

  return {
    mount(container) {
      svg = svgEl('svg', { class: 'bgsvg' });
      const board = h('div', { class: 'ar bgboard', style: `--ar:${H}/${W}` }, svg);
      wrap = h('div', { class: 'fit' }, board);
      diceEl = h('div', { class: 'bgdice' });
      rollBtn = h('button', { class: 'btn primary', onclick: () => !busy && !over && human(s.turn) && !snap && startRoll(roll()) }, '🎲 Roll');
      doubleBtn = h('button', { class: 'btn small', onclick: () => void humanDouble() }, 'Double');
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      infoEl = h('small', { class: 'muted' });
      container.appendChild(
        h(
          'div',
          { class: 'lsplit' },
          wrap,
          h('div', { class: 'side' }, h('div', { class: 'game-bar bottom bgbar' }, diceEl, rollBtn, doubleBtn, undoBtn), h('div', { class: 'bginfo' }, infoEl)),
        ),
      );
      ro = new ResizeObserver(() => {
        const prev = portrait;
        const r = wrap.getBoundingClientRect();
        portrait = !(r.width > r.height * 1.05);
        board.style.setProperty('--ar', portrait ? `${H}/${W}` : `${W}/${H}`);
        if (prev !== portrait) draw();
      });
      ro.observe(wrap);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        ({ s, snap, played, mode, level } = saved);
        seqs = snap ? legalSequences(snap) : [];
        draw();
        if (!human(s.turn)) {
          // Restart the AI's turn from its start.
          if (snap) s = clone(snap);
          snap = null;
          played = [];
          s.dice = [];
          void aiTurn();
        }
      } else void newGameFlow();
    },
    unmount() {
      gen++;
      ro?.disconnect();
    },
    restart() {
      void newGameFlow();
    },
  };
}
