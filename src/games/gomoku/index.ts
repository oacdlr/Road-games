import { h, clear, svgEl, sleep } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { newGame, play, winnerLine, isFull, aiMove, type GState, type Level } from './logic';
import './gomoku.css';

interface Saved {
  s: GState;
  mode: 'ai' | 'pvp';
  level: Level;
  human: 1 | 2;
  confirm: boolean;
}

export function create(ctx: GameContext): Game {
  let s = newGame(13);
  let mode: Saved['mode'] = 'ai';
  let level: Level = 'medium';
  let human: 1 | 2 = 1;
  let confirm = true;
  let ghost = -1;
  let busy = false;
  let over = false;
  let gen = 0;
  let svg: SVGSVGElement;
  let p1: HTMLElement;
  let p2: HTMLElement;
  let undoBtn: HTMLButtonElement;
  let winLine: number[] = [];

  const name = (p: 1 | 2) => (mode === 'ai' ? (p === human ? 'You' : 'AI') : p === 1 ? 'Black' : 'White');
  const save = () => !over && ctx.save({ s, mode, level, human, confirm } satisfies Saved);

  function draw() {
    clear(svg);
    const n = s.n;
    svg.setAttribute('viewBox', `-0.6 -0.6 ${n + 0.2} ${n + 0.2}`);
    svg.appendChild(svgEl('rect', { x: -0.6, y: -0.6, width: n + 0.2, height: n + 0.2, rx: 0.4, fill: '#d9a55b' }));
    for (let k = 0; k < n; k++) {
      svg.appendChild(svgEl('line', { x1: 0, y1: k, x2: n - 1, y2: k, stroke: '#6b4423', 'stroke-width': 0.04 }));
      svg.appendChild(svgEl('line', { x1: k, y1: 0, x2: k, y2: n - 1, stroke: '#6b4423', 'stroke-width': 0.04 }));
    }
    const mid = Math.floor(n / 2);
    const q = n >= 13 ? 3 : 2;
    for (const [r, c] of [[mid, mid], [q, q], [q, n - 1 - q], [n - 1 - q, q], [n - 1 - q, n - 1 - q]]) svg.appendChild(svgEl('circle', { cx: c, cy: r, r: 0.1, fill: '#6b4423' }));
    const last = s.moves[s.moves.length - 1];
    s.cells.forEach((v, i) => {
      if (!v) return;
      const r = Math.floor(i / n);
      const c = i % n;
      svg.appendChild(svgEl('circle', { cx: c, cy: r, r: 0.44, fill: v === 1 ? 'url(#gkb)' : 'url(#gkw)', class: `gkstone${winLine.includes(i) ? ' win' : ''}${i === last ? ' last' : ''}` }));
      if (i === last) svg.appendChild(svgEl('circle', { cx: c, cy: r, r: 0.12, fill: v === 1 ? '#fff' : '#222' }));
    });
    if (ghost >= 0 && !s.cells[ghost]) {
      const r = Math.floor(ghost / n);
      const c = ghost % n;
      svg.appendChild(svgEl('line', { x1: -0.5, y1: r, x2: n - 0.5, y2: r, stroke: '#ffd16699', 'stroke-width': 0.05 }));
      svg.appendChild(svgEl('line', { x1: c, y1: -0.5, x2: c, y2: n - 0.5, stroke: '#ffd16699', 'stroke-width': 0.05 }));
      svg.appendChild(svgEl('circle', { cx: c, cy: r, r: 0.44, fill: s.turn === 1 ? '#111a' : '#fffa', stroke: '#ffd166', 'stroke-width': 0.08 }));
    }
    // Gradients.
    const defs = svgEl('defs');
    defs.innerHTML = '<radialGradient id="gkb" cx="35%" cy="30%"><stop offset="0" stop-color="#666"/><stop offset="1" stop-color="#111"/></radialGradient><radialGradient id="gkw" cx="35%" cy="30%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#cfcfcf"/></radialGradient>';
    svg.appendChild(defs);
    p1.textContent = `⚫ ${name(1)}`;
    p2.textContent = `⚪ ${name(2)}`;
    p1.classList.toggle('on', !over && s.turn === 1);
    p2.classList.toggle('on', !over && s.turn === 2);
    undoBtn.disabled = busy || over || !s.moves.length;
    if (!over) ctx.ui.setStatus(busy ? 'AI is thinking…' : ghost >= 0 ? 'Tap again to place' : mode === 'ai' ? (s.turn === human ? 'Your turn' : 'AI turn') : `${name(s.turn)}’s turn`);
  }

  function onTap(e: PointerEvent) {
    if (busy || over) return;
    if (mode === 'ai' && s.turn !== human) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = svg.getScreenCTM();
    if (!m) return;
    const p = pt.matrixTransform(m.inverse());
    const c = Math.round(p.x);
    const r = Math.round(p.y);
    if (r < 0 || c < 0 || r >= s.n || c >= s.n) return;
    const i = r * s.n + c;
    if (s.cells[i]) {
      ctx.sound('error');
      return;
    }
    if (confirm && ghost !== i) {
      ghost = i;
      ctx.sound('tap');
      draw();
      return;
    }
    ghost = -1;
    place(i);
    if (!over && mode === 'ai') void aiTurn();
  }

  function place(i: number) {
    s = play(s, i);
    ctx.sound('place');
    ctx.vibrate(10);
    const w = winnerLine(s);
    if (w || isFull(s)) {
      over = true;
      winLine = w?.line ?? [];
      draw();
      finish(w?.player ?? 0);
      return;
    }
    save();
    draw();
  }

  async function aiTurn() {
    const myGen = gen;
    busy = true;
    draw();
    await sleep(350);
    const m = aiMove(s, level);
    if (myGen !== gen) return;
    busy = false;
    place(m);
  }

  function finish(p: 0 | 1 | 2) {
    let title = 'Draw!';
    let outcome: 'win' | 'loss' | 'draw' | undefined = mode === 'ai' ? 'draw' : undefined;
    if (p) {
      if (mode === 'ai') {
        outcome = p === human ? 'win' : 'loss';
        title = outcome === 'win' ? 'Five in a row! 🎉' : 'AI got five';
      } else title = `${name(p)} wins! 🎉`;
    }
    ctx.reportEnd({ outcome });
    ctx.sound(outcome === 'loss' ? 'lose' : 'win');
    ctx.ui.setStatus(title);
    setTimeout(() => void ctx.ui.gameOver(title, `${s.moves.length} stones played.`), 800);
  }

  function undo() {
    if (busy || over || !s.moves.length) return;
    gen++;
    const steps = mode === 'ai' ? (s.turn === human ? 2 : 1) : 1;
    const moves = s.moves.slice(0, Math.max(0, s.moves.length - steps));
    let t = newGame(s.n);
    for (const m of moves) t = play(t, m);
    s = t;
    ghost = -1;
    ctx.sound('whoosh');
    save();
    draw();
    if (mode === 'ai' && s.turn !== human) void aiTurn();
  }

  async function newGameFlow() {
    gen++;
    const myGen = gen;
    over = false;
    busy = false;
    ghost = -1;
    winLine = [];
    s = newGame(13);
    draw();
    const o = await ctx.ui.setup([
      { key: 'mode', label: 'Opponent', default: 'ai', options: [{ value: 'ai', label: '🤖 Computer' }, { value: 'pvp', label: '👥 Pass & play' }] },
      { key: 'level', label: 'Difficulty', default: 'medium', showIf: (v) => v.mode === 'ai', options: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
      { key: 'first', label: 'You play', default: 'black', showIf: (v) => v.mode === 'ai', options: [{ value: 'black', label: '⚫ First' }, { value: 'white', label: '⚪ Second' }] },
      { key: 'size', label: 'Board', default: '13', options: [{ value: '11', label: '11×11' }, { value: '13', label: '13×13' }, { value: '15', label: '15×15' }] },
      { key: 'confirm', label: 'Placing', default: 'yes', options: [{ value: 'yes', label: 'Tap twice' }, { value: 'no', label: 'Single tap' }] },
    ]);
    if (myGen !== gen) return;
    mode = o.mode as Saved['mode'];
    level = o.level as Level;
    human = o.first === 'white' ? 2 : 1;
    confirm = o.confirm !== 'no';
    s = newGame(Number(o.size) || 13);
    save();
    draw();
    if (mode === 'ai' && human === 2) void aiTurn();
  }

  return {
    mount(container) {
      svg = svgEl('svg', { class: 'gksvg' });
      svg.addEventListener('pointerdown', onTap);
      p1 = h('span', { class: 'pill gkp' });
      p2 = h('span', { class: 'pill gkp' });
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      container.appendChild(
        h(
          'div',
          { class: 'lsplit' },
          h('div', { class: 'side' }, h('div', { class: 'game-bar' }, p1, h('span', { class: 'muted' }, 'vs'), p2)),
          h('div', { class: 'fit' }, h('div', { class: 'sq gkboard' }, svg)),
          h('div', { class: 'side' }, h('div', { class: 'game-bar bottom' }, undoBtn)),
        ),
      );
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        ({ s, mode, level, human, confirm } = saved);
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
