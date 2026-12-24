import { h } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { GameLoop } from '../../core/timer';
import { W, H, R, RH, ROWS, SHOOTER, COLORS, newLevel, trace, shoot, center, clampAngle, rowLen, type BState, type ShotResult } from './sim';
import './bubbles.css';

interface Saved {
  s: BState;
}

interface Fx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  t: number;
  kind: 'pop' | 'drop';
}

export function create(ctx: GameContext): Game {
  let s: BState = newLevel(1, Math.random);
  let gen = 0;
  let canvas: HTMLCanvasElement;
  let wrap: HTMLElement;
  let ro: ResizeObserver | null = null;
  let scale = 1;
  let aim: number | null = null;
  let flying: { path: [number, number][]; seg: number; x: number; y: number; color: number; angle: number } | null = null;
  let fx: Fx[] = [];
  let shake = 0;
  let paused = false;
  const loop = new GameLoop((dt) => frame(dt));

  const save = () => !s.over && ctx.save({ s } satisfies Saved);
  const status = () => ctx.ui.setStatus(`Level ${s.level} · ${s.score.toLocaleString()} pts`);

  function resize() {
    const r = { w: wrap.clientWidth - 8, h: wrap.clientHeight - 8 };
    scale = Math.min(r.w / W, r.h / H);
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = `${W * scale}px`;
    canvas.style.height = `${H * scale}px`;
    canvas.width = Math.round(W * scale * dpr);
    canvas.height = Math.round(H * scale * dpr);
    draw();
  }

  function bubble(g: CanvasRenderingContext2D, x: number, y: number, color: number, rad = R - 1) {
    const grd = g.createRadialGradient(x - rad * 0.35, y - rad * 0.4, rad * 0.15, x, y, rad);
    grd.addColorStop(0, '#ffffffd0');
    grd.addColorStop(0.25, COLORS[color]);
    grd.addColorStop(1, shade(COLORS[color]));
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  }

  function shade(hex: string) {
    const n = parseInt(hex.slice(1), 16);
    const f = (v: number) => Math.max(0, Math.floor(v * 0.55));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }

  function draw() {
    const g = canvas.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    g.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    g.fillStyle = '#10122a';
    g.fillRect(0, 0, W, H);
    if (shake > 0) g.translate((Math.random() - 0.5) * 6 * shake, 0);
    // Danger line
    const lineY = R + ROWS * RH - R;
    g.strokeStyle = '#ef476f60';
    g.setLineDash([6, 6]);
    g.beginPath();
    g.moveTo(0, lineY);
    g.lineTo(W, lineY);
    g.stroke();
    g.setLineDash([]);
    // Grid
    s.grid.forEach((row, r) =>
      row.forEach((v, c) => {
        if (v < 0) return;
        const [x, y] = center(s, r, c);
        bubble(g, x, y, v);
      }),
    );
    // Aim guide
    if (aim != null && !flying && !s.over) {
      const t = trace(s, aim);
      g.strokeStyle = COLORS[s.current] + 'b0';
      g.lineWidth = 3;
      g.setLineDash([2, 9]);
      g.lineCap = 'round';
      g.beginPath();
      t.path.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
      g.setLineDash([]);
      const [cr, cc] = t.cell;
      if (cc < rowLen(s, cr)) {
        const [gx, gy] = center(s, cr, cc);
        g.strokeStyle = '#ffffff70';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(gx, gy, R - 2, 0, Math.PI * 2);
        g.stroke();
      }
    }
    // Shooter base
    g.fillStyle = '#ffffff10';
    g.beginPath();
    g.arc(SHOOTER.x, SHOOTER.y, R + 10, 0, Math.PI * 2);
    g.fill();
    const a = aim ?? -Math.PI / 2;
    g.strokeStyle = '#ffffff60';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(SHOOTER.x, SHOOTER.y);
    g.lineTo(SHOOTER.x + Math.cos(a) * (R + 16), SHOOTER.y + Math.sin(a) * (R + 16));
    g.stroke();
    if (!flying && !s.over) bubble(g, SHOOTER.x, SHOOTER.y, s.current);
    // Next bubble (tap to swap)
    bubble(g, SHOOTER.x + 74, SHOOTER.y + 14, s.next, R * 0.7);
    g.fillStyle = '#ffffff80';
    g.font = '600 11px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('next ⇄', SHOOTER.x + 74, SHOOTER.y + 44);
    // Ceiling countdown
    g.textAlign = 'left';
    g.fillText(`Rows drop in ${s.untilPush}`, 10, H - 12);
    for (let i = 0; i < s.untilPush; i++) {
      g.fillStyle = i < 2 ? '#ef476f' : '#ffffff50';
      g.beginPath();
      g.arc(14 + i * 10, H - 30, 3, 0, Math.PI * 2);
      g.fill();
    }
    if (flying) bubble(g, flying.x, flying.y, flying.color);
    for (const f of fx) {
      g.globalAlpha = Math.max(0, Math.min(1, f.t * 2));
      if (f.kind === 'pop') {
        g.strokeStyle = COLORS[f.color];
        g.lineWidth = 2;
        g.beginPath();
        g.arc(f.x, f.y, R * (1.6 - f.t), 0, Math.PI * 2);
        g.stroke();
      } else bubble(g, f.x, f.y, f.color);
    }
    g.globalAlpha = 1;
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  function frame(dt: number) {
    if (flying) {
      // Advance along the path at constant speed.
      let dist = 900 * dt;
      while (dist > 0 && flying) {
        const [tx, ty] = flying.path[flying.seg + 1];
        const dx = tx - flying.x;
        const dy = ty - flying.y;
        const len = Math.hypot(dx, dy);
        if (len <= dist) {
          flying.x = tx;
          flying.y = ty;
          dist -= len;
          flying.seg++;
          if (flying.seg >= flying.path.length - 1) land();
          else ctx.sound('tap');
        } else {
          flying.x += (dx / len) * dist;
          flying.y += (dy / len) * dist;
          dist = 0;
        }
      }
    }
    for (const f of fx) {
      f.t -= dt;
      if (f.kind === 'drop') {
        f.vy += 900 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
      }
    }
    fx = fx.filter((f) => f.t > 0 && f.y < H + R);
    shake = Math.max(0, shake - dt * 3);
    draw();
    if (!flying && !fx.length && shake === 0 && aim == null) loop.stop();
  }

  function kick() {
    if (!paused) loop.start();
  }

  function land() {
    if (!flying) return;
    const angle = flying.angle;
    flying = null;
    const res: ShotResult = shoot(s, angle, Math.random);
    for (const [r, c, col] of res.popped) {
      const [x, y] = center(s, r, c);
      fx.push({ x, y, vx: 0, vy: 0, color: col, t: 0.5, kind: 'pop' });
    }
    for (const [r, c, col] of res.dropped) {
      const [x, y] = center(s, r, c);
      fx.push({ x, y, vx: (Math.random() - 0.5) * 120, vy: -60 - Math.random() * 80, color: col, t: 1.5, kind: 'drop' });
    }
    if (res.popped.length) {
      ctx.sound('pop');
      ctx.vibrate(res.dropped.length ? [15, 30, 15] : 12);
      if (res.dropped.length) setTimeout(() => ctx.sound('coin'), 120);
    } else ctx.sound('place');
    if (res.pushed) {
      shake = 1;
      ctx.sound('hit');
      ctx.vibrate(40);
    }
    status();
    if (s.over) {
      ctx.sound('lose');
      ctx.clearSave();
      ctx.reportEnd({ outcome: 'loss', score: s.score });
      setTimeout(() => void ctx.ui.gameOver('The bubbles reached the line!', `Level ${s.level} · <b>${s.score.toLocaleString()}</b> pts`), 600);
      return;
    }
    if (res.cleared) return void levelUp();
    save();
  }

  async function levelUp() {
    const myGen = gen;
    ctx.sound('win');
    ctx.vibrate([20, 40, 20]);
    ctx.prefs.set('best', Math.max(ctx.prefs.get<number>('best', 0), s.level));
    await new Promise((r) => setTimeout(r, 600));
    if (myGen !== gen) return;
    await ctx.ui.overlay({ title: `Level ${s.level} cleared! 🫧`, body: `${s.score.toLocaleString()} pts · next: more colors, faster ceiling`, buttons: [{ label: `Level ${s.level + 1} ▶`, value: 'n' }] });
    if (myGen !== gen) return;
    s = newLevel(s.level + 1, Math.random, s.score);
    save();
    status();
    draw();
  }

  function angleTo(e: PointerEvent) {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / scale;
    const y = (e.clientY - r.top) / scale;
    return { x, y, a: clampAngle(Math.atan2(y - SHOOTER.y, x - SHOOTER.x)) };
  }

  function onDown(e: PointerEvent) {
    if (flying || s.over || paused) return;
    e.preventDefault();
    const p = angleTo(e);
    // Tap on the "next" bubble swaps.
    if (Math.hypot(p.x - (SHOOTER.x + 74), p.y - (SHOOTER.y + 14)) < R + 6) {
      [s.current, s.next] = [s.next, s.current];
      ctx.sound('tap');
      save();
      draw();
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    aim = p.a;
    kick();
  }

  function onMove(e: PointerEvent) {
    if (aim == null) return;
    aim = angleTo(e).a;
  }

  function onUp(e: PointerEvent) {
    if (aim == null) return;
    const p = angleTo(e);
    aim = null;
    // Releasing below the shooter cancels.
    if (p.y > SHOOTER.y + 10) return void draw();
    const t = trace(s, p.a);
    flying = { path: t.path, seg: 0, x: t.path[0][0], y: t.path[0][1], color: s.current, angle: p.a };
    ctx.sound('whoosh');
    kick();
  }

  async function newGameFlow() {
    gen++;
    const myGen = gen;
    const best = ctx.prefs.get<number>('best', 0);
    const opts = [{ value: '1', label: 'Level 1' }];
    if (best >= 3) opts.push({ value: String(Math.max(1, best - 1)), label: `Level ${Math.max(1, best - 1)}` });
    const o = await ctx.ui.setup([{ key: 'start', label: 'Start at', default: '1', options: opts }], 'Bubble Pop');
    if (myGen !== gen) return;
    s = newLevel(Number(o.start), Math.random);
    fx = [];
    flying = null;
    save();
    status();
    resize();
  }

  return {
    mount(container) {
      canvas = h('canvas', { class: 'bbcanvas', 'aria-label': 'Bubble field' });
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', () => {
        aim = null;
        draw();
      });
      wrap = h('div', { class: 'bbwrap' }, canvas);
      container.appendChild(h('div', { class: 'bbroot' }, wrap));
      ro = new ResizeObserver(resize);
      ro.observe(wrap);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        s = saved.s;
        status();
        resize();
      } else void newGameFlow();
    },
    unmount() {
      gen++;
      loop.stop();
      ro?.disconnect();
    },
    restart() {
      void newGameFlow();
    },
    pause() {
      paused = true;
      loop.stop();
    },
    resume() {
      paused = false;
      if (flying || fx.length) loop.start();
    },
  };
}

