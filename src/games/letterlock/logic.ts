/** Letter Lock: guess the hidden five-letter word in six tries. */
import { ANSWERS, GUESSES } from './words';
import { mulberry32 } from '../../core/dom';

export type Mark = 'hit' | 'near' | 'miss';

const split = (s: string) => Array.from({ length: s.length / 5 }, (_, i) => s.slice(i * 5, i * 5 + 5));
export const answers = split(ANSWERS);
const guessSet = new Set([...split(GUESSES), ...answers]);

export const isWord = (w: string) => guessSet.has(w.toLowerCase());

/** Colors for a guess, handling repeated letters like the real thing: exact hits first, then leftovers. */
export function score(guess: string, answer: string): Mark[] {
  const g = guess.toLowerCase();
  const a = answer.toLowerCase();
  const out: Mark[] = new Array(5).fill('miss');
  const left: Record<string, number> = {};
  for (let i = 0; i < 5; i++) {
    if (g[i] === a[i]) out[i] = 'hit';
    else left[a[i]] = (left[a[i]] ?? 0) + 1;
  }
  for (let i = 0; i < 5; i++) {
    if (out[i] === 'hit') continue;
    if (left[g[i]]) {
      out[i] = 'near';
      left[g[i]]--;
    }
  }
  return out;
}

/** Best known state per letter for the keyboard. */
export function keyStates(guesses: string[], answer: string): Record<string, Mark> {
  const rank = { miss: 0, near: 1, hit: 2 };
  const st: Record<string, Mark> = {};
  for (const g of guesses) {
    score(g, answer).forEach((m, i) => {
      const ch = g[i];
      if (!st[ch] || rank[m] > rank[st[ch]]) st[ch] = m;
    });
  }
  return st;
}

/** Hard mode: green letters must stay put and yellow letters must be reused. Returns an error or null. */
export function hardModeError(guess: string, prev: string[], answer: string): string | null {
  for (const p of prev) {
    const m = score(p, answer);
    for (let i = 0; i < 5; i++) if (m[i] === 'hit' && guess[i] !== p[i]) return `Letter ${i + 1} must be ${p[i].toUpperCase()}`;
    const need: Record<string, number> = {};
    for (let i = 0; i < 5; i++) if (m[i] !== 'miss') need[p[i]] = (need[p[i]] ?? 0) + 1;
    for (const [ch, n] of Object.entries(need)) if (guess.split('').filter((c) => c === ch).length < n) return `Guess must contain ${ch.toUpperCase()}`;
  }
  return null;
}

const EPOCH = Date.UTC(2025, 0, 1);
/** Day number for a local calendar date. */
export function dayNumber(d = new Date()): number {
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / 86400000);
}

/** A fixed shuffled order so consecutive days never repeat until the list is used up. */
let order: number[] | null = null;
export function dailyAnswer(day: number): string {
  if (!order) {
    const rng = mulberry32(20250101);
    order = answers.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  const n = order.length;
  return answers[order[((day % n) + n) % n]];
}

export const randomAnswer = (rng: () => number = Math.random) => answers[Math.floor(rng() * answers.length)];

/** Emoji grid for sharing. */
export const shareGrid = (guesses: string[], answer: string) =>
  guesses.map((g) => score(g, answer).map((m) => (m === 'hit' ? '🟩' : m === 'near' ? '🟨' : '⬛')).join('')).join('\n');
