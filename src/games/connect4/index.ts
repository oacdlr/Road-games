import { h } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { ROWS, COLS, idx, newState, play, winner, isFull, dropRow, aiMove, type C4State, LEVELS } from './logic';
import './connect4.css';

interface Saved {
  s: C4State;
  mode: 'ai' | 'pvp';
  level: keyof typeof LEVELS;
  human: 1 | 2;
  history: number[];
}

export function create(ctx: GameContext): Game {
  let s = newState();
  let mode: Saved['mode'] = 'ai';
  let level: Saved['level'] = 'medium';
  let human: 1 | 2 = 1;
  let history: number[] = [];
  let busy = false;
  let over = false;
  let gen = 0;
  let lastDrop = -1;
  const cellEls: HTMLElement[] = [];
  let boardEl: HTMLElement;
  let p1: HTMLElement;
  let p2: HTMLElement;
  let undoBtn: HTMLButtonElement;

  const name = (p: 1 | 2) => (mode === 'ai' ? (p === human ? 'You' : '🤖 AI') : p === 1 ? 'Red' : 'Yellow');

  function save() {
    if (!over) ctx.save({ s, mode, level, human, history } satisfies Saved);
  }

  function render(winLine: number[] = []) {
    for (let i = 0; i < ROWS * COLS; i++) {
      const el = cellEls[i];
      const v = s.cells[i];
      const disc = el.firstElementChild as HTMLElement;
      disc.className = `disc${v ? ` p${v}` : ''}${winLine.includes(i) ? ' win' : ''}${i === lastDrop ? ' drop' : ''}`;
      if (i === lastDrop) disc.style.setProperty('--fall', String(Math.floor(i / COLS) + 1));
    }
    lastDrop = -1;
    p1.textContent = `${name(1)}`;
    p2.textContent = `${name(2)}`;
    p1.classList.toggle('on', !over && s.turn === 1);
    p2.classList.toggle('on', !over && s.turn === 2);
    if (!over) ctx.ui.setStatus(busy ? 'AI is thinking…' : mode === 'ai' ? (s.turn === human ? 'Your turn' : 'AI turn') : `${name(s.turn)}’s turn`);
    undoBtn.disabled = busy || over || history.length === 0 || (mode === 'ai' && !history.some((_, i) => i % 2 === (human === 1 ? 0 : 1)));
  }

  function drop(col: number) {
    const r = dropRow(s.cells, col);
    if (r < 0) return false;
    const next = play(s, col)!;
    s = next;
    history.push(col);
    lastDrop = idx(r, col);
    ctx.sound('place');
    ctx.vibrate(12);
    const w = winner(s.cells);
    if (w || isFull(s.cells)) {
      over = true;
      render(w?.line ?? []);
      finish(w?.player ?? 0);
      return true;
    }
    save();
    render();
    return true;
  }

  function finish(p: 0 | 1 | 2) {
    let title = 'Draw!';
    let outcome: 'win' | 'loss' | 'draw' | undefined = mode === 'ai' ? 'draw' : undefined;
    if (p) {
      if (mode === 'ai') {
        outcome = p === human ? 'win' : 'loss';
        title = outcome === 'win' ? 'You win! 🎉' : 'AI wins this one';
      } else title = `${name(p)} wins! 🎉`;
    }
    ctx.ui.setStatus(title);
    ctx.reportEnd({ outcome });
    ctx.sound(outcome === 'loss' ? 'lose' : 'win');
    setTimeout(() => void ctx.ui.gameOver(title, `${history.length} discs played.`), 700);
  }

  async function aiTurn() {
    const myGen = gen;
    busy = true;
    render();
    await new Promise((r) => setTimeout(r, 380));
    const col = aiMove(s, level);
    if (myGen !== gen) return;
    busy = false;
    drop(col);
  }

  function onColumn(col: number) {
    if (busy || over) return;
    if (mode === 'ai' && s.turn !== human) return;
    if (!drop(col)) {
      ctx.sound('error');
      boardEl.classList.remove('shake');
      void boardEl.offsetWidth;
      boardEl.classList.add('shake');
      return;
    }
    if (!over && mode === 'ai') void aiTurn();
  }

  function undo() {
    if (busy || over || !history.length) return;
    gen++;
    const steps = mode === 'ai' ? (s.turn === human ? 2 : 1) : 1;
    history = history.slice(0, Math.max(0, history.length - steps));
    s = newState();
    for (const c of history) s = play(s, c)!;
    ctx.sound('whoosh');
    save();
    render();
  }

  async function newGame() {
    gen++;
    const myGen = gen;
    s = newState();
    history = [];
    over = false;
    busy = false;
    render();
    const o = await ctx.ui.setup([
      { key: 'mode', label: 'Opponent', default: 'ai', options: [{ value: 'ai', label: '🤖 Computer' }, { value: 'pvp', label: '👥 Pass & play' }] },
      { key: 'level', label: 'Difficulty', default: 'medium', showIf: (v) => v.mode === 'ai', options: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
      { key: 'first', label: 'Who starts', default: 'me', showIf: (v) => v.mode === 'ai', options: [{ value: 'me', label: 'Me' }, { value: 'ai', label: 'AI' }] },
    ]);
    if (myGen !== gen) return;
    mode = o.mode as Saved['mode'];
    level = o.level as Saved['level'];
    human = o.first === 'ai' ? 2 : 1;
    save();
    render();
    if (mode === 'ai' && human === 2) void aiTurn();
  }

  return {
    mount(container) {
      boardEl = h('div', { class: 'c4board ar', style: `--ar:${COLS}/${ROWS}` });
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const cell = h('div', { class: 'c4cell' }, h('div', { class: 'disc' }));
          cellEls.push(cell);
          boardEl.appendChild(cell);
        }
      }
      // Whole-column tap targets on top of the grid.
      const cols = h('div', { class: 'c4cols' });
      for (let c = 0; c < COLS; c++) cols.appendChild(h('button', { class: 'c4col', 'aria-label': `Column ${c + 1}`, onclick: () => onColumn(c) }));
      boardEl.appendChild(cols);
      p1 = h('span', { class: 'pill c4p p1' });
      p2 = h('span', { class: 'pill c4p p2' });
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      container.appendChild(
        h(
          'div',
          { class: 'lsplit' },
          h('div', { class: 'side' }, h('div', { class: 'game-bar' }, p1, h('span', { class: 'muted' }, 'vs'), p2)),
          h('div', { class: 'fit' }, boardEl),
          h('div', { class: 'side' }, h('div', { class: 'game-bar bottom' }, undoBtn)),
        ),
      );
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        ({ s, mode, level, human, history } = saved);
        render();
        if (mode === 'ai' && s.turn !== human) void aiTurn();
      } else void newGame();
    },
    unmount() {
      gen++;
    },
    restart() {
      void newGame();
    },
  };
}
