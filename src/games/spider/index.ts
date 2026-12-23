import { h, clear } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { Stopwatch } from '../../core/timer';
import { formatTime } from '../../core/stats';
import { cardEl, cardGesture, zoneAt, SUIT_SYMBOLS } from '../../core/cards';
import { deal, canMove, move, canDeal, dealRow, autoDest, isRun, isWon, hint, type SpState } from './logic';
import './spider.css';

interface Saved {
  s: SpState;
  history: SpState[];
  time: number;
}

export function create(ctx: GameContext): Game {
  let s: SpState = deal(1, Math.random);
  let history: SpState[] = [];
  let over = false;
  let gen = 0;
  const clock = new Stopwatch();
  let tickTimer: number | undefined;
  let root: HTMLElement;
  let topRow: HTMLElement;
  let tableau: HTMLElement;
  let undoBtn: HTMLButtonElement;
  let ro: ResizeObserver | null = null;
  let colEls: HTMLElement[] = [];
  let ch = 50;
  let hinted: { from: number; k: number; to: number } | null = null;

  const save = () => !over && ctx.save({ s, history: history.slice(-40), time: clock.seconds } satisfies Saved);
  const status = () => !over && ctx.ui.setStatus(`Score ${s.score} · ${s.moves} moves · ${formatTime(clock.seconds)}`);

  function measure() {
    const w = root.clientWidth;
    const gap = 3;
    let cw = Math.min(70, Math.floor((w - gap * 11) / 10));
    ch = Math.round(cw * 1.42);
    const maxCh = root.clientHeight / 5;
    if (ch > maxCh) {
      ch = Math.floor(maxCh);
      cw = Math.round(ch / 1.42);
    }
    root.style.setProperty('--cw', `${cw}px`);
    root.style.setProperty('--ch', `${ch}px`);
  }

  function render() {
    measure();
    clear(topRow);
    const deals = s.stock.length / 10;
    const stock = h('button', { class: 'spstock', 'aria-label': `Deal a new row (${deals} left)`, onclick: onDeal, disabled: !deals || over });
    for (let i = 0; i < Math.min(deals, 5); i++) stock.appendChild(h('div', { class: 'pc back', style: `left:${i * 6}px` }));
    if (!deals) stock.appendChild(h('div', { class: 'pslot' }, '∅'));
    const done = h('div', { class: 'spdone' });
    for (let i = 0; i < 8; i++) {
      const suit = s.done[i];
      done.appendChild(suit != null ? h('span', { class: `spsuit${suit === 1 || suit === 2 ? ' red' : ''}` }, SUIT_SYMBOLS[suit]) : h('span', { class: 'spsuit empty' }, '·'));
    }
    topRow.append(stock, h('small', { class: 'muted' }, deals ? `${deals} deal${deals > 1 ? 's' : ''} left` : 'no deals left'), done);
    clear(tableau);
    colEls = [];
    const availH = tableau.clientHeight - 4;
    s.cols.forEach((col, i) => {
      const colEl = h('div', { class: 'spcol' });
      const downs = col.filter((x) => !x.up).length;
      const ups = col.length - downs;
      const downStep = Math.min(ch * 0.14, 10);
      const upStep = ups > 1 ? Math.max(8, Math.min(ch * 0.34, (availH - ch - downs * downStep) / (ups - 1))) : 0;
      const els: HTMLElement[] = [];
      col.forEach((x, k) => {
        const cls = hinted && ((hinted.from === i && k >= hinted.k) || (hinted.to === i && k === col.length - 1)) ? 'hint' : '';
        const el = cardEl(x.c, x.up, cls);
        if (k) el.style.marginTop = `${(col[k - 1].up ? upStep : downStep) - ch}px`;
        if (x.up) {
          const idx = els.length;
          cardGesture(el, {
            stack: () => (isRun(s.cols[i], k) ? els.slice(idx) : null),
            onTap: () => tap(i, k, el),
            onDrop: (px, py) => drop(i, k, px, py),
          });
        }
        els.push(el);
        colEl.appendChild(el);
      });
      if (!col.length) colEl.appendChild(h('div', { class: 'pslot' }));
      colEls.push(colEl);
      tableau.appendChild(colEl);
    });
    undoBtn.disabled = !history.length || over;
    status();
  }

  function shake(el: HTMLElement) {
    ctx.sound('error');
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }

  function tap(from: number, k: number, el: HTMLElement) {
    if (over) return;
    const to = autoDest(s, from, k);
    if (to == null) return shake(el);
    doMove(from, k, to);
  }

  function drop(from: number, k: number, x: number, y: number): boolean {
    if (over) return false;
    const to = zoneAt(colEls, x, y);
    if (to < 0 || !canMove(s, from, k, to)) return false;
    doMove(from, k, to);
    return true;
  }

  function after(completed: number) {
    hinted = null;
    clock.start();
    if (completed) {
      ctx.sound('win');
      ctx.vibrate([20, 40, 20]);
      ctx.ui.toast(`Suit complete! ${s.done.length}/8`, 1200);
    }
    if (isWon(s)) {
      over = true;
      clock.pause();
      render();
      ctx.reportEnd({ outcome: 'win', score: s.score });
      ctx.ui.setStatus('You beat Spider! 🕷️🎉');
      setTimeout(() => void ctx.ui.gameOver('You win! 🕷️🎉', `Score ${s.score} · ${s.moves} moves · ${formatTime(clock.seconds)}`), 800);
      return;
    }
    save();
    render();
  }

  function doMove(from: number, k: number, to: number) {
    history.push(s);
    const r = move(s, from, k, to);
    s = r.s;
    ctx.sound('place');
    ctx.vibrate(8);
    after(r.completed);
  }

  function onDeal() {
    if (over) return;
    const why = canDeal(s);
    if (why) {
      ctx.sound('error');
      ctx.ui.toast(why, 1400);
      return;
    }
    history.push(s);
    const r = dealRow(s);
    s = r.s;
    ctx.sound('whoosh');
    after(r.completed);
  }

  function undo() {
    if (!history.length || over) return;
    s = history.pop()!;
    s.score -= 1; // undo isn't free
    hinted = null;
    ctx.sound('whoosh');
    save();
    render();
  }

  function showHint() {
    if (over) return;
    hinted = hint(s);
    if (!hinted) ctx.ui.toast(s.stock.length ? 'No obvious move — try dealing a row' : 'No obvious move left', 1500);
    ctx.sound('tap');
    render();
  }

  async function newGameFlow() {
    gen++;
    const myGen = gen;
    over = false;
    const o = await ctx.ui.setup([{ key: 'suits', label: 'Suits', default: '1', options: [{ value: '1', label: '♠ 1 suit' }, { value: '2', label: '♠♥ 2 suits' }, { value: '4', label: '♠♥♦♣ 4 suits' }] }], 'Spider');
    if (myGen !== gen) return;
    s = deal(Number(o.suits) as 1 | 2 | 4, Math.random);
    history = [];
    hinted = null;
    clock.reset(0);
    save();
    render();
  }

  return {
    mount(container) {
      topRow = h('div', { class: 'sptop' });
      tableau = h('div', { class: 'sptab' });
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      root = h('div', { class: 'sproot felt' }, topRow, tableau, h('div', { class: 'game-bar bottom spbar' }, undoBtn, h('button', { class: 'btn small ghost', onclick: showHint }, '💡 Hint')));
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
