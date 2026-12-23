/** Shared playing-card helpers for the newer card games (FreeCell, Spider, Crazy Eights, Hearts). */
import { h } from './dom';
import '../styles/cards.css';

/** Suits: 0 ♠, 1 ♥, 2 ♦, 3 ♣. Ranks 1 (ace) … 13 (king). */
export interface PCard {
  id: number;
  s: number;
  r: number;
}

export const SUIT_SYMBOLS = ['♠', '♥', '♦', '♣'];
export const SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs'];
export const RANK_LABELS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const isRedSuit = (s: number) => s === 1 || s === 2;
export const isRed = (c: PCard) => isRedSuit(c.s);
export const cardName = (c: PCard) => `${RANK_LABELS[c.r]}${SUIT_SYMBOLS[c.s]}`;

export function makeDeck(decks = 1, suits: number[] = [0, 1, 2, 3]): PCard[] {
  const out: PCard[] = [];
  let id = 0;
  const per = (4 / suits.length) * decks;
  for (let d = 0; d < per; d++) for (const s of suits) for (let r = 1; r <= 13; r++) out.push({ id: id++, s, r });
  return out;
}

export function shuffled<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A card element. Pass faceUp=false for a back. */
export function cardEl(c: PCard | null, faceUp = true, extra = ''): HTMLElement {
  if (!c || !faceUp) return h('div', { class: `pc back ${extra}` });
  const sym = SUIT_SYMBOLS[c.s];
  const face = c.r > 10 ? RANK_LABELS[c.r] : sym;
  return h(
    'div',
    { class: `pc ${isRed(c) ? 'red' : 'black'} ${extra}`, 'data-id': String(c.id), 'aria-label': cardName(c) },
    h('span', { class: 'pcr' }, RANK_LABELS[c.r], h('i', null, sym)),
    h('span', { class: `pcc${c.r > 10 ? ' face' : ''}` }, face),
  );
}

/**
 * Tap or drag a card (or a stack starting at it). `stack` returns the elements that move with it.
 * onDrop gets the pointer position; return true if the drop was accepted.
 */
export function cardGesture(
  el: HTMLElement,
  opts: {
    stack: () => HTMLElement[] | null;
    onTap: () => void;
    onDrop: (x: number, y: number) => boolean;
  },
): void {
  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const els = opts.stack();
    const startX = e.clientX;
    const startY = e.clientY;
    let dragging = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!dragging && Math.hypot(dx, dy) > 8 && els) {
        dragging = true;
        for (const x of els) x.classList.add('dragging');
      }
      if (dragging && els) for (const x of els) x.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (!dragging) {
        if (ev.type === 'pointerup') opts.onTap();
        return;
      }
      const ok = ev.type === 'pointerup' && opts.onDrop(ev.clientX, ev.clientY);
      if (els)
        for (const x of els) {
          x.classList.remove('dragging');
          if (!ok) {
            x.classList.add('snapback');
            x.style.transform = '';
            setTimeout(() => x.classList.remove('snapback'), 200);
          } else x.style.transform = '';
        }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  });
}

/** Which of the given zones (elements) contains the point, by index; -1 if none. Uses horizontal overlap generously. */
export function zoneAt(zones: HTMLElement[], x: number, y: number): number {
  let best = -1;
  let bestD = Infinity;
  zones.forEach((z, i) => {
    const r = z.getBoundingClientRect();
    if (y < r.top - 20 || y > Math.max(r.bottom, r.top + 60) + 40) return;
    if (x < r.left - 10 || x > r.right + 10) return;
    const d = Math.abs(x - (r.left + r.right) / 2);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/** Size cards so `cols` columns fit the width (and a sensible height). */
export function fitCards(container: HTMLElement, cols: number, gap = 4, maxH?: number): { cw: number; ch: number } {
  const w = container.clientWidth;
  let cw = Math.floor((w - gap * (cols + 1)) / cols);
  cw = Math.min(cw, 90);
  let ch = Math.round(cw * 1.4);
  if (maxH && ch > maxH) {
    ch = Math.floor(maxH);
    cw = Math.round(ch / 1.4);
  }
  container.style.setProperty('--cw', `${cw}px`);
  container.style.setProperty('--ch', `${ch}px`);
  return { cw, ch };
}
