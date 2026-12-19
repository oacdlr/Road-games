import type { GameContext, SetupField } from './types';

export type Mode = 'ai' | 'pvp';

/** Standard "Opponent / Difficulty / Who starts" setup fields. */
export function opponentFields(opts: { first?: boolean; levels?: boolean } = {}): SetupField[] {
  const f: SetupField[] = [
    { key: 'mode', label: 'Opponent', default: 'ai', options: [{ value: 'ai', label: '🤖 Computer' }, { value: 'pvp', label: '👥 Pass & play' }] },
  ];
  if (opts.levels !== false)
    f.push({ key: 'level', label: 'Difficulty', default: 'medium', showIf: (v) => v.mode === 'ai', options: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] });
  if (opts.first !== false)
    f.push({ key: 'first', label: 'Who starts', default: 'me', showIf: (v) => v.mode === 'ai', options: [{ value: 'me', label: 'Me' }, { value: 'ai', label: 'Computer' }, { value: 'random', label: '🎲 Random' }] });
  return f;
}

/** Human seat (0 = moves first) from the "first" setup field. */
export const humanSeat = (first: string | undefined): 0 | 1 => (first === 'ai' ? 1 : first === 'random' ? (Math.random() < 0.5 ? 0 : 1) : 0);

/**
 * Report and announce the end of a 2-player game.
 * winner: seat index, or null for a draw.
 */
export function finishTwoPlayer(
  ctx: GameContext,
  o: { mode: Mode; winner: 0 | 1 | null; human: 0 | 1; names: [string, string]; detail?: string; delay?: number },
): void {
  let title: string;
  let outcome: 'win' | 'loss' | 'draw' | undefined;
  if (o.winner === null) {
    title = 'Draw!';
    outcome = o.mode === 'ai' ? 'draw' : undefined;
  } else if (o.mode === 'ai') {
    outcome = o.winner === o.human ? 'win' : 'loss';
    title = outcome === 'win' ? 'You win! 🎉' : 'Computer wins';
  } else {
    title = `${o.names[o.winner]} wins! 🎉`;
  }
  ctx.reportEnd({ outcome });
  ctx.sound(outcome === 'loss' ? 'lose' : 'win');
  ctx.vibrate(outcome === 'loss' ? [80] : [30, 50, 30]);
  ctx.ui.setStatus(title);
  setTimeout(() => void ctx.ui.gameOver(title, o.detail), o.delay ?? 700);
}

export const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
