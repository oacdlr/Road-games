import { Chess, type Move, type Square } from 'chess.js';
import { h, clear } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { gameResult, capturedPieces } from './rules';
import { searchBest, LEVELS, type EngineMove } from './engine';
import './chess.css';

type Color = 'w' | 'b';
interface Saved {
  pgn: string;
  mode: 'ai' | 'pvp';
  level: string;
  human: Color;
  autoFlip: boolean;
  flipped: boolean;
}

const GLYPH: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const FILES = 'abcdefgh';

export function create(ctx: GameContext): Game {
  let chess = new Chess();
  let mode: Saved['mode'] = 'ai';
  let level = 'medium';
  let human: Color = 'w';
  let autoFlip = true;
  let flipped = false;
  let selected: Square | null = null;
  let targets: Move[] = [];
  let thinking = false;
  let gen = 0; // bumps on restart/undo so stale AI replies are ignored
  let over = false;

  let worker: Worker | null = null;
  let reqId = 0;
  const pending = new Map<number, (m: EngineMove | null) => void>();

  let root: HTMLElement;
  let boardEl: HTMLElement;
  let topInfo: HTMLElement;
  let bottomInfo: HTMLElement;
  let undoBtn: HTMLButtonElement;
  const squares = new Map<Square, HTMLButtonElement>();

  function getWorker(): Worker | null {
    if (worker) return worker;
    try {
      worker = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<{ id: number; move: EngineMove | null }>) => {
        pending.get(e.data.id)?.(e.data.move);
        pending.delete(e.data.id);
      };
      worker.onerror = () => {
        worker?.terminate();
        worker = null;
      };
    } catch {
      worker = null;
    }
    return worker;
  }

  function askEngine(fen: string): Promise<EngineMove | null> {
    const w = getWorker();
    if (!w) return new Promise((r) => setTimeout(() => r(searchBest(fen, LEVELS[level])), 30));
    const id = ++reqId;
    return new Promise((resolve) => {
      pending.set(id, resolve);
      w.postMessage({ id, fen, level });
    });
  }

  const bottomColor = (): Color => {
    const base: Color = mode === 'ai' ? human : autoFlip ? chess.turn() : 'w';
    return flipped ? (base === 'w' ? 'b' : 'w') : base;
  };

  function save() {
    if (over) return;
    ctx.save({ pgn: chess.pgn(), mode, level, human, autoFlip, flipped } satisfies Saved);
  }

  function buildBoard() {
    clear(boardEl);
    squares.clear();
    const bottom = bottomColor();
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const rank = bottom === 'w' ? 8 - row : row + 1;
        const file = bottom === 'w' ? col : 7 - col;
        const sq = `${FILES[file]}${rank}` as Square;
        const light = (file + rank) % 2 === 1;
        const btn = h('button', { class: `csq ${light ? 'light' : 'dark'}`, 'aria-label': sq, onclick: () => onSquare(sq) });
        if (col === 0) btn.appendChild(h('span', { class: 'coord r' }, String(rank)));
        if (row === 7) btn.appendChild(h('span', { class: 'coord f' }, FILES[file]));
        btn.appendChild(h('span', { class: 'pc' }));
        squares.set(sq, btn);
        boardEl.appendChild(btn);
      }
    }
  }

  let builtFor: Color | null = null;

  function render() {
    if (builtFor !== bottomColor()) {
      builtFor = bottomColor();
      buildBoard();
    }
    const last = chess.history({ verbose: true }).at(-1);
    const checkSq = chess.inCheck()
      ? (chess.board().flat().find((p) => p && p.type === 'k' && p.color === chess.turn())?.square ?? null)
      : null;
    const targetMap = new Map(targets.map((m) => [m.to, m]));
    for (const [sq, btn] of squares) {
      const p = chess.get(sq);
      const pc = btn.querySelector('.pc') as HTMLElement;
      const glyph = p ? GLYPH[p.type] + '\uFE0E' : '';
      if (pc.textContent !== glyph || pc.dataset.c !== (p?.color ?? '')) {
        pc.textContent = glyph;
        pc.dataset.c = p?.color ?? '';
        if (last && last.to === sq) pc.classList.add('pop-in');
        else pc.classList.remove('pop-in');
      }
      btn.classList.toggle('sel', sq === selected);
      btn.classList.toggle('last', !!last && (last.from === sq || last.to === sq));
      btn.classList.toggle('check', sq === checkSq);
      const t = targetMap.get(sq);
      btn.classList.toggle('target', !!t && !t.captured);
      btn.classList.toggle('capture', !!t && !!t.captured);
    }
    renderInfo();
    const res = gameResult(chess);
    if (res.over) ctx.ui.setStatus(res.winner ? `Checkmate · ${res.winner === 'w' ? 'White' : 'Black'} wins` : `Draw · ${res.reason}`);
    else if (thinking) ctx.ui.setStatus('AI is thinking…');
    else {
      const who = chess.turn() === 'w' ? 'White' : 'Black';
      const you = mode === 'ai' ? (chess.turn() === human ? 'Your move' : `${who} to move`) : `${who} to move`;
      ctx.ui.setStatus(`${you}${chess.inCheck() ? ' · Check!' : ''}`);
    }
    undoBtn.disabled = thinking || chess.history().length === 0 || (mode === 'ai' && chess.history().length < (human === 'w' ? 1 : 2));
  }

  function renderInfo() {
    const cap = capturedPieces(chess);
    const bottom = bottomColor();
    const top: Color = bottom === 'w' ? 'b' : 'w';
    const label = (c: Color) => {
      const name = c === 'w' ? 'White' : 'Black';
      if (mode === 'ai') return c === human ? `You (${name})` : `🤖 AI · ${level}`;
      return name;
    };
    const fill = (el: HTMLElement, c: Color) => {
      clear(el);
      const lead = c === 'w' ? cap.diff : -cap.diff;
      el.classList.toggle('on', chess.turn() === c && !over);
      el.append(
        h('span', { class: `dot ${c}` }),
        h('b', null, label(c)),
        h('span', { class: 'caps' }, cap[c].map((t) => GLYPH[t] + '\uFE0E').join('')),
        lead > 0 ? h('span', { class: 'lead' }, `+${lead}`) : '',
      );
    };
    fill(topInfo, top);
    fill(bottomInfo, bottom);
  }

  function onSquare(sq: Square) {
    if (over || thinking) return;
    if (mode === 'ai' && chess.turn() !== human) return;
    const t = targets.filter((m) => m.to === sq);
    if (selected && t.length) {
      void doHumanMove(t);
      return;
    }
    const p = chess.get(sq);
    if (p && p.color === chess.turn()) {
      selected = sq;
      targets = chess.moves({ square: sq, verbose: true });
      ctx.sound('tap');
    } else {
      if (selected) ctx.sound('error');
      selected = null;
      targets = [];
    }
    render();
  }

  async function doHumanMove(options: Move[]) {
    let mv = options[0];
    if (options.length > 1 && options[0].promotion) {
      const myGen = gen;
      const c = chess.turn();
      const choice = await ctx.ui.overlay({
        title: 'Promote to',
        buttons: (['q', 'r', 'b', 'n'] as const).map((p) => ({ label: `${GLYPH[p]}\uFE0E ${{ q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[p]}`, value: p, kind: p === 'q' ? 'primary' : 'ghost' })),
      });
      if (myGen !== gen || chess.turn() !== c) return;
      mv = options.find((m) => m.promotion === choice) ?? options[0];
    }
    applyMove({ from: mv.from, to: mv.to, promotion: mv.promotion });
  }

  function applyMove(m: { from: string; to: string; promotion?: string }) {
    let made: Move;
    try {
      made = chess.move(m);
    } catch {
      return;
    }
    selected = null;
    targets = [];
    ctx.sound(made.captured ? 'capture' : 'move');
    if (made.captured) ctx.vibrate(20);
    if (chess.inCheck()) ctx.vibrate([20, 40, 20]);
    save();
    render();
    if (checkEnd()) return;
    if (mode === 'ai' && chess.turn() !== human) void aiTurn();
  }

  async function aiTurn() {
    const myGen = gen;
    thinking = true;
    render();
    const started = performance.now();
    const move = await askEngine(chess.fen());
    // Small minimum delay so instant replies don't feel jarring.
    const wait = 350 - (performance.now() - started);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (myGen !== gen) return;
    thinking = false;
    if (move) applyMove(move);
    else render();
  }

  function checkEnd(): boolean {
    const res = gameResult(chess);
    if (!res.over) return false;
    over = true;
    render();
    let title: string;
    let outcome: 'win' | 'loss' | 'draw' | undefined;
    if (!res.winner) {
      title = 'Draw';
      outcome = mode === 'ai' ? 'draw' : undefined;
    } else if (mode === 'ai') {
      outcome = res.winner === human ? 'win' : 'loss';
      title = outcome === 'win' ? 'You win! 🎉' : 'AI wins';
    } else {
      title = `${res.winner === 'w' ? 'White' : 'Black'} wins! 🎉`;
    }
    ctx.reportEnd({ outcome });
    ctx.sound(outcome === 'loss' ? 'lose' : 'win');
    ctx.vibrate([30, 50, 30]);
    void ctx.ui.gameOver(title, `By ${res.reason} after ${Math.ceil(chess.history().length / 2)} moves.`);
    return true;
  }

  function undo() {
    if (thinking || over) return;
    gen++;
    if (mode === 'ai') {
      // Undo back to the human's previous turn.
      chess.undo();
      while (chess.history().length && chess.turn() !== human) chess.undo();
    } else {
      chess.undo();
    }
    selected = null;
    targets = [];
    ctx.sound('whoosh');
    save();
    render();
  }

  async function newGame() {
    gen++;
    thinking = false;
    over = false;
    selected = null;
    targets = [];
    chess = new Chess();
    flipped = false;
    render();
    const myGen = gen;
    const opts = await ctx.ui.setup([
      { key: 'mode', label: 'Opponent', default: 'ai', options: [{ value: 'ai', label: '🤖 Computer' }, { value: 'pvp', label: '👥 Pass & play' }] },
      { key: 'level', label: 'Difficulty', default: 'medium', showIf: (v) => v.mode === 'ai', options: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
      { key: 'color', label: 'You play', default: 'w', showIf: (v) => v.mode === 'ai', options: [{ value: 'w', label: '♔ White' }, { value: 'b', label: '♚ Black' }, { value: 'r', label: '🎲 Random' }] },
      { key: 'flip', label: 'Board', default: 'auto', showIf: (v) => v.mode === 'pvp', options: [{ value: 'auto', label: 'Turns each move' }, { value: 'fixed', label: 'Fixed' }] },
    ]);
    if (myGen !== gen) return;
    mode = opts.mode as Saved['mode'];
    level = opts.level;
    human = opts.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : (opts.color as Color);
    autoFlip = opts.flip !== 'fixed';
    save();
    render();
    if (mode === 'ai' && human === 'b') void aiTurn();
  }

  return {
    mount(container) {
      root = h('div', { class: 'chess lsplit' });
      boardEl = h('div', { class: 'cboard sq' });
      topInfo = h('div', { class: 'pill cinfo' });
      bottomInfo = h('div', { class: 'pill cinfo' });
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      root.append(
        h('div', { class: 'side' }, h('div', { class: 'game-bar' }, topInfo)),
        h('div', { class: 'fit' }, boardEl),
        h(
          'div',
          { class: 'side' },
          h('div', { class: 'game-bar' }, bottomInfo),
          h(
            'div',
            { class: 'game-bar bottom' },
            undoBtn,
            h('button', { class: 'btn small', onclick: () => { flipped = !flipped; render(); save(); } }, '⇅ Flip'),
          ),
        ),
      );
      container.appendChild(root);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        try {
          chess.loadPgn(saved.pgn);
          ({ mode, level, human, autoFlip, flipped } = saved);
          render();
          if (!checkEnd() && mode === 'ai' && chess.turn() !== human) void aiTurn();
          return;
        } catch {
          chess = new Chess();
        }
      }
      void newGame();
    },
    unmount() {
      gen++;
      worker?.terminate();
      worker = null;
    },
    restart() {
      void newGame();
    },
  };
}
