import { h, clear, iconNode } from '../core/dom';
import { GAMES, CATEGORIES, type RegistryEntry } from '../core/registry';
import { favorites, recents, settings } from '../core/settings';
import { saves, storage } from '../core/storage';
import { getStats, formatTime } from '../core/stats';
import { playSound, vibrate } from '../core/sound';

type Filter = 'all' | 'fav' | string;

// Hub UI state survives navigation into a game and back.
const state = { query: '', filter: 'all' as Filter, scroll: 0 };

export function statLine(g: RegistryEntry): string {
  const s = getStats(g.id);
  if (s.played === 0) return g.tagline;
  if (g.statKind === 'score') {
    const best = s.best[''];
    return `Best ${best ?? '—'} · ${s.played} played`;
  }
  if (g.statKind === 'time') {
    const vals = Object.values(s.best);
    const best = vals.length ? Math.min(...vals) : undefined;
    return `${s.wins} solved${best !== undefined ? ` · best ${formatTime(best)}` : ''}`;
  }
  return `${s.wins}W ${s.losses}L${s.draws ? ` ${s.draws}D` : ''} · ${s.played} played`;
}

export function renderHub(root: HTMLElement, play: (id: string, resume: boolean) => void): void {
  clear(root);
  const list = h('div', { class: 'hub-list' });
  const search = h('input', {
    class: 'search',
    type: 'search',
    placeholder: `Search ${GAMES.length} games…`,
    value: state.query,
    'aria-label': 'Search games',
    enterkeyhint: 'search',
    oninput: (e: Event) => {
      state.query = (e.target as HTMLInputElement).value;
      renderList();
    },
  });
  const chips = h('div', { class: 'chips', role: 'tablist' });

  const prefetch = (g: RegistryEntry) => void g.load().catch(() => undefined);

  const start = (g: RegistryEntry, resume: boolean) => {
    playSound('tap');
    state.scroll = scroller.scrollTop;
    play(g.id, resume);
  };

  function card(g: RegistryEntry) {
    const hasSave = saves.has(g.id);
    const fav = favorites.has(g.id);
    const favBtn = h(
      'button',
      {
        class: `fav${fav ? ' on' : ''}`,
        'aria-label': fav ? `Remove ${g.title} from favorites` : `Add ${g.title} to favorites`,
        'aria-pressed': String(fav),
        onclick: (e: Event) => {
          e.stopPropagation();
          favorites.toggle(g.id);
          vibrate(10);
          renderList();
        },
      },
      fav ? '★' : '☆',
    );
    return h(
      'div',
      { class: 'card', style: `--tint:${g.color}` },
      h(
        'button',
        {
          class: 'card-main',
          'aria-label': `${hasSave ? 'Continue' : 'Play'} ${g.title}`,
          onpointerdown: () => prefetch(g),
          onclick: () => start(g, hasSave),
        },
        h('div', { class: 'card-icon', 'aria-hidden': 'true' }, iconNode(g.icon)),
        h('div', { class: 'card-title' }, g.title),
        h('div', { class: 'card-sub' }, statLine(g)),
        hasSave ? h('span', { class: 'badge' }, '▶ Continue') : null,
      ),
      favBtn,
    );
  }

  function section(title: string, games: RegistryEntry[]) {
    if (!games.length) return null;
    return h('section', { class: 'hub-section' }, h('h2', null, title), h('div', { class: 'grid' }, games.map(card)));
  }

  function renderChips() {
    clear(chips);
    const opts: [Filter, string][] = [['all', 'All'], ['fav', '★ Favorites'], ...CATEGORIES.filter((c) => GAMES.some((g) => g.category === c)).map((c) => [c, c] as [Filter, string])];
    for (const [v, label] of opts) {
      chips.appendChild(
        h(
          'button',
          {
            class: `chip${state.filter === v ? ' on' : ''}`,
            role: 'tab',
            'aria-selected': String(state.filter === v),
            onclick: () => {
              state.filter = v;
              renderChips();
              renderList();
            },
          },
          label,
        ),
      );
    }
  }

  function renderList() {
    clear(list);
    const q = state.query.trim().toLowerCase();
    let pool = GAMES;
    if (state.filter === 'fav') pool = pool.filter((g) => favorites.has(g.id));
    else if (state.filter !== 'all') pool = pool.filter((g) => g.category === state.filter);
    if (q) pool = pool.filter((g) => `${g.title} ${g.category} ${g.tagline}`.toLowerCase().includes(q));

    if (q || state.filter !== 'all') {
      list.appendChild(
        section(q ? `Results (${pool.length})` : state.filter === 'fav' ? 'Favorites' : String(state.filter), pool) ??
          h('p', { class: 'empty' }, state.filter === 'fav' && !q ? 'Tap ☆ on any game to pin it here.' : 'No games match.'),
      );
      return;
    }

    const continuing = GAMES.filter((g) => saves.has(g.id)).sort(
      (a, b) => (saves.get<{ t: number }>(b.id)?.t ?? 0) - (saves.get<{ t: number }>(a.id)?.t ?? 0),
    );
    if (continuing.length) {
      list.appendChild(
        h(
          'section',
          { class: 'hub-section' },
          h('h2', null, 'Continue'),
          h(
            'div',
            { class: 'continue-row' },
            continuing.map((g) =>
              h(
                'button',
                { class: 'continue-btn', style: `--tint:${g.color}`, onpointerdown: () => prefetch(g), onclick: () => start(g, true) },
                h('span', { class: 'ci', 'aria-hidden': 'true' }, iconNode(g.icon)),
                h('span', null, h('b', null, g.title), h('small', null, 'Resume game ▶')),
              ),
            ),
          ),
        ),
      );
    }
    const recent = recents
      .all()
      .map((id) => GAMES.find((g) => g.id === id))
      .filter((g): g is RegistryEntry => !!g)
      .slice(0, 6);
    if (recent.length) {
      list.appendChild(
        h(
          'section',
          { class: 'hub-section' },
          h('h2', null, 'Recently played'),
          h(
            'div',
            { class: 'recent-row' },
            recent.map((g) =>
              h(
                'button',
                { class: 'recent', style: `--tint:${g.color}`, 'aria-label': g.title, onpointerdown: () => prefetch(g), onclick: () => start(g, saves.has(g.id)) },
                h('span', { 'aria-hidden': 'true' }, iconNode(g.icon)),
                h('small', null, g.title),
              ),
            ),
          ),
        ),
      );
    }
    const favs = GAMES.filter((g) => favorites.has(g.id));
    if (favs.length) list.appendChild(section('★ Favorites', favs)!);
    for (const c of CATEGORIES) {
      const s = section(c, GAMES.filter((g) => g.category === c));
      if (s) list.appendChild(s);
    }
  }

  const scroller = h(
    'div',
    { class: 'hub' },
    h(
      'header',
      { class: 'hub-head' },
      h('img', { src: 'favicon.svg', alt: '', class: 'logo' }),
      h('div', { class: 'hub-title' }, h('h1', null, 'Road Games'), h('small', { class: 'offline-note' }, navigator.onLine ? 'Pocket arcade' : 'Offline mode ✓')),
      h('button', { class: 'icon-btn', 'aria-label': 'Settings', onclick: () => openSettings(root, () => renderList()) }, '⚙'),
    ),
    search,
    chips,
    list,
    h('footer', { class: 'hub-foot' }, 'Works offline once loaded · Add to Home Screen to install'),
  );
  root.appendChild(scroller);
  renderChips();
  renderList();
  requestAnimationFrame(() => (scroller.scrollTop = state.scroll));
}

