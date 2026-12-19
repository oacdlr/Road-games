import { h, clear } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { opponentFields, humanSeat, finishTwoPlayer, delay, type Mode } from '../../core/twoPlayer';
import { newCheckers, legalMoves, applyMove, result, aiMove, type CState, type CMove } from './logic';
import './checkers.css';

interface Saved {
  s: CState;
  mode: Mode;
  level: string;
  human: 0 | 1;
  history: CState[];
  last: number[];
}

export function create(ctx: GameContext): Game {
  let st: Saved = { s: newCheckers(), mode: 'ai', level: 'medium', human: 0, history: [], last: [] };
  let gen = 0;
  let busy = false;
  let over = false;
  let selPath: number[] = []; // selected piece + landing squares chosen so far
  let boardEl: HTMLElement;
  let cells: HTMLButtonElement[] = [];
  let redEl: HTMLElement;
  let blackEl: HTMLElement;
  let undoBtn: HTMLButtonElement;
  let builtFlip: boolean | null = null;

  const seat = (turn: 1 | -1) => (turn === 1 ? 0 : 1);
  const humanTurn = () => st.mode === 'pvp' || seat(st.s.turn) === st.human;
  const names = (): [string, string] => (st.mode === 'ai' ? (st.human === 0 ? ['You', 'Computer'] : ['Computer', 'You']) : ['Red', 'Black']);
  const flip = () => st.mode === 'ai' && st.human === 1;

  function build() {
    clear(boardEl);
    cells = [];
    builtFlip = flip();
    for (let k = 0; k < 64; k++) {
      const i = builtFlip ? 63 - k : k;
      const dark = ((i >> 3) + (i & 7)) % 2 === 1;
      const b = h('button', { class: `kcell ${dark ? 'dark' : 'light'}`, disabled: !dark, onclick: () => onCell(i) }, h('div', { class: 'kpc' }));
      cells[i] = b;
      boardEl.appendChild(b);
    }
  }

  function candidates(): CMove[] {
    if (!selPath.length) return [];
    return legalMoves(st.s).filter((m) => selPath.every((x, k) => m.path[k] === x));
  }

  function render() {
    if (builtFlip !== flip()) build();
    const moves = !busy && !over && humanTurn() ? legalMoves(st.s) : [];
    const movable = new Set(moves.map((m) => m.path[0]));
    const cands = candidates();
    const targets = new Set(cands.map((m) => m.path[selPath.length]).filter((x) => x !== undefined));
    const willCapture = new Set(cands.flatMap((m) => m.captures.slice(0, selPath.length - 1)));
    let red = 0;
    let black = 0;
    st.s.cells.forEach((p, i) => {
      const el = cells[i];
      const pc = el.firstElementChild as HTMLElement;
      pc.className = `kpc${p > 0 ? ' red' : p < 0 ? ' black' : ''}${Math.abs(p) === 2 ? ' king' : ''}`;
      if (p > 0) red++;
      if (p < 0) black++;
      el.classList.toggle('movable', !selPath.length && movable.has(i));
      el.classList.toggle('sel', selPath[0] === i || selPath.slice(1).includes(i));
      el.classList.toggle('target', targets.has(i));
      el.classList.toggle('last', st.last.includes(i));
      el.classList.toggle('doomed', willCapture.has(i));
    });
    const n = names();
    redEl.textContent = `${n[0]} · ${red}`;
    blackEl.textContent = `${n[1]} · ${black}`;
    redEl.classList.toggle('on', !over && st.s.turn === 1);
    blackEl.classList.toggle('on', !over && st.s.turn === -1);
    undoBtn.disabled = busy || over || !st.history.length;
    if (!over) {
      const must = moves.length && moves[0].captures.length ? ' · must capture!' : '';
      ctx.ui.setStatus(busy ? 'Computer is thinking…' : `${st.mode === 'ai' ? 'Your turn' : `${st.s.turn === 1 ? 'Red' : 'Black'} to move`}${must}`);
    }
  }

  function commit(m: CMove) {
    st.history.push(st.s);
    const wasKing = Math.abs(st.s.cells[m.path[0]]) === 2;
    st.s = applyMove(st.s, m);
    st.last = m.path;
    selPath = [];
    ctx.sound(m.captures.length ? 'capture' : 'move');
    if (m.captures.length) ctx.vibrate(m.captures.length > 1 ? [20, 30, 20] : 20);
    if (!wasKing && Math.abs(st.s.cells[m.path[m.path.length - 1]]) === 2) {
      ctx.sound('ding');
      ctx.ui.toast('Crowned! 👑');
    }
    const r = result(st.s);
    if (r !== null) {
      over = true;
      render();
      finishTwoPlayer(ctx, { mode: st.mode, winner: r === 0 ? null : r === 1 ? 0 : 1, human: st.human, names: names(), detail: r === 0 ? 'No progress for 40 moves.' : 'No pieces or moves left.' });
      return;
    }
    ctx.save(st);
    render();
  }

  function onCell(i: number) {
    if (busy || over || !humanTurn()) return;
    const p = st.s.cells[i];
    if (Math.sign(p) === st.s.turn && selPath.length <= 1) {
      const has = legalMoves(st.s).some((m) => m.path[0] === i);
      if (!has) {
        ctx.sound('error');
        ctx.ui.toast(legalMoves(st.s)[0]?.captures.length ? 'You must capture!' : 'That piece can’t move', 1000);
        return;
      }
      selPath = [i];
      ctx.sound('tap');
      render();
      return;
    }
    if (!selPath.length) return;
    const cands = candidates().filter((m) => m.path[selPath.length] === i);
    if (!cands.length) {
      selPath = [];
      render();
      return;
    }
    selPath = [...selPath, i];
    const complete = cands.find((m) => m.path.length === selPath.length);
    if (complete) {
      commit(complete);
      void maybeAi();
    } else {
      ctx.sound('tap');
      render();
    }
  }

  async function maybeAi() {
    const myGen = gen;
    if (over || st.mode !== 'ai' || humanTurn()) return;
    busy = true;
    render();
    await delay(450);
    const m = aiMove(st.s, st.level);
    if (myGen !== gen) return;
    busy = false;
    if (m) commit(m);
  }

  function undo() {
    if (busy || over || !st.history.length) return;
    gen++;
    do st.s = st.history.pop()!;
    while (st.mode === 'ai' && st.history.length && !humanTurn());
    if (!humanTurn()) {
      st.s = newCheckers();
      st.history = [];
    }
    st.last = [];
    selPath = [];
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
    selPath = [];
    const o = await ctx.ui.setup(opponentFields());
    if (myGen !== gen) return;
    st = { s: newCheckers(), mode: o.mode as Mode, level: o.level, human: humanSeat(o.first), history: [], last: [] };
    ctx.save(st);
    render();
    void maybeAi();
  }

  return {
    mount(container) {
      boardEl = h('div', { class: 'kboard sq' });
      redEl = h('span', { class: 'pill kp red' });
      blackEl = h('span', { class: 'pill kp black' });
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      container.appendChild(
        h(
          'div',
          { class: 'lsplit' },
          h('div', { class: 'side' }, h('div', { class: 'game-bar' }, redEl, blackEl)),
          h('div', { class: 'fit' }, boardEl),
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
