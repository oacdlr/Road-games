import { h } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { opponentFields, humanSeat, finishTwoPlayer, delay, type Mode } from '../../core/twoPlayer';
import { newMancala, legalMoves, sow, score, aiMove, STORE, type MState } from './logic';
import './mancala.css';

interface Saved {
  s: MState;
  mode: Mode;
  level: string;
  human: 0 | 1;
  history: MState[];
}

// Deterministic scatter positions for seed dots.
const DOTS = Array.from({ length: 24 }, (_, i) => {
  const a = i * 2.39996;
  const r = 0.12 + 0.3 * Math.sqrt((i + 0.5) / 24);
  return [50 + Math.cos(a) * r * 100, 50 + Math.sin(a) * r * 100];
});
const SEED_COLORS = ['#ffd166', '#06d6a0', '#ff8fab', '#4cc9f0', '#f4a259', '#c77dff'];

export function create(ctx: GameContext): Game {
  let st: Saved = { s: newMancala(), mode: 'ai', level: 'medium', human: 0, history: [] };
  let gen = 0;
  let busy = false;
  let over = false;
  let shown: number[] = st.s.pits.slice();
  const pitEls: HTMLButtonElement[] = [];
  let p0El: HTMLElement;
  let p1El: HTMLElement;
  let undoBtn: HTMLButtonElement;

  const names = (): [string, string] => (st.mode === 'ai' ? (st.human === 0 ? ['You', 'Computer'] : ['Computer', 'You']) : ['Player 1', 'Player 2']);
  const humanTurn = () => st.mode === 'pvp' || st.s.turn === st.human;

  function paintPit(i: number, hot = false) {
    const el = pitEls[i];
    const n = shown[i];
    const dots = el.querySelector('.mdots') as HTMLElement;
    const want = Math.min(n, 24);
    if (dots.childElementCount !== want) {
      dots.innerHTML = '';
      for (let k = 0; k < want; k++) {
        const [x, y] = DOTS[k];
        dots.appendChild(h('i', { style: `left:${x}%;top:${y}%;background:${SEED_COLORS[(k + i) % SEED_COLORS.length]}` }));
      }
    }
    (el.querySelector('.mnum') as HTMLElement).textContent = String(n);
    if (hot) {
      el.classList.remove('hot');
      void el.offsetWidth;
      el.classList.add('hot');
    }
  }

  function render() {
    shown = st.s.pits.slice();
    const legal = new Set(!busy && !over && humanTurn() ? legalMoves(st.s) : []);
    for (let i = 0; i < 14; i++) {
      paintPit(i);
      pitEls[i].classList.toggle('legal', legal.has(i));
    }
    const n = names();
    p0El.textContent = `${n[0]} · ${score(st.s, 0)}`;
    p1El.textContent = `${n[1]} · ${score(st.s, 1)}`;
    p0El.classList.toggle('on', !over && st.s.turn === 0);
    p1El.classList.toggle('on', !over && st.s.turn === 1);
    undoBtn.disabled = busy || over || !st.history.length;
    if (!over) ctx.ui.setStatus(busy ? (humanTurn() ? 'Sowing…' : 'Computer is playing…') : `${st.mode === 'ai' ? 'Your turn' : `${n[st.s.turn]}’s turn`} (${st.s.turn === 0 ? '⬅ left' : 'right ➡'} pits)`);
  }

  async function animateMove(pit: number) {
    const myGen = gen;
    busy = true;
    const before = st.s;
    const res = sow(before, pit);
    st.history.push(before);
    shown = before.pits.slice();
    shown[pit] = 0;
    paintPit(pit, true);
    for (const i of res.path) {
      await delay(110);
      if (myGen !== gen) return;
      shown[i]++;
      paintPit(i, true);
      ctx.sound('tap');
    }
    await delay(150);
    if (myGen !== gen) return;
    st.s = res.state;
    if (res.captured) {
      ctx.sound('capture');
      ctx.vibrate(25);
      ctx.ui.toast(`Captured ${res.captured} seeds!`, 1000);
    } else if (res.extraTurn) {
      ctx.sound('ding');
      ctx.ui.toast('Extra turn!', 900);
    }
    busy = false;
    if (legalMoves(st.s).length === 0) {
      over = true;
      render();
      const a = score(st.s, 0);
      const b = score(st.s, 1);
      finishTwoPlayer(ctx, { mode: st.mode, winner: a === b ? null : a > b ? 0 : 1, human: st.human, names: names(), detail: `Final stores <b>${a} – ${b}</b>` });
      return;
    }
    ctx.save(st);
    render();
    void maybeAi();
  }

  async function maybeAi() {
    if (over || busy || st.mode !== 'ai' || humanTurn()) return;
    const myGen = gen;
    busy = true;
    render();
    await delay(450);
    if (myGen !== gen) return;
    const m = aiMove(st.s, st.level);
    busy = false;
    if (m >= 0) void animateMove(m);
  }

  function onPit(i: number) {
    if (busy || over || !humanTurn()) return;
    if (!legalMoves(st.s).includes(i)) {
      ctx.sound('error');
      return;
    }
    void animateMove(i);
  }

  function undo() {
    if (busy || over || !st.history.length) return;
    gen++;
    do st.s = st.history.pop()!;
    while (st.mode === 'ai' && st.history.length && !humanTurn());
    if (!humanTurn()) {
      st.s = newMancala();
      st.history = [];
    }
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
    const o = await ctx.ui.setup([
      ...opponentFields(),
      { key: 'seeds', label: 'Seeds per pit', default: '4', options: [{ value: '3', label: '3 quick' }, { value: '4', label: '4 classic' }, { value: '5', label: '5 long' }] },
    ]);
    if (myGen !== gen) return;
    st = { s: newMancala(Number(o.seeds)), mode: o.mode as Mode, level: o.level, human: humanSeat(o.first), history: [] };
    ctx.save(st);
    render();
    void maybeAi();
  }

  return {
    mount(container) {
      const mk = (i: number, store = false) => {
        const b = h(
          'button',
          { class: `mpit${store ? ' store' : ''} s${i <= 6 ? 0 : 1}`, 'aria-label': store ? `Store ${i === 6 ? 1 : 2}` : `Pit ${i}`, onclick: () => !store && onPit(i) },
          h('div', { class: 'mdots' }),
          h('span', { class: 'mnum' }),
        );
        pitEls[i] = b;
        return b;
      };
      const left = h('div', { class: 'mcol' }, [0, 1, 2, 3, 4, 5].map((i) => mk(i)));
      const right = h('div', { class: 'mcol' }, [12, 11, 10, 9, 8, 7].map((i) => mk(i)));
      const board = h('div', { class: 'mboard ar', style: '--ar: 0.7' }, mk(13, true), h('div', { class: 'mmid' }, left, right), mk(6, true));
      p0El = h('span', { class: 'pill mp0' });
      p1El = h('span', { class: 'pill mp1' });
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      container.appendChild(
        h(
          'div',
          { class: 'lsplit' },
          h('div', { class: 'side' }, h('div', { class: 'game-bar' }, p0El, p1El)),
          h('div', { class: 'fit' }, board),
          h('div', { class: 'side' }, h('div', { class: 'game-bar bottom' }, undoBtn)),
        ),
      );
      void STORE;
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
