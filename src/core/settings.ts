import { storage } from './storage';

export interface Settings {
  sound: boolean;
  vibration: boolean;
}

const DEFAULTS: Settings = { sound: false, vibration: true };
let current: Settings = { ...DEFAULTS, ...storage.get<Partial<Settings>>('settings', {}) };
const listeners = new Set<(s: Settings) => void>();

export const settings = {
  get: (): Settings => current,
  set(patch: Partial<Settings>) {
    current = { ...current, ...patch };
    storage.set('settings', current);
    listeners.forEach((l) => l(current));
  },
  subscribe(fn: (s: Settings) => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

export const favorites = {
  all: (): string[] => storage.get<string[]>('favorites', []),
  has: (id: string) => favorites.all().includes(id),
  toggle(id: string): boolean {
    const list = favorites.all();
    const on = !list.includes(id);
    storage.set('favorites', on ? [...list, id] : list.filter((x) => x !== id));
    return on;
  },
};

export const recents = {
  all: (): string[] => storage.get<string[]>('recent', []),
  touch(id: string) {
    storage.set('recent', [id, ...recents.all().filter((x) => x !== id)].slice(0, 8));
  },
};
