const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('asset store retries an unavailable database and only returns committed writes', async () => {
  const stored = new Map();
  let rejectOpen = true;
  let abortWrite = false;
  const database = {
    transaction(name, mode) {
      const transaction = {
        objectStore() {
          const write = change => queueMicrotask(() => {
            if (abortWrite) {
              transaction.error = Error('Storage is full');
              transaction.onabort();
              return;
            }
            change();
            transaction.oncomplete();
          });
          return {
            put: (value, id) => write(() => stored.set(id, value)),
            delete: id => write(() => stored.delete(id)),
            get(id) {
              const request = {};
              queueMicrotask(() => { request.result = stored.get(id); request.onsuccess(); });
              return request;
            }
          };
        }
      };
      return transaction;
    }
  };
  const window = {};
  const indexedDB = {
    open() {
      const request = {};
      queueMicrotask(() => {
        if (rejectOpen) request.onerror();
        else { request.result = database; request.onsuccess(); }
      });
      return request;
    }
  };
  vm.runInNewContext(fs.readFileSync('js/idb.js', 'utf8'), { window, indexedDB });
  const store = window.KOGGAssets;
  assert.equal(await store.put('logo', 'unsaved logo'), false);
  assert.equal(await store.get('logo'), null);
  rejectOpen = false;
  assert.equal(await store.put('logo', 'saved logo'), true);
  abortWrite = true;
  assert.equal(await store.put('logo', 'replacement'), false);
  assert.equal(await store.get('logo'), 'saved logo');
  assert.equal(await store.del('logo'), false);
  assert.equal(await store.get('logo'), 'saved logo');
  abortWrite = false;
  assert.equal(await store.del('logo'), true);
  assert.equal(await store.get('logo'), null);
});
