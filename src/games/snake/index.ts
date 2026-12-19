import { h, onSwipe, onArrowKeys } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { getStats } from '../../core/stats';
import { newSnake, step, canTurn, type SnakeState, type Dir } from './logic';
import './snake.css';

interface Saved {
  s: SnakeState;
  speed: string;
}
const SPEEDS: Record<string, number> = { slow: 190, normal: 140, fast: 95 };

export function create(ctx: GameContext): Game {
  let s: SnakeState | null = null;
  let speed = 'normal';
  const queue: Dir[] = [];
  let running = false;
  let timer: number | undefined;
  let gen = 0;
  let canvas: HTMLCanvasElement;
  let wrapEl: HTMLElement;
  let scoreEl: HTMLElement;
  let bestEl: HTMLElement;
  let ro: ResizeObserver | null = null;
  const disposers: (() => void)[] = [];
  let pausedByUser = false;

  const interval = () => Math.max(55, SPEEDS[speed] - (s ? Math.min(s.score, 40) * 1.5 : 0));
  const best = () => Math.max(getStats(ctx.meta.id).best[''] ?? 0, s?.score ?? 0);

  function turn(d: Dir) {
    if (!s || !s.alive) return;
    const last = queue.length ? queue[queue.length - 1] : s.dir;
    if (d === last || !canTurn(last, d)) return;
    if (queue.length < 3) queue.push(d);
    if (!running && !pausedByUser) start();
  }

  function tick() {
    if (!s) return;
    const ev = step(s, queue.shift() ?? null);
    if (ev.ate) {
      ctx.sound('pop');
      ctx.vibrate(10);
    }
    if (ev.bonus) {
      ctx.sound('coin');
      ctx.vibrate([15, 20, 15]);
    }
    draw();
    scoreEl.textContent = String(s.score);
    bestEl.textContent = String(best());
    if (ev.died) {
      stop();
      ctx.sound('lose');
      ctx.vibrate([80, 40, 80]);
      ctx.reportEnd({ score: s.score });
      ctx.ui.setStatus(`Game over · ${s.score} points`);
      setTimeout(() => void ctx.ui.gameOver('Game over 🐍', `Score <b>${s!.score}</b> · length ${s!.snake.length}`), 500);
      return;
    }
    timer = window.setTimeout(tick, interval());
  }

  function start() {
    if (!s || !s.alive || running) return;
    running = true;
    ctx.ui.setStatus('Go! 🐍');
    timer = window.setTimeout(tick, interval());
  }
  function stop() {
    running = false;
    window.clearTimeout(timer);
  }

  function size() {
    if (!s) return;
    const cs = getComputedStyle(wrapEl);
    const availW = wrapEl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const availH = wrapEl.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const cell = Math.max(4, Math.floor(Math.min(availW / s.w, availH / s.h)));
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = `${cell * s.w}px`;
    canvas.style.height = `${cell * s.h}px`;
    canvas.width = cell * s.w * dpr;
    canvas.height = cell * s.h * dpr;
    draw();
  }

  function draw() {
    if (!s) return;
    const g = canvas.getContext('2d')!;
    const c = canvas.width / s.w;
    g.fillStyle = '#141a33';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = '#1a2142';
    for (let y = 0; y < s.h; y++) for (let x = (y % 2); x < s.w; x += 2) g.fillRect(x * c, y * c, c, c);
    if (!s.wrap) {
      g.strokeStyle = '#ff6b6b88';
      g.lineWidth = Math.max(2, c * 0.12);
      g.strokeRect(0, 0, canvas.width, canvas.height);
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `${c * 0.85}px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
    g.fillText('🍎', (s.food[0] + 0.5) * c, (s.food[1] + 0.55) * c);
    if (s.bonus) {
      g.globalAlpha = s.bonus.ttl < 12 && s.bonus.ttl % 2 ? 0.35 : 1;
      g.fillText('⭐', (s.bonus.at[0] + 0.5) * c, (s.bonus.at[1] + 0.55) * c);
      g.globalAlpha = 1;
    }
    const n = s.snake.length;
    s.snake.forEach(([x, y], i) => {
      const t = i / Math.max(1, n - 1);
      g.fillStyle = `hsl(${140 - t * 40}, 70%, ${58 - t * 18}%)`;
      const pad = c * (0.06 + t * 0.08);
      roundRect(g, x * c + pad, y * c + pad, c - 2 * pad, c - 2 * pad, c * 0.3);
    });
    // Eyes.
    const [hx, hy] = s.snake[0];
    const off: Record<Dir, [number, number][]> = {
      right: [[0.68, 0.32], [0.68, 0.68]], left: [[0.32, 0.32], [0.32, 0.68]],
      up: [[0.32, 0.32], [0.68, 0.32]], down: [[0.32, 0.68], [0.68, 0.68]],
    };
    g.fillStyle = '#0f1220';
    for (const [ex, ey] of off[s.dir]) {
      g.beginPath();
      g.arc((hx + ex) * c, (hy + ey) * c, c * 0.09, 0, Math.PI * 2);
      g.fill();
    }
    if (!s.alive) {
      g.fillStyle = '#ff3b3b55';
      g.fillRect(hx * c, hy * c, c, c);
    }
  }

  function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, hh: number, r: number) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + hh, r);
    g.arcTo(x + w, y + hh, x, y + hh, r);
    g.arcTo(x, y + hh, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.fill();
  }

  async function newGame() {
    gen++;
    const myGen = gen;
    stop();
    const o = await ctx.ui.setup([
      { key: 'speed', label: 'Speed', default: 'normal', options: [{ value: 'slow', label: '🐢 Slow' }, { value: 'normal', label: 'Normal' }, { value: 'fast', label: '⚡ Fast' }] },
      { key: 'walls', label: 'Edges', default: 'wrap', options: [{ value: 'wrap', label: '🌀 Wrap' }, { value: 'walls', label: '🧱 Walls' }] },
      { key: 'size', label: 'Field', default: 'm', options: [{ value: 's', label: 'Small' }, { value: 'm', label: 'Medium' }, { value: 'l', label: 'Large' }] },
    ]);
    if (myGen !== gen) return;
    speed = o.speed;
    const dims: Record<string, [number, number]> = { s: [12, 16], m: [15, 21], l: [18, 26] };
    const [w, hh] = dims[o.size] ?? dims.m;
    s = newSnake(w, hh, o.walls === 'wrap');
    queue.length = 0;
    pausedByUser = false;
    scoreEl.textContent = '0';
    bestEl.textContent = String(best());
    size();
    ctx.ui.setStatus('Swipe to start');
  }

  return {
    mount(container) {
      canvas = h('canvas', { class: 'scanvas', 'aria-label': 'Snake field' });
      wrapEl = h('div', { class: 'swrap' }, canvas);
      scoreEl = h('b', null, '0');
      bestEl = h('b', null, '0');
      const pad = h(
        'div',
        { class: 'sdpad' },
        h('button', { class: 'sd up', 'aria-label': 'Up', onpointerdown: () => turn('up') }, '▲'),
        h('button', { class: 'sd left', 'aria-label': 'Left', onpointerdown: () => turn('left') }, '◀'),
        h('button', { class: 'sd right', 'aria-label': 'Right', onpointerdown: () => turn('right') }, '▶'),
        h('button', { class: 'sd down', 'aria-label': 'Down', onpointerdown: () => turn('down') }, '▼'),
      );
      const showPad = ctx.prefs.get('dpad', false);
      pad.hidden = !showPad;
      const padToggle = h('button', { class: `btn small${showPad ? ' on' : ''}`, onclick: () => {
        pad.hidden = !pad.hidden;
        padToggle.classList.toggle('on', !pad.hidden);
        ctx.prefs.set('dpad', !pad.hidden);
        size();
      } }, '🎮 Pad');
      container.appendChild(
        h(
          'div',
          { class: 'lsplit' },
          h('div', { class: 'side' }, h('div', { class: 'game-bar' }, h('span', { class: 'pill' }, '🍎 ', scoreEl), h('span', { class: 'pill' }, '🏆 ', bestEl), padToggle)),
          wrapEl,
          h('div', { class: 'side' }, pad),
        ),
      );
      disposers.push(onSwipe(container, turn, 18), onArrowKeys(turn));
      ro = new ResizeObserver(() => size());
      ro.observe(wrapEl);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        s = saved.s;
        speed = saved.speed;
        scoreEl.textContent = String(s.score);
        bestEl.textContent = String(best());
        size();
        ctx.ui.setStatus('Swipe to continue');
      } else void newGame();
    },
    unmount() {
      gen++;
      if (s?.alive && s.score > 0) ctx.save({ s, speed } satisfies Saved);
      stop();
      ro?.disconnect();
      disposers.forEach((d) => d());
    },
    restart() {
      void newGame();
    },
    pause() {
      pausedByUser = true;
      stop();
      if (s?.alive) {
        ctx.save({ s, speed } satisfies Saved);
        ctx.ui.setStatus('Paused');
      }
    },
    resume() {
      pausedByUser = false;
      if (s?.alive) ctx.ui.setStatus('Swipe to continue');
    },
  };
}
