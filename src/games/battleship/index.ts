import { h, clear } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { SIZE, FLEET, key, canPlace, randomFleet, emptyShots, fire, allSunk, isSunk, shipAt, aiShot, type Ship, type Shots, type Level } from './logic';
import './battleship.css';

interface PlayerState {
  ships: Ship[];
  /** Shots received on this player's waters. */
  shots: Shots;
  fired: number;
}
interface Saved {
  mode: 'ai' | 'pvp';
  level: Level;
  phase: 'place' | 'battle';
  placing: 0 | 1;
  turn: 0 | 1;
  players: [PlayerState, PlayerState];
}

const newPlayer = (): PlayerState => ({ ships: [], shots: emptyShots(), fired: 0 });

interface GridView {
  el: HTMLElement;
  cells: HTMLElement[];
  ships: HTMLElement;
}

function makeGrid(cls: string, onCell?: (r: number, c: number) => void): GridView {
  const el = h('div', { class: `bgrid ${cls}` });
  const cells: HTMLElement[] = [];
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      const cell = onCell
        ? h('button', { class: 'bcell', 'aria-label': `${'ABCDEFGHIJ'[r]}${c + 1}`, onclick: () => onCell(r, c) })
        : h('div', { class: 'bcell' });
      cells.push(cell);
      el.appendChild(cell);
    }
  const ships = h('div', { class: 'bships' });
  el.appendChild(ships);
  return { el, cells, ships };
}

function shipBox(s: Ship, cls = ''): HTMLElement {
  const el = h('div', { class: `bship ${cls}`, 'data-id': s.id });
  el.style.left = `${s.c * 10}%`;
  el.style.top = `${s.r * 10}%`;
  el.style.width = `${(s.horiz ? s.len : 1) * 10}%`;
  el.style.height = `${(s.horiz ? 1 : s.len) * 10}%`;
  return el;
}

function paintShots(g: GridView, shots: Shots, ships: Ship[] | null) {
  for (let i = 0; i < SIZE * SIZE; i++) {
    const v = shots[i];
    const cell = g.cells[i];
    const cls = v === 2 ? 'hit' : v === 1 ? 'miss' : '';
    if (cell.dataset.s !== cls) {
      cell.dataset.s = cls;
      cell.textContent = v === 2 ? '💥' : '';
    }
    if (ships && v === 2) {
      const s = shipAt(ships, Math.floor(i / SIZE), i % SIZE);
      cell.classList.toggle('sunk', !!s && isSunk(s, shots));
    }
  }
}

