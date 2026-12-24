import { h, sleep } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { N, newBoard, trySwap, findMove, reshuffle, adjacentCells, type Board, type Ctx, type Gem } from './logic';
import './gems.css';

const ICONS = ['🍓', '🍋', '🫐', '🍏', '🍊', '🥥'];

interface Saved {
  board: Board;
  nextId: number;
  mode: 'moves' | 'timed' | 'zen';
  score: number;
  left: number;
}

const MOVES = 30;
const TIME = 90;

export function create(ctx: GameContext): Game {
  const c: Ctx = { rng: Math.random, nextId: 1 };
  let b: Board = newBoard(c);
  let mode: Saved['mode'] = 'moves';
  let score = 0;
  let left = MOVES;
  let busy = false;
  let over = false;
  let gen = 0;
  let selected: number | null = null;
  let timer: number | undefined;
  let paused = false;
  let root: HTMLElement;
  let field: HTMLElement;
  let meter: HTMLElement;
  const els = new Map<number, HTMLElement>();
  let idleHint: number | undefined;

  const save = () => !over && ctx.save({ board: b, nextId: c.nextId, mode, score, left } satisfies Saved);

  function status() {
    if (over) return;
    const l = mode === 'moves' ? `${left} moves` : mode === 'timed' ? `${Math.ceil(left)}s` : 'Zen';
    ctx.ui.setStatus(`${score.toLocaleString()} pts · ${l}`);
    const frac = mode === 'moves' ? left / MOVES : mode === 'timed' ? left / TIME : 1;
    meter.style.setProperty('--p', `${Math.max(0, frac) * 100}%`);
  }

  const posOf = (i: number) => [i % N, Math.floor(i / N)] as const;

  function place(el: HTMLElement, x: number, y: number) {
    el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
  }

  function gemEl(g: Gem): HTMLElement {
    let el = els.get(g.id);
    if (!el) {
      el = h('div', { class: `gm${g.sp ? ` sp-${g.sp}` : ''}` }, h('span', null, g.sp === 'rainbow' ? '🔮' : ICONS[g.k]));
      els.set(g.id, el);
      field.appendChild(el);
    }
    return el;
  }

  /** Sync DOM to the board; new gems start `dropFrom` rows above and fall in. */
  async function render(dropFrom: Record<number, number> = {}) {
    const live = new Set<number>();
    const fresh: [HTMLElement, number, number][] = [];
    b.forEach((g, i) => {
      if (!g) return;
      live.add(g.id);
      const isNew = !els.has(g.id);
      const el = gemEl(g);
      el.classList.toggle('sel', selected === i);
      const [x, y] = posOf(i);
      if (isNew) {
        el.style.transition = 'none';
        place(el, x, y - (dropFrom[g.id] ?? 0) - 0.3);
        fresh.push([el, x, y]);
      } else place(el, x, y);
    });
    for (const [id, el] of els)
      if (!live.has(id)) {
        el.remove();
        els.delete(id);
      }
    if (fresh.length) {
      void field.offsetWidth;
      for (const [el, x, y] of fresh) {
        el.style.transition = '';
        place(el, x, y);
      }
    }
    status();
  }

  function scheduleHint() {
    window.clearTimeout(idleHint);
    field.querySelectorAll('.hint').forEach((e) => e.classList.remove('hint'));
    if (over) return;
    idleHint = window.setTimeout(() => {
      const m = findMove(b);
      if (!m || busy) return;
      for (const i of m) els.get(b[i]!.id)?.classList.add('hint');
    }, 6000);
  }

  async function attempt(a: number, d: number) {
    if (busy || over || paused) return;
    if (!adjacentCells(a, d)) return;
    selected = null;
    busy = true;
    const myGen = gen;
    window.clearTimeout(idleHint);
    field.querySelectorAll('.hint').forEach((e) => e.classList.remove('hint'));
    const ga = b[a]!;
    const gd = b[d]!;
    const ea = gemEl(ga);
    const ed = gemEl(gd);
    // Animate the swap.
    const [ax, ay] = posOf(a);
    const [dx, dy] = posOf(d);
    place(ea, dx, dy);
    place(ed, ax, ay);
    ctx.sound('move');
    await sleep(170);
    if (myGen !== gen) return;
    const steps = trySwap(b, a, d, c);
    if (!steps) {
      place(ea, ax, ay);
      place(ed, dx, dy);
      ctx.sound('error');
      ctx.vibrate(20);
      await sleep(170);
      busy = false;
      return render();
    }
    if (mode === 'moves') left--;
    for (const [k, st] of steps.entries()) {
      for (const id of st.cleared) els.get(id)?.classList.add('pop');
      ctx.sound(k === 0 ? 'pop' : 'ding');
      if (st.created.length || st.cleared.length >= 8) ctx.vibrate(15);
      score += st.points;
      if (k >= 1) floatText(`Combo ×${k + 1}`);
      await sleep(220);
      if (myGen !== gen) return;
      for (const id of st.cleared) {
        if (st.created.includes(id)) continue;
        els.get(id)?.remove();
        els.delete(id);
      }
      await render(st.dropFrom);
      for (const id of st.created) els.get(id)?.classList.add('born');
      await sleep(260);
      if (myGen !== gen) return;
    }
    if (!findMove(b)) {
      floatText('No moves — shuffling!');
      await sleep(500);
      reshuffle(b, c);
      for (const el of els.values()) el.remove();
      els.clear();
      await render(Object.fromEntries(b.map((g) => [g!.id, N])));
      await sleep(300);
    }
    busy = false;
    save();
    status();
    if (mode === 'moves' && left <= 0) return end();
    scheduleHint();
  }

  function floatText(t: string) {
    const el = h('div', { class: 'gmfloat' }, t);
    field.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }

  function end() {
    over = true;
    window.clearInterval(timer);
    window.clearTimeout(idleHint);
    ctx.sound('win');
    const key = `best-${mode}`;
    const best = ctx.prefs.get<number>(key, 0);
    if (score > best) ctx.prefs.set(key, score);
    ctx.reportEnd({ outcome: 'win', score, scoreKey: mode });
    ctx.ui.setStatus(`Final: ${score.toLocaleString()} pts`);
    setTimeout(() => void ctx.ui.gameOver(score > best ? 'New best! 🏆' : 'Time’s up!', `Score <b>${score.toLocaleString()}</b>${best && score <= best ? ` · best ${best.toLocaleString()}` : ''}`), 400);
  }

  function startTimer() {
    window.clearInterval(timer);
    if (mode !== 'timed') return;
    timer = window.setInterval(() => {
      if (paused || over) return;
      left -= 0.25;
      status();
      if (left <= 0 && !busy) end();
      else if (left <= 0) {
        // Let the cascade finish, then end.
        const wait = window.setInterval(() => {
          if (!busy) {
            window.clearInterval(wait);
            if (!over) end();
          }
        }, 100);
        window.clearInterval(timer);
      }
    }, 250);
  }

  function onPointerDown(e: PointerEvent) {
    if (busy || over) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0) return;
    e.preventDefault();
    const sx = e.clientX;
    const sy = e.clientY;
    const size = field.getBoundingClientRect().width / N;
    let fired = false;
    const move = (ev: PointerEvent) => {
      if (fired) return;
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < size * 0.35) return;
      fired = true;
      const [x, y] = posOf(i);
      const tx = x + (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0);
      const ty = y + (Math.abs(dx) > Math.abs(dy) ? 0 : Math.sign(dy));
      if (tx >= 0 && ty >= 0 && tx < N && ty < N) void attempt(i, ty * N + tx);
    };
    const up = () => {
      field.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (fired) return;
      // Tap-to-select then tap a neighbour.
      if (selected != null && selected !== i && adjacentCells(selected, i)) return void attempt(selected, i);
      selected = selected === i ? null : i;
      ctx.sound('tap');
      void render();
    };
    field.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function cellAt(x: number, y: number): number {
    const r = field.getBoundingClientRect();
    const cx = Math.floor(((x - r.left) / r.width) * N);
    const cy = Math.floor(((y - r.top) / r.height) * N);
    return cx < 0 || cy < 0 || cx >= N || cy >= N ? -1 : cy * N + cx;
  }

  async function begin(m: Saved['mode']) {
    mode = m;
    score = 0;
    left = mode === 'moves' ? MOVES : mode === 'timed' ? TIME : 0;
    over = false;
    busy = false;
    selected = null;
    for (const el of els.values()) el.remove();
    els.clear();
    b = newBoard(c);
    await render(Object.fromEntries(b.map((g) => [g!.id, N])));
    save();
    startTimer();
    scheduleHint();
  }

  async function newGameFlow() {
    gen++;
    const myGen = gen;
    window.clearInterval(timer);
    const best = (k: string) => ctx.prefs.get<number>(`best-${k}`, 0);
    const o = await ctx.ui.setup(
      [
        {
          key: 'mode',
          label: 'Mode',
          default: 'moves',
          options: [
            { value: 'moves', label: `🎯 ${MOVES} moves${best('moves') ? ` · ${best('moves')}` : ''}` },
            { value: 'timed', label: `⏱ ${TIME}s${best('timed') ? ` · ${best('timed')}` : ''}` },
            { value: 'zen', label: '🧘 Zen' },
          ],
        },
      ],
      'Gem Swap',
    );
    if (myGen !== gen) return;
    void begin(o.mode as Saved['mode']);
  }

  return {
    mount(container) {
      field = h('div', { class: 'gmfield' });
      field.addEventListener('pointerdown', onPointerDown);
      meter = h('div', { class: 'gmmeter' }, h('i'));
      const endBtn = h('button', { class: 'btn small ghost', onclick: () => !over && !busy && end() }, 'Finish');
      root = h('div', { class: 'gmroot lsplit' }, h('div', { class: 'fit' }, h('div', { class: 'sq' }, field)), h('div', { class: 'side' }, h('div', { class: 'game-bar bottom' }, meter, endBtn)));
      container.appendChild(root);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        ({ board: b, mode, score, left } = saved);
        c.nextId = saved.nextId;
        void render();
        startTimer();
        scheduleHint();
      } else void newGameFlow();
    },
    unmount() {
      gen++;
      window.clearInterval(timer);
      window.clearTimeout(idleHint);
      if (!busy) save();
    },
    restart() {
      void newGameFlow();
    },
    pause() {
      paused = true;
      if (!busy) save();
    },
    resume() {
      paused = false;
    },
  };
}
