/** Shared contracts between the arcade shell and every game module. */

export type Category = 'Board' | 'Cards & Tiles' | 'Puzzle' | 'Arcade' | 'Action';

export interface GameMeta {
  id: string;
  title: string;
  category: Category;
  /** Emoji shown on the hub card. */
  icon: string;
  /** Card tint (CSS color). */
  color: string;
  tagline: string;
  /** Lines for the "How to play" screen. */
  howTo: string[];
  /** Which stat matters most on the hub card. */
  statKind: 'wins' | 'score' | 'time';
  players?: string;
}

export type Outcome = 'win' | 'loss' | 'draw';

export interface EndReport {
  outcome?: Outcome;
  /** Score for this session (higher is better unless statKind === 'time'). */
  score?: number;
  /** Optional sub-key so e.g. Sudoku keeps a best time per difficulty. */
  scoreKey?: string;
}

export interface SetupField {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  default: string;
  /** Hide this field unless the predicate holds for the current choices. */
  showIf?: (values: Record<string, string>) => boolean;
}

export interface OverlayButton {
  label: string;
  value: string;
  kind?: 'primary' | 'ghost' | 'danger';
}

export interface ShellUI {
  /** Short text shown in the top bar (whose turn, score...). */
  setStatus(text: string): void;
  toast(text: string, ms?: number): void;
  /** Modal card over the game; resolves with the chosen button value. */
  overlay(opts: { title: string; body?: string | HTMLElement; buttons: OverlayButton[]; dismissable?: boolean }): Promise<string>;
  /** "Hand the phone to X" screen that hides the board until tapped. */
  handover(playerLabel: string, note?: string): Promise<void>;
  /** Mode / difficulty picker; remembers the last choice per game. */
  setup(fields: SetupField[], title?: string): Promise<Record<string, string>>;
  /** Standard end-of-game card with Play again / Hub. */
  gameOver(title: string, body?: string): Promise<void>;
  closeOverlay(): void;
}

export interface GameContext {
  meta: GameMeta;
  /** true when launched through "Continue" and a save exists. */
  resume: boolean;
  save(state: unknown): void;
  loadSave<T>(): T | null;
  clearSave(): void;
  /** Record the end of a game for the hub stats (also clears the save). */
  reportEnd(report: EndReport): void;
  sound(name: SoundName): void;
  vibrate(pattern?: number | number[]): void;
  ui: ShellUI;
  /** Go back to the hub. */
  exit(): void;
  /** Per-game preferences (not the in-progress save). */
  prefs: { get<T>(key: string, fallback: T): T; set(key: string, value: unknown): void };
}

export interface Game {
  mount(container: HTMLElement): void;
  unmount(): void;
  /** Start a fresh game (normally shows the setup screen again). */
  restart(): void;
  pause?(): void;
  resume?(): void;
}

export interface GameModule {
  create(ctx: GameContext): Game;
}

export type SoundName =
  | 'tap' | 'move' | 'capture' | 'place' | 'pop' | 'win' | 'lose'
  | 'error' | 'hit' | 'miss' | 'sink' | 'coin' | 'chop' | 'sizzle' | 'ding' | 'whoosh';
