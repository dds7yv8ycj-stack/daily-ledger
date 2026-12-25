// Pulls new records from the user's own Apps Script. Nothing here runs until the user connects it.
import { allTx, allStores, allGone, getSync, setSync, save } from './db.js';
import { planSync } from './core/tap.js';

const fail = (code) => Object.assign(new Error(code), { code });

// text/plain keeps this a "simple" request: Apps Script cannot answer a CORS preflight.
export async function call(config, body) {
  if (!navigator.onLine) throw fail('offline');
  let data;
  try {
    const res = await fetch(config.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ key: config.key, ...body }),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(20000),
    });
    data = await res.json();
  } catch {
    throw fail(navigator.onLine ? 'network' : 'offline');
  }
  if (data?.ok !== true) throw fail(data?.error === 'denied' ? 'auth' : 'server');
  return data;
}

export const PROBLEMS = {
  offline: '目前離線',
  network: '連不上，請檢查網路、網址與部署設定',
  auth: '金鑰不對，請重新貼上',
  server: '試算表那邊出錯了',
};

const same = (a, b) => !!a && !!b && a.url === b.url && a.key === b.key;

async function pull() {
  const config = await getSync();
  if (!config) return { added: 0, changed: false };
  let added = 0;
  let { cursor = 0 } = config;
  let error = '';
  try {
    for (;;) {
      const data = await call(config, { action: 'list', after: cursor });
      if (!Array.isArray(data.records)) throw fail('server');
      const [tx, gone, stores, latest] = await Promise.all([allTx(), allGone(), allStores(), getSync()]);
      if (!same(latest, config)) return { added, changed: added > 0 }; // disconnected meanwhile
      const puts = planSync(tx, gone, data.records, stores);
      const moved = Number(data.cursor) > cursor;
      if (moved) cursor = Number(data.cursor);
      await save(puts, [], { sync: { ...latest, cursor } });
      added += puts.length;
      if (!data.more || !moved) break;
    }
  } catch (e) {
    if (!e.code) console.warn(e);
    error = e.code || 'server';
  }
  const latest = await getSync();
  if (!same(latest, config)) return { added, changed: added > 0 };
  await setSync({ ...latest, error, ...(error ? {} : { lastSync: Date.now() }) });
  return { added, error, changed: added > 0 || error !== (config.error || '') };
}

let running = null;
export function syncNow() {
  running ||= pull().finally(() => { running = null; });
  return running;
}
export const syncIdle = () => Promise.resolve(running).catch(() => {});