export function create(ctx: GameContext): Game {
  let st: Saved = { mode: 'ai', level: 'medium', phase: 'place', placing: 0, turn: 0, players: [newPlayer(), newPlayer()] };
  let gen = 0;
  let busy = false;
  let over = false;
  let root: HTMLElement;
  let cleanup: (() => void)[] = [];

  const label = (i: 0 | 1) => (st.mode === 'ai' ? (i === 0 ? 'You' : 'AI') : `Player ${i + 1}`);
  const save = () => !over && ctx.save(st);

  // ------------------------------------------------------------ placement
  function showPlacement() {
    clear(root);
    cleanup.forEach((f) => f());
    cleanup = [];
    const me = st.players[st.placing];
    let selected: { id: string; horiz: boolean } | null = null;
    let horizPref = true;
    const grid = makeGrid('place', (r, c) => onCellTap(r, c));
    const tray = h('div', { class: 'btray' });
    const readyBtn = h('button', { class: 'btn primary', onclick: () => done() }, '✓ Ready');
    const rotateBtn = h('button', { class: 'btn small', onclick: () => rotateSel() }, '⟳ Rotate');
    root.append(
      h('div', { class: 'game-bar small muted' }, st.mode === 'pvp' ? `${label(st.placing)}: place your fleet secretly` : 'Drag ships onto the grid · tap a ship to rotate'),
      h('div', { class: 'fit' }, h('div', { class: 'sq bwrap' }, grid.el)),
      tray,
      h(
        'div',
        { class: 'game-bar bottom' },
        rotateBtn,
        h('button', { class: 'btn small', onclick: () => { me.ships = randomFleet(); selected = null; ctx.sound('whoosh'); paint(); } }, '🎲 Random'),
        h('button', { class: 'btn small ghost', onclick: () => { me.ships = []; selected = null; paint(); } }, 'Clear'),
        readyBtn,
      ),
    );
    ctx.ui.setStatus(`${st.mode === 'pvp' ? label(st.placing) + ' · ' : ''}Place your fleet`);

    function paint() {
      clear(grid.ships);
      for (const s of me.ships) {
        const box = shipBox(s, selected?.id === s.id ? 'sel' : '');
        box.addEventListener('pointerdown', (e) => startDrag(e, s.id, s.horiz, s.horiz ? cellOf(e).c - s.c : cellOf(e).r - s.r, true));
        grid.ships.appendChild(box);
      }
      clear(tray);
      for (const f of FLEET) {
        if (me.ships.some((s) => s.id === f.id)) continue;
        const chip = h(
          'button',
          { class: `bchip${selected?.id === f.id ? ' sel' : ''}`, 'aria-label': `${f.name}, ${f.len} squares` },
          h('span', { class: 'bars' }, '▮'.repeat(f.len)),
          h('small', null, f.name),
        );
        chip.addEventListener('pointerdown', (e) => startDrag(e, f.id, selected?.id === f.id ? selected.horiz : horizPref, 0, false));
        tray.appendChild(chip);
      }
      if (!tray.childElementCount) tray.appendChild(h('div', { class: 'muted small' }, 'All ships placed — tap Ready!'));
      readyBtn.disabled = me.ships.length !== FLEET.length;
      rotateBtn.disabled = !selected && !me.ships.length;
    }

    function cellOf(e: PointerEvent) {
      const rect = grid.el.getBoundingClientRect();
      return { r: Math.floor(((e.clientY - rect.top) / rect.height) * SIZE), c: Math.floor(((e.clientX - rect.left) / rect.width) * SIZE) };
    }

    function tryPlace(id: string, horiz: boolean, r: number, c: number): boolean {
      const len = FLEET.find((f) => f.id === id)!.len;
      // Nudge back inside the grid if the ship would overhang.
      if (horiz) c = Math.min(Math.max(0, c), SIZE - len);
      else r = Math.min(Math.max(0, r), SIZE - len);
      r = Math.min(Math.max(0, r), SIZE - 1);
      c = Math.min(Math.max(0, c), SIZE - 1);
      const cand: Ship = { id, len, r, c, horiz };
      if (!canPlace(me.ships, cand)) return false;
      me.ships = [...me.ships.filter((s) => s.id !== id), cand];
      return true;
    }

    function onCellTap(r: number, c: number) {
      if (selected && !me.ships.some((s) => s.id === selected!.id)) {
        if (tryPlace(selected.id, selected.horiz, r, c)) {
          ctx.sound('place');
          ctx.vibrate(10);
          selected = null;
          // Auto-select the next unplaced ship for fast tapping.
          const next = FLEET.find((f) => !me.ships.some((s) => s.id === f.id));
          if (next) selected = { id: next.id, horiz: horizPref };
        } else {
          ctx.sound('error');
          grid.el.classList.remove('shake');
          void grid.el.offsetWidth;
          grid.el.classList.add('shake');
        }
        paint();
      } else if (!selected) {
        const next = FLEET.find((f) => !me.ships.some((s) => s.id === f.id));
        if (next) {
          selected = { id: next.id, horiz: horizPref };
          onCellTap(r, c);
        }
      }
    }

    function rotateSel() {
      if (selected && !me.ships.some((s) => s.id === selected!.id)) {
        selected.horiz = !selected.horiz;
        horizPref = selected.horiz;
        ctx.sound('tap');
        paint();
        return;
      }
      const target = me.ships.find((s) => s.id === selected?.id) ?? me.ships[me.ships.length - 1];
      if (target) rotatePlaced(target.id);
    }

    function rotatePlaced(id: string) {
      const s = me.ships.find((x) => x.id === id)!;
      if (tryPlace(id, !s.horiz, s.r, s.c)) {
        ctx.sound('tap');
        selected = { id, horiz: !s.horiz };
      } else {
        ctx.sound('error');
        ctx.ui.toast('No room to rotate here');
      }
      paint();
    }

    function startDrag(e: PointerEvent, id: string, horiz: boolean, grab: number, fromBoard: boolean) {
      e.preventDefault();
      const target = e.currentTarget as HTMLElement;
      target.setPointerCapture?.(e.pointerId);
      const sx = e.clientX;
      const sy = e.clientY;
      let dragging = false;
      let ghost: HTMLElement | null = null;
      const len = FLEET.find((f) => f.id === id)!.len;
      grab = Math.max(0, Math.min(len - 1, grab));
      const anchor = (ev: PointerEvent) => {
        const { r, c } = cellOf(ev);
        return horiz ? { r, c: c - grab } : { r: r - grab, c };
      };
      const move = (ev: PointerEvent) => {
        if (!dragging && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) {
          dragging = true;
          if (fromBoard) target.classList.add('lifted');
        }
        if (!dragging) return;
        const a = anchor(ev);
        const rr = horiz ? a.r : Math.min(Math.max(0, a.r), SIZE - len);
        const cc = horiz ? Math.min(Math.max(0, a.c), SIZE - len) : a.c;
        ghost?.remove();
        const inside = a.r >= -1 && a.r <= SIZE && cc >= -1 && cc <= SIZE;
        if (!inside || rr < 0 || rr >= SIZE || cc < 0 || cc >= SIZE) return;
        const cand: Ship = { id, len, r: rr, c: cc, horiz };
        ghost = shipBox(cand, canPlace(me.ships, cand) ? 'ghost' : 'ghost bad');
        grid.ships.appendChild(ghost);
      };
      const up = (ev: PointerEvent) => {
        target.removeEventListener('pointermove', move);
        target.removeEventListener('pointerup', up);
        target.removeEventListener('pointercancel', up);
        ghost?.remove();
        target.classList.remove('lifted');
        if (!dragging) {
          // A tap.
          if (fromBoard) rotatePlaced(id);
          else {
            selected = { id, horiz };
            ctx.sound('tap');
            paint();
          }
          return;
        }
        const a = anchor(ev);
        if (tryPlace(id, horiz, a.r, a.c)) {
          ctx.sound('place');
          ctx.vibrate(10);
          selected = null;
        } else ctx.sound('error');
        paint();
      };
      target.addEventListener('pointermove', move);
      target.addEventListener('pointerup', up);
      target.addEventListener('pointercancel', up);
    }

    async function done() {
      if (me.ships.length !== FLEET.length) return;
      ctx.sound('ding');
      const myGen = gen;
      if (st.mode === 'pvp' && st.placing === 0) {
        st.placing = 1;
        save();
        await ctx.ui.handover('Player 2', 'Player 2 places their fleet next. No peeking, Player 1!');
        if (myGen !== gen) return;
        showPlacement();
        return;
      }
      if (st.mode === 'ai') st.players[1].ships = randomFleet();
      st.phase = 'battle';
      st.turn = 0;
      save();
      if (st.mode === 'pvp') {
        await ctx.ui.handover('Player 1', 'Battle stations! Player 1 fires first.');
        if (myGen !== gen) return;
      }
      showBattle();
    }

    paint();
  }

  // ------------------------------------------------------------ battle
  let enemyGrid: GridView;
  let myGrid: GridView;
  let fleetEl: HTMLElement;
  let enemyFleetEl: HTMLElement;

  function showBattle() {
    clear(root);
    cleanup.forEach((f) => f());
    cleanup = [];
    enemyGrid = makeGrid('enemy', (r, c) => void onFire(r, c));
    myGrid = makeGrid('mine');
    fleetEl = h('div', { class: 'bfleet' });
    enemyFleetEl = h('div', { class: 'bfleet row' });
    root.append(
      h('div', { class: 'game-bar bhead' }, h('span', { class: 'muted small' }, 'Enemy fleet:'), enemyFleetEl),
      h('div', { class: 'fit' }, h('div', { class: 'sq bwrap' }, enemyGrid.el)),
      h('div', { class: 'bbottom' }, h('div', { class: 'bmini' }, myGrid.el), h('div', { class: 'bside' }, h('div', { class: 'muted small' }, 'Your fleet'), fleetEl)),
    );
    renderBattle();
  }

  function fleetStatus(el: HTMLElement, p: PlayerState) {
    clear(el);
    for (const f of FLEET) {
      const s = p.ships.find((x) => x.id === f.id);
      const sunk = s ? isSunk(s, p.shots) : false;
      el.appendChild(h('span', { class: `bfs${sunk ? ' sunk' : ''}`, title: f.name }, '▮'.repeat(f.len)));
    }
  }

  function renderBattle(reveal = false) {
    const me = st.players[st.turn];
    const foe = st.players[st.turn === 0 ? 1 : 0];
    paintShots(enemyGrid, foe.shots, foe.ships);
    clear(enemyGrid.ships);
    for (const s of foe.ships) if (reveal || isSunk(s, foe.shots)) enemyGrid.ships.appendChild(shipBox(s, isSunk(s, foe.shots) ? 'sunk' : 'revealed'));
    clear(myGrid.ships);
    for (const s of me.ships) myGrid.ships.appendChild(shipBox(s, isSunk(s, me.shots) ? 'sunk' : ''));
    paintShots(myGrid, me.shots, me.ships);
    fleetStatus(fleetEl, me);
    fleetStatus(enemyFleetEl, foe);
    enemyGrid.el.classList.toggle('locked', busy || over);
    if (!over) ctx.ui.setStatus(busy ? (st.mode === 'ai' ? 'Enemy is aiming…' : 'Shot fired!') : `${st.mode === 'pvp' ? label(st.turn) + ': ' : ''}Fire at enemy waters`);
  }

  async function onFire(r: number, c: number) {
    if (busy || over || st.phase !== 'battle') return;
    const myGen = gen;
    const shooter = st.turn;
    const foe = st.players[shooter === 0 ? 1 : 0];
    const res = fire(foe.ships, foe.shots, r, c);
    if (res.result === 'repeat') {
      ctx.sound('error');
      return;
    }
    st.players[shooter].fired++;
    busy = true;
    announce(res.result, res.ship, true);
    const cell = enemyGrid.cells[key(r, c)];
    renderBattle();
    cell.classList.add('pop-in');
    if (allSunk(foe.ships, foe.shots)) return end(shooter);
    save();
    await wait(st.mode === 'ai' ? 650 : 1300);
    if (myGen !== gen) return;
    if (st.mode === 'ai') {
      await aiTurn();
      if (myGen !== gen || over) return;
      busy = false;
      renderBattle();
    } else {
      st.turn = shooter === 0 ? 1 : 0;
      busy = false;
      save();
      await ctx.ui.handover(label(st.turn));
      if (myGen !== gen) return;
      renderBattle();
    }
  }

  async function aiTurn() {
    const me = st.players[0];
    const sunk = me.ships.filter((s) => isSunk(s, me.shots));
    const [r, c] = aiShot(me.shots, sunk, st.level);
    const res = fire(me.ships, me.shots, r, c);
    st.players[1].fired++;
    announce(res.result, res.ship, false);
    renderBattle();
    myGrid.cells[key(r, c)].classList.add('pop-in');
    if (allSunk(me.ships, me.shots)) {
      end(1);
      return;
    }
    save();
    await wait(450);
  }

  function announce(result: string, ship: Ship | undefined, mine: boolean) {
    const name = FLEET.find((f) => f.id === ship?.id)?.name ?? '';
    if (result === 'miss') {
      ctx.sound('miss');
      ctx.ui.toast(mine ? 'Miss' : 'Enemy missed', 700);
    } else if (result === 'hit') {
      ctx.sound('hit');
      ctx.vibrate(mine ? 30 : [20, 30, 20]);
      ctx.ui.toast(mine ? 'Hit! 💥' : 'You were hit! 💥', 800);
    } else {
      ctx.sound('sink');
      ctx.vibrate([60, 40, 60]);
      ctx.ui.toast(mine ? `You sank their ${name}! 🔥` : `Your ${name} was sunk! 🌊`, 1400);
    }
  }

  function end(winner: 0 | 1) {
    over = true;
    busy = false;
    renderBattle(true);
    const shots = st.players[winner].fired;
    let title: string;
    let outcome: 'win' | 'loss' | undefined;
    if (st.mode === 'ai') {
      outcome = winner === 0 ? 'win' : 'loss';
      title = winner === 0 ? 'Victory! 🎉' : 'Your fleet is sunk 🌊';
    } else title = `${label(winner)} wins! 🎉`;
    ctx.reportEnd({ outcome });
    ctx.sound(outcome === 'loss' ? 'lose' : 'win');
    ctx.ui.setStatus(title);
    setTimeout(() => void ctx.ui.gameOver(title, `${label(winner)} won in <b>${shots}</b> shots (${Math.round((17 / shots) * 100)}% accuracy).`), 900);
  }

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  async function newGame() {
    gen++;
    const myGen = gen;
    over = false;
    busy = false;
    st = { mode: 'ai', level: 'medium', phase: 'place', placing: 0, turn: 0, players: [newPlayer(), newPlayer()] };
    clear(root);
    const o = await ctx.ui.setup([
      { key: 'mode', label: 'Opponent', default: 'ai', options: [{ value: 'ai', label: '🤖 Computer' }, { value: 'pvp', label: '👥 Pass & play' }] },
      { key: 'level', label: 'Difficulty', default: 'medium', showIf: (v) => v.mode === 'ai', options: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
    ]);
    if (myGen !== gen) return;
    st.mode = o.mode as Saved['mode'];
    st.level = o.level as Level;
    if (st.mode === 'pvp') {
      await ctx.ui.handover('Player 1', 'Player 1 places their fleet first.');
      if (myGen !== gen) return;
    }
    showPlacement();
  }

  return {
    mount(container) {
      root = h('div', { class: 'bship-root' });
      container.appendChild(root);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        st = saved;
        const myGen = gen;
        const go = () => (st.phase === 'place' ? showPlacement() : showBattle());
        if (st.mode === 'pvp') void ctx.ui.handover(label(st.phase === 'place' ? st.placing : st.turn)).then(() => myGen === gen && go());
        else go();
      } else void newGame();
    },
    unmount() {
      gen++;
      cleanup.forEach((f) => f());
    },
    restart() {
      void newGame();
    },
  };
}
