import { h, clear } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { opponentFields, humanSeat, finishTwoPlayer, delay, type Mode } from '../../core/twoPlayer';
import { lineWinner, classicAi, newUltimate, ultimateMoves, ultimatePlay, ultimateWinner, ultimateAi, type Classic, type Ultimate, type Mark } from './logic';
import './tictactoe.css';

interface Saved {
  variant: 'classic' | 'ultimate';
  mode: Mode;
  level: string;
  human: 0 | 1;
  moves: number[];
}

const markSvg = (m: Mark) =>
  m === 1
    ? '<svg viewBox="0 0 10 10"><path d="M2 2L8 8M8 2L2 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
    : m === 2
      ? '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="3.1" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>'
      : '';

export function create(ctx: GameContext): Game {
  let cfg: Saved = { variant: 'classic', mode: 'ai', level: 'medium', human: 0, moves: [] };
  let classic: Classic = { cells: Array(9).fill(0), turn: 1 };
  let ult: Ultimate = newUltimate();
  let gen = 0;
  let busy = false;
  let over = false;
  let boardEl: HTMLElement;
  let undoBtn: HTMLButtonElement;
  let cellEls: HTMLButtonElement[] = [];
  let bigEls: HTMLElement[] = [];

  const names = (): [string, string] => (cfg.mode === 'ai' ? (cfg.human === 0 ? ['You', 'Computer'] : ['Computer', 'You']) : ['✕', '◯']);
  const turnMark = () => (cfg.variant === 'classic' ? classic.turn : ult.turn);
  const isHumanTurn = () => cfg.mode === 'pvp' || turnMark() - 1 === cfg.human;

  function rebuildState() {
    classic = { cells: Array(9).fill(0), turn: 1 };
    ult = newUltimate();
    for (const m of cfg.moves) applyRaw(m);
  }
  function applyRaw(m: number) {
    if (cfg.variant === 'classic') {
      classic.cells[m] = classic.turn;
      classic.turn = classic.turn === 1 ? 2 : 1;
    } else ult = ultimatePlay(ult, m);
  }

  function build() {
    clear(boardEl);
    cellEls = [];
    bigEls = [];
    boardEl.className = `ttt sq ${cfg.variant}`;
    if (cfg.variant === 'classic') {
      for (let i = 0; i < 9; i++) {
        const b = h('button', { class: 'tcell', 'aria-label': `Square ${i + 1}`, onclick: () => onCell(i) });
        cellEls.push(b);
        boardEl.appendChild(b);
      }
    } else {
      for (let B = 0; B < 9; B++) {
        const big = h('div', { class: 'tbig' });
        for (let c = 0; c < 9; c++) {
          const m = B * 9 + c;
          const b = h('button', { class: 'tcell', 'aria-label': `Board ${B + 1} square ${c + 1}`, onclick: () => onCell(m) });
          cellEls[m] = b;
          big.appendChild(b);
        }
        big.appendChild(h('div', { class: 'tclaim' }));
        bigEls.push(big);
        boardEl.appendChild(big);
      }
    }
  }

  function render() {
    const last = cfg.moves.at(-1);
    if (cfg.variant === 'classic') {
      const win = lineWinner(classic.cells).line ?? [];
      classic.cells.forEach((v, i) => paintCell(cellEls[i], v, i === last, win.includes(i)));
    } else {
      const legal = new Set(over ? [] : ultimateMoves(ult));
      ult.cells.forEach((v, i) => {
        paintCell(cellEls[i], v as Mark, i === last, false);
        cellEls[i].disabled = !legal.has(i);
      });
      const bigWin = lineWinner(ult.boards.map((x) => (x === 3 ? 0 : x))).line ?? [];
      bigEls.forEach((el, B) => {
        const res = ult.boards[B];
        el.classList.toggle('active', !over && res === 0 && (ult.next === -1 || ult.next === B));
        el.classList.toggle('won', res === 1 || res === 2);
        el.classList.toggle('drawn', res === 3);
        el.classList.toggle('winline', bigWin.includes(B));
        const claim = el.querySelector('.tclaim') as HTMLElement;
        claim.className = `tclaim m${res}`;
        claim.innerHTML = res === 1 || res === 2 ? markSvg(res as Mark) : '';
      });
    }
    undoBtn.disabled = busy || over || cfg.moves.length === 0 || (cfg.mode === 'ai' && cfg.moves.length < (cfg.human === 0 ? 1 : 2));
    if (!over) {
      const sym = turnMark() === 1 ? '✕' : '◯';
      ctx.ui.setStatus(busy ? 'Computer is thinking…' : cfg.mode === 'pvp' ? `${sym} to play` : `Your turn (${sym})`);
    }
  }

  function paintCell(el: HTMLButtonElement, v: Mark, isLast: boolean, win: boolean) {
    const key = `${v}${isLast ? 'l' : ''}${win ? 'w' : ''}`;
    if (el.dataset.k === key) return;
    const wasEmpty = !el.dataset.k || el.dataset.k[0] === '0';
    el.dataset.k = key;
    el.className = `tcell m${v}${isLast ? ' last' : ''}${win ? ' win' : ''}${v && wasEmpty ? ' pop-in' : ''}`;
    el.innerHTML = markSvg(v);
  }

  function result(): { done: boolean; winner: 0 | 1 | null } {
    if (cfg.variant === 'classic') {
      const { w } = lineWinner(classic.cells);
      if (w) return { done: true, winner: (w - 1) as 0 | 1 };
      if (classic.cells.every((x) => x)) return { done: true, winner: null };
      return { done: false, winner: null };
    }
    const w = ultimateWinner(ult);
    if (w === 3) return { done: true, winner: null };
    if (w) return { done: true, winner: (w - 1) as 0 | 1 };
    return { done: false, winner: null };
  }

  function play(m: number) {
    cfg.moves.push(m);
    applyRaw(m);
    ctx.sound('place');
    ctx.vibrate(8);
    const r = result();
    if (r.done) {
      over = true;
      render();
      finishTwoPlayer(ctx, { mode: cfg.mode, winner: r.winner, human: cfg.human, names: names(), detail: `${cfg.moves.length} moves played.` });
      return;
    }
    ctx.save(cfg);
    render();
  }

  function legal(m: number) {
    return cfg.variant === 'classic' ? classic.cells[m] === 0 && !lineWinner(classic.cells).w : ultimateMoves(ult).includes(m);
  }

  function onCell(m: number) {
    if (busy || over || !isHumanTurn()) return;
    if (!legal(m)) {
      ctx.sound('error');
      return;
    }
    play(m);
    if (!over && cfg.mode === 'ai') void aiTurn();
  }

  async function aiTurn() {
    const myGen = gen;
    busy = true;
    render();
    await delay(cfg.variant === 'classic' ? 350 : 250);
    const m = cfg.variant === 'classic' ? classicAi(classic, cfg.level) : ultimateAi(ult, cfg.level);
    if (myGen !== gen) return;
    busy = false;
    play(m);
  }

  function undo() {
    if (busy || over) return;
    gen++;
    const steps = cfg.mode === 'ai' ? (isHumanTurn() ? 2 : 1) : 1;
    cfg.moves = cfg.moves.slice(0, Math.max(0, cfg.moves.length - steps));
    rebuildState();
    ctx.sound('whoosh');
    ctx.save(cfg);
    render();
  }

  async function newGame() {
    gen++;
    const myGen = gen;
    over = false;
    busy = false;
    const o = await ctx.ui.setup([
      { key: 'variant', label: 'Game', default: 'classic', options: [{ value: 'classic', label: '3×3 Classic' }, { value: 'ultimate', label: '9×9 Ultimate' }] },
      ...opponentFields(),
    ]);
    if (myGen !== gen) return;
    cfg = { variant: o.variant as Saved['variant'], mode: o.mode as Mode, level: o.level, human: humanSeat(o.first), moves: [] };
    rebuildState();
    build();
    ctx.save(cfg);
    render();
    if (cfg.mode === 'ai' && !isHumanTurn()) void aiTurn();
  }

  return {
    mount(container) {
      boardEl = h('div', { class: 'ttt sq' });
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      container.appendChild(
        h('div', { class: 'lsplit' }, h('div', { class: 'side' }), h('div', { class: 'fit' }, boardEl), h('div', { class: 'side' }, h('div', { class: 'game-bar bottom' }, undoBtn))),
      );
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        cfg = saved;
        rebuildState();
        build();
        render();
        if (cfg.mode === 'ai' && !isHumanTurn()) void aiTurn();
      } else {
        build();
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
