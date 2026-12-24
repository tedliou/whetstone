/**
 * createCache({ load, ttl, now }): `load(key)` returns a promise of the value,
 * `ttl` is in milliseconds, `now()` returns the time in milliseconds.
 */
export function createCache({ load, ttl, now = Date.now }) {
  const entries = new Map();

  return {
    /** The value for a key, loaded when it is missing or older than the ttl. */
    async get(key) {
      const entry = entries.get(key);
      if (entry && now() - entry.at < ttl) return entry.value;
      const value = await load(key);
      entries.set(key, { value, at: now() });
      return value;
    },
    set(key, value) {
      entries.set(key, { value, at: now() });
    },
    delete(key) {
      return entries.delete(key);
    },
    clear() {
      entries.clear();
    },
    get size() {
      return entries.size;
    },
  };
}
