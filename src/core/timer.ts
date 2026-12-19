/** requestAnimationFrame loop with pause support and clamped delta time (seconds). */
export class GameLoop {
  private raf = 0;
  private last = 0;
  private running = false;

  constructor(private tick: (dt: number) => void) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const step = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.tick(dt);
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  get isRunning(): boolean {
    return this.running;
  }
}

/** Pausable stopwatch whose elapsed time can be saved and restored. */
export class Stopwatch {
  private startedAt: number | null = null;
  constructor(private accumulated = 0) {}
  start(): void {
    if (this.startedAt == null) this.startedAt = performance.now();
  }
  pause(): void {
    if (this.startedAt != null) {
      this.accumulated += (performance.now() - this.startedAt) / 1000;
      this.startedAt = null;
    }
  }
  reset(seconds = 0): void {
    this.accumulated = seconds;
    this.startedAt = null;
  }
  get seconds(): number {
    return this.accumulated + (this.startedAt != null ? (performance.now() - this.startedAt) / 1000 : 0);
  }
  get running(): boolean {
    return this.startedAt != null;
  }
}

/** setInterval wrapper that can be paused. */
export class Ticker {
  private id: number | undefined;
  constructor(private fn: () => void, private ms: number) {}
  start(): void {
    this.stop();
    this.id = window.setInterval(this.fn, this.ms);
  }
  stop(): void {
    if (this.id !== undefined) window.clearInterval(this.id);
    this.id = undefined;
  }
  setInterval(ms: number): void {
    this.ms = ms;
    if (this.id !== undefined) this.start();
  }
}
