const NAME = 'expense-app';
let opening;

function open() {
  opening ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, 3);
    // Only ever adds what is missing, so records from version 1 stay untouched.
    req.onupgradeneeded = (e) => {
      if (e.oldVersion < 1) {
        req.result.createObjectStore('tx', { keyPath: 'id' });
        req.result.createObjectStore('stores', { keyPath: 'key' });
      }
      if (e.oldVersion < 2) req.result.createObjectStore('meta', { keyPath: 'k' }); // company number, sync settings and key
      if (e.oldVersion < 3) req.result.createObjectStore('gone', { keyPath: 'id' }); // deleted remote ids
    };
    req.onsuccess = () => {
      req.result.onversionchange = () => { req.result.close(); opening = null; };
      resolve(req.result);
    };
    req.onerror = () => { opening = null; reject(req.error); };
  });
  return opening;
}

async function run(names, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(names, mode);
    const out = work(t);
    t.oncomplete = () => resolve(out?.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
}

export const allTx = () => run('tx', 'readonly', (t) => t.objectStore('tx').getAll());
export const allStores = () => run('stores', 'readonly', (t) => t.objectStore('stores').getAll());
export const getTx = (id) => run('tx', 'readonly', (t) => t.objectStore('tx').get(id));
// undefined: never asked. '': skipped or cleared.
export const getCompany = async () => (await run('meta', 'readonly', (t) => t.objectStore('meta').get('company')))?.id;
export const setCompany = (id) => run('meta', 'readwrite', (t) => { t.objectStore('meta').put({ k: 'company', id }); });

export const allGone = async () => (await run('gone', 'readonly', (t) => t.objectStore('gone').getAllKeys()));
export const getSync = async () => (await run('meta', 'readonly', (t) => t.objectStore('meta').get('sync'))) || null;
export const setSync = (value) => run('meta', 'readwrite', (t) => {
  if (value) t.objectStore('meta').put({ ...value, k: 'sync' });
  else t.objectStore('meta').delete('sync');
});

// All changes land in one transaction: a failed import, restore or sync leaves nothing half-written.
export const save = (txs = [], stores = [], { remove = [], gone = [], sync, companyId } = {}) =>
  run(['tx', 'stores', 'meta', 'gone'], 'readwrite', (t) => {
    for (const id of remove) t.objectStore('tx').delete(id);
    for (const r of txs) t.objectStore('tx').put(r);
    for (const s of stores) t.objectStore('stores').put(s);
    for (const id of gone) t.objectStore('gone').put({ id });
    if (sync) t.objectStore('meta').put({ ...sync, k: 'sync' });
    if (companyId) t.objectStore('meta').put({ k: 'company', id: companyId });
  });

// A deleted tap record is remembered so the next sync does not bring it back.
export const deleteTx = (record) => save([], [], { remove: [record.id], gone: record.remoteId ? [record.remoteId] : [] });

export const newId = () => crypto.randomUUID?.() ||
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
