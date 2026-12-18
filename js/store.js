/* Persistent storage in IndexedDB (falls back to memory if unavailable, e.g. private mode). */
(function () {
  'use strict';
  const DB_NAME = 'worshiplink', VERSION = 3, STORES = ['songs', 'bibles', 'kv', 'biblecache', 'backgrounds'];
  let dbp = null;
  const mem = { songs: new Map(), bibles: new Map(), kv: new Map(), biblecache: new Map(), backgrounds: new Map() };

  function open() {
    if (dbp) return dbp;
    dbp = new Promise(resolve => {
      try {
        const req = indexedDB.open(DB_NAME, VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch (e) { resolve(null); }
    });
    return dbp;
  }

  function tx(store, mode, fn) {
    return open().then(db => new Promise((resolve, reject) => {
      if (!db) { resolve(fn(null)); return; }
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      let result;
      Promise.resolve(fn(s)).then(r => { result = r; });
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('Storage aborted (storage full?)'));
    }));
  }
  const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

  const Store = {
    async persistent() { return !!(await open()); },   // 1.4.0: false = the copies are only in memory (private mode)
    all(store) {
      return tx(store, 'readonly', s => s ? reqP(s.getAll()) : [...mem[store].values()]);
    },
    keys(store) {
      return tx(store, 'readonly', s => s ? reqP(s.getAllKeys()) : [...mem[store].keys()]);
    },
    get(store, id) {
      return tx(store, 'readonly', s => s ? reqP(s.get(id)) : mem[store].get(id));
    },
    put(store, obj) {
      return tx(store, 'readwrite', s => { if (s) s.put(obj); else mem[store].set(obj.id, obj); });
    },
    putMany(store, list) {
      return tx(store, 'readwrite', s => { for (const o of list) { if (s) s.put(o); else mem[store].set(o.id, o); } });
    },
    del(store, id) {
      return tx(store, 'readwrite', s => { if (s) s.delete(id); else mem[store].delete(id); });
    },
    clear(store) {
      return tx(store, 'readwrite', s => { if (s) s.clear(); else mem[store].clear(); });
    },
    async getKV(id, fallback) { const r = await Store.get('kv', id); return r ? r.value : fallback; },
    setKV(id, value) { return Store.put('kv', { id, value }); }
  };
  window.CMStore = Store;
})();
