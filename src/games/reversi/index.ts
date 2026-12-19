import { h } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { opponentFields, humanSeat, finishTwoPlayer, delay, type Mode } from '../../core/twoPlayer';
import { newReversi, legalMoves, playMove, flipsFor, isOver, count, aiMove, type RState } from './logic';
import './reversi.css';

interface Saved {
  s: RState;
  mode: Mode;
  level: string;
  human: 0 | 1;
  history: RState[];
}

export function create(ctx: GameContext): Game {
  let st: Saved = { s: newReversi(), mode: 'ai', level: 'medium', human: 0, history: [] };
  let gen = 0;
  let busy = false;
  let over = false;
  let lastMove = -1;
  let flipped: number[] = [];
  const cells: HTMLButtonElement[] = [];
  let darkEl: HTMLElement;
  let lightEl: HTMLElement;
  let undoBtn: HTMLButtonElement;

  const seatOf = (p: 1 | 2) => (p - 1) as 0 | 1;
  const names = (): [string, string] => (st.mode === 'ai' ? (st.human === 0 ? ['You', 'Computer'] : ['Computer', 'You']) : ['Dark', 'Light']);
  const humanTurn = () => st.mode === 'pvp' || seatOf(st.s.turn) === st.human;

  function render() {
    const legal = new Set(!busy && !over && humanTurn() ? legalMoves(st.s) : []);
    st.s.cells.forEach((v, i) => {
      const el = cells[i];
      const disc = el.firstElementChild as HTMLElement;
      disc.className = `rdisc${v ? ` p${v}` : ''}${flipped.includes(i) ? ' flip' : ''}${i === lastMove ? ' pop-in' : ''}`;
      el.classList.toggle('legal', legal.has(i));
      el.classList.toggle('last', i === lastMove);
    });
    flipped = [];
    const n = names();
    darkEl.textContent = `${n[0]} · ${count(st.s, 1)}`;
    lightEl.textContent = `${n[1]} · ${count(st.s, 2)}`;
    darkEl.classList.toggle('on', !over && st.s.turn === 1);
    lightEl.classList.toggle('on', !over && st.s.turn === 2);
    undoBtn.disabled = busy || over || !st.history.length;
    if (!over) ctx.ui.setStatus(busy ? 'Computer is thinking…' : st.mode === 'ai' ? 'Your turn' : `${st.s.turn === 1 ? 'Dark' : 'Light'} to play`);
  }

  function play(m: number) {
    const before = st.s;
    st.history.push(before);
    flipped = flipsFor(before.cells, m, before.turn);
    lastMove = m;
    st.s = playMove(before, m);
    ctx.sound(flipped.length > 3 ? 'capture' : 'place');
    ctx.vibrate(8);
    if (isOver(st.s)) {
      over = true;
      render();
      const a = count(st.s, 1);
      const b = count(st.s, 2);
      finishTwoPlayer(ctx, { mode: st.mode, winner: a === b ? null : a > b ? 0 : 1, human: st.human, names: names(), detail: `Final score <b>${a} – ${b}</b>` });
      return;
    }
    if (st.s.turn === before.turn) ctx.ui.toast(`${st.s.turn === 1 ? names()[1] : names()[0]} has no move — pass`);
    ctx.save(st);
    render();
  }

  function onCell(i: number) {
    if (busy || over || !humanTurn()) return;
    if (!flipsFor(st.s.cells, i, st.s.turn).length) {
      ctx.sound('error');
      return;
    }
    play(i);
    void maybeAi();
  }

  async function maybeAi() {
    const myGen = gen;
    while (!over && st.mode === 'ai' && !humanTurn()) {
      busy = true;
      render();
      await delay(420);
      const m = aiMove(st.s, st.level);
      if (myGen !== gen) return;
      busy = false;
      play(m);
    }
    busy = false;
    if (!over) render();
  }

  function undo() {
    if (busy || over || !st.history.length) return;
    gen++;
    // Pop back to the most recent position where it was the human's turn.
    do {
      st.s = st.history.pop()!;
    } while (st.mode === 'ai' && st.history.length && !humanTurn());
    if (st.mode === 'ai' && !humanTurn()) {
      st.s = newReversi();
      st.history = [];
    }
    lastMove = -1;
    ctx.sound('whoosh');
    ctx.save(st);
    render();
    void maybeAi();
  }

  async function newGame() {
    gen++;
    const myGen = gen;
    over = false;
    busy = false;
    lastMove = -1;
    const o = await ctx.ui.setup(opponentFields());
    if (myGen !== gen) return;
    st = { s: newReversi(), mode: o.mode as Mode, level: o.level, human: humanSeat(o.first), history: [] };
    ctx.save(st);
    render();
    void maybeAi();
  }

  return {
    mount(container) {
      const board = h('div', { class: 'rboard sq' });
      for (let i = 0; i < 64; i++) {
        const b = h('button', { class: 'rcell', 'aria-label': `${'abcdefgh'[i & 7]}${8 - (i >> 3)}`, onclick: () => onCell(i) }, h('div', { class: 'rdisc' }));
        cells.push(b);
        board.appendChild(b);
      }
      darkEl = h('span', { class: 'pill rp p1' });
      lightEl = h('span', { class: 'pill rp p2' });
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      container.appendChild(
        h(
          'div',
          { class: 'lsplit' },
          h('div', { class: 'side' }, h('div', { class: 'game-bar' }, darkEl, lightEl)),
          h('div', { class: 'fit' }, board),
          h('div', { class: 'side' }, h('div', { class: 'game-bar bottom' }, undoBtn)),
        ),
      );
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        st = saved;
        render();
        void maybeAi();
      } else {
        render();
        void newGame();
      }
    },
    unmount() {
      gen++;
    },
    restart() {
      void newGame();
    },
  };
}
