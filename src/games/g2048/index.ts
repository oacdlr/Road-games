import { h, clear, onSwipe, onArrowKeys, type Dir } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { emptyBoard, spawn, move, canMove, maxTile, type Board, type Tile } from './logic';
import { getStats } from '../../core/stats';
import './g2048.css';

interface Saved {
  board: Board;
  prev: Board | null;
  won: boolean;
}

export function create(ctx: GameContext): Game {
  let board: Board = emptyBoard(4);
  let prev: Board | null = null;
  let won = false;
  let over = false;
  let animating = false;
  let gen = 0;
  let boardEl: HTMLElement;
  let tileLayer: HTMLElement;
  let scoreEl: HTMLElement;
  let bestEl: HTMLElement;
  let undoBtn: HTMLButtonElement;
  const els = new Map<number, HTMLElement>();
  const disposers: (() => void)[] = [];

  const key = () => (board.size === 4 ? '' : `${board.size}x${board.size}`);
  const best = () => Math.max(getStats(ctx.meta.id).best[key()] ?? 0, board.score);

  function place(el: HTMLElement, t: Tile) {
    el.style.setProperty('--r', String(t.r));
    el.style.setProperty('--c', String(t.c));
  }

  function tileEl(t: Tile, isNew: boolean) {
    const el = h('div', { class: `tile${isNew ? ' new' : ''}` }, h('span'));
    setValue(el, t.v);
    place(el, t);
    tileLayer.appendChild(el);
    els.set(t.id, el);
    return el;
  }

  function setValue(el: HTMLElement, v: number) {
    el.dataset.v = String(Math.min(v, 8192));
    el.firstElementChild!.textContent = String(v);
    const d = String(v).length;
    el.style.setProperty('--fs', String(d < 3 ? 0.42 : d < 4 ? 0.34 : d < 5 ? 0.27 : 0.22));
  }

  function buildGrid() {
    clear(boardEl);
    boardEl.style.setProperty('--n', String(board.size));
    for (let i = 0; i < board.size * board.size; i++) {
      boardEl.appendChild(h('div', { class: 'slot', style: `--r:${Math.floor(i / board.size)};--c:${i % board.size}` }));
    }
    tileLayer = h('div', { class: 'tiles' });
    boardEl.appendChild(tileLayer);
    els.clear();
    for (const t of board.tiles) tileEl(t, false);
  }

  function hud() {
    scoreEl.textContent = String(board.score);
    bestEl.textContent = String(best());
    undoBtn.disabled = !prev || over;
    ctx.ui.setStatus(over ? 'No moves left' : won ? 'Keep going! 🔥' : `Max tile ${maxTile(board) || '-'}`);
  }

  function save() {
    if (!over) ctx.save({ board, prev, won } satisfies Saved);
  }

  function doMove(dir: Dir) {
    if (over || animating) return;
    const res = move(board, dir);
    if (!res.moved) return;
    prev = board;
    animating = true;
    const myGen = gen;
    // Slide existing tiles.
    for (const t of res.board.tiles) {
      const el = els.get(t.id);
      if (el) place(el, t);
    }
    for (const t of res.absorbed) {
      const el = els.get(t.id);
      if (el) {
        place(el, t);
        el.classList.add('gone');
        els.delete(t.id);
        setTimeout(() => el.remove(), 110);
      }
    }
    ctx.sound(res.gained ? 'pop' : 'move');
    if (res.gained >= 64) ctx.vibrate(10);
    const sp = spawn(res.board);
    board = sp.board;
    setTimeout(() => {
      if (myGen !== gen) return;
      for (const id of res.mergedIds) {
        const el = els.get(id);
        const t = board.tiles.find((x) => x.id === id);
        if (el && t) {
          setValue(el, t.v);
          el.classList.remove('merged');
          void el.offsetWidth;
          el.classList.add('merged');
        }
      }
      if (sp.tile) tileEl(sp.tile, true);
      animating = false;
      afterMove();
    }, 110);
    hud();
  }

  function afterMove() {
    if (!won && maxTile(board) >= 2048) {
      won = true;
      ctx.sound('win');
      ctx.vibrate([40, 60, 40]);
      void ctx.ui.overlay({ title: '2048! 🎉', body: 'You made the 2048 tile. Keep going for a bigger score?', buttons: [{ label: 'Keep going', value: 'k' }] });
    }
    if (!canMove(board)) {
      over = true;
      ctx.reportEnd({ outcome: won ? 'win' : undefined, score: board.score, scoreKey: key() });
      ctx.sound('lose');
      hud();
      void ctx.ui.gameOver('No more moves', `Score <b>${board.score}</b> · best tile <b>${maxTile(board)}</b>`);
      return;
    }
    save();
    hud();
  }

  function undo() {
    if (!prev || over || animating) return;
    board = prev;
    prev = null;
    buildGrid();
    ctx.sound('whoosh');
    save();
    hud();
  }

  async function newGame() {
    gen++;
    const myGen = gen;
    over = false;
    won = false;
    prev = null;
    board = emptyBoard(4);
    buildGrid();
    hud();
    const o = await ctx.ui.setup([
      { key: 'size', label: 'Board', default: '4', options: [{ value: '3', label: '3×3 tough' }, { value: '4', label: '4×4 classic' }, { value: '5', label: '5×5 chill' }] },
    ]);
    if (myGen !== gen) return;
    board = emptyBoard(Number(o.size));
    board = spawn(spawn(board).board).board;
    buildGrid();
    save();
    hud();
  }

  return {
    mount(container) {
      scoreEl = h('b');
      bestEl = h('b');
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      boardEl = h('div', { class: 'b2048 sq' });
      const fit = h('div', { class: 'fit' }, boardEl);
      container.appendChild(
        h(
          'div',
          { class: 'lsplit' },
          h('div', { class: 'side' }, h('div', { class: 'game-bar' }, h('span', { class: 'pill' }, 'Score ', scoreEl), h('span', { class: 'pill' }, '🏆 ', bestEl), undoBtn)),
          fit,
          h('div', { class: 'side' }, h('div', { class: 'game-bar bottom muted small' }, 'Swipe anywhere to move')),
        ),
      );
      disposers.push(onSwipe(container, doMove), onArrowKeys(doMove));
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        ({ board, prev, won } = saved);
        buildGrid();
        hud();
      } else void newGame();
    },
    unmount() {
      gen++;
      disposers.forEach((d) => d());
    },
    restart() {
      void newGame();
    },
  };
}
