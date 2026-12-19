import { h, clear, iconNode } from './dom';
import { settings, recents } from './settings';
import { saves, storage } from './storage';
import { recordEnd } from './stats';
import { playSound, vibrate } from './sound';
import type { Game, GameContext, GameMeta, GameModule, OverlayButton, SetupField, ShellUI } from './types';

interface OverlayHandle {
  el: HTMLElement;
  resolve: (v: string) => void;
  kind: string;
}

/** Builds the common chrome around a game and wires the GameContext. Returns a disposer. */
export function openGame(root: HTMLElement, meta: GameMeta, mod: GameModule, wantResume: boolean, onExit: () => void): () => void {
  clear(root);
  const statusEl = h('div', { class: 'tb-status', 'aria-live': 'polite' });
  const stage = h('main', { class: 'stage' });
  const layer = h('div', { class: 'overlay-layer' });
  const toastEl = h('div', { class: 'toast', role: 'status' });
  const stack: OverlayHandle[] = [];
  let disposed = false;
  let game: Game;

  const btn = (label: string, aria: string, onclick: () => void) =>
    h('button', { class: 'icon-btn', 'aria-label': aria, title: aria, onclick }, label);

  const topbar = h(
    'header',
    { class: 'topbar' },
    btn('←', 'Back to hub', () => exit()),
    h('div', { class: 'tb-mid' }, h('div', { class: 'tb-title' }, iconNode(meta.icon), ` ${meta.title}`), statusEl),
    btn('?', 'How to play', () => showHelp()),
    btn('⏸', 'Pause menu', () => showPause()),
  );
  const shell = h('div', { class: 'shell', 'data-game': meta.id }, topbar, stage, layer, toastEl);
  root.appendChild(shell);

  function pushOverlay(kind: string, card: HTMLElement, opts: { dismissable?: boolean; opaque?: boolean } = {}): Promise<string> {
    return new Promise((resolve) => {
      const el = h('div', { class: `overlay${opts.opaque ? ' opaque' : ''}` }, card);
      const handle: OverlayHandle = { el, resolve, kind };
      if (opts.dismissable) {
        el.addEventListener('click', (e) => {
          if (e.target === el) closeHandle(handle, 'dismiss');
        });
      }
      stack.push(handle);
      layer.appendChild(el);
      requestAnimationFrame(() => el.classList.add('show'));
    });
  }

  function closeHandle(handle: OverlayHandle, value: string | null) {
    const i = stack.indexOf(handle);
    if (i >= 0) stack.splice(i, 1);
    handle.el.remove();
    if (value !== null) handle.resolve(value);
  }

  /** Remove every overlay without resolving (pending game flows are abandoned). */
  function closeAll() {
    while (stack.length) closeHandle(stack[stack.length - 1], null);
  }

  function card(title: string, body?: string | HTMLElement | null, buttons: HTMLElement[] = []) {
    return h(
      'div',
      { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('h2', null, title),
      body == null ? null : typeof body === 'string' ? h('div', { class: 'modal-body', html: body }) : body,
      buttons.length ? h('div', { class: 'modal-actions' }, buttons) : null,
    );
  }

  const ui: ShellUI = {
    setStatus(text) {
      statusEl.textContent = text;
    },
    toast(text, ms = 1600) {
      toastEl.textContent = text;
      toastEl.classList.add('show');
      window.clearTimeout((toastEl as unknown as { _t?: number })._t);
      (toastEl as unknown as { _t?: number })._t = window.setTimeout(() => toastEl.classList.remove('show'), ms);
    },
    overlay({ title, body, buttons, dismissable }) {
      let handleRef: OverlayHandle | undefined;
      const btns = buttons.map((b: OverlayButton) =>
        h('button', { class: `btn ${b.kind ?? (b === buttons[0] ? 'primary' : 'ghost')}`, onclick: () => handleRef && closeHandle(handleRef, b.value) }, b.label),
      );
      const p = pushOverlay('overlay', card(title, body, btns), { dismissable });
      handleRef = stack[stack.length - 1];
      return p;
    },
    async handover(playerLabel, note) {
      let handleRef: OverlayHandle | undefined;
      const c = h(
        'div',
        { class: 'modal handover' },
        h('div', { class: 'handover-icon' }, '📱'),
        h('h2', null, `Pass the phone to ${playerLabel}`),
        note ? h('p', { class: 'muted' }, note) : null,
        h('button', { class: 'btn primary big', onclick: () => handleRef && closeHandle(handleRef, 'ok') }, `I'm ${playerLabel} — show board`),
      );
      const p = pushOverlay('handover', c, { opaque: true });
      handleRef = stack[stack.length - 1];
      await p;
    },
    async setup(fields: SetupField[], title = 'New game') {
      const saved = storage.get<Record<string, string>>(`setup:${meta.id}`, {});
      const values: Record<string, string> = {};
      for (const f of fields) {
        values[f.key] = f.options.some((o) => o.value === saved[f.key]) ? saved[f.key] : f.default;
      }
      const form = h('div', { class: 'setup' });
      const render = () => {
        clear(form);
        for (const f of fields) {
          if (f.showIf && !f.showIf(values)) continue;
          form.appendChild(
            h(
              'div',
              { class: 'setup-field' },
              h('div', { class: 'setup-label' }, f.label),
              h(
                'div',
                { class: 'seg', role: 'radiogroup', 'aria-label': f.label },
                f.options.map((o) =>
                  h(
                    'button',
                    {
                      class: `seg-btn${values[f.key] === o.value ? ' on' : ''}`,
                      role: 'radio',
                      'aria-checked': String(values[f.key] === o.value),
                      onclick: () => {
                        values[f.key] = o.value;
                        playSound('tap');
                        render();
                      },
                    },
                    o.label,
                  ),
                ),
              ),
            ),
          );
        }
      };
      render();
      let handleRef: OverlayHandle | undefined;
      const c = card(title, form, [
        h('button', { class: 'btn primary big', onclick: () => handleRef && closeHandle(handleRef, 'start') }, '▶ Start'),
        h('button', { class: 'btn ghost', onclick: () => showHelp() }, 'How to play'),
      ]);
      const p = pushOverlay('setup', c);
      handleRef = stack[stack.length - 1];
      await p;
      const visible: Record<string, string> = { ...values };
      storage.set(`setup:${meta.id}`, visible);
      return visible;
    },
    async gameOver(title, body) {
      const v = await ui.overlay({
        title,
        body,
        buttons: [
          { label: '↻ Play again', value: 'again', kind: 'primary' },
          { label: 'View board', value: 'view', kind: 'ghost' },
          { label: '⌂ Back to hub', value: 'hub', kind: 'ghost' },
        ],
      });
      if (v === 'again') game.restart();
      else if (v === 'hub') exit();
      else ui.setStatus('Game over · ⏸ for menu');
    },
    closeOverlay() {
      const top = stack[stack.length - 1];
      if (top) closeHandle(top, null);
    },
  };

  const ctx: GameContext = {
    meta,
    resume: wantResume && saves.has(meta.id),
    save: (state) => {
      if (!disposed) saves.set(meta.id, state);
    },
    loadSave: <T>() => (saves.get<{ state: T }>(meta.id) as { state: T } | null)?.state ?? null,
    clearSave: () => saves.clear(meta.id),
    reportEnd: (r) => {
      saves.clear(meta.id);
      recordEnd(meta.id, r, meta.statKind === 'time');
    },
    sound: playSound,
    vibrate,
    ui,
    exit: () => exit(),
    prefs: {
      get: (k, fb) => storage.get(`pref:${meta.id}:${k}`, fb),
      set: (k, v) => storage.set(`pref:${meta.id}:${k}`, v),
    },
  };

  function showHelp() {
    if (stack.some((s) => s.kind === 'help')) return;
    let handleRef: OverlayHandle | undefined;
    const body = h('ul', { class: 'howto' }, meta.howTo.map((line) => h('li', { html: line })));
    const c = card(`How to play ${meta.title}`, body, [
      h('button', { class: 'btn primary', onclick: () => handleRef && closeHandle(handleRef, 'ok') }, 'Got it'),
    ]);
    void pushOverlay('help', c, { dismissable: true });
    handleRef = stack[stack.length - 1];
  }

  function toggleRow(label: string, key: 'sound' | 'vibration') {
    const b = h('button', { class: 'btn ghost toggle' });
    const paint = () => {
      const on = settings.get()[key];
      b.textContent = `${label}: ${on ? 'On' : 'Off'}`;
      b.classList.toggle('on', on);
    };
    b.addEventListener('click', () => {
      settings.set({ [key]: !settings.get()[key] });
      paint();
      if (key === 'sound') playSound('tap');
      if (key === 'vibration') vibrate(30);
    });
    paint();
    return b;
  }

  function showPause() {
    if (stack.some((s) => s.kind === 'pause')) return;
    game.pause?.();
    let handleRef: OverlayHandle | undefined;
    const close = (v: string) => handleRef && closeHandle(handleRef, v);
    const c = card('Paused', null, [
      h('button', { class: 'btn primary big', onclick: () => close('resume') }, '▶ Resume'),
      h('button', { class: 'btn ghost', onclick: () => close('restart') }, '↻ Restart'),
      h('button', { class: 'btn ghost', onclick: () => showHelp() }, '? How to play'),
      toggleRow('🔊 Sound', 'sound'),
      toggleRow('📳 Vibration', 'vibration'),
      h('button', { class: 'btn ghost', onclick: () => close('hub') }, '⌂ Back to hub'),
    ]);
    void pushOverlay('pause', c, { dismissable: true }).then(async (v) => {
      if (v === 'restart') {
        const ok = await ui.overlay({
          title: 'Restart?',
          body: 'Your current game will be lost.',
          buttons: [
            { label: 'Restart', value: 'yes', kind: 'danger' },
            { label: 'Cancel', value: 'no', kind: 'ghost' },
          ],
          dismissable: true,
        });
        if (ok === 'yes') {
          closeAll();
          ctx.clearSave();
          game.restart();
        } else {
          game.resume?.();
        }
      } else if (v === 'hub') {
        exit();
      } else {
        game.resume?.();
      }
    });
    handleRef = stack[stack.length - 1];
  }

  const onVis = () => {
    if (document.hidden && game.pause) showPause();
  };
  document.addEventListener('visibilitychange', onVis);

  function exit() {
    onExit();
  }

  recents.touch(meta.id);
  game = mod.create(ctx);
  game.mount(stage);

  return () => {
    if (disposed) return;
    disposed = true;
    document.removeEventListener('visibilitychange', onVis);
    try {
      game.unmount();
    } catch (e) {
      console.error(e);
    }
    closeAll();
    clear(root);
  };
}
