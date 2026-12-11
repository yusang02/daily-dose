// Map-backed stand-in for db.js: tx/req plus get/put/delete/getAll/index('deck').getAll/clear. req resolves values as-is.
export function fakeDb() {
  const keyPaths = { decks: 'id', cards: 'id', sessions: ['deck', 'kind'], settings: 'key' };
  const data = Object.fromEntries(Object.keys(keyPaths).map((n) => [n, new Map()]));
  const keyOf = (name, v) => { const kp = keyPaths[name]; return Array.isArray(kp) ? JSON.stringify(kp.map((k) => v[k])) : v[kp]; };
  const norm = (name, k) => (Array.isArray(keyPaths[name]) && Array.isArray(k) ? JSON.stringify(k) : k);
  const store = (name) => {
    const m = data[name];
    return {
      get: async (k) => { const v = m.get(norm(name, k)); return v === undefined ? undefined : structuredClone(v); },
      put: async (v) => { m.set(keyOf(name, v), structuredClone(v)); },
      delete: async (k) => { m.delete(norm(name, k)); },
      getAll: async () => [...m.values()].map((v) => structuredClone(v)),
      clear: async () => { m.clear(); },
      index: (field) => ({ getAll: async (q) => [...m.values()].filter((v) => v[field] === q).map((v) => structuredClone(v)) }),
    };
  };
  return {
    tx: async (names, _mode, fn) => fn(Object.fromEntries(names.map((n) => [n, store(n)]))),
    req: async (r) => r,
  };
}
