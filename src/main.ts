import './styles/global.css';
import { registerSW } from 'virtual:pwa-register';
import { findGame } from './core/registry';
import { openGame } from './core/shell';
import { renderHub } from './hub/hub';
import { h, clear } from './core/dom';

const app = document.getElementById('app')!;
let disposeGame: (() => void) | null = null;
let routeToken = 0;
let lastHash: string | null = null;

function parseRoute(): { view: 'hub' } | { view: 'play'; id: string; resume: boolean } {
  const m = location.hash.match(/^#\/(play|continue)\/([\w-]+)/);
  if (m) return { view: 'play', id: m[2], resume: m[1] === 'continue' };
  return { view: 'hub' };
}

async function route(force = false) {
  // hashchange and popstate can both fire for one navigation; route once.
  if (!force && location.hash === lastHash) return;
  lastHash = location.hash;
  const token = ++routeToken;
  const r = parseRoute();
  disposeGame?.();
  disposeGame = null;
  document.body.classList.toggle('in-game', r.view === 'play');
  if (r.view === 'hub') {
    renderHub(app, navigateToGame);
    return;
  }
  const entry = findGame(r.id);
  if (!entry) {
    location.hash = '#/';
    return;
  }
  clear(app);
  app.appendChild(h('div', { class: 'loading' }, h('div', { class: 'spinner' }), `Loading ${entry.title}…`));
  try {
    const mod = await entry.load();
    if (token !== routeToken) return;
    disposeGame = openGame(app, entry, mod, r.resume, () => {
      // Replace so the phone's back button doesn't bounce into the game again.
      if (history.length > 1 && history.state?.fromHub) history.back();
      else location.replace('#/');
    });
  } catch (e) {
    console.error(e);
    clear(app);
    app.appendChild(
      h('div', { class: 'loading' }, '😵 Could not load this game.', h('button', { class: 'btn primary', onclick: () => (location.hash = '#/') }, 'Back to hub')),
    );
  }
}

function navigateToGame(id: string, resume: boolean) {
  history.pushState({ fromHub: true }, '', `#/${resume ? 'continue' : 'play'}/${id}`);
  void route();
}

window.addEventListener('hashchange', () => void route());
window.addEventListener('popstate', () => void route());
void route();

// Hide the inline splash once the first view is on screen.
requestAnimationFrame(() => {
  const s = document.getElementById('splash');
  if (s) {
    s.style.opacity = '0';
    setTimeout(() => s.remove(), 300);
  }
});

// Offline support: precache everything and auto-update when a new build is deployed.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  registerSW({
    immediate: true,
    onOfflineReady() {
      document.body.dataset.offline = 'ready';
    },
  });
}
