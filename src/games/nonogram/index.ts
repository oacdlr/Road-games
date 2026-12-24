import { h, clear, mulberry32 } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { Stopwatch } from '../../core/timer';
import { formatTime } from '../../core/stats';
import { generate, isSolved, lineDone, daySeed, type Puzzle } from './logic';
import './nonogram.css';

/** Player marks: 0 blank, 1 filled, 2 crossed out. */
interface Saved {
  p: Puzzle;
  grid: number[];
  time: number;
  mode: string;
  daily: number | null;
}

export function create(ctx: GameContext): Game {
  let p: Puzzle = generate(5, 5, Math.random);
  let grid: number[] = [];
  let history: number[][] = [];
  let tool: 1 | 2 = 1;
  let over = false;
  let mode = '10';
  let daily: number | null = null;
  let gen = 0;
  const clock = new Stopwatch();
  let tick: number | undefined;
  let root: HTMLElement;
  let board: HTMLElement;
  let cells: HTMLElement[] = [];
  let rowClues: HTMLElement[] = [];
  let colClues: HTMLElement[] = [];
  let toolBtn: HTMLButtonElement;
  let undoBtn: HTMLButtonElement;
  let ro: ResizeObserver | null = null;

  const save = () => !over && ctx.save({ p, grid, time: clock.seconds, mode, daily } satisfies Saved);
  const label = () => (daily ? `Daily ${p.w}×${p.h}` : `${p.w}×${p.h}`);
  const status = () => !over && ctx.ui.setStatus(`${label()} · ${formatTime(clock.seconds)}`);

  function layout() {
    const maxRow = Math.max(...p.rows.map((r) => r.length));
    const maxCol = Math.max(...p.cols.map((c) => c.length));
    const fs = p.w >= 12 ? 10 : 12;
    const clueW = maxRow * (fs * 0.85) + 8;
    const clueH = maxCol * (fs * 1.15) + 6;
    const availW = root.clientWidth - 12;
    const availH = root.clientHeight - 70;
    const cs = Math.max(14, Math.floor(Math.min((availW - clueW) / p.w, (availH - clueH) / p.h, 48)));
    board.style.setProperty('--cs', `${cs}px`);
    board.style.setProperty('--fs', `${Math.min(fs + (cs > 30 ? 2 : 0), cs * 0.6)}px`);
  }

  function build() {
    clear(board);
    board.style.gridTemplateColumns = `auto repeat(${p.w}, var(--cs))`;
    board.appendChild(h('div', { class: 'nncorner' }));
    colClues = p.cols.map((cl, c) => {
      const el = h('div', { class: `nnclue col${c % 5 === 4 && c < p.w - 1 ? ' b5' : ''}` }, ...cl.map((n) => h('span', null, String(n))));
      board.appendChild(el);
      return el;
    });
    cells = [];
    rowClues = [];
    for (let r = 0; r < p.h; r++) {
      const rc = h('div', { class: `nnclue row${r % 5 === 4 && r < p.h - 1 ? ' b5b' : ''}` }, ...p.rows[r].map((n) => h('span', null, String(n))));
      rowClues.push(rc);
      board.appendChild(rc);
      for (let c = 0; c < p.w; c++) {
        const el = h('div', { class: `nncell${c % 5 === 4 && c < p.w - 1 ? ' b5' : ''}${r % 5 === 4 && r < p.h - 1 ? ' b5b' : ''}` });
        el.dataset.i = String(r * p.w + c);
        cells.push(el);
        board.appendChild(el);
      }
    }
    layout();
    paint();
  }

  function paint() {
    cells.forEach((el, i) => {
      el.classList.toggle('on', grid[i] === 1);
      el.classList.toggle('x', grid[i] === 2);
    });
    for (let r = 0; r < p.h; r++) rowClues[r].classList.toggle('ok', lineDone(p.rows[r], grid.slice(r * p.w, r * p.w + p.w)));
    for (let c = 0; c < p.w; c++) colClues[c].classList.toggle('ok', lineDone(p.cols[c], Array.from({ length: p.h }, (_, r) => grid[r * p.w + c])));
    undoBtn.disabled = !history.length || over;
    toolBtn.textContent = tool === 1 ? '■ Fill' : '✕ Mark';
    toolBtn.classList.toggle('on', tool === 2);
    status();
  }

  // ---- painting by drag: the first cell decides whether we set or clear, then the same applies along the stroke.
  let stroke: { value: number; axis: 'r' | 'c' | null; r0: number; c0: number; touched: Set<number> } | null = null;

  function cellAt(x: number, y: number): number {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    return el?.dataset.i != null ? Number(el.dataset.i) : -1;
  }

  function applyCell(i: number) {
    if (!stroke || stroke.touched.has(i)) return;
    const r = Math.floor(i / p.w);
    const c = i % p.w;
    if (stroke.touched.size === 1 && !stroke.axis) stroke.axis = r === stroke.r0 ? 'r' : c === stroke.c0 ? 'c' : null;
    if (stroke.axis === 'r' && r !== stroke.r0) return;
    if (stroke.axis === 'c' && c !== stroke.c0) return;
    stroke.touched.add(i);
    if (stroke.value === 0 ? grid[i] === tool : grid[i] === 0) {
      grid[i] = stroke.value;
      ctx.vibrate(5);
    }
    paint();
  }

  function onDown(e: PointerEvent) {
    if (over) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0) return;
    e.preventDefault();
    board.setPointerCapture(e.pointerId);
    history.push([...grid]);
    if (history.length > 200) history.shift();
    stroke = { value: grid[i] === tool ? 0 : tool, axis: null, r0: Math.floor(i / p.w), c0: i % p.w, touched: new Set() };
    ctx.sound('tap');
    clock.start();
    applyCell(i);
  }

  function onMove(e: PointerEvent) {
    if (!stroke) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i >= 0) applyCell(i);
  }

  function onUp() {
    if (!stroke) return;
    stroke = null;
    if (isSolved(p, grid)) win();
    else save();
  }

  function win() {
    over = true;
    clock.pause();
    grid = grid.map((v) => (v === 1 ? 1 : 0));
    paint();
    root.classList.add('solved');
    ctx.sound('win');
    ctx.vibrate([30, 50, 30]);
    const t = clock.seconds;
    ctx.reportEnd({ outcome: 'win', score: t, scoreKey: daily ? 'daily' : `${p.w}` });
    if (daily) ctx.prefs.set('dailyDone', daily);
    ctx.ui.setStatus(`Solved in ${formatTime(t)}! 🎉`);
    setTimeout(() => void ctx.ui.gameOver('Picture complete! 🎨', `${label()} solved in <b>${formatTime(t)}</b>`), 1100);
  }

  function undo() {
    if (!history.length || over) return;
    grid = history.pop()!;
    ctx.sound('whoosh');
    save();
    paint();
  }

  function start(puzzle: Puzzle, isDaily: number | null) {
    p = puzzle;
    daily = isDaily;
    grid = new Array(p.w * p.h).fill(0);
    history = [];
    over = false;
    root.classList.remove('solved');
    clock.reset(0);
    build();
    save();
  }

  async function newGameFlow() {
    gen++;
    const myGen = gen;
    const today = daySeed();
    const doneToday = ctx.prefs.get<number>('dailyDone', 0) === today;
    const o = await ctx.ui.setup(
      [
        {
          key: 'size',
          label: 'Puzzle',
          default: '10',
          options: [
            { value: 'daily', label: doneToday ? '📅 Daily ✓' : '📅 Daily' },
            { value: '5', label: '5×5' },
            { value: '8', label: '8×8' },
            { value: '10', label: '10×10' },
            { value: '12', label: '12×12' },
            { value: '15', label: '15×15' },
          ],
        },
      ],
      'Pixel Logic',
    );
    if (myGen !== gen) return;
    mode = o.size;
    if (mode === 'daily') start(generate(10, 10, mulberry32(today * 7 + 3)), today);
    else start(generate(Number(mode), Number(mode), Math.random), null);
  }

  return {
    mount(container) {
      board = h('div', { class: 'nnboard' });
      board.addEventListener('pointerdown', onDown);
      board.addEventListener('pointermove', onMove);
      board.addEventListener('pointerup', onUp);
      board.addEventListener('pointercancel', onUp);
      toolBtn = h('button', {
        class: 'pill',
        onclick: () => {
          tool = tool === 1 ? 2 : 1;
          ctx.sound('tap');
          paint();
        },
      });
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      root = h('div', { class: 'nnroot' }, h('div', { class: 'nnwrap' }, board), h('div', { class: 'game-bar bottom' }, toolBtn, undoBtn));
      container.appendChild(root);
      ro = new ResizeObserver(() => cells.length && layout());
      ro.observe(root);
      tick = window.setInterval(status, 1000);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        ({ p, grid, mode, daily } = saved);
        clock.reset(saved.time);
        build();
      } else void newGameFlow();
    },
    unmount() {
      gen++;
      clock.pause();
      save();
      ro?.disconnect();
      window.clearInterval(tick);
    },
    restart() {
      void newGameFlow();
    },
    pause() {
      clock.pause();
      save();
    },
    resume() {
      if (!over && grid.some((v) => v)) clock.start();
    },
  };
}
