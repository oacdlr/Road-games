import { h, clear } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { Stopwatch } from '../../core/timer';
import { formatTime } from '../../core/stats';
import { cardEl, cardGesture, zoneAt, SUIT_SYMBOLS, type PCard } from '../../core/cards';
import { dealNumbered, canMove, move, autoDest, autoPlay, runLength, isWon, isStuck, type FCState, type Loc } from './logic';
import './freecell.css';

interface Saved {
  s: FCState;
  history: FCState[];
  time: number;
}

export function create(ctx: GameContext): Game {
  let s: FCState = dealNumbered(1);
  let history: FCState[] = [];
  let over = false;
  let gen = 0;
  const clock = new Stopwatch();
  let tickTimer: number | undefined;
  let root: HTMLElement;
  let topRow: HTMLElement;
  let tableau: HTMLElement;
  let undoBtn: HTMLButtonElement;
  let ro: ResizeObserver | null = null;
  let cellEls: HTMLElement[] = [];
  let foundEls: HTMLElement[] = [];
  let colEls: HTMLElement[] = [];
  let ch = 60;
  let lastMoved = new Set<number>();

  const save = () => !over && ctx.save({ s, history: history.slice(-60), time: clock.seconds } satisfies Saved);

  function status() {
    if (!over) ctx.ui.setStatus(`#${s.deal} · ${s.moves} moves · ${formatTime(clock.seconds)}`);
  }

  function measure() {
    const w = root.clientWidth;
    const gap = 4;
    let cw = Math.min(84, Math.floor((w - gap * 9) / 8));
    ch = Math.round(cw * 1.4);
    const maxCh = root.clientHeight / 4.2;
    if (ch > maxCh) {
      ch = Math.floor(maxCh);
      cw = Math.round(ch / 1.4);
    }
    root.style.setProperty('--cw', `${cw}px`);
    root.style.setProperty('--ch', `${ch}px`);
  }

  function render() {
    measure();
    clear(topRow);
    cellEls = [];
    foundEls = [];
    s.cells.forEach((c, i) => {
      const slot = h('div', { class: 'pslot fccell' });
      if (c) slot.appendChild(cardNode(c, { t: 'cell', i }, 1, [], true));
      cellEls.push(slot);
      topRow.appendChild(slot);
    });
    s.found.forEach((r, suit) => {
      const slot = h('div', { class: 'pslot fcfound' }, r ? '' : SUIT_SYMBOLS[suit]);
      if (r) slot.appendChild(cardEl({ id: -1, s: suit, r }, true));
      foundEls.push(slot);
      topRow.appendChild(slot);
    });
    clear(tableau);
    colEls = [];
    const availH = tableau.clientHeight - 6;
    s.cols.forEach((col, i) => {
      const colEl = h('div', { class: 'fccol' });
      const step = col.length > 1 ? Math.min(ch * 0.36, (availH - ch) / (col.length - 1)) : 0;
      const run = runLength(col);
      const els: HTMLElement[] = [];
      col.forEach((c, k) => {
        const n = col.length - k;
        const el = cardNode(c, { t: 'col', i }, n, els, n <= run);
        if (k) el.style.marginTop = `${step - ch}px`;
        els.push(el);
        colEl.appendChild(el);
      });
      if (!col.length) colEl.appendChild(h('div', { class: 'pslot' }));
      colEls.push(colEl);
      tableau.appendChild(colEl);
    });
    lastMoved = new Set();
    undoBtn.disabled = !history.length || over;
    status();
  }

  function cardNode(c: PCard, from: Loc, n: number, colEls: HTMLElement[], movable: boolean) {
    const el = cardEl(c, true, `${lastMoved.has(c.id) ? 'pop' : ''}${movable ? '' : ' fixed'}`);
    const idx = colEls.length;
    cardGesture(el, {
      stack: () => (movable ? (from.t === 'col' ? colEls.slice(idx) : [el]) : null),
      onTap: () => tapCard(from, n, movable, el),
      onDrop: (x, y) => dropCard(from, n, x, y),
    });
    return el;
  }

  function tapCard(from: Loc, n: number, movable: boolean, el: HTMLElement) {
    if (over) return;
    if (!movable) return shake(el);
    const dest = autoDest(s, from, n);
    if (!dest) {
      if (from.t === 'col' && n > 1) ctx.ui.toast('Not enough free cells to move that many', 1200);
      return shake(el);
    }
    doMove(from, n, dest);
  }

  function dropCard(from: Loc, n: number, x: number, y: number): boolean {
    if (over) return false;
    const zones = [...cellEls, ...foundEls, ...colEls];
    const z = zoneAt(zones, x, y);
    if (z < 0) return false;
    const to: Loc = z < 4 ? { t: 'cell', i: z } : z < 8 ? { t: 'found', i: z - 4 } : { t: 'col', i: z - 8 };
    if (!canMove(s, from, n, to)) {
      ctx.sound('error');
      return false;
    }
    doMove(from, n, to);
    return true;
  }

  function shake(el: HTMLElement) {
    ctx.sound('error');
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }

  function doMove(from: Loc, n: number, to: Loc) {
    history.push(s);
    const moving = from.t === 'cell' ? [s.cells[from.i]!] : s.cols[from.i].slice(-n);
    s = move(s, from, n, to);
    lastMoved = new Set(moving.map((c) => c.id));
    clock.start();
    const auto = autoPlay(s);
    s = auto.s;
    ctx.sound(to.t === 'found' || auto.moved ? 'coin' : 'place');
    ctx.vibrate(8);
    if (isWon(s)) {
      over = true;
      clock.pause();
      render();
      ctx.reportEnd({ outcome: 'win' });
      ctx.sound('win');
      ctx.vibrate([30, 50, 30]);
      ctx.ui.setStatus('Solved! 🎉');
      root.classList.add('won');
      setTimeout(() => void ctx.ui.gameOver('Solved! 🎉', `Deal #${s.deal} in ${s.moves} moves · ${formatTime(clock.seconds)}`), 900);
      return;
    }
    save();
    render();
    if (isStuck(s)) ctx.ui.toast('No moves left — try ↶ Undo', 2500);
  }

  function undo() {
    if (!history.length || over) return;
    s = history.pop()!;
    ctx.sound('whoosh');
    save();
    render();
  }

  async function newGameFlow(deal?: number) {
    gen++;
    const myGen = gen;
    over = false;
    root.classList.remove('won');
    if (deal == null) {
      const o = await ctx.ui.setup([{ key: 'deal', label: 'Deal', default: 'random', options: [{ value: 'random', label: '🎲 Random' }, { value: 'easy', label: '🙂 Easy pick' }, { value: 'one', label: '#1' }] }], 'FreeCell');
      if (myGen !== gen) return;
      const easy = [1, 2, 3, 5, 6, 9, 13, 20, 25, 31, 46, 53, 77];
      deal = o.deal === 'one' ? 1 : o.deal === 'easy' ? easy[Math.floor(Math.random() * easy.length)] : 1 + Math.floor(Math.random() * 32000);
    }
    s = dealNumbered(deal);
    history = [];
    clock.reset(0);
    const r = autoPlay(s);
    s = r.s;
    save();
    render();
  }

  return {
    mount(container) {
      topRow = h('div', { class: 'fctop' });
      tableau = h('div', { class: 'fctab' });
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      const replay = h('button', { class: 'btn small ghost', onclick: () => void newGameFlow(s.deal) }, '⟲ Replay deal');
      root = h('div', { class: 'fcroot felt' }, topRow, tableau, h('div', { class: 'game-bar bottom fcbar' }, undoBtn, replay));
      container.appendChild(root);
      ro = new ResizeObserver(() => render());
      ro.observe(root);
      tickTimer = window.setInterval(status, 1000);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        s = saved.s;
        history = saved.history;
        clock.reset(saved.time);
        render();
      } else void newGameFlow();
    },
    unmount() {
      gen++;
      clock.pause();
      save();
      ro?.disconnect();
      window.clearInterval(tickTimer);
    },
    restart() {
      void newGameFlow();
    },
    pause() {
      clock.pause();
      save();
    },
    resume() {
      if (history.length && !over) clock.start();
    },
  };
}
