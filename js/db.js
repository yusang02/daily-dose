import { DB } from './config.js';

let dbPromise = null;

// To change the stored shape: bump DB.version and add `if (old < N) {...}` steps here, migrating from event.oldVersion.
export function openDb() {
  dbPromise ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB.name, DB.version);
    r.onupgradeneeded = (e) => {
      const db = r.result;
      const old = e.oldVersion;
      if (old < 1) {
        db.createObjectStore('decks', { keyPath: 'id' });
        db.createObjectStore('cards', { keyPath: 'id' }).createIndex('deck', 'deck');
        db.createObjectStore('sessions', { keyPath: ['deck', 'kind'] }).createIndex('deck', 'deck');
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => { dbPromise = null; reject(r.error); };
  });
  return dbPromise;
}

export const req = (r) => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});

// Inside fn use only `await req(...)`: no fetch/setTimeout, or the transaction auto-closes.
export async function tx(storeNames, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(storeNames, mode);
    const stores = Object.fromEntries(storeNames.map((n) => [n, t.objectStore(n)]));
    let result;
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error('transaction aborted'));
    Promise.resolve().then(() => fn(stores)).then((v) => { result = v; }, (e) => { try { t.abort(); } catch {} reject(e); });
  });
}