function openSettings(root: HTMLElement, onChange: () => void) {
  const toggle = (label: string, key: 'sound' | 'vibration') => {
    const b = h('button', { class: 'btn ghost toggle' });
    const paint = () => {
      b.textContent = `${label}: ${settings.get()[key] ? 'On' : 'Off'}`;
      b.classList.toggle('on', settings.get()[key]);
    };
    b.onclick = () => {
      settings.set({ [key]: !settings.get()[key] });
      paint();
      if (key === 'sound') playSound('ding');
      else vibrate(40);
    };
    paint();
    return b;
  };
  const close = () => overlay.remove();
  const resetBtn = h('button', { class: 'btn danger' }, 'Reset all stats & saves');
  resetBtn.onclick = () => {
    if (resetBtn.dataset.armed) {
      for (const g of GAMES) {
        storage.remove(`stats:${g.id}`);
        saves.clear(g.id);
      }
      storage.remove('recent');
      close();
      onChange();
    } else {
      resetBtn.dataset.armed = '1';
      resetBtn.textContent = 'Tap again to confirm';
    }
  };
  const overlay = h(
    'div',
    { class: 'overlay show', onclick: (e: Event) => e.target === overlay && close() },
    h(
      'div',
      { class: 'modal', role: 'dialog', 'aria-label': 'Settings' },
      h('h2', null, 'Settings'),
      h('div', { class: 'modal-actions' }, toggle('🔊 Sound', 'sound'), toggle('📳 Vibration', 'vibration'), resetBtn, h('button', { class: 'btn primary', onclick: close }, 'Done')),
      h('p', { class: 'muted small' }, `Sound starts muted. ${'vibrate' in navigator ? '' : 'Vibration is not supported on this device.'}`),
    ),
  );
  root.appendChild(overlay);
}
