import { h, svgEl, clear, mulberry32 } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { generate, emptyBoard, begin, extend, isConnected, connectedCount, filled, isSolved, adjacent, type Board } from './logic';
import './pipes.css';

const COLORS = ['#ef476f', '#ffd166', '#06d6a0', '#3a86ff', '#ff8c42', '#9b5de5', '#f15bb5', '#5ff3f3', '#a3d13b', '#8d6e63', '#f1f1f1', '#b8001f', '#2e3fbf', '#c08a00'];

interface Saved {
  size: number;
  levelNo: number;
  paths: number[][];
  strokes: number;
}

export function create(ctx: GameContext): Game {
  let size = 6;
  let levelNo = 1;
  let b: Board = emptyBoard(generate(6, mulberry32(1)));
  let strokes = 0;
  let history: number[][][] = [];
  let over = false;
  let gen = 0;
  let root: HTMLElement;
  let svg: SVGSVGElement;
  let gPipes: SVGGElement;
  let gFill: SVGGElement;
  let gDots: SVGGElement;
  let drawing: { c: number; pointer: number } | null = null;
  let undoBtn: HTMLButtonElement;

  const levelFor = (n: number, no: number) => generate(n, mulberry32(n * 100003 + no * 7919));
  const save = () => !over && ctx.save({ size, levelNo, paths: b.paths, strokes } satisfies Saved);

  function status() {
    if (over) return;
    ctx.ui.setStatus(`${size}×${size} L${levelNo} · 🔗 ${connectedCount(b)}/${b.level.dots.length} · ${Math.round(filled(b) * 100)}%`);
  }

  function build() {
    const n = b.level.n;
    clear(svg);
    svg.setAttribute('viewBox', `0 0 ${n} ${n}`);
    const grid = svgEl('g', { class: 'ppgrid' });
    for (let i = 0; i < n * n; i++) grid.appendChild(svgEl('rect', { x: (i % n) + 0.03, y: Math.floor(i / n) + 0.03, width: 0.94, height: 0.94, rx: 0.08 }));
    gFill = svgEl('g');
    gPipes = svgEl('g', { class: 'pppipes' });
    gDots = svgEl('g');
    svg.append(grid, gFill, gPipes, gDots);
    b.level.dots.forEach(([a, z], c) => {
      for (const cell of [a, z]) gDots.appendChild(svgEl('circle', { cx: (cell % n) + 0.5, cy: Math.floor(cell / n) + 0.5, r: 0.33, fill: COLORS[c % COLORS.length] }));
    });
    paint();
  }

  function paint() {
    const n = b.level.n;
    clear(gPipes);
    clear(gFill);
    b.paths.forEach((p, c) => {
      const col = COLORS[c % COLORS.length];
      const done = isConnected(b, c);
      for (const cell of p) gFill.appendChild(svgEl('rect', { x: cell % n, y: Math.floor(cell / n), width: 1, height: 1, fill: col, opacity: done ? 0.28 : 0.14 }));
      if (p.length < 2) return;
      const pts = p.map((cell) => `${(cell % n) + 0.5},${Math.floor(cell / n) + 0.5}`).join(' ');
      gPipes.appendChild(svgEl('polyline', { points: pts, stroke: col, 'stroke-width': 0.34, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    });
    gDots.querySelectorAll('circle').forEach((el, k) => el.classList.toggle('ppdone', isConnected(b, Math.floor(k / 2))));
    undoBtn.disabled = !history.length || over;
    status();
  }

  function cellAt(x: number, y: number): number {
    const r = svg.getBoundingClientRect();
    const n = b.level.n;
    const c = Math.floor(((x - r.left) / r.width) * n);
    const rr = Math.floor(((y - r.top) / r.height) * n);
    if (c < 0 || rr < 0 || c >= n || rr >= n) return -1;
    return rr * n + c;
  }

  function onDown(e: PointerEvent) {
    if (over || drawing) return;
    const cell = cellAt(e.clientX, e.clientY);
    if (cell < 0) return;
    const snapshot = b.paths.map((p) => [...p]);
    const c = begin(b, cell);
    if (c < 0) return;
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
    history.push(snapshot);
    if (history.length > 100) history.shift();
    drawing = { c, pointer: e.pointerId };
    ctx.sound('tap');
    paint();
  }

  function stepTo(cell: number) {
    if (!drawing) return;
    const n = b.level.n;
    const p = b.paths[drawing.c];
    let end = p[p.length - 1];
    let guard = 0;
    // Fast swipes can skip cells: walk there one orthogonal step at a time.
    while (end !== cell && guard++ < n * 2) {
      if (p.includes(cell)) {
        extend(b, drawing.c, cell);
        break;
      }
      const er = Math.floor(end / n);
      const ec = end % n;
      const tr = Math.floor(cell / n);
      const tc = cell % n;
      const next = Math.abs(tr - er) >= Math.abs(tc - ec) ? end + Math.sign(tr - er) * n : end + Math.sign(tc - ec);
      if (!adjacent(n, end, next)) break;
      const wasDone = isConnected(b, drawing.c);
      if (!extend(b, drawing.c, next)) break;
      if (!wasDone && isConnected(b, drawing.c)) {
        ctx.sound('ding');
        ctx.vibrate(15);
      }
      const q = b.paths[drawing.c];
      end = q[q.length - 1];
    }
    paint();
  }

  function onMove(e: PointerEvent) {
    if (!drawing || e.pointerId !== drawing.pointer) return;
    const cell = cellAt(e.clientX, e.clientY);
    if (cell >= 0) stepTo(cell);
  }

  function onUp() {
    if (!drawing) return;
    drawing = null;
    strokes++;
    if (isSolved(b)) return win();
    if (connectedCount(b) === b.level.dots.length) ctx.ui.toast('All linked — now fill every square!', 1300);
    save();
    paint();
  }

  function win() {
    over = true;
    paint();
    root.classList.add('ppwin');
    ctx.sound('win');
    ctx.vibrate([20, 40, 20]);
    const best = ctx.prefs.get<Record<string, number>>('progress', {});
    best[size] = Math.max(best[size] ?? 1, levelNo + 1);
    ctx.prefs.set('progress', best);
    const perfect = strokes <= b.level.dots.length;
    ctx.reportEnd({ outcome: 'win', score: levelNo, scoreKey: `${size}` });
    ctx.ui.setStatus(`Level ${levelNo} complete!${perfect ? ' ⭐ Perfect' : ''}`);
    setTimeout(async () => {
      const myGen = gen;
      const v = await ctx.ui.overlay({
        title: perfect ? 'Perfect! ⭐' : 'Level complete! 🎉',
        body: `${size}×${size} level ${levelNo} in ${strokes} stroke${strokes === 1 ? '' : 's'}${perfect ? '' : ` (perfect = ${b.level.dots.length})`}`,
        buttons: [
          { label: 'Next level ▶', value: 'next', kind: 'primary' },
          { label: 'Hub', value: 'hub', kind: 'ghost' },
        ],
      });
      if (myGen !== gen) return;
      if (v === 'hub') return ctx.exit();
      load(size, levelNo + 1);
    }, 700);
  }

  function load(n: number, no: number, paths?: number[][], st = 0) {
    size = n;
    levelNo = no;
    b = emptyBoard(levelFor(n, no));
    if (paths && paths.length === b.paths.length) b.paths = paths;
    strokes = st;
    history = [];
    over = false;
    root.classList.remove('ppwin');
    build();
    save();
  }

  function undo() {
    if (!history.length || over) return;
    b.paths = history.pop()!;
    ctx.sound('whoosh');
    save();
    paint();
  }

  function hint() {
    if (over) return;
    const c = b.level.solution.findIndex((sol, k) => b.paths[k].join() !== sol.join() && b.paths[k].join() !== [...sol].reverse().join());
    if (c < 0) return;
    history.push(b.paths.map((p) => [...p]));
    const sol = b.level.solution[c];
    const cells = new Set(sol);
    b.paths = b.paths.map((p, k) => {
      if (k === c) return [...sol];
      const cut = p.findIndex((x) => cells.has(x));
      return cut < 0 ? p : p.slice(0, cut);
    });
    strokes += 2; // hints cost
    ctx.sound('pop');
    if (isSolved(b)) return win();
    save();
    paint();
  }

  async function newGameFlow() {
    gen++;
    const myGen = gen;
    const prog = ctx.prefs.get<Record<string, number>>('progress', {});
    const o = await ctx.ui.setup(
      [
        {
          key: 'size',
          label: 'Grid',
          default: '6',
          options: [5, 6, 7, 8, 9].map((n) => ({ value: String(n), label: `${n}×${n}${prog[n] ? ` · L${prog[n]}` : ''}` })),
        },
      ],
      'Pipe Link',
    );
    if (myGen !== gen) return;
    const n = Number(o.size);
    load(n, prog[n] ?? 1);
  }

  return {
    mount(container) {
      svg = svgEl('svg', { class: 'ppsvg' }) as SVGSVGElement;
      svg.addEventListener('pointerdown', onDown);
      svg.addEventListener('pointermove', onMove);
      svg.addEventListener('pointerup', onUp);
      svg.addEventListener('pointercancel', onUp);
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      const restartLevel = () => {
        if (over) return;
        history.push(b.paths.map((p) => [...p]));
        b.paths = b.level.dots.map(() => []);
        ctx.sound('whoosh');
        save();
        paint();
      };
      root = h(
        'div',
        { class: 'pproot lsplit' },
        h('div', { class: 'fit' }, h('div', { class: 'sq' }, svg)),
        h('div', { class: 'side' }, h('div', { class: 'game-bar bottom' }, undoBtn, h('button', { class: 'btn small ghost', onclick: restartLevel }, '⟲ Clear'), h('button', { class: 'btn small ghost', onclick: hint }, '💡 Hint'))),
      );
      container.appendChild(root);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) load(saved.size, saved.levelNo, saved.paths, saved.strokes);
      else void newGameFlow();
    },
    unmount() {
      gen++;
      save();
    },
    restart() {
      void newGameFlow();
    },
  };
}
