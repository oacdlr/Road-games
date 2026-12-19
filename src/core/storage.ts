/** Small namespaced, failure-tolerant wrapper around localStorage. */
const PREFIX = 'rg:';

function ls(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export const storage = {
  get<T>(key: string, fallback: T): T {
    const s = ls();
    if (!s) return fallback;
    try {
      const raw = s.getItem(PREFIX + key);
      return raw == null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown): void {
    try {
      ls()?.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      /* quota or private mode: ignore */
    }
  },
  remove(key: string): void {
    try {
      ls()?.removeItem(PREFIX + key);
    } catch {
      /* ignore */
    }
  },
  has(key: string): boolean {
    try {
      return ls()?.getItem(PREFIX + key) != null;
    } catch {
      return false;
    }
  },
};

export const saves = {
  key: (id: string) => `save:${id}`,
  has: (id: string) => storage.has(`save:${id}`),
  get: <T>(id: string) => storage.get<T | null>(`save:${id}`, null),
  set: (id: string, state: unknown) => storage.set(`save:${id}`, { v: 1, t: Date.now(), state }),
  clear: (id: string) => storage.remove(`save:${id}`),
};
