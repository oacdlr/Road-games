import { h } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { GameLoop } from '../../core/timer';
import { W, H, BW, BH, PADDLE_Y, PADDLE_H, BALL_R, LEVEL_COUNT, POWER_ICON, POWER_COLOR, makeLevel, step, launch, movePaddle, paddleW, type BState, type Ev } from './sim';
import './bricks.css';

interface Saved {
  level: number;
  lives: number;
  score: number;
}

const ROW_COLORS = ['#ef476f', '#f78c6b', '#ffd166', '#06d6a0', '#118ab2', '#9b5de5', '#f15bb5', '#4cc9f0', '#a3d13b', '#ff924c', '#e9c46a'];

export function create(ctx: GameContext): Game {
  let s: BState = makeLevel(1, Math.random);
  let gen = 0;
  let paused = true;
  let canvas: HTMLCanvasElement;
  let wrap: HTMLElement;
  let ro: ResizeObserver | null = null;
  let scale = 1;
  let flash = 0;
  let particles: { x: number; y: number; vx: number; vy: number; t: number; c: string }[] = [];
  let drag: { id: number; x0: number; px0: number; moved: boolean } | null = null;
  const loop = new GameLoop((dt) => frame(dt));

  const progress = () => ctx.prefs.get<number>('unlocked', 1);
  const save = () => ctx.save({ level: s.level, lives: s.lives, score: s.score } satisfies Saved);
  const status = () => ctx.ui.setStatus(`Lv ${s.level} · ${'❤'.repeat(Math.min(s.lives, 5))}${s.lives > 5 ? `+${s.lives - 5}` : ''} · ${s.score}`);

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

  function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, hh: number, r: number) {
    g.beginPath();
    g.roundRect(x, y, w, hh, r);
  }

  function draw() {
    const g = canvas.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    g.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    g.fillStyle = '#0d0f1c';
    g.fillRect(0, 0, W, H);
    // subtle grid
    g.strokeStyle = '#ffffff08';
    g.lineWidth = 1;
    for (let y = 0; y < H; y += 28) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }
    // Bricks
    for (const b of s.bricks) {
      if (b.hp >= 99) {
        const grd = g.createLinearGradient(b.x, b.y, b.x, b.y + BH);
        grd.addColorStop(0, '#d8dde6');
        grd.addColorStop(1, '#7d8597');
        g.fillStyle = grd;
        rr(g, b.x, b.y, BW, BH, 3);
        g.fill();
        g.strokeStyle = '#ffffff70';
        g.stroke();
        continue;
      }
      const col = ROW_COLORS[b.row % ROW_COLORS.length];
      g.fillStyle = col;
      g.globalAlpha = b.hp < b.maxHp ? 0.55 + 0.45 * (b.hp / b.maxHp) : 1;
      rr(g, b.x, b.y, BW, BH, 3);
      g.fill();
      g.globalAlpha = 1;
      g.fillStyle = '#ffffff40';
      g.fillRect(b.x + 2, b.y + 2, BW - 4, 3);
      if (b.maxHp > 1) {
        g.strokeStyle = '#fff';
        g.lineWidth = b.hp > 1 ? 2 : 1;
        rr(g, b.x + 1, b.y + 1, BW - 2, BH - 2, 3);
        g.stroke();
        g.lineWidth = 1;
      }
      if (b.power) {
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(b.x + BW / 2, b.y + BH / 2, 2.5, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Capsules
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const c of s.caps) {
      g.fillStyle = POWER_COLOR[c.kind];
      rr(g, c.x - 14, c.y - 8, 28, 16, 8);
      g.fill();
      g.fillStyle = '#fff';
      g.font = 'bold 11px system-ui, sans-serif';
      g.fillText(POWER_ICON[c.kind], c.x, c.y + 1);
    }
    // Lasers
    g.fillStyle = '#ffd166';
    for (const l of s.lasers) g.fillRect(l.x - 1.5, l.y - 8, 3, 10);
    // Paddle
    const pw = paddleW(s);
    const grd = g.createLinearGradient(0, PADDLE_Y, 0, PADDLE_Y + PADDLE_H);
    grd.addColorStop(0, s.effects.fire > 0 ? '#ffb38a' : '#a5b4fc');
    grd.addColorStop(1, s.effects.fire > 0 ? '#ff6b35' : '#6366f1');
    g.fillStyle = grd;
    rr(g, s.paddleX - pw / 2, PADDLE_Y, pw, PADDLE_H, 6);
    g.fill();
    if (s.effects.laser > 0) {
      g.fillStyle = '#ffd166';
      g.fillRect(s.paddleX - pw / 2 + 4, PADDLE_Y - 4, 4, 5);
      g.fillRect(s.paddleX + pw / 2 - 8, PADDLE_Y - 4, 4, 5);
    }
    // Balls
    for (const b of s.balls) {
      g.shadowColor = s.effects.fire > 0 ? '#ff6b35' : '#9ad7ff';
      g.shadowBlur = 10;
      g.fillStyle = s.effects.fire > 0 ? '#ffcf70' : '#fff';
      g.beginPath();
      g.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
      g.fill();
      g.shadowBlur = 0;
    }
    // Particles
    for (const p of particles) {
      g.globalAlpha = Math.max(0, p.t / 0.5);
      g.fillStyle = p.c;
      g.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    g.globalAlpha = 1;
    // Active effects
    const fx = (Object.entries(s.effects) as [keyof typeof s.effects, number][]).filter(([, t]) => t > 0);
    fx.forEach(([k, t], i) => {
      g.fillStyle = POWER_COLOR[k];
      g.font = 'bold 11px system-ui, sans-serif';
      g.textAlign = 'left';
      g.fillText(`${POWER_ICON[k]} ${Math.ceil(t)}`, 8 + i * 48, H - 14);
    });
    if (flash > 0) {
      g.fillStyle = `rgba(239,71,111,${flash * 0.5})`;
      g.fillRect(0, 0, W, H);
    }
    if (s.balls.some((b) => b.stuck != null) && !s.over) {
      g.fillStyle = '#ffffffb0';
      g.font = '600 15px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText('Tap to launch · drag to move', W / 2, PADDLE_Y - 60);
    }
  }

  function burst(x: number, y: number, c: string) {
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      particles.push({ x, y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, t: 0.5, c });
    }
  }

  function frame(dt: number) {
    const before = new Set(s.bricks);
    const evs = step(s, dt);
    if (evs.includes('brick')) for (const b of before) if (!s.bricks.includes(b)) burst(b.x + BW / 2, b.y + BH / 2, ROW_COLORS[b.row % ROW_COLORS.length]);
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 300 * dt;
      p.t -= dt;
    }
    particles = particles.filter((p) => p.t > 0);
    flash = Math.max(0, flash - dt * 2);
    handle(evs);
    draw();
  }

  function handle(evs: Ev[]) {
    if (!evs.length) return;
    const has = (e: Ev) => evs.includes(e);
    if (has('brick')) ctx.sound('pop');
    else if (has('steel')) ctx.sound('hit');
    else if (has('paddle')) ctx.sound('tap');
    if (has('power')) {
      ctx.sound('coin');
      ctx.vibrate(15);
    }
    if (has('brick') || has('power') || has('lose')) status();
    if (has('lose')) {
      flash = 1;
      ctx.vibrate([40, 30, 40]);
      ctx.sound('miss');
      save();
    }
    if (has('over')) {
      loop.stop();
      ctx.sound('lose');
      ctx.reportEnd({ outcome: 'loss', score: s.score });
      setTimeout(() => void ctx.ui.gameOver('Game over', `Level ${s.level} · score <b>${s.score}</b>`), 500);
    }
    if (has('clear')) void levelClear();
  }

  async function levelClear() {
    loop.stop();
    draw();
    const myGen = gen;
    ctx.sound('win');
    ctx.vibrate([20, 40, 20]);
    status();
    const next = s.level + 1;
    if (next > LEVEL_COUNT) {
      ctx.reportEnd({ outcome: 'win', score: s.score });
      void ctx.ui.gameOver('All 20 levels cleared! 🏆', `Final score <b>${s.score}</b> with ${s.lives} ❤ left`);
      return;
    }
    ctx.prefs.set('unlocked', Math.max(progress(), next));
    const carry = { lives: s.lives, score: s.score };
    await ctx.ui.overlay({ title: `Level ${s.level} cleared! 🎉`, body: `Score ${s.score} · ${s.lives} ❤`, buttons: [{ label: `Level ${next} ▶`, value: 'next' }] });
    if (myGen !== gen) return;
    s = makeLevel(next, Math.random, carry);
    save();
    status();
    paused = false;
    loop.start();
  }

  function onDown(e: PointerEvent) {
    if (paused || s.over) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x0: e.clientX, px0: s.paddleX, moved: false };
  }

  function onMove(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    if (Math.abs(dx) > 6) drag.moved = true;
    // Relative drag (1.4× gain) so your finger never hides the paddle.
    movePaddle(s, drag.px0 + (dx / scale) * 1.4);
  }

  function onUp(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && launch(s)) ctx.sound('whoosh');
    drag = null;
  }

  function onKey(e: KeyboardEvent) {
    if (paused) return;
    if (e.key === 'ArrowLeft') movePaddle(s, s.paddleX - 24);
    else if (e.key === 'ArrowRight') movePaddle(s, s.paddleX + 24);
    else if (e.key === ' ') launch(s);
    else return;
    e.preventDefault();
  }

  function begin(level: number, carry?: { lives: number; score: number }) {
    s = makeLevel(level, Math.random, carry);
    particles = [];
    save();
    status();
    resize();
    paused = false;
    loop.start();
  }

  async function newGameFlow() {
    gen++;
    const myGen = gen;
    loop.stop();
    paused = true;
    const un = progress();
    const opts = [];
    for (let l = 1; l <= Math.min(un, LEVEL_COUNT); l++) opts.push({ value: String(l), label: `${l}` });
    const o = await ctx.ui.setup([{ key: 'level', label: 'Start at level', default: String(Math.min(un, LEVEL_COUNT)), options: opts }], 'Brick Blitz');
    if (myGen !== gen) return;
    begin(Number(o.level));
  }

  return {
    mount(container) {
      canvas = h('canvas', { class: 'bkcanvas', 'aria-label': 'Playfield' });
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onUp);
      wrap = h('div', { class: 'bkwrap' }, canvas);
      container.appendChild(h('div', { class: 'bkroot' }, wrap));
      ro = new ResizeObserver(resize);
      ro.observe(wrap);
      window.addEventListener('keydown', onKey);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) begin(saved.level, { lives: saved.lives, score: saved.score });
      else void newGameFlow();
    },
    unmount() {
      gen++;
      loop.stop();
      ro?.disconnect();
      window.removeEventListener('keydown', onKey);
    },
    restart() {
      void newGameFlow();
    },
    pause() {
      paused = true;
      loop.stop();
      drag = null;
    },
    resume() {
      if (s.over || s.cleared) return;
      paused = false;
      loop.start();
    },
  };
}
