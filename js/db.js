const NAME = 'expense-app';
let opening;

function open() {
  opening ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, 2);
    // Only ever adds what is missing, so records from version 1 stay untouched.
    req.onupgradeneeded = (e) => {
      if (e.oldVersion < 1) {
        req.result.createObjectStore('tx', { keyPath: 'id' });
        req.result.createObjectStore('stores', { keyPath: 'key' });
      }
      if (e.oldVersion < 2) req.result.createObjectStore('meta', { keyPath: 'k' }); // settings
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
export const deleteTx = (id) => run('tx', 'readwrite', (t) => { t.objectStore('tx').delete(id); });
// undefined: never asked. '': skipped or cleared.
export const getCompany = async () => (await run('meta', 'readonly', (t) => t.objectStore('meta').get('company')))?.id;
export const setCompany = (id) => run('meta', 'readwrite', (t) => { t.objectStore('meta').put({ k: 'company', id }); });

// All changes land in one transaction: a failed import or restore leaves nothing half-written.
export const save = (txs = [], stores = [], { companyId } = {}) => run(['tx', 'stores', 'meta'], 'readwrite', (t) => {
  for (const r of txs) t.objectStore('tx').put(r);
  for (const s of stores) t.objectStore('stores').put(s);
  if (companyId) t.objectStore('meta').put({ k: 'company', id: companyId });
});

export const newId = () => crypto.randomUUID?.() ||
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
