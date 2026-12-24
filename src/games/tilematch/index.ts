import { h, clear, sleep } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { Stopwatch } from '../../core/timer';
import { formatTime } from '../../core/stats';
import { LAYOUTS, deal, isFree, findPair, countMoves, reshuffle, type Tile } from './logic';
import './tilematch.css';

const FACES = ['🍎', '🍋', '🍇', '🍓', '🍑', '🥝', '🍍', '🥥', '🌽', '🥕', '🍄', '🌵', '🌻', '🌸', '🍁', '🍀', '⭐', '🌙', '☀️', '⚡', '❄️', '🔥', '💧', '🌈', '🐙', '🦋', '🐢', '🦊', '🐼', '🐸', '🦉', '🐝', '🎈', '🎁', '🔔', '💎'];

interface Saved {
  layout: string;
  tiles: Tile[];
  removed: Tile[][];
  time: number;
  shuffles: number;
}

export function create(ctx: GameContext): Game {
  let layoutId = LAYOUTS[0].id;
  let tiles: Tile[] = [];
  let removed: Tile[][] = [];
  let selected: Tile | null = null;
  let shuffles = 0;
  let over = false;
  let gen = 0;
  const clock = new Stopwatch();
  let tick: number | undefined;
  let root: HTMLElement;
  let boardWrap: HTMLElement;
  let board: HTMLElement;
  let undoBtn: HTMLButtonElement;
  let ro: ResizeObserver | null = null;
  const els = new Map<number, HTMLElement>();
  let total = 0;

  const save = () => !over && ctx.save({ layout: layoutId, tiles, removed, time: clock.seconds, shuffles } satisfies Saved);
  const status = () => !over && ctx.ui.setStatus(`${tiles.length} tiles · ${countMoves(tiles)} moves · ${formatTime(clock.seconds)}`);

  function geometry() {
    const all = [...tiles, ...removed.flat()];
    const maxX = Math.max(...all.map((t) => t.x)) + 2;
    const maxY = Math.max(...all.map((t) => t.y)) + 2;
    const maxZ = Math.max(...all.map((t) => t.z));
    const W = boardWrap.clientWidth - 8;
    const H = boardWrap.clientHeight - 8;
    // Tile is 2 units wide, 2 units tall; height/width ratio 1.2.
    const unitW = Math.min(W / (maxX + maxZ * 0.25), (H / (maxY * 1.2 + maxZ * 0.25)) * 1);
    const tw = unitW * 2;
    const th = unitW * 2.4;
    const depth = Math.max(3, tw * 0.12);
    board.style.width = `${maxX * unitW + maxZ * depth}px`;
    board.style.height = `${(maxY / 2) * th + maxZ * depth}px`;
    board.style.setProperty('--tw', `${tw - 2}px`);
    board.style.setProperty('--th', `${th - 2}px`);
    return { unitW, th, depth, maxZ };
  }

  function render() {
    const g = geometry();
    clear(board);
    els.clear();
    const sorted = [...tiles].sort((a, b) => a.z - b.z || a.y - b.y || b.x - a.x);
    for (const t of sorted) {
      const free = isFree(t, tiles);
      const el = h('button', { class: `tmtile${free ? ' free' : ''}${selected?.id === t.id ? ' sel' : ''}`, 'aria-label': free ? 'free tile' : 'blocked tile' }, h('span', null, FACES[t.face % FACES.length]));
      el.style.left = `${t.x * g.unitW + t.z * -g.depth + g.maxZ * g.depth}px`;
      el.style.top = `${(t.y / 2) * g.th - t.z * g.depth + g.maxZ * g.depth}px`;
      el.style.zIndex = String(t.z * 100 + t.y * 2 + (40 - t.x));
      el.addEventListener('click', () => tap(t, el));
      els.set(t.id, el);
      board.appendChild(el);
    }
    undoBtn.disabled = !removed.length || over;
    status();
  }

  function shake(el: HTMLElement) {
    ctx.sound('error');
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }

  async function tap(t: Tile, el: HTMLElement) {
    if (over) return;
    if (!isFree(t, tiles)) {
      ctx.ui.toast('That tile is blocked', 700);
      return shake(el);
    }
    clock.start();
    if (!selected) {
      selected = t;
      ctx.sound('tap');
      return render();
    }
    if (selected.id === t.id) {
      selected = null;
      return render();
    }
    if (selected.face !== t.face) {
      ctx.sound('tap');
      selected = t;
      return render();
    }
    const a = selected;
    selected = null;
    const myGen = gen;
    els.get(a.id)?.classList.add('gone');
    el.classList.add('gone');
    ctx.sound('pop');
    ctx.vibrate(10);
    await sleep(180);
    if (myGen !== gen) return;
    tiles = tiles.filter((x) => x.id !== a.id && x.id !== t.id);
    removed.push([a, t]);
    afterMove();
  }

  function afterMove() {
    if (!tiles.length) return win();
    render();
    save();
    if (!findPair(tiles)) void stuck();
  }

  async function stuck() {
    const myGen = gen;
    await sleep(300);
    if (myGen !== gen) return;
    const v = await ctx.ui.overlay({
      title: 'No more moves 😕',
      body: 'Shuffle the remaining tiles, or undo and try another path.',
      buttons: [
        { label: '🔀 Shuffle', value: 'shuffle', kind: 'primary' },
        { label: '↶ Undo', value: 'undo', kind: 'ghost' },
      ],
    });
    if (myGen !== gen) return;
    if (v === 'shuffle') doShuffle();
    else undo();
  }

  function doShuffle() {
    if (over) return;
    tiles = reshuffle(tiles, Math.random);
    shuffles++;
    selected = null;
    ctx.sound('whoosh');
    board.classList.remove('shuffling');
    void board.offsetWidth;
    board.classList.add('shuffling');
    render();
    save();
  }

  function undo() {
    if (!removed.length || over) return;
    tiles = [...tiles, ...removed.pop()!];
    selected = null;
    ctx.sound('whoosh');
    render();
    save();
  }

  function hint() {
    if (over) return;
    const p = findPair(tiles);
    if (!p) return void stuck();
    ctx.sound('tap');
    for (const t of p) {
      const el = els.get(t.id);
      el?.classList.remove('hint');
      void el?.offsetWidth;
      el?.classList.add('hint');
    }
  }

  function win() {
    over = true;
    clock.pause();
    render();
    ctx.sound('win');
    ctx.vibrate([30, 50, 30]);
    const t = clock.seconds;
    ctx.reportEnd({ outcome: 'win', score: t, scoreKey: layoutId });
    ctx.ui.setStatus(`Cleared in ${formatTime(t)}! 🎉`);
    const name = LAYOUTS.find((l) => l.id === layoutId)!.name;
    setTimeout(() => void ctx.ui.gameOver('Board cleared! 🎉', `${name} · ${total} tiles in <b>${formatTime(t)}</b>${shuffles ? ` · ${shuffles} shuffle${shuffles > 1 ? 's' : ''}` : ''}`), 500);
  }

  function start(id: string) {
    layoutId = id;
    const L = LAYOUTS.find((l) => l.id === id) ?? LAYOUTS[0];
    tiles = deal(L, FACES.length, Math.random);
    total = tiles.length;
    removed = [];
    selected = null;
    shuffles = 0;
    over = false;
    clock.reset(0);
    render();
    save();
  }

  async function newGameFlow() {
    gen++;
    const myGen = gen;
    const o = await ctx.ui.setup([{ key: 'layout', label: 'Layout', default: LAYOUTS[0].id, options: LAYOUTS.map((l) => ({ value: l.id, label: l.name })) }], 'Tile Match');
    if (myGen !== gen) return;
    start(o.layout);
  }

  return {
    mount(container) {
      board = h('div', { class: 'tmboard' });
      boardWrap = h('div', { class: 'tmwrap' }, board);
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      root = h(
        'div',
        { class: 'tmroot lsplit' },
        boardWrap,
        h('div', { class: 'side' }, h('div', { class: 'game-bar bottom' }, undoBtn, h('button', { class: 'btn small ghost', onclick: hint }, '💡 Hint'), h('button', { class: 'btn small ghost', onclick: doShuffle }, '🔀 Shuffle'))),
      );
      container.appendChild(root);
      ro = new ResizeObserver(() => tiles.length && render());
      ro.observe(boardWrap);
      tick = window.setInterval(status, 1000);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        layoutId = saved.layout;
        tiles = saved.tiles;
        removed = saved.removed;
        shuffles = saved.shuffles;
        total = tiles.length + removed.length * 2;
        clock.reset(saved.time);
        render();
      } else void newGameFlow();
    },
    unmount() {
      gen++;
      clock.pause();
      save();
      ro?.disconnect();
      window.clearInterval(tick);
    },
    restart() {
      void newGameFlow();
    },
    pause() {
      clock.pause();
      save();
    },
    resume() {
      if (removed.length && !over) clock.start();
    },
  };
}
