import { h, clear } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { GameLoop } from '../../core/timer';
import { ROWS, COLS, DEFS, ENEMIES, LEVEL_COUNT, newLevel, unlockedDefs, canPlace, place, dig, collectAt, tick, progress, stars, type LaneState, type DefKind } from './sim';
import './sprout.css';

const SHOT_COLOR: Record<string, string> = { berry: '#7b2cbf', frost: '#90e0ef', spike: '#80b918', fire: '#ff7b00' };

export function create(ctx: GameContext): Game {
  let s: LaneState | null = null;
  let selected: DefKind | 'shovel' | null = null;
  let speed = 1;
  let gen = 0;
  let canvas: HTMLCanvasElement;
  let fieldWrap: HTMLElement;
  let cardsEl: HTMLElement;
  let dewEl: HTMLElement;
  let progEl: HTMLElement;
  let speedBtn: HTMLButtonElement;
  let ro: ResizeObserver | null = null;
  let saveTimer = 0;
  let portrait = true;
  // Pixel geometry of the field.
  let cellA = 40; // size along the lane
  let cellB = 40; // size across lanes
  let originX = 0;
  let originY = 0;
  const cardEls = new Map<string, HTMLButtonElement>();
  const loop = new GameLoop((dt) => step(dt));

  const progressKey = 'progress';
  const getProgress = () => ctx.prefs.get<{ unlocked: number; stars: Record<number, number> }>(progressKey, { unlocked: 1, stars: {} });

  /** Lane position (along 0..COLS, across 0..ROWS) → canvas pixels. */
  // The lane axis spans along ∈ [-1, COLS]: the extra cell at -1 is the bees' nest.
  function toPx(along: number, lane: number): [number, number] {
    if (portrait) return [originX + lane * cellB, originY + (COLS - along) * cellA];
    return [originX + (along + 1) * cellA, originY + lane * cellB];
  }
  function fromPx(px: number, py: number): [number, number] {
    if (portrait) return [COLS - (py - originY) / cellA, (px - originX) / cellB];
    return [(px - originX) / cellA - 1, (py - originY) / cellB];
  }

  function resize() {
    const cs = getComputedStyle(fieldWrap);
    const r = {
      width: fieldWrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
      height: fieldWrap.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom),
    };
    const dpr = window.devicePixelRatio || 1;
    portrait = r.height >= r.width * 0.9;
    // Field spans COLS + 1 cells along the lane (extra room for bees and entering enemies).
    if (portrait) {
      cellB = Math.min(r.width / ROWS, (r.height / (COLS + 1)) * 1.6);
      cellA = Math.min(r.height / (COLS + 1), cellB * 1.1);
    } else {
      cellB = Math.min(r.height / ROWS, (r.width / (COLS + 1)) * 1.4);
      cellA = Math.min(r.width / (COLS + 1), cellB * 1.15);
    }
    const w = portrait ? cellB * ROWS : cellA * (COLS + 1);
    const hh = portrait ? cellA * (COLS + 1) : cellB * ROWS;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${hh}px`;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hh * dpr);
    originX = 0;
    originY = 0;
    draw();
  }

  function emoji(g: CanvasRenderingContext2D, ch: string, x: number, y: number, size: number) {
    g.font = `${size}px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
    g.fillText(ch, x, y);
  }

  function bar(g: CanvasRenderingContext2D, x: number, y: number, w: number, frac: number, color: string) {
    g.fillStyle = '#0008';
    g.fillRect(x - w / 2, y, w, 4);
    g.fillStyle = color;
    g.fillRect(x - w / 2, y, w * Math.max(0, frac), 4);
  }

  function draw() {
    if (!s) return;
    const g = canvas.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = canvas.width / dpr;
    const H = canvas.height / dpr;
    g.clearRect(0, 0, W, H);
    // Lanes.
    for (let lane = 0; lane < ROWS; lane++) {
      const open = s.lanes.includes(lane);
      for (let c = -1; c < COLS; c++) {
        const [x, y] = portrait ? toPx(c + 1, lane) : toPx(c, lane);
        g.fillStyle = c === -1 ? '#3b2f2f' : !open ? '#4a3b2a' : (lane + c) % 2 ? '#5fa34a' : '#6db552';
        g.fillRect(x, y, portrait ? cellB : cellA, portrait ? cellA : cellB);
      }
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const unit = Math.min(cellA, cellB);
    // Bees at the home end.
    s.bees.forEach((b, lane) => {
      if (!b || !s!.lanes.includes(lane)) return;
      const [x, y] = toPx(-0.5, lane + 0.5);
      emoji(g, '🐝', x, y, unit * 0.5);
    });
    // Defenders.
    for (const d of s.defenders) {
      const [x, y] = toPx(d.col + 0.5, d.row + 0.5);
      const bob = d.kind === 'boom' ? Math.sin(s.time * 30) * 2 : Math.sin(s.time * 3 + d.id) * 1.5;
      emoji(g, DEFS[d.kind].icon, x, y + bob, unit * 0.72);
      if (d.hp < DEFS[d.kind].hp && d.kind !== 'boom') bar(g, x, y + unit * 0.38, unit * 0.7, d.hp / DEFS[d.kind].hp, '#06d6a0');
    }
    // Enemies.
    for (const e of s.enemies) {
      const [x, y] = toPx(e.x, e.row + 0.5);
      const wobble = e.eating ? Math.sin(s.time * 20) * 2 : Math.sin(s.time * 6 + e.id) * 1.5;
      g.save();
      if (e.slow > 0) g.filter = 'hue-rotate(160deg) saturate(1.5)';
      emoji(g, ENEMIES[e.kind].icon, x + (portrait ? wobble : 0), y + (portrait ? 0 : wobble), unit * (e.kind === 'king' ? 1.05 : 0.75));
      g.restore();
      if (e.hp < e.maxHp) bar(g, x, y - unit * 0.48, unit * 0.7, e.hp / e.maxHp, '#ff6b6b');
      if (e.shield > 0) bar(g, x, y - unit * 0.56, unit * 0.7, e.shield / (ENEMIES[e.kind].shield ?? 1), '#4cc9f0');
    }
    // Shots.
    for (const sh of s.shots) {
      const [x, y] = toPx(sh.x, sh.row + 0.5);
      g.fillStyle = SHOT_COLOR[sh.kind];
      g.beginPath();
      g.arc(x, y, unit * (sh.kind === 'fire' ? 0.12 : 0.09), 0, Math.PI * 2);
      g.fill();
    }
    // Effects.
    for (const f of s.fx) {
      const [x, y] = toPx(f.x, f.row + 0.5);
      if (f.kind === 'boom') {
        g.fillStyle = `rgba(255,170,40,${0.7 - f.age})`;
        g.beginPath();
        g.arc(x, y, unit * (0.5 + f.age * 3), 0, Math.PI * 2);
        g.fill();
      } else if (f.kind === 'splash') {
        g.fillStyle = `rgba(255,120,0,${0.6 - f.age})`;
        g.beginPath();
        g.arc(x, y, unit * (0.2 + f.age), 0, Math.PI * 2);
        g.fill();
      } else if (f.kind === 'pop') {
        emoji(g, '💨', x, y, unit * (0.4 + f.age));
      } else if (f.kind === 'bee') {
        const [bx, by] = toPx(-0.5 + f.age * 7, f.row + 0.5);
        emoji(g, '🐝', bx, by, unit * 0.7);
      }
    }
    // Dew drops.
    for (const d of s.drops) {
      const [x, y] = toPx(d.x, d.y);
      g.fillStyle = 'rgba(140,220,255,0.25)';
      g.beginPath();
      g.arc(x, y, unit * 0.38, 0, Math.PI * 2);
      g.fill();
      emoji(g, '💧', x, y + Math.sin(s.time * 4 + d.id) * 2, unit * 0.5);
    }
  }

  function buildCards() {
    clear(cardsEl);
    cardEls.clear();
    if (!s) return;
    for (const k of unlockedDefs(s.level)) {
      const spec = DEFS[k];
      const b = h('button', { class: 'scard', 'aria-label': `${spec.name}, ${spec.cost} dew`, title: spec.desc, onclick: () => selectCard(k) }, h('span', { class: 'si' }, spec.icon), h('small', null, String(spec.cost)), h('i', { class: 'cd' }));
      cardEls.set(k, b);
      cardsEl.appendChild(b);
    }
    const sh = h('button', { class: 'scard shovel', 'aria-label': 'Dig up a defender', onclick: () => selectCard('shovel') }, h('span', { class: 'si' }, '⛏'), h('small', null, 'dig'));
    cardEls.set('shovel', sh);
    cardsEl.appendChild(sh);
  }

  function selectCard(k: DefKind | 'shovel') {
    if (!s) return;
    if (k !== 'shovel' && selected !== k) {
      if (s.dew < DEFS[k].cost) {
        ctx.sound('error');
        ctx.ui.toast('Not enough dew 💧', 900);
        return;
      }
      if ((s.cooldowns[k] ?? 0) > 0) {
        ctx.sound('error');
        ctx.ui.toast('Still recharging…', 800);
        return;
      }
    }
    selected = selected === k ? null : k;
    ctx.sound('tap');
    hud();
  }

  let lastHud = '';
  function hud() {
    if (!s) return;
    const key = `${s.dew}|${selected}|${Object.values(s.cooldowns).map((v) => Math.ceil((v ?? 0) * 4)).join(',')}|${Math.round(progress(s) * 50)}`;
    if (key === lastHud) return;
    lastHud = key;
    dewEl.textContent = String(s.dew);
    for (const [k, el] of cardEls) {
      el.classList.toggle('sel', selected === k);
      if (k === 'shovel') continue;
      const spec = DEFS[k as DefKind];
      const cd = s.cooldowns[k as DefKind] ?? 0;
      el.classList.toggle('poor', s.dew < spec.cost);
      el.style.setProperty('--cd', `${(cd / spec.cooldown) * 100}%`);
    }
    progEl.style.setProperty('--p', `${progress(s) * 100}%`);
  }

  function onTap(e: PointerEvent) {
    if (!s || s.status !== 'playing') return;
    const r = canvas.getBoundingClientRect();
    const [along, across] = fromPx(e.clientX - r.left, e.clientY - r.top);
    // Dew first (forgiving radius).
    const got = collectAt(s, along, across, 0.9);
    if (got) {
      ctx.sound('coin');
      ctx.vibrate(8);
      hud();
      return;
    }
    const col = Math.floor(along);
    const row = Math.floor(across);
    if (!selected) return;
    if (selected === 'shovel') {
      if (dig(s, row, col)) {
        ctx.sound('whoosh');
        selected = null;
      }
      hud();
      return;
    }
    const why = canPlace(s, selected, row, col);
    if (why) {
      ctx.sound('error');
      ctx.ui.toast(why, 800);
      return;
    }
    place(s, selected, row, col);
    ctx.sound('place');
    ctx.vibrate(12);
    selected = null;
    hud();
  }

  function step(dt: number) {
    if (!s) return;
    let ev = null;
    // Sub-step for stability at 2× speed.
    for (let i = 0; i < speed; i++) {
      ev = tick(s, dt);
      if (ev.huge) {
        ctx.ui.toast('🚩 A huge wave is coming!', 1800);
        ctx.sound('whoosh');
        ctx.vibrate([40, 40, 40]);
      }
      if (ev.kills) ctx.sound('pop');
      if (ev.eaten) {
        ctx.sound('chop');
        ctx.vibrate(20);
      }
      if (ev.booms) {
        ctx.sound('sink');
        ctx.vibrate(60);
      }
      if (ev.bees) {
        ctx.sound('whoosh');
        ctx.ui.toast('🐝 Bee to the rescue! (one per lane)', 1500);
      }
    }
    // Auto-collect old dew so nobody loses out on a bumpy bus.
    const old = s.drops.filter((d) => d.age > 6 && d.y >= d.targetY);
    for (const d of old) {
      s.drops.splice(s.drops.indexOf(d), 1);
      s.dew += d.value;
    }
    draw();
    hud();
    saveTimer += dt;
    if (saveTimer > 5) {
      saveTimer = 0;
      ctx.save({ s, speed });
    }
    if (s.status !== 'playing') end();
  }

  function end() {
    if (!s) return;
    loop.stop();
    const lvl = s.level;
    if (s.status === 'won') {
      const st = stars(s);
      const prog = getProgress();
      prog.unlocked = Math.max(prog.unlocked, Math.min(LEVEL_COUNT, lvl + 1));
      prog.stars[lvl] = Math.max(prog.stars[lvl] ?? 0, st);
      ctx.prefs.set(progressKey, prog);
      ctx.reportEnd({ outcome: 'win', score: lvl });
      ctx.sound('win');
      ctx.vibrate([30, 50, 30]);
      ctx.ui.setStatus(`Level ${lvl} cleared!`);
      const unlocks = Object.values(DEFS).filter((d) => d.unlock === lvl + 1);
      const newEnemies = Object.values(ENEMIES).filter((d) => d.unlock === lvl + 1);
      const body = `${'⭐'.repeat(st)}${'☆'.repeat(3 - st)}<br>${unlocks.length ? `New defender: <b>${unlocks.map((u) => `${u.icon} ${u.name}`).join(', ')}</b><br>` : ''}${newEnemies.length ? `Watch out for: <b>${newEnemies.map((u) => `${u.icon} ${u.name}`).join(', ')}</b>` : ''}`;
      const myGen = gen;
      void ctx.ui
        .overlay({
          title: lvl === LEVEL_COUNT ? 'Garden saved! 🏆' : `Level ${lvl} cleared! 🎉`,
          body,
          buttons: lvl < LEVEL_COUNT ? [{ label: `▶ Level ${lvl + 1}`, value: 'next' }, { label: 'Level select', value: 'menu', kind: 'ghost' }] : [{ label: 'Level select', value: 'menu' }],
        })
        .then((v) => {
          if (myGen !== gen) return;
          if (v === 'next') startLevel(lvl + 1);
          else void levelSelect();
        });
    } else {
      ctx.reportEnd({ outcome: 'loss' });
      ctx.sound('lose');
      ctx.vibrate([100, 50, 100]);
      ctx.ui.setStatus('The Gloomies got through!');
      const myGen = gen;
      void ctx.ui
        .overlay({ title: 'The Gloomies got through 🐌', body: 'Try planting more defenders early — and grab that dew!', buttons: [{ label: '↻ Retry', value: 'retry' }, { label: 'Level select', value: 'menu', kind: 'ghost' }] })
        .then((v) => {
          if (myGen !== gen) return;
          if (v === 'retry') startLevel(lvl);
          else void levelSelect();
        });
    }
  }

  function startLevel(level: number) {
    gen++;
    s = newLevel(level);
    selected = null;
    saveTimer = 0;
    lastHud = '';
    buildCards();
    resize();
    hud();
    ctx.ui.setStatus(`Level ${level} of ${LEVEL_COUNT}`);
    ctx.save({ s, speed });
    const newDef = Object.values(DEFS).filter((d) => d.unlock === level);
    if (level > 1 && newDef.length) ctx.ui.toast(`New: ${newDef.map((d) => `${d.icon} ${d.name}`).join(', ')}`, 2200);
    loop.start();
  }

  async function levelSelect() {
    gen++;
    loop.stop();
    const myGen = gen;
    const prog = getProgress();
    const grid = h('div', { class: 'slevels' });
    let chosen = 0;
    for (let l = 1; l <= LEVEL_COUNT; l++) {
      const locked = l > prog.unlocked;
      const st = prog.stars[l] ?? 0;
      grid.appendChild(
        h(
          'button',
          {
            class: `slevel${locked ? ' locked' : ''}`,
            disabled: locked,
            onclick: () => {
              chosen = l;
              ctx.ui.closeOverlay();
              if (myGen === gen) startLevel(chosen);
            },
          },
          h('b', null, locked ? '🔒' : String(l)),
          h('small', null, locked ? '' : st ? '⭐'.repeat(st) : '·'),
        ),
      );
    }
    ctx.ui.setStatus('Choose a level');
    await ctx.ui.overlay({ title: '🌼 Sprout Siege', body: grid, buttons: [] });
  }

  return {
    mount(container) {
      canvas = h('canvas', { class: 'sfield', 'aria-label': 'Garden' });
      canvas.addEventListener('pointerdown', onTap);
      fieldWrap = h('div', { class: 'swrapf' }, canvas);
      cardsEl = h('div', { class: 'scards' });
      dewEl = h('b', null, '0');
      progEl = h('div', { class: 'sprog' }, h('i'), h('span', null, '🚩'));
      speedBtn = h('button', { class: 'btn small', 'aria-label': 'Game speed', onclick: () => { speed = speed === 1 ? 2 : 1; speedBtn.textContent = speed === 1 ? '⏩ 1×' : '⏩ 2×'; ctx.sound('tap'); } }, '⏩ 1×');
      container.appendChild(
        h(
          'div',
          { class: 'sroot' },
          h('div', { class: 'shud' }, h('span', { class: 'pill sdew' }, '💧 ', dewEl), cardsEl),
          h('div', { class: 'game-bar sbar' }, progEl, speedBtn),
          fieldWrap,
        ),
      );
      ro = new ResizeObserver(() => resize());
      ro.observe(fieldWrap);
      const saved = ctx.resume ? ctx.loadSave<{ s: LaneState; speed: number }>() : null;
      if (saved && saved.s.status === 'playing') {
        s = saved.s;
        speed = saved.speed ?? 1;
        speedBtn.textContent = speed === 1 ? '⏩ 1×' : '⏩ 2×';
        buildCards();
        resize();
        hud();
        ctx.ui.setStatus(`Level ${s.level} of ${LEVEL_COUNT}`);
        loop.start();
      } else void levelSelect();
    },
    unmount() {
      gen++;
      loop.stop();
      if (s && s.status === 'playing') ctx.save({ s, speed });
      ro?.disconnect();
    },
    restart() {
      if (s) startLevel(s.level);
      else void levelSelect();
    },
    pause() {
      loop.stop();
      if (s && s.status === 'playing') ctx.save({ s, speed });
    },
    resume() {
      if (s && s.status === 'playing') loop.start();
    },
  };
}
