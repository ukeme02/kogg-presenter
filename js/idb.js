/* KOGG Presenter — IndexedDB asset store.
   Big binary-ish assets (church logo, theme background images) are stored here
   so they never blow the ~5MB localStorage quota. Small ones stay inline.
   Callers can fall back to inline storage when IndexedDB is unavailable. */
(function () {
  'use strict';
  const DB = 'kogg-assets';
  const STORE = 'assets';
  let dbp = null;
  const mem = Object.create(null);   // tiny runtime cache

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => { db.close(); dbp = null; };
        res(db);
      };
      req.onerror = () => rej(req.error);
    }).catch(() => {
      dbp = null;
      return null;
    });
    return dbp;
  }

  async function write(change) {
    const db = await open();
    if (!db) return false;
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.oncomplete = resolve;
        tx.onabort = tx.onerror = () => reject(tx.error);
        change(tx.objectStore(STORE));
      });
      return true;
    } catch {
      return false;
    }
  }

  window.KOGGAssets = {
    async put(id, value) {
      if (!id || value == null) return false;
      if (!await write(store => store.put(value, id))) return false;
      mem[id] = value;
      return true;
    },
    async get(id) {
      if (!id) return null;
      if (mem[id] != null) return mem[id];
      try {
        const db = await open();
        if (!db) return null;
        const v = await new Promise((res, rej) => {
          const tx = db.transaction(STORE, 'readonly');
          const rq = tx.objectStore(STORE).get(id);
          rq.onsuccess = () => res(rq.result);
          rq.onerror = () => rej(rq.error);
        });
        if (v != null) mem[id] = v;
        return v != null ? v : null;
      } catch {
        return null;
      }
    },
    async del(id) {
      if (!id || !await write(store => store.delete(id))) return false;
      delete mem[id];
      return true;
    }
  };
})();
