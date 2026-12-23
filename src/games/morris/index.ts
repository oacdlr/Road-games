import { h, clear, svgEl, sleep } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { newGame, COORDS, ADJ, legalMoves, apply, result, phase, total, aiMove as aiPick, type MState, type MMove, type Level } from './logic';
import './morris.css';

interface Saved {
  s: MState;
  mode: 'ai' | 'pvp';
  level: Level;
  human: 1 | 2;
  history: MState[];
}

const COLOR = ['', '#f4f1ea', '#e63946'];

export function create(ctx: GameContext): Game {
  let s = newGame();
  let mode: Saved['mode'] = 'ai';
  let level: Level = 'medium';
  let human: 1 | 2 = 1;
  let history: MState[] = [];
  let selected = -1;
  /** A step that closed a mill, waiting for the player to pick a piece to remove. */
  let pending: { from: number; to: number } | null = null;
  let lastMove: MMove | null = null;
  let busy = false;
  let over = false;
  let gen = 0;
  let svg: SVGSVGElement;
  let p1: HTMLElement;
  let p2: HTMLElement;
  let undoBtn: HTMLButtonElement;

  const name = (p: 1 | 2) => (mode === 'ai' ? (p === human ? 'You' : 'AI') : p === 1 ? 'Ivory' : 'Ruby');
  const save = () => !over && ctx.save({ s, mode, level, human, history: history.slice(-40) } satisfies Saved);

  function draw() {
    clear(svg);
    svg.setAttribute('viewBox', '-0.7 -0.7 7.4 7.4');
    svg.appendChild(svgEl('rect', { x: -0.7, y: -0.7, width: 7.4, height: 7.4, rx: 0.5, fill: '#3b2f4a' }));
    for (let i = 0; i < 24; i++)
      for (const j of ADJ[i])
        if (j > i) {
          const [x1, y1] = COORDS[i];
          const [x2, y2] = COORDS[j];
          svg.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: '#a99bc4', 'stroke-width': 0.07, 'stroke-linecap': 'round' }));
        }
    const moves = busy || over || !isHumanTurn() ? [] : legalMoves(s);
    const removeTargets = pending ? moves.filter((m) => m.from === pending!.from && m.to === pending!.to).map((m) => m.remove) : [];
    const sources = new Set(moves.map((m) => m.from));
    const targets = new Set(pending ? [] : moves.filter((m) => (phase(s, s.turn) === 'place' ? true : m.from === selected)).map((m) => m.to));
    const board = pending ? applyPreview() : s.board;
    const placing = phase(s, s.turn) === 'place';
    for (let i = 0; i < 24; i++) {
      const [x, y] = COORDS[i];
      const v = board[i];
      const g = svgEl('g', { class: 'mmpt' });
      g.appendChild(svgEl('circle', { cx: x, cy: y, r: 0.42, fill: 'transparent' }));
      if (!v) {
        g.appendChild(svgEl('circle', { cx: x, cy: y, r: targets.has(i) ? (placing ? 0.15 : 0.2) : 0.12, fill: targets.has(i) ? (placing ? '#d8c79a' : '#ffd166') : '#a99bc4', class: targets.has(i) && !placing ? 'mmtarget' : '' }));
      } else {
        const ring = selected === i || removeTargets.includes(i) || (lastMove && (lastMove.to === i));
        g.appendChild(
          svgEl('circle', {
            cx: x,
            cy: y,
            r: 0.36,
            fill: COLOR[v],
            stroke: removeTargets.includes(i) ? '#ff3b5c' : selected === i ? '#ffd166' : ring ? '#ffffff88' : '#0006',
            'stroke-width': ring ? 0.09 : 0.05,
            class: `mmpiece${removeTargets.includes(i) ? ' mmremove' : ''}${!pending && sources.has(i) && phase(s, s.turn) !== 'place' ? ' mmsrc' : ''}`,
          }),
        );
      }
      g.addEventListener('click', () => onPoint(i));
      svg.appendChild(g);
    }
    const ph = (p: 1 | 2) => (s.hand[p - 1] ? `✋${s.hand[p - 1]}` : phase(s, p) === 'fly' ? '🕊️' : '');
    p1.textContent = `${name(1)} ${total(s, 1)} ${ph(1)}`;
    p2.textContent = `${name(2)} ${total(s, 2)} ${ph(2)}`;
    p1.classList.toggle('on', !over && s.turn === 1);
    p2.classList.toggle('on', !over && s.turn === 2);
    undoBtn.disabled = busy || over || !history.length;
    if (!over) {
      const who = mode === 'ai' ? (s.turn === human ? 'Your' : 'AI') : `${name(s.turn)}’s`;
      const what = pending ? 'Mill! Tap a piece to remove' : phase(s, s.turn) === 'place' ? 'place a piece' : phase(s, s.turn) === 'fly' ? 'fly anywhere' : 'move a piece';
      ctx.ui.setStatus(busy ? 'AI is thinking…' : pending ? what : `${who} turn — ${what}`);
    }
  }

  function applyPreview(): number[] {
    const b = [...s.board];
    if (pending!.from >= 0) b[pending!.from] = 0;
    b[pending!.to] = s.turn;
    return b;
  }

  const isHumanTurn = () => mode === 'pvp' || s.turn === human;

  function onPoint(i: number) {
    if (busy || over || !isHumanTurn()) return;
    const moves = legalMoves(s);
    if (pending) {
      const m = moves.find((x) => x.from === pending!.from && x.to === pending!.to && x.remove === i);
      if (m) commit(m);
      else ctx.sound('error');
      return;
    }
    const ph = phase(s, s.turn);
    if (ph === 'place') {
      const opts = moves.filter((m) => m.to === i);
      if (!opts.length) return void ctx.sound('error');
      choose(opts);
      return;
    }
    if (s.board[i] === s.turn) {
      selected = moves.some((m) => m.from === i) ? (selected === i ? -1 : i) : -1;
      ctx.sound(selected >= 0 ? 'tap' : 'error');
      draw();
      return;
    }
    if (selected >= 0) {
      const opts = moves.filter((m) => m.from === selected && m.to === i);
      if (opts.length) return choose(opts);
    }
    ctx.sound('error');
  }

  function choose(opts: MMove[]) {
    if (opts.length === 1 && opts[0].remove < 0) return commit(opts[0]);
    pending = { from: opts[0].from, to: opts[0].to };
    ctx.sound('ding');
    ctx.vibrate([20, 30, 20]);
    draw();
  }

  function commit(m: MMove) {
    history.push(s);
    s = apply(s, m);
    lastMove = m;
    selected = -1;
    pending = null;
    ctx.sound(m.remove >= 0 ? 'capture' : 'place');
    ctx.vibrate(m.remove >= 0 ? 30 : 10);
    const r = result(s);
    if (r != null) {
      over = true;
      draw();
      finish(r);
      return;
    }
    save();
    draw();
    if (mode === 'ai' && s.turn !== human) void aiTurn();
  }

  async function aiTurn() {
    const myGen = gen;
    busy = true;
    draw();
    await sleep(300);
    const m = aiPick(s, level);
    if (myGen !== gen) return;
    busy = false;
    commit(m);
  }

  function finish(w: 0 | 1 | 2) {
    let title = 'Draw — 50 moves without a mill';
    let outcome: 'win' | 'loss' | 'draw' | undefined = mode === 'ai' ? 'draw' : undefined;
    if (w) {
      if (mode === 'ai') {
        outcome = w === human ? 'win' : 'loss';
        title = outcome === 'win' ? 'You win! 🎉' : 'AI wins';
      } else title = `${name(w)} wins! 🎉`;
    }
    ctx.reportEnd({ outcome });
    ctx.sound(outcome === 'loss' ? 'lose' : 'win');
    ctx.ui.setStatus(title);
    setTimeout(() => void ctx.ui.gameOver(title), 700);
  }

  function undo() {
    if (busy || over || !history.length) return;
    gen++;
    const steps = mode === 'ai' ? (s.turn === human ? 2 : 1) : 1;
    for (let k = 0; k < steps && history.length; k++) s = history.pop()!;
    selected = -1;
    pending = null;
    lastMove = null;
    ctx.sound('whoosh');
    save();
    draw();
    if (mode === 'ai' && s.turn !== human) void aiTurn();
  }

  async function newGameFlow() {
    gen++;
    const myGen = gen;
    s = newGame();
    history = [];
    over = false;
    busy = false;
    selected = -1;
    pending = null;
    lastMove = null;
    draw();
    const o = await ctx.ui.setup([
      { key: 'mode', label: 'Opponent', default: 'ai', options: [{ value: 'ai', label: '🤖 Computer' }, { value: 'pvp', label: '👥 Pass & play' }] },
      { key: 'level', label: 'Difficulty', default: 'medium', showIf: (v) => v.mode === 'ai', options: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
      { key: 'first', label: 'Who starts', default: 'me', showIf: (v) => v.mode === 'ai', options: [{ value: 'me', label: 'Me' }, { value: 'ai', label: 'AI' }] },
    ]);
    if (myGen !== gen) return;
    mode = o.mode as Saved['mode'];
    level = o.level as Level;
    human = o.first === 'ai' ? 2 : 1;
    save();
    draw();
    if (mode === 'ai' && human === 2) void aiTurn();
  }

  return {
    mount(container) {
      svg = svgEl('svg', { class: 'mmsvg' });
      p1 = h('span', { class: 'pill mmp p1' });
      p2 = h('span', { class: 'pill mmp p2' });
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      container.appendChild(
        h(
          'div',
          { class: 'lsplit' },
          h('div', { class: 'side' }, h('div', { class: 'game-bar' }, p1, h('span', { class: 'muted' }, 'vs'), p2)),
          h('div', { class: 'fit' }, h('div', { class: 'sq mmboard' }, svg)),
          h('div', { class: 'side' }, h('div', { class: 'game-bar bottom' }, undoBtn)),
        ),
      );
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        ({ s, mode, level, human, history } = saved);
        draw();
        if (mode === 'ai' && s.turn !== human) void aiTurn();
      } else void newGameFlow();
    },
    unmount() {
      gen++;
    },
    restart() {
      void newGameFlow();
    },
  };
}
