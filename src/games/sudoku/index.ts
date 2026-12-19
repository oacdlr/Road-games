import { h, nextFrame } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { Stopwatch } from '../../core/timer';
import { formatTime, getStats } from '../../core/stats';
import { generate, conflicts, isSolved, LEVELS, PEERS, type Grid, type Level } from './logic';
import './sudoku.css';

interface Saved {
  level: Level;
  puzzle: Grid;
  solution: Grid;
  grid: Grid;
  notes: number[]; // bitmask per cell
  time: number;
  mistakes: number;
  hints: number;
  history: { i: number; v: number; n: number }[];
}

export function create(ctx: GameContext): Game {
  let st: Saved | null = null;
  let sel = -1;
  let notesMode = false;
  let over = false;
  let gen = 0;
  const clock = new Stopwatch();
  let tick: number | undefined;
  const cells: HTMLButtonElement[] = [];
  const padBtns: HTMLButtonElement[] = [];
  let timeEl: HTMLElement;
  let infoEl: HTMLElement;
  let notesBtn: HTMLButtonElement;

  function save() {
    if (st && !over) ctx.save({ ...st, time: clock.seconds });
  }

  function render() {
    if (!st) return;
    const bad = conflicts(st.grid);
    const selVal = sel >= 0 ? st.grid[sel] : 0;
    const peers = new Set(sel >= 0 ? PEERS[sel] : []);
    for (let i = 0; i < 81; i++) {
      const c = cells[i];
      const v = st.grid[i];
      const given = st.puzzle[i] !== 0;
      let cls = 'scell';
      if (given) cls += ' given';
      if (i === sel) cls += ' sel';
      else if (peers.has(i)) cls += ' peer';
      if (v && v === selVal && i !== sel) cls += ' same';
      if (bad.has(i) && !given) cls += ' bad';
      if (c.className !== cls) c.className = cls;
      if (v) {
        if (c.dataset.v !== String(v)) {
          c.dataset.v = String(v);
          c.innerHTML = '';
          c.textContent = String(v);
        }
      } else {
        const n = st.notes[i];
        const key = `n${n}`;
        if (c.dataset.v !== key) {
          c.dataset.v = key;
          c.innerHTML = n ? `<div class="snotes">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<span>${n & (1 << d) ? d : ''}</span>`).join('')}</div>` : '';
        }
      }
    }
    // Hide digits that are fully placed.
    const counts = Array(10).fill(0);
    st.grid.forEach((v) => counts[v]++);
    padBtns.forEach((b, k) => {
      const d = k + 1;
      b.classList.toggle('done', counts[d] >= 9);
      (b.querySelector('small') as HTMLElement).textContent = String(9 - counts[d]);
    });
    notesBtn.classList.toggle('on', notesMode);
    infoEl.textContent = `${LEVELS[st.level].label} · ✗ ${st.mistakes}`;
  }

  function input(d: number) {
    if (!st || over || sel < 0 || st.puzzle[sel]) return;
    const i = sel;
    st.history.push({ i, v: st.grid[i], n: st.notes[i] });
    if (st.history.length > 200) st.history.shift();
    if (notesMode && d) {
      if (st.grid[i]) return;
      st.notes[i] ^= 1 << d;
      ctx.sound('tap');
    } else {
      st.grid[i] = st.grid[i] === d ? 0 : d;
      if (st.grid[i]) {
        st.notes[i] = 0;
        // Clear this digit from peers' notes.
        for (const p of PEERS[i]) st.notes[p] &= ~(1 << d);
        if (st.grid[i] !== st.solution[i]) {
          st.mistakes++;
          ctx.sound('error');
          ctx.vibrate(40);
        } else ctx.sound('place');
      }
    }
    render();
    if (isSolved(st.grid, st.solution)) win();
    else save();
  }

  function erase() {
    if (!st || sel < 0 || st.puzzle[sel] || over) return;
    st.history.push({ i: sel, v: st.grid[sel], n: st.notes[sel] });
    st.grid[sel] = 0;
    st.notes[sel] = 0;
    ctx.sound('whoosh');
    render();
    save();
  }

  function undo() {
    if (!st || over) return;
    const h0 = st.history.pop();
    if (!h0) return;
    st.grid[h0.i] = h0.v;
    st.notes[h0.i] = h0.n;
    sel = h0.i;
    ctx.sound('whoosh');
    render();
    save();
  }

  function hint() {
    if (!st || over) return;
    let i = sel;
    if (i < 0 || st.grid[i] === st.solution[i]) {
      const wrongOrEmpty = st.grid.map((v, k) => (v !== st!.solution[k] ? k : -1)).filter((k) => k >= 0);
      if (!wrongOrEmpty.length) return;
      i = wrongOrEmpty[Math.floor(Math.random() * wrongOrEmpty.length)];
    }
    st.history.push({ i, v: st.grid[i], n: st.notes[i] });
    st.grid[i] = st.solution[i];
    st.notes[i] = 0;
    st.hints++;
    sel = i;
    ctx.sound('ding');
    render();
    if (isSolved(st.grid, st.solution)) win();
    else save();
  }

  function win() {
    if (!st) return;
    over = true;
    stopClock();
    const t = Math.round(clock.seconds);
    const prev = getStats(ctx.meta.id).best[st.level];
    ctx.reportEnd({ outcome: 'win', score: t, scoreKey: st.level });
    ctx.sound('win');
    ctx.vibrate([30, 50, 30]);
    sel = -1;
    render();
    ctx.ui.setStatus('Solved! 🎉');
    const rec = prev === undefined || t < prev;
    void ctx.ui.gameOver('Solved! 🎉', `${LEVELS[st.level].label} in <b>${formatTime(t)}</b>${rec ? ' — new best!' : ` (best ${formatTime(prev!)})`}<br>${st.mistakes} mistakes · ${st.hints} hints`);
  }

  function startClock() {
    clock.start();
    window.clearInterval(tick);
    tick = window.setInterval(() => (timeEl.textContent = formatTime(clock.seconds)), 500);
  }
  function stopClock() {
    clock.pause();
    window.clearInterval(tick);
    timeEl.textContent = formatTime(clock.seconds);
  }

  async function newGame() {
    gen++;
    const myGen = gen;
    over = false;
    stopClock();
    const o = await ctx.ui.setup([
      { key: 'level', label: 'Difficulty', default: 'easy', options: Object.entries(LEVELS).map(([v, l]) => ({ value: v, label: l.label })) },
    ]);
    if (myGen !== gen) return;
    ctx.ui.setStatus('Generating puzzle…');
    await nextFrame();
    const level = o.level as Level;
    const { puzzle, solution } = generate(level);
    if (myGen !== gen) return;
    st = { level, puzzle, solution, grid: puzzle.slice(), notes: Array(81).fill(0), time: 0, mistakes: 0, hints: 0, history: [] };
    sel = -1;
    clock.reset();
    startClock();
    ctx.ui.setStatus(`${LEVELS[level].label} · good luck!`);
    render();
    save();
  }

  return {
    mount(container) {
      const grid = h('div', { class: 'sgrid sq' });
      for (let i = 0; i < 81; i++) {
        const c = h('button', { class: 'scell', 'aria-label': `Row ${Math.floor(i / 9) + 1} column ${(i % 9) + 1}`, onclick: () => { sel = i; ctx.sound('tap'); render(); } });
        cells.push(c);
        grid.appendChild(c);
      }
      grid.appendChild(h('div', { class: 'sboxes', 'aria-hidden': 'true' }));
      const pad = h('div', { class: 'spad' });
      for (let d = 1; d <= 9; d++) {
        const b = h('button', { class: 'sdig', 'aria-label': `Digit ${d}`, onclick: () => input(d) }, String(d), h('small'));
        padBtns.push(b);
        pad.appendChild(b);
      }
      timeEl = h('b', null, '0:00');
      infoEl = h('span');
      notesBtn = h('button', { class: 'btn small', onclick: () => { notesMode = !notesMode; ctx.sound('tap'); render(); } }, '✏️ Notes');
      container.appendChild(
        h(
          'div',
          { class: 'lsplit' },
          h('div', { class: 'side' }, h('div', { class: 'game-bar' }, h('span', { class: 'pill' }, '⏱ ', timeEl), h('span', { class: 'pill' }, infoEl))),
          h('div', { class: 'fit' }, grid),
          h(
            'div',
            { class: 'side' },
            pad,
            h(
              'div',
              { class: 'game-bar bottom' },
              h('button', { class: 'btn small', onclick: undo }, '↶ Undo'),
              h('button', { class: 'btn small', onclick: erase }, '⌫ Erase'),
              notesBtn,
              h('button', { class: 'btn small', onclick: hint }, '💡 Hint'),
            ),
          ),
        ),
      );
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        st = saved;
        clock.reset(saved.time);
        startClock();
        ctx.ui.setStatus(LEVELS[st.level].label);
        render();
      } else void newGame();
    },
    unmount() {
      gen++;
      save();
      stopClock();
    },
    restart() {
      void newGame();
    },
    pause() {
      if (!over && st) {
        stopClock();
        save();
      }
    },
    resume() {
      if (!over && st) startClock();
    },
  };
}
