import { h, clear } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { GameLoop } from '../../core/timer';
import { formatTime } from '../../core/stats';
import { KITCHENS, INGREDIENTS, ROUND_TIME, kitchenById, recipeById, newRound, tapBin, tapStation, tapTrash, serve, tick, starsFor, isReady, type KitchenState, type Item, type ActionResult } from './sim';
import './kitchen.css';

const STATION_LABEL = { board: '🔪 Chop', stove: '🔥 Cook', counter: 'Counter' } as const;

function itemEl(it: Item, big = false) {
  return h('span', { class: `kitem ${it.prep}${big ? ' big' : ''}`, 'aria-label': `${it.prep} ${INGREDIENTS[it.ing].name}` }, INGREDIENTS[it.ing].icon);
}

function plateEl(items: Item[]) {
  const p = h('span', { class: 'kplate', 'aria-label': `Plate with ${items.length} items` });
  if (!items.length) p.appendChild(h('span', { class: 'kempty' }, '🍽️'));
  for (const it of items) p.appendChild(itemEl(it));
  return p;
}

export function create(ctx: GameContext): Game {
  let s: KitchenState | null = null;
  let gen = 0;
  let saveTimer = 0;
  let root: HTMLElement;
  let ordersEl: HTMLElement;
  let stationsEl: HTMLElement;
  let handEl: HTMLElement;
  let binsEl: HTMLElement;
  let lastKey = '';
  const stationEls: HTMLElement[] = [];
  const orderEls = new Map<number, HTMLElement>();
  const loop = new GameLoop((dt) => step(dt));
  const getProgress = () => ctx.prefs.get<{ stars: Record<number, number> }>('progress', { stars: {} });
  const unlocked = (id: number) => id === 1 || (getProgress().stars[id - 1] ?? 0) >= 1;

  function feedback(r: ActionResult) {
    if (r.ok) {
      ctx.sound(r.sound ?? 'tap');
      ctx.vibrate(8);
    } else if (r.why) {
      ctx.sound('error');
      ctx.ui.toast(r.why, 900);
    }
    render();
  }

  function doServe(orderId?: number) {
    if (!s) return;
    const r = serve(s, orderId);
    if (r.ok) {
      ctx.sound('ding');
      ctx.vibrate([15, 30, 15]);
      ctx.ui.toast(`+${r.points} 🪙`, 900);
      render();
    } else feedback(r);
  }

  /** Rebuild the DOM only when something structural changed; bars update every frame. */
  function render(force = false) {
    if (!s) return;
    const key = JSON.stringify([s.hand, s.stations.map((st) => [st.item, st.plate]), s.orders.map((o) => o.id)]);
    if (key !== lastKey || force) {
      lastKey = key;
      const k = kitchenById(s.kitchen);
      // Orders.
      clear(ordersEl);
      orderEls.clear();
      if (!s.orders.length) ordersEl.appendChild(h('div', { class: 'knone' }, 'Waiting for orders…'));
      for (const o of s.orders) {
        const r = recipeById(k, o.recipe);
        const el = h(
          'button',
          { class: 'kticket', 'aria-label': `Order: ${r.name}`, onclick: () => doServe(o.id) },
          h('span', { class: 'kdish' }, r.icon),
          h('span', { class: 'kname' }, r.name),
          h('span', { class: 'kneeds' }, ...r.items.map((ing) => h('span', { class: `kitem ${isReady({ ing, prep: 'raw' }) ? 'raw' : INGREDIENTS[ing].process === 'chop' ? 'chopped' : 'cooked'}` }, INGREDIENTS[ing].icon))),
          h('i', { class: 'kpat' }),
        );
        orderEls.set(o.id, el);
        ordersEl.appendChild(el);
      }
      // Stations.
      s.stations.forEach((st, i) => {
        const el = stationEls[i];
        clear(el);
        el.className = `kst ${st.kind}`;
        el.appendChild(h('small', null, STATION_LABEL[st.kind]));
        const body = h('div', { class: 'kbody' });
        if (st.item) body.appendChild(itemEl(st.item, true));
        else if (st.plate) body.appendChild(plateEl(st.plate));
        el.appendChild(body);
        el.appendChild(h('i', { class: 'kprog' }));
      });
      // Hand.
      clear(handEl);
      if (!s.hand) handEl.appendChild(h('span', { class: 'khint' }, 'Empty hands — tap a bin'));
      else if (s.hand.t === 'item') {
        const it = s.hand.item;
        handEl.appendChild(itemEl(it, true));
        handEl.appendChild(h('span', { class: 'khint' }, `${it.prep === 'raw' && !isReady(it) ? 'Raw' : it.prep[0].toUpperCase() + it.prep.slice(1)} ${INGREDIENTS[it.ing].name.toLowerCase()}`));
      } else {
        handEl.appendChild(plateEl(s.hand.items));
        const match = s.orders.find((o) => {
          const r = recipeById(k, o.recipe);
          const a = s!.hand!.t === 'plate' ? s!.hand!.items.map((x) => x.ing).sort().join() : '';
          return a === [...r.items].sort().join();
        });
        handEl.appendChild(h('span', { class: 'khint' }, match ? 'Ready — serve it! 🛎️' : 'Plate'));
      }
      root.classList.toggle('holding', !!s.hand);
    }
    // Per-frame bars.
    s.stations.forEach((st, i) => {
      const el = stationEls[i];
      const bar = el.lastElementChild as HTMLElement | null;
      if (!bar) return;
      const cooking = st.item && st.kind !== 'counter' && st.item.prep !== 'burnt' && (st.item.prep === 'raw' || st.kind === 'stove');
      bar.style.width = cooking ? `${((st.progress > 1 ? st.progress - 1 : st.progress) * 100).toFixed(1)}%` : '0';
      el.classList.toggle('over', !!st.item && st.kind === 'stove' && st.item.prep === 'cooked');
      el.classList.toggle('danger', !!st.item && st.kind === 'stove' && st.item.prep === 'cooked' && st.progress > 1.6);
      el.classList.toggle('ready', !!st.item && isReady(st.item) && st.kind !== 'counter');
    });
    for (const o of s.orders) {
      const el = orderEls.get(o.id);
      if (!el) continue;
      const f = o.left / o.total;
      const bar = el.lastElementChild as HTMLElement;
      bar.style.width = `${(f * 100).toFixed(1)}%`;
      bar.style.background = f > 0.5 ? '#06d6a0' : f > 0.25 ? '#ffd166' : '#ef476f';
      el.classList.toggle('urgent', f < 0.25);
    }
    ctx.ui.setStatus(`⏱ ${formatTime(Math.max(0, ROUND_TIME - s.time))} · 🪙 ${s.score}`);
  }

  function buildBoard() {
    if (!s) return;
    const k = kitchenById(s.kitchen);
    clear(stationsEl);
    stationEls.length = 0;
    const prepRow = h('div', { class: 'krow' });
    const counterRow = h('div', { class: 'krow' });
    s.stations.forEach((st, i) => {
      const el = h('button', { class: 'kst', onclick: () => s && feedback(tapStation(s, i)) });
      stationEls.push(el);
      (st.kind === 'counter' ? counterRow : prepRow).appendChild(el);
    });
    stationsEl.append(prepRow, counterRow);
    clear(binsEl);
    binsEl.appendChild(h('button', { class: 'kbin plate', 'aria-label': 'Plate', onclick: () => s && feedback(tapBin(s, 'plate')) }, h('span', null, '🍽️'), h('small', null, 'Plate')));
    for (const ing of k.bins) {
      const spec = INGREDIENTS[ing];
      const tag = spec.process === 'chop' ? '🔪' : spec.process === 'cook' ? '🔥' : '';
      binsEl.appendChild(h('button', { class: 'kbin', 'aria-label': spec.name, onclick: () => s && feedback(tapBin(s, ing)) }, h('span', null, spec.icon), h('small', null, `${spec.name} ${tag}`)));
    }
    const n = k.bins.length + 1;
    root.style.setProperty('--kbcols', String(n <= 5 ? n : Math.ceil(n / 2)));
    lastKey = '';
    render(true);
  }

  function step(dt: number) {
    if (!s) return;
    const ev = tick(s, dt);
    if (ev.done) ctx.sound('pop');
    if (ev.warn) {
      ctx.sound('error');
      ctx.vibrate(30);
    }
    if (ev.burnt) {
      ctx.ui.toast('Something burnt! 💨', 1000);
      ctx.vibrate([40, 30, 40]);
    }
    if (ev.newOrder) {
      ctx.sound('ding');
    }
    if (ev.missed) {
      ctx.sound('lose');
      ctx.ui.toast('A customer left 😞 −10', 1200);
    }
    render();
    saveTimer += dt;
    if (saveTimer > 5) {
      saveTimer = 0;
      ctx.save(s);
    }
    if (ev.over) end();
  }

  function end() {
    if (!s) return;
    loop.stop();
    const st = starsFor(s.kitchen, s.score);
    const prog = getProgress();
    const wasLocked = s.kitchen < KITCHENS.length && !unlocked(s.kitchen + 1);
    prog.stars[s.kitchen] = Math.max(prog.stars[s.kitchen] ?? 0, st);
    ctx.prefs.set('progress', prog);
    ctx.reportEnd({ outcome: st >= 1 ? 'win' : 'loss', score: s.score });
    ctx.sound(st ? 'win' : 'lose');
    const k = kitchenById(s.kitchen);
    const next = s.kitchen < KITCHENS.length ? kitchenById(s.kitchen + 1) : null;
    const t = k.stars;
    const body = `<div class="kstars">${'⭐'.repeat(st)}${'☆'.repeat(3 - st)}</div>Score <b>${s.score}</b> · served ${s.served} · missed ${s.missed}<br><small>⭐ ${t[0]} · ⭐⭐ ${t[1]} · ⭐⭐⭐ ${t[2]}</small>${next && wasLocked && st >= 1 ? `<br>Unlocked: <b>${next.icon} ${next.name}</b>!` : ''}`;
    const myGen = gen;
    const kitchen = s.kitchen;
    void ctx.ui
      .overlay({
        title: st ? 'Service complete! 🎉' : 'Kitchen closed 😓',
        body,
        buttons: [
          ...(next && st >= 1 ? [{ label: `▶ ${next.name}`, value: 'next' }] : []),
          { label: '↻ Again', value: 'again', kind: next && st >= 1 ? ('ghost' as const) : undefined },
          { label: 'Kitchens', value: 'menu', kind: 'ghost' as const },
        ],
      })
      .then((v) => {
        if (myGen !== gen) return;
        if (v === 'next') start(kitchen + 1);
        else if (v === 'again') start(kitchen);
        else void menu();
      });
  }

  function start(kitchen: number) {
    gen++;
    s = newRound(kitchen);
    saveTimer = 0;
    buildBoard();
    ctx.save(s);
    ctx.ui.toast(`${kitchenById(kitchen).icon} ${kitchenById(kitchen).name} — open!`, 1400);
    loop.start();
  }

  async function menu() {
    gen++;
    loop.stop();
    const myGen = gen;
    const prog = getProgress();
    const list = h('div', { class: 'kmenu' });
    for (const k of KITCHENS) {
      const open = unlocked(k.id);
      const st = prog.stars[k.id] ?? 0;
      list.appendChild(
        h(
          'button',
          {
            class: `kpick${open ? '' : ' locked'}`,
            disabled: !open,
            onclick: () => {
              ctx.ui.closeOverlay();
              if (myGen === gen) start(k.id);
            },
          },
          h('span', { class: 'ki' }, open ? k.icon : '🔒'),
          h('span', { class: 'kt' }, h('b', null, k.name), h('small', null, open ? k.recipes.map((r) => r.icon).join(' ') : `Earn ⭐ in ${kitchenById(k.id - 1).name}`)),
          h('span', { class: 'ks' }, open ? `${'⭐'.repeat(st)}${'☆'.repeat(3 - st)}` : ''),
        ),
      );
    }
    ctx.ui.setStatus('Pick a kitchen');
    await ctx.ui.overlay({ title: '🍳 Kitchen Kerfuffle', body: list, buttons: [] });
  }

  return {
    mount(container) {
      ordersEl = h('div', { class: 'korders' });
      stationsEl = h('div', { class: 'kstations' });
      handEl = h('div', { class: 'khand', 'aria-live': 'polite' });
      binsEl = h('div', { class: 'kbins' });
      root = h(
        'div',
        { class: 'kroot' },
        h('div', { class: 'kleft' }, ordersEl, stationsEl),
        h(
          'div',
          { class: 'kright' },
          h(
            'div',
            { class: 'khandrow' },
            h('button', { class: 'kact trash', 'aria-label': 'Trash', onclick: () => s && feedback(tapTrash(s)) }, '🗑️'),
            handEl,
            h('button', { class: 'kact serve', 'aria-label': 'Serve', onclick: () => doServe() }, '🛎️'),
          ),
          binsEl,
        ),
      );
      container.appendChild(root);
      const saved = ctx.resume ? ctx.loadSave<KitchenState>() : null;
      if (saved && saved.status === 'playing') {
        s = saved;
        buildBoard();
        loop.start();
      } else void menu();
    },
    unmount() {
      gen++;
      loop.stop();
      if (s && s.status === 'playing') ctx.save(s);
    },
    restart() {
      if (s) start(s.kitchen);
      else void menu();
    },
    pause() {
      loop.stop();
      if (s && s.status === 'playing') ctx.save(s);
    },
    resume() {
      if (s && s.status === 'playing') loop.start();
    },
  };
}
