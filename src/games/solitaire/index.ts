import { h, clear, sleep } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { Stopwatch } from '../../core/timer';
import { formatTime } from '../../core/stats';
import { deal, clone, drawStock, moveCards, autoTarget, isWon, canAutoFinish, autoStep, pile, SUITS, RANKS, isRed, type Klondike, type PileRef, type Card } from './logic';
import './solitaire.css';

interface Saved {
  k: Klondike;
  time: number;
  history: Klondike[];
}
interface Rect {
  x: number;
  y: number;
}

export function create(ctx: GameContext): Game {
  let k: Klondike | null = null;
  let history: Klondike[] = [];
  let over = false;
  let finishing = false;
  let gen = 0;
  const clock = new Stopwatch();
  let tick: number | undefined;
  let table: HTMLElement;
  let movesEl: HTMLElement;
  let timeEl: HTMLElement;
  let undoBtn: HTMLButtonElement;
  const cardEls = new Map<number, HTMLElement>();
  let slots: HTMLElement[] = [];
  let ro: ResizeObserver | null = null;
  // Layout metrics.
  let cw = 48;
  let ch = 68;
  let gap = 4;
  let colX: number[] = [];
  let tabY = 0;
  let layoutPos = new Map<number, Rect>();

  function save() {
    if (k && !over) ctx.save({ k, time: clock.seconds, history: history.slice(-30) } satisfies Saved);
  }

  function cardFace(c: Card) {
    const el = h(
      'div',
      { class: `card ${isRed(c) ? 'red' : 'black'}`, 'data-id': String(c.id) },
      h('div', { class: 'cface' }, h('span', { class: 'cr' }, RANKS[c.r]), h('span', { class: 'cs' }, SUITS[c.s]), h('span', { class: 'cbig' }, c.r > 10 ? ['J', 'Q', 'K'][c.r - 11] + SUITS[c.s] : SUITS[c.s])),
      h('div', { class: 'cback' }),
    );
    el.addEventListener('pointerdown', (e) => onCardDown(e, c.id));
    return el;
  }

  function measure() {
    const W = table.clientWidth;
    const H = table.clientHeight;
    gap = Math.max(3, Math.round(W * 0.012));
    cw = Math.floor((W - gap * 8) / 7);
    ch = Math.round(cw * 1.4);
    if (ch * 3.2 > H) {
      ch = Math.floor(H / 3.2);
      cw = Math.round(ch / 1.4);
    }
    const totalW = cw * 7 + gap * 6;
    const x0 = Math.round((W - totalW) / 2);
    colX = Array.from({ length: 7 }, (_, i) => x0 + i * (cw + gap));
    tabY = ch + gap * 3;
    table.style.setProperty('--cw', `${cw}px`);
    table.style.setProperty('--ch', `${ch}px`);
  }

  function buildSlots() {
    slots.forEach((s) => s.remove());
    slots = [];
    const mk = (x: number, y: number, label: string, onclick?: () => void) => {
      const s = h('div', { class: 'slot', style: `left:${x}px;top:${y}px` }, label);
      if (onclick) s.addEventListener('click', onclick);
      table.appendChild(s);
      slots.push(s);
    };
    mk(colX[0], gap, '↻', () => onStock());
    for (let i = 0; i < 4; i++) mk(colX[3 + i], gap, SUITS[i]);
    for (let i = 0; i < 7; i++) mk(colX[i], tabY, 'K');
  }

  function render(animate = true) {
    if (!k) return;
    table.classList.toggle('noanim', !animate);
    layoutPos = new Map();
    let z = 1;
    const place = (c: Card, x: number, y: number) => {
      let el = cardEls.get(c.id);
      if (!el) {
        el = cardFace(c);
        cardEls.set(c.id, el);
        table.appendChild(el);
      }
      el.classList.toggle('up', c.up);
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.zIndex = String(z++);
      layoutPos.set(c.id, { x, y });
    };
    k.stock.forEach((c, i) => place(c, colX[0] - Math.min(i, 3) * 0.5, gap - Math.min(i, 3) * 0.5));
    const fan = k.draw === 3 ? Math.round(cw * 0.32) : 0;
    const visibleWaste = k.waste.slice(-3);
    k.waste.forEach((c) => {
      const vi = visibleWaste.indexOf(c);
      place(c, colX[1] + (vi > 0 ? vi * fan : 0), gap);
    });
    k.found.forEach((p, i) => p.forEach((c) => place(c, colX[3 + i], gap)));
    const avail = table.clientHeight - tabY - gap;
    k.tab.forEach((p, i) => {
      const downs = p.filter((c) => !c.up).length;
      const ups = p.length - downs;
      let dOff = ch * 0.13;
      let uOff = ch * 0.3;
      const need = downs * dOff + Math.max(0, ups - 1) * uOff + ch;
      if (need > avail && ups > 1) uOff = Math.max(ch * 0.16, (avail - ch - downs * dOff) / (ups - 1));
      if (downs * dOff + Math.max(0, ups - 1) * uOff + ch > avail) dOff = Math.max(3, (avail - ch - Math.max(0, ups - 1) * uOff) / Math.max(1, downs));
      let y = tabY;
      p.forEach((c) => {
        place(c, colX[i], y);
        y += c.up ? uOff : dOff;
      });
    });
    movesEl.textContent = String(k.moves);
    undoBtn.disabled = !history.length || over || finishing;
  }

  function relayout() {
    if (!k) return;
    measure();
    buildSlots();
    render(false);
  }

  function snapshot() {
    history.push(clone(k!));
    if (history.length > 100) history.shift();
  }

  function startClock() {
    clock.start();
    window.clearInterval(tick);
    tick = window.setInterval(() => (timeEl.textContent = formatTime(clock.seconds)), 1000);
  }
  function stopClock() {
    clock.pause();
    window.clearInterval(tick);
  }

  function after() {
    render();
    save();
    if (isWon(k!)) return win();
    if (canAutoFinish(k!) && !finishing) void autoFinish();
  }

  async function autoFinish() {
    const myGen = gen;
    finishing = true;
    ctx.ui.setStatus('Finishing…');
    while (k && !isWon(k) && autoStep(k)) {
      ctx.sound('tap');
      render();
      await sleep(90);
      if (myGen !== gen) return;
    }
    finishing = false;
    if (k && isWon(k)) win();
  }

  function win() {
    if (over || !k) return;
    over = true;
    stopClock();
    const t = Math.round(clock.seconds);
    ctx.reportEnd({ outcome: 'win', score: t });
    ctx.sound('win');
    ctx.vibrate([30, 50, 30, 50, 60]);
    ctx.ui.setStatus('You won! 🎉');
    // Little celebration: cascade the cards.
    cardEls.forEach((el, id) => {
      el.style.transition = `transform 1.2s cubic-bezier(.3,.7,.4,1) ${(id % 13) * 40}ms`;
      el.style.transform = `translate(${Math.random() * (table.clientWidth - cw)}px, ${table.clientHeight - ch - Math.random() * 40}px) rotate(${Math.random() * 60 - 30}deg)`;
    });
    setTimeout(() => void ctx.ui.gameOver('Solitaire solved! 🎉', `${k!.moves} moves in <b>${formatTime(t)}</b>`), 1400);
  }

  function onStock() {
    if (!k || over || finishing) return;
    snapshot();
    if (!drawStock(k)) {
      history.pop();
      return;
    }
    if (!clock.running) startClock();
    ctx.sound(k.waste.length ? 'whoosh' : 'move');
    after();
  }

  function locate(id: number): { ref: PileRef; index: number } | null {
    if (!k) return null;
    const refs: PileRef[] = [{ t: 'stock' }, { t: 'waste' }, ...[0, 1, 2, 3].map((i) => ({ t: 'found', i }) as PileRef), ...[0, 1, 2, 3, 4, 5, 6].map((i) => ({ t: 'tab', i }) as PileRef)];
    for (const ref of refs) {
      const i = pile(k, ref).findIndex((c) => c.id === id);
      if (i >= 0) return { ref, index: i };
    }
    return null;
  }

  function tryMove(from: PileRef, count: number, to: PileRef | null): boolean {
    if (!k || !to) return false;
    snapshot();
    if (!moveCards(k, from, count, to)) {
      history.pop();
      return false;
    }
    if (!clock.running) startClock();
    ctx.sound(to.t === 'found' ? 'ding' : 'move');
    ctx.vibrate(8);
    return true;
  }

  function dropTarget(px: number, py: number): PileRef | null {
    const rect = table.getBoundingClientRect();
    const x = px - rect.left;
    const y = py - rect.top;
    const col = colX.findIndex((cx) => x >= cx - gap / 2 && x < cx + cw + gap / 2);
    if (col < 0) return null;
    if (y < tabY - gap) return col >= 3 ? { t: 'found', i: col - 3 } : null;
    return { t: 'tab', i: col };
  }

  function onCardDown(e: PointerEvent, id: number) {
    if (!k || over || finishing) return;
    const loc = locate(id);
    if (!loc) return;
    if (loc.ref.t === 'stock') {
      e.preventDefault();
      onStock();
      return;
    }
    const p = pile(k, loc.ref);
    const card = p[loc.index];
    if (!card.up) return;
    if (loc.ref.t !== 'tab' && loc.index !== p.length - 1) return;
    e.preventDefault();
    const count = p.length - loc.index;
    const moving = p.slice(loc.index).map((c) => cardEls.get(c.id)!);
    const starts = p.slice(loc.index).map((c) => layoutPos.get(c.id)!);
    const sx = e.clientX;
    const sy = e.clientY;
    let dragging = false;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture?.(e.pointerId);
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (!dragging && Math.hypot(dx, dy) > 6) {
        dragging = true;
        table.classList.add('noanim');
        moving.forEach((el, i) => {
          el.style.zIndex = String(1000 + i);
          el.classList.add('drag');
        });
      }
      if (dragging) moving.forEach((el, i) => (el.style.transform = `translate(${starts[i].x + dx}px, ${starts[i].y + dy}px)`));
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      moving.forEach((el) => el.classList.remove('drag'));
      table.classList.remove('noanim');
      if (!dragging) {
        const to = autoTarget(k!, loc.ref, count);
        if (!tryMove(loc.ref, count, to)) {
          ctx.sound('error');
          moving[0]?.classList.remove('shake');
          void moving[0]?.offsetWidth;
          moving[0]?.classList.add('shake');
        }
        after();
        return;
      }
      // Drop at the card's centre.
      const r0 = moving[0].getBoundingClientRect();
      const to = dropTarget(r0.left + r0.width / 2, r0.top + Math.min(r0.height / 2, 30));
      if (!tryMove(loc.ref, count, to)) {
        if (to) ctx.sound('error');
      }
      after();
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  }

  function undo() {
    if (!history.length || over || finishing) return;
    k = history.pop()!;
    ctx.sound('whoosh');
    render();
    save();
  }

  async function newGame() {
    gen++;
    const myGen = gen;
    if (k && !over && k.moves > 3) ctx.reportEnd({ outcome: 'loss' });
    over = false;
    finishing = false;
    stopClock();
    const o = await ctx.ui.setup([{ key: 'draw', label: 'Draw', default: '1', options: [{ value: '1', label: 'Draw 1 (easier)' }, { value: '3', label: 'Draw 3 (classic)' }] }]);
    if (myGen !== gen) return;
    k = deal(o.draw === '3' ? 3 : 1);
    history = [];
    clock.reset();
    timeEl.textContent = '0:00';
    cardEls.forEach((el) => el.remove());
    cardEls.clear();
    ctx.ui.setStatus(`Draw ${k.draw}`);
    measure();
    buildSlots();
    // Deal animation: start everything at the stock position.
    render(false);
    const order = [...cardEls.values()];
    order.forEach((el) => (el.style.transform = `translate(${colX[0]}px, ${gap}px)`));
    requestAnimationFrame(() => requestAnimationFrame(() => render(true)));
    ctx.sound('whoosh');
    save();
  }

  return {
    mount(container) {
      table = h('div', { class: 'ktable' });
      movesEl = h('b', null, '0');
      timeEl = h('b', null, '0:00');
      undoBtn = h('button', { class: 'btn small', onclick: undo }, '↶ Undo');
      container.append(
        h('div', { class: 'game-bar' }, h('span', { class: 'pill' }, 'Moves ', movesEl), h('span', { class: 'pill' }, '⏱ ', timeEl), undoBtn),
        h('div', { class: 'kwrap' }, table),
      );
      ro = new ResizeObserver(() => relayout());
      ro.observe(table);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        k = saved.k;
        history = saved.history ?? [];
        clock.reset(saved.time);
        timeEl.textContent = formatTime(saved.time);
        if (k.moves) startClock();
        ctx.ui.setStatus(`Draw ${k.draw}`);
        requestAnimationFrame(() => relayout());
      } else void newGame();
    },
    unmount() {
      gen++;
      save();
      stopClock();
      ro?.disconnect();
      clear(table);
    },
    restart() {
      void newGame();
    },
    pause() {
      if (!over && k?.moves) {
        stopClock();
        save();
      }
    },
    resume() {
      if (!over && k?.moves) startClock();
    },
  };
}
