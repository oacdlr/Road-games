import { h, clear } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { delay } from '../../core/twoPlayer';
import { newLudo, roll, movable, moveToken, endTurn, aiPick, tokenCell, TRACK, HOME_COL, SAFE, START, COLORS, FINISH, type LState } from './logic';
import './ludo.css';

const NAMES = ['Red', 'Green', 'Yellow', 'Blue'];
const DICE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

export function create(ctx: GameContext): Game {
  let s: LState | null = null;
  let gen = 0;
  let busy = false;
  let board: HTMLElement;
  let tokenLayer: HTMLElement;
  let rollBtn: HTMLButtonElement;
  let diceEl: HTMLElement;
  let seatsEl: HTMLElement;
  const tokenEls: HTMLElement[][] = [[], [], [], []];
  let anim: { color: number; t: number; p: number } | null = null;

  const color = () => s!.seats[s!.turn];
  const isHuman = () => s!.kinds[s!.turn] === 'human';
  const label = (c: number) => {
    const seat = s!.seats.indexOf(c);
    const human = s!.kinds[seat] === 'human';
    const humans = s!.kinds.filter((k) => k === 'human').length;
    return human && humans === 1 ? 'You' : `${NAMES[c]}${human ? '' : ' 🤖'}`;
  };
  const save = () => s && s.winner === null && ctx.save(s);

  function buildBoard() {
    clear(board);
    const grid = h('div', { class: 'lgrid' });
    const cellCls = new Map<string, string>();
    TRACK.forEach(([r, c], i) => {
      let cls = 'lc track';
      const startOf = START.indexOf(i);
      if (startOf >= 0) cls += ` start c${startOf}`;
      if (SAFE.has(i) && startOf < 0) cls += ' safe';
      cellCls.set(`${r},${c}`, cls);
    });
    HOME_COL.forEach((col, colr) => col.forEach(([r, c]) => cellCls.set(`${r},${c}`, `lc home c${colr}`)));
    for (let r = 0; r < 15; r++)
      for (let c = 0; c < 15; c++) {
        const cls = cellCls.get(`${r},${c}`);
        if (cls) grid.appendChild(h('div', { class: cls, style: `grid-area:${r + 1}/${c + 1}` }));
      }
    [[0, 0, 0], [1, 0, 9], [2, 9, 9], [3, 9, 0]].forEach(([col, r, c]) => {
      grid.appendChild(h('div', { class: `lbase c${col}`, style: `grid-area:${r + 1}/${c + 1}/span 6/span 6` }, h('div', { class: 'lbase-in' }, [0, 1, 2, 3].map(() => h('i')))));
    });
    grid.appendChild(h('div', { class: 'lcenter', style: 'grid-area:7/7/span 3/span 3' }));
    tokenLayer = h('div', { class: 'ltokens' });
    for (let col = 0; col < 4; col++) {
      tokenEls[col] = [0, 1, 2, 3].map((t) => {
        const el = h('button', { class: `ltok c${col}`, 'aria-label': `${NAMES[col]} token ${t + 1}`, onclick: (e: Event) => { e.stopPropagation(); onToken(col, t); } });
        tokenLayer.appendChild(el);
        return el;
      });
    }
    board.append(grid, tokenLayer);
    // Forgiving taps: tapping near a movable token picks it.
    board.addEventListener('click', (e) => onBoardTap(e as MouseEvent));
  }

  function renderTokens() {
    if (!s) return;
    const groups = new Map<string, { col: number; t: number }[]>();
    for (let col = 0; col < 4; col++) {
      const inPlay = s.seats.includes(col);
      for (let t = 0; t < 4; t++) {
        const el = tokenEls[col][t];
        el.hidden = !inPlay;
        if (!inPlay) continue;
        const p = anim && anim.color === col && anim.t === t ? anim.p : s.tokens[col][t];
        const [r, c] = tokenCell(col, t, p);
        const key = `${r},${c}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push({ col, t });
      }
    }
    const legal = new Set(!busy && s.dice && isHuman() ? movable(s, color(), s.dice).map((t) => `${color()}-${t}`) : []);
    for (const [key, list] of groups) {
      const [r, c] = key.split(',').map(Number);
      list.forEach(({ col, t }, i) => {
        const el = tokenEls[col][t];
        const n = list.length;
        const off = n > 1 ? (i - (n - 1) / 2) * 0.28 : 0;
        el.style.left = `${((c + off) / 15) * 100}%`;
        el.style.top = `${((r + (n > 1 ? off * 0.4 : 0)) / 15) * 100}%`;
        el.style.setProperty('--sc', n > 1 ? '0.75' : '1');
        el.classList.toggle('legal', legal.has(`${col}-${t}`));
        el.classList.toggle('home', s!.tokens[col][t] === FINISH);
      });
    }
  }

  function render() {
    if (!s) return;
    renderTokens();
    clear(seatsEl);
    s.seats.forEach((c, i) => {
      const home = s!.tokens[c].filter((p) => p === FINISH).length;
      seatsEl.appendChild(h('span', { class: `pill lseat c${c}${i === s!.turn && s!.winner === null ? ' on' : ''}` }, `${label(c)} ${'●'.repeat(home)}${'○'.repeat(4 - home)}`));
    });
    const c = color();
    rollBtn.className = `btn big lroll c${c}`;
    rollBtn.disabled = busy || !isHuman() || s.dice !== null || s.winner !== null;
    rollBtn.textContent = isHuman() ? (s.dice ? 'Pick a token' : `🎲 Roll (${label(c)})`) : `${label(c)} is playing…`;
    diceEl.textContent = s.dice ? DICE[s.dice] : '🎲';
    diceEl.className = `ldice c${c}`;
    if (s.winner === null) ctx.ui.setStatus(`${label(c)}${label(c) === 'You' ? 'r' : '’s'} turn${s.dice ? ` · rolled ${s.dice}` : ''}`);
  }

  async function doRoll() {
    if (!s || s.dice !== null || busy) return;
    const myGen = gen;
    busy = true;
    // Short tumble animation.
    for (let i = 0; i < 6; i++) {
      diceEl.textContent = DICE[1 + Math.floor(Math.random() * 6)];
      diceEl.classList.add('spin');
      await delay(55);
      if (myGen !== gen) return;
    }
    diceEl.classList.remove('spin');
    const d = roll(s);
    ctx.sound('tap');
    ctx.vibrate(15);
    busy = false;
    if (s.sixes >= 3) {
      ctx.ui.toast('Three 6s — turn over!');
      render();
      await delay(700);
      if (myGen !== gen) return;
      endTurn(s, false);
      return next();
    }
    const opts = movable(s, color(), d);
    render();
    if (!opts.length) {
      ctx.ui.toast(`Rolled ${d} — no moves`, 900);
      await delay(800);
      if (myGen !== gen) return;
      endTurn(s, d === 6);
      return next();
    }
    if (!isHuman()) {
      await delay(350);
      if (myGen !== gen) return;
      return doMove(aiPick(s, color(), d));
    }
    if (opts.length === 1 || new Set(opts.map((t) => s!.tokens[color()][t])).size === 1) {
      await delay(300);
      if (myGen !== gen) return;
      return doMove(opts[0]);
    }
    save();
  }

  async function doMove(t: number) {
    if (!s || s.dice === null) return;
    const myGen = gen;
    const c = color();
    const d = s.dice;
    busy = true;
    const from = s.tokens[c][t];
    // Hop animation.
    const target = from === -1 ? 0 : from + d;
    for (let p = from === -1 ? 0 : from + 1; p <= target; p++) {
      anim = { color: c, t, p };
      renderTokens();
      ctx.sound('tap');
      await delay(110);
      if (myGen !== gen) return;
    }
    anim = null;
    const res = moveToken(s, c, t, d);
    busy = false;
    if (res.captured.length) {
      ctx.sound('capture');
      ctx.vibrate([30, 40, 30]);
      ctx.ui.toast(`${label(c)} captured ${res.captured.map((x) => label(x.color)).join(', ')}!`, 1200);
    } else if (res.finished) {
      ctx.sound('ding');
      ctx.ui.toast('Token home! 🏠', 1000);
    }
    if (s.winner !== null) {
      render();
      return finish();
    }
    endTurn(s, res.extraTurn);
    if (res.extraTurn && s.dice === null && s.seats[s.turn] === c) ctx.ui.toast(res.captured.length ? 'Capture bonus — roll again!' : d === 6 ? 'Rolled a 6 — roll again!' : 'Roll again!', 900);
    next();
  }

  function next() {
    if (!s) return;
    save();
    render();
    if (!isHuman() && s.winner === null) {
      const myGen = gen;
      setTimeout(() => myGen === gen && void doRoll(), 500);
    }
  }

  function finish() {
    if (!s) return;
    const w = s.winner!;
    const wSeat = s.seats.indexOf(w);
    const humans = s.kinds.filter((k) => k === 'human').length;
    let outcome: 'win' | 'loss' | undefined;
    if (humans === 1) outcome = s.kinds[wSeat] === 'human' ? 'win' : 'loss';
    ctx.reportEnd({ outcome });
    ctx.sound(outcome === 'loss' ? 'lose' : 'win');
    ctx.vibrate([40, 60, 40]);
    const title = outcome === 'win' ? 'You win! 🎉' : `${label(w)} wins! ${outcome === 'loss' ? '' : '🎉'}`;
    ctx.ui.setStatus(title);
    setTimeout(() => void ctx.ui.gameOver(title, 'All four tokens made it home.'), 700);
  }

  function onToken(col: number, t: number) {
    if (!s || busy || !isHuman() || s.dice === null || col !== color()) return;
    if (!movable(s, col, s.dice).includes(t)) {
      ctx.sound('error');
      return;
    }
    void doMove(t);
  }

  function onBoardTap(e: MouseEvent) {
    if (!s || busy || !isHuman() || s.dice === null) return;
    const rect = board.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 15;
    const y = ((e.clientY - rect.top) / rect.height) * 15;
    let best = -1;
    let bestD = 2.2;
    for (const t of movable(s, color(), s.dice)) {
      const [r, c] = tokenCell(color(), t, s.tokens[color()][t]);
      const d = Math.hypot(r - y, c - x);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    if (best >= 0) void doMove(best);
  }

  async function newGame() {
    gen++;
    const myGen = gen;
    busy = false;
    anim = null;
    const o = await ctx.ui.setup([
      { key: 'players', label: 'Players', default: '4', options: [{ value: '2', label: '2' }, { value: '3', label: '3' }, { value: '4', label: '4' }] },
      { key: 'humans', label: 'Who plays', default: '1', options: [{ value: '1', label: '🙋 Me vs 🤖' }, { value: '2', label: '👥 2 people + 🤖' }, { value: 'all', label: '👥 All people' }] },
      { key: 'level', label: 'Computer', default: 'medium', showIf: (v) => v.humans !== 'all', options: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
    ]);
    if (myGen !== gen) return;
    const n = Number(o.players);
    const humans = o.humans === 'all' ? n : Math.min(n, Number(o.humans));
    const kinds = Array.from({ length: n }, (_, i) => (i < humans ? 'human' : 'ai') as 'human' | 'ai');
    s = newLudo(n, kinds, o.level);
    save();
    render();
    next();
  }

  return {
    mount(container) {
      board = h('div', { class: 'lboard sq' });
      seatsEl = h('div', { class: 'game-bar lseats' });
      diceEl = h('div', { class: 'ldice' }, '🎲');
      rollBtn = h('button', { class: 'btn big lroll', onclick: () => void doRoll() }, '🎲 Roll');
      buildBoard();
      container.appendChild(
        h(
          'div',
          { class: 'lsplit' },
          h('div', { class: 'side' }, seatsEl),
          h('div', { class: 'fit' }, board),
          h('div', { class: 'side' }, h('div', { class: 'game-bar bottom' }, diceEl, rollBtn)),
        ),
      );
      void COLORS;
      const saved = ctx.resume ? ctx.loadSave<LState>() : null;
      if (saved) {
        s = saved;
        render();
        if (s.dice !== null && !isHuman()) {
          s.dice = null;
        }
        next();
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
