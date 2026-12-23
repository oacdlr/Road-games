import { h, clear, svgEl, sleep } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { newGame, play, aiMove, isOver, winner, hCount, type DBState, type Level } from './logic';
import './dots.css';

interface Saved {
  s: DBState;
  mode: 'ai' | 'pvp';
  level: Level;
  last: number;
}

const COLORS = ['', '#ff6b6b', '#4cc9f0'];
const SIZES: Record<string, [number, number]> = { small: [3, 3], medium: [5, 4], large: [7, 5] };

export function create(ctx: GameContext): Game {
  let s = newGame(5, 4);
  let mode: Saved['mode'] = 'ai';
  let level: Level = 'medium';
  let last = -1;
  let busy = false;
  let over = false;
  let gen = 0;
  let svg: SVGSVGElement;
  let board: HTMLElement;
  let p1: HTMLElement;
  let p2: HTMLElement;

  const name = (p: 1 | 2) => (mode === 'ai' ? (p === 1 ? 'You' : 'AI') : p === 1 ? 'Red' : 'Blue');
  const save = () => !over && ctx.save({ s, mode, level, last } satisfies Saved);

  /** Edge endpoints in grid units. */
  function ends(e: number): [number, number, number, number] {
    const hc = hCount(s);
    if (e < hc) {
      const r = Math.floor(e / s.cols);
      const c = e % s.cols;
      return [c, r, c + 1, r];
    }
    const k = e - hc;
    const r = Math.floor(k / (s.cols + 1));
    const c = k % (s.cols + 1);
    return [c, r, c, r + 1];
  }

  function draw() {
    clear(svg);
    const m = 0.4;
    svg.setAttribute('viewBox', `${-m} ${-m} ${s.cols + 2 * m} ${s.rows + 2 * m}`);
    board.style.setProperty('--ar', `${s.cols + 2 * m}/${s.rows + 2 * m}`);
    // Owned boxes.
    s.boxes.forEach((o, b) => {
      if (!o) return;
      const r = Math.floor(b / s.cols);
      const c = b % s.cols;
      svg.appendChild(svgEl('rect', { x: c + 0.06, y: r + 0.06, width: 0.88, height: 0.88, rx: 0.1, fill: COLORS[o], opacity: 0.35, class: 'dbbox' }));
      const t = svgEl('text', { x: c + 0.5, y: r + 0.52, 'font-size': 0.42, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#fff', 'font-weight': 800 });
      t.textContent = o === 1 ? (mode === 'ai' ? '★' : 'R') : mode === 'ai' ? '⚙' : 'B';
      svg.appendChild(t);
    });
    // Edges.
    for (let e = 0; e < s.edges.length; e++) {
      const [x1, y1, x2, y2] = ends(e);
      const o = s.edges[e];
      svg.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: o ? COLORS[o] : '#ffffff14', 'stroke-width': o ? 0.11 : 0.05, 'stroke-linecap': 'round', class: e === last ? 'dblast' : '' }));
      if (!o) {
        const hor = y1 === y2;
        const hit = svgEl('rect', hor ? { x: x1 + 0.12, y: y1 - 0.28, width: 0.76, height: 0.56, fill: 'transparent' } : { x: x1 - 0.28, y: y1 + 0.12, width: 0.56, height: 0.76, fill: 'transparent' });
        hit.addEventListener('click', () => onEdge(e));
        svg.appendChild(hit);
      }
    }
    // Dots on top.
    for (let r = 0; r <= s.rows; r++) for (let c = 0; c <= s.cols; c++) svg.appendChild(svgEl('circle', { cx: c, cy: r, r: 0.09, fill: '#eef0ff' }));
    p1.textContent = `${name(1)} ${s.score[0]}`;
    p2.textContent = `${name(2)} ${s.score[1]}`;
    p1.classList.toggle('on', !over && s.turn === 1);
    p2.classList.toggle('on', !over && s.turn === 2);
    if (!over) ctx.ui.setStatus(busy ? 'AI is thinking…' : mode === 'ai' ? (s.turn === 1 ? 'Your turn' : 'AI turn') : `${name(s.turn)}’s turn`);
  }

  function move(e: number): boolean {
    const done = play(s, e);
    last = e;
    if (done.length) {
      ctx.sound('coin');
      ctx.vibrate(20);
    } else ctx.sound('tap');
    if (isOver(s)) {
      over = true;
      draw();
      finish();
      return true;
    }
    save();
    draw();
    return done.length > 0;
  }

  function onEdge(e: number) {
    if (busy || over || s.edges[e]) return;
    if (mode === 'ai' && s.turn !== 1) return;
    move(e);
    if (!over && mode === 'ai' && s.turn === 2) void aiTurn();
  }

  async function aiTurn() {
    const myGen = gen;
    busy = true;
    draw();
    while (!over && s.turn === 2) {
      await sleep(level === 'easy' ? 450 : 380);
      if (myGen !== gen) return;
      move(aiMove(s, level));
    }
    busy = false;
    if (!over) draw();
  }

  function finish() {
    const w = winner(s);
    const detail = `${s.score[0]} – ${s.score[1]}`;
    let title = 'Draw!';
    let outcome: 'win' | 'loss' | 'draw' | undefined = mode === 'ai' ? 'draw' : undefined;
    if (w) {
      if (mode === 'ai') {
        outcome = w === 1 ? 'win' : 'loss';
        title = w === 1 ? 'You win! 🎉' : 'AI wins';
      } else title = `${name(w)} wins! 🎉`;
    }
    ctx.reportEnd({ outcome });
    ctx.sound(outcome === 'loss' ? 'lose' : 'win');
    ctx.ui.setStatus(title);
    setTimeout(() => void ctx.ui.gameOver(title, detail), 600);
  }

  async function newGameFlow() {
    gen++;
    const myGen = gen;
    over = false;
    busy = false;
    last = -1;
    s = newGame(5, 4);
    draw();
    const o = await ctx.ui.setup([
      { key: 'mode', label: 'Opponent', default: 'ai', options: [{ value: 'ai', label: '🤖 Computer' }, { value: 'pvp', label: '👥 Pass & play' }] },
      { key: 'level', label: 'Difficulty', default: 'medium', showIf: (v) => v.mode === 'ai', options: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
      { key: 'size', label: 'Board', default: 'medium', options: [{ value: 'small', label: '3×3' }, { value: 'medium', label: '4×5' }, { value: 'large', label: '5×7' }] },
      { key: 'first', label: 'Who starts', default: 'me', showIf: (v) => v.mode === 'ai', options: [{ value: 'me', label: 'Me' }, { value: 'ai', label: 'AI' }] },
    ]);
    if (myGen !== gen) return;
    mode = o.mode as Saved['mode'];
    level = o.level as Level;
    const [r, c] = SIZES[o.size] ?? SIZES.medium;
    s = newGame(r, c);
    if (mode === 'ai' && o.first === 'ai') s.turn = 2;
    save();
    draw();
    if (mode === 'ai' && s.turn === 2) void aiTurn();
  }

  return {
    mount(container) {
      svg = svgEl('svg', { class: 'dbsvg' });
      board = h('div', { class: 'ar dbboard' }, svg);
      p1 = h('span', { class: 'pill dbp p1' });
      p2 = h('span', { class: 'pill dbp p2' });
      container.appendChild(h('div', { class: 'lsplit' }, h('div', { class: 'side' }, h('div', { class: 'game-bar' }, p1, h('span', { class: 'muted' }, 'vs'), p2)), h('div', { class: 'fit' }, board)));
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        ({ s, mode, level, last } = saved);
        draw();
        if (mode === 'ai' && s.turn === 2) void aiTurn();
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
