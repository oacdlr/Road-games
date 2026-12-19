import { h, clear, onPress } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { Stopwatch } from '../../core/timer';
import { formatTime, getStats } from '../../core/stats';
import { newBoard, reveal, chord, toggleFlag, isWon, flagsLeft, count, type MSBoard } from './logic';
import './minesweeper.css';

const LEVELS: Record<string, { w: number; h: number; mines: number; label: string }> = {
  easy: { w: 8, h: 10, mines: 10, label: 'Easy' },
  medium: { w: 10, h: 14, mines: 24, label: 'Medium' },
  hard: { w: 12, h: 18, mines: 45, label: 'Hard' },
};

interface Saved {
  b: MSBoard;
  level: string;
  time: number;
}

export function create(ctx: GameContext): Game {
  let b: MSBoard = newBoard(8, 10, 10);
  let level = 'easy';
  let flagMode = false;
  let over = false;
  let gen = 0;
  const clock = new Stopwatch();
  let tick: number | undefined;
  let gridEl: HTMLElement;
  let cells: HTMLElement[] = [];
  let minesEl: HTMLElement;
  let timeEl: HTMLElement;
  let flagBtn: HTMLButtonElement;
  let disposers: (() => void)[] = [];

  function build() {
    disposers.forEach((d) => d());
    disposers = [];
    clear(gridEl);
    gridEl.style.setProperty('--w', String(b.w));
    gridEl.style.setProperty('--h', String(b.h));
    (gridEl as HTMLElement).style.setProperty('--ar', `${b.w}/${b.h}`);
    cells = [];
    for (let i = 0; i < b.w * b.h; i++) {
      const c = h('div', { class: 'mcell', role: 'button', 'aria-label': `Cell ${(i % b.w) + 1},${Math.floor(i / b.w) + 1}` });
      disposers.push(
        onPress(c, {
          tap: () => (flagMode ? flag(i) : open(i)),
          long: () => (flagMode ? open(i) : flag(i)),
        }),
      );
      cells.push(c);
      gridEl.appendChild(c);
    }
  }

  function render(boom = -1) {
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      let cls = 'mcell';
      let txt = '';
      if (b.open[i]) {
        cls += ' open';
        if (b.mine?.[i]) {
          cls += i === boom ? ' boom' : ' mine';
          txt = '💣';
        } else {
          const n = count(b, i);
          if (n) {
            txt = String(n);
            cls += ` n${n}`;
          }
        }
      } else if (b.flag[i]) {
        txt = '🚩';
        if (over && b.lost && !b.mine?.[i]) cls += ' wrong';
      } else if (over && b.mine?.[i]) {
        cls += ' open mine';
        txt = '💣';
      }
      if (c.className !== cls) c.className = cls;
      if (c.textContent !== txt) c.textContent = txt;
    }
    minesEl.textContent = String(flagsLeft(b));
    flagBtn.classList.toggle('on', flagMode);
    flagBtn.setAttribute('aria-pressed', String(flagMode));
  }

  function updateClock() {
    timeEl.textContent = formatTime(clock.seconds);
  }

  function startClock() {
    clock.start();
    window.clearInterval(tick);
    tick = window.setInterval(updateClock, 500);
  }
  function stopClock() {
    clock.pause();
    window.clearInterval(tick);
    updateClock();
  }

  function save() {
    if (!over) ctx.save({ b, level, time: clock.seconds } satisfies Saved);
  }

  function open(i: number) {
    if (over) return;
    if (b.flag[i]) {
      ctx.sound('error');
      return;
    }
    const first = !b.mine;
    const opened = b.open[i] ? chord(b, i) : reveal(b, i);
    if (!opened.length) return;
    if (first) {
      startClock();
      ctx.ui.setStatus(`${LEVELS[level].label} · good luck!`);
    }
    if (b.lost) {
      over = true;
      stopClock();
      const boom = opened.find((x) => b.mine![x]) ?? i;
      render(boom);
      ctx.sound('lose');
      ctx.vibrate([100, 50, 100]);
      ctx.reportEnd({ outcome: 'loss' });
      ctx.ui.setStatus('💥 Boom!');
      setTimeout(() => void ctx.ui.gameOver('💥 Boom!', 'You hit a mine. Try again?'), 900);
      return;
    }
    ctx.sound(opened.length > 5 ? 'whoosh' : 'tap');
    if (isWon(b)) {
      over = true;
      stopClock();
      b.flag = b.flag.map((f, k) => f || !!b.mine![k]);
      render();
      const t = Math.round(clock.seconds);
      const prevBest = getStats(ctx.meta.id).best[level];
      ctx.reportEnd({ outcome: 'win', score: t, scoreKey: level });
      ctx.sound('win');
      ctx.vibrate([30, 50, 30]);
      ctx.ui.setStatus('Cleared! 🎉');
      const record = prevBest === undefined || t < prevBest;
      setTimeout(() => void ctx.ui.gameOver('Field cleared! 🎉', `${LEVELS[level].label} in <b>${formatTime(t)}</b>${record ? ' — new best!' : ` · best ${formatTime(prevBest!)}`}`), 600);
      return;
    }
    render();
    save();
  }

  function flag(i: number) {
    if (over || !toggleFlag(b, i)) return;
    ctx.sound('pop');
    ctx.vibrate(25);
    render();
    save();
  }

  async function newGame() {
    gen++;
    const myGen = gen;
    over = false;
    stopClock();
    clock.reset();
    updateClock();
    const o = await ctx.ui.setup([
      { key: 'level', label: 'Difficulty', default: 'easy', options: Object.entries(LEVELS).map(([v, l]) => ({ value: v, label: `${l.label} · ${l.mines}💣` })) },
    ]);
    if (myGen !== gen) return;
    level = o.level;
    const L = LEVELS[level];
    b = newBoard(L.w, L.h, L.mines);
    build();
    render();
    ctx.ui.setStatus(`${L.label} · tap to start`);
  }

  return {
    mount(container) {
      gridEl = h('div', { class: 'mgrid ar' });
      minesEl = h('b');
      timeEl = h('b', null, '0:00');
      flagBtn = h('button', { class: 'btn small flagbtn', 'aria-label': 'Flag mode', onclick: () => { flagMode = !flagMode; ctx.sound('tap'); render(); } }, '🚩 mode');
      container.appendChild(
        h(
          'div',
          { class: 'lsplit' },
          h('div', { class: 'side' }, h('div', { class: 'game-bar' }, h('span', { class: 'pill' }, '💣 ', minesEl), h('span', { class: 'pill' }, '⏱ ', timeEl), flagBtn)),
          h('div', { class: 'fit' }, gridEl),
          h('div', { class: 'side' }, h('div', { class: 'game-bar bottom muted small' }, 'Long-press to flag')),
        ),
      );
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        b = saved.b;
        level = saved.level;
        clock.reset(saved.time);
        build();
        render();
        updateClock();
        if (b.mine) startClock();
        ctx.ui.setStatus(LEVELS[level].label);
      } else {
        build();
        render();
        void newGame();
      }
    },
    unmount() {
      gen++;
      if (!over && b.mine) save();
      stopClock();
      disposers.forEach((d) => d());
    },
    restart() {
      void newGame();
    },
    pause() {
      if (b.mine && !over) {
        stopClock();
        save();
      }
    },
    resume() {
      if (b.mine && !over) startClock();
    },
  };
}
