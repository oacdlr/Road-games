import { settings } from './settings';
import type { SoundName } from './types';

/** Tiny WebAudio synth: no audio files, nothing to download. Silent unless the user enables sound. */
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const AC = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext })
    .AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

type Note = [freq: number, dur: number, type?: OscillatorType, delay?: number, gain?: number, slideTo?: number];

const SOUNDS: Record<SoundName, Note[]> = {
  tap: [[660, 0.05, 'triangle', 0, 0.15]],
  move: [[440, 0.07, 'triangle', 0, 0.2]],
  place: [[330, 0.08, 'sine', 0, 0.25, 220]],
  capture: [[300, 0.08, 'square', 0, 0.12], [200, 0.1, 'square', 0.06, 0.12]],
  pop: [[880, 0.06, 'sine', 0, 0.2, 1320]],
  win: [[523, 0.12, 'triangle'], [659, 0.12, 'triangle', 0.12], [784, 0.12, 'triangle', 0.24], [1046, 0.25, 'triangle', 0.36]],
  lose: [[392, 0.18, 'sawtooth', 0, 0.1], [330, 0.18, 'sawtooth', 0.18, 0.1], [262, 0.3, 'sawtooth', 0.36, 0.1]],
  error: [[160, 0.12, 'square', 0, 0.1]],
  hit: [[180, 0.15, 'sawtooth', 0, 0.2, 60]],
  miss: [[600, 0.1, 'sine', 0, 0.12, 300]],
  sink: [[220, 0.2, 'sawtooth', 0, 0.2, 50], [110, 0.3, 'sawtooth', 0.15, 0.2, 40]],
  coin: [[988, 0.06, 'square', 0, 0.1], [1319, 0.12, 'square', 0.06, 0.1]],
  chop: [[1200, 0.03, 'square', 0, 0.08, 400]],
  sizzle: [[2000, 0.15, 'sawtooth', 0, 0.03, 1500]],
  ding: [[1568, 0.25, 'sine', 0, 0.2]],
  whoosh: [[200, 0.2, 'sine', 0, 0.15, 800]],
};

export function playSound(name: SoundName): void {
  if (!settings.get().sound) return;
  const ac = audio();
  if (!ac) return;
  if (ac.state === 'suspended') void ac.resume();
  const t0 = ac.currentTime;
  for (const [freq, dur, type = 'sine', delay = 0, gain = 0.2, slideTo] of SOUNDS[name]) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0 + delay);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + delay + dur);
    g.gain.setValueAtTime(gain, t0 + delay);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(t0 + delay);
    osc.stop(t0 + delay + dur + 0.02);
  }
}

export function vibrate(pattern: number | number[] = 15): void {
  if (!settings.get().vibration) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
}
