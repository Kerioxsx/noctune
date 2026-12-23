// Phone replacement for electron/store.ts: the lookup modules keep their caches here instead of in files.
const key = (name: string) => `noctune-cache:${name}`;

export async function readJson<T>(name: string, fallback: T): Promise<T> {
  try {
    const v = localStorage.getItem(key(name));
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function writeJson(name: string, value: unknown): Promise<void> {
  try {
    localStorage.setItem(key(name), JSON.stringify(value));
  } catch {
    // storage full or unavailable: run without the cache
  }
}
