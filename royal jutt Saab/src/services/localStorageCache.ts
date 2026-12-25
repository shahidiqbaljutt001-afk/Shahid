class LocalCacheStore {
  private map = new Map<string, { data: unknown; expiresAt: number }>();

  public get<T>(key: string): T | null {
    const item = this.map.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      this.map.delete(key);
      return null;
    }
    return item.data as T;
  }

  public set(key: string, data: unknown, ttlMs = 15 * 60 * 1000): void {
    this.map.set(key, { data, expiresAt: Date.now() + ttlMs });
  }
}

export const cacheStorage = new LocalCacheStore();

export function getLocalStorage<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function setLocalStorage(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota/private mode errors
  }
}
