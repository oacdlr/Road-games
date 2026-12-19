/** Minimal DOM helpers (no framework). */
type Child = Node | string | number | null | undefined | false | Child[];
type Attrs = Record<string, unknown> | null | undefined;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attrs, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') {
        el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
      } else if (k === 'style' && typeof v === 'object') {
        Object.assign(el.style, v);
      } else if (k === 'class') {
        el.className = String(v);
      } else if (k === 'html') {
        el.innerHTML = String(v);
      } else if (k in el && (k === 'value' || k === 'checked' || k === 'disabled')) {
        (el as unknown as Record<string, unknown>)[k] = v;
      } else {
        el.setAttribute(k, v === true ? '' : String(v));
      }
    }
  }
  append(el, children);
  return el;
}

function append(el: Node, children: Child[]) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el: Element): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

export function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/** Long-press detection (for flagging etc.). Calls onTap for short taps. Returns a disposer. */
export function onPress(
  el: HTMLElement,
  handlers: { tap?: (e: PointerEvent) => void; long?: (e: PointerEvent) => void },
  ms = 380,
): () => void {
  let timer: number | undefined;
  let fired = false;
  let start: { x: number; y: number } | null = null;
  let startEvent: PointerEvent | null = null;
  const down = (e: PointerEvent) => {
    if (e.button !== undefined && e.button > 0) return;
    fired = false;
    start = { x: e.clientX, y: e.clientY };
    startEvent = e;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      fired = true;
      if (startEvent) handlers.long?.(startEvent);
    }, ms);
  };
  const move = (e: PointerEvent) => {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) {
      window.clearTimeout(timer);
      start = null;
    }
  };
  const up = (e: PointerEvent) => {
    window.clearTimeout(timer);
    if (start && !fired) handlers.tap?.(e);
    start = null;
  };
  const cancel = () => {
    window.clearTimeout(timer);
    start = null;
  };
  const ctx = (e: Event) => e.preventDefault();
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('contextmenu', ctx);
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', cancel);
    el.removeEventListener('contextmenu', ctx);
  };
}

export type Dir = 'up' | 'down' | 'left' | 'right';

/** Swipe detection on an element (pointer events, works with touch + mouse). */
export function onSwipe(el: HTMLElement, cb: (dir: Dir) => void, minDist = 24): () => void {
  let sx = 0;
  let sy = 0;
  let active = false;
  let done = false;
  const down = (e: PointerEvent) => {
    active = true;
    done = false;
    sx = e.clientX;
    sy = e.clientY;
  };
  const move = (e: PointerEvent) => {
    if (!active || done) return;
    const dx = e.clientX - sx;
    const dy = e.clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < minDist) return;
    done = true;
    cb(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  };
  const up = () => {
    active = false;
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
  };
}

/** Arrow keys / WASD for desktop testing. */
export function onArrowKeys(cb: (dir: Dir) => void): () => void {
  const map: Record<string, Dir> = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right',
  };
  const fn = (e: KeyboardEvent) => {
    const d = map[e.key];
    if (d) {
      e.preventDefault();
      cb(d);
    }
  };
  window.addEventListener('keydown', fn);
  return () => window.removeEventListener('keydown', fn);
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Yield to the browser so the UI can paint before heavy work (AI thinking). */
export const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function randInt(n: number, rng: () => number = Math.random): number {
  return Math.floor(rng() * n);
}

export function pick<T>(arr: readonly T[], rng: () => number = Math.random): T {
  return arr[Math.floor(rng() * arr.length)];
}

/** Deterministic PRNG (mulberry32) for reproducible tests and generators. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Game icons are emoji or an inline SVG string. */
export function iconNode(icon: string): Node {
  if (icon.trim().startsWith('<svg')) {
    const span = document.createElement('span');
    span.className = 'svg-icon';
    span.innerHTML = icon;
    return span;
  }
  return document.createTextNode(icon);
}
