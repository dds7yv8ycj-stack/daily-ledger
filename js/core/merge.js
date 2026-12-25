import { ownerForBuyer, storeKey, suggestCategory } from './rules.js';

// ctx: { stores, companyId, otherOwner, payment, newId, now }
export function planImport(existing, invoices, ctx) {
  const memory = new Map(ctx.stores.map((s) => [s.key, s]));
  const byNo = new Map(existing.filter((t) => t.invoiceNo).map((t) => [t.invoiceNo, t]));
  const added = new Map();
  const updates = new Map();
  let duplicates = 0, needsOwner = 0;

  for (const inv of invoices) {
    const known = memory.get(storeKey(inv.sellerId, inv.store));
    const old = byNo.get(inv.invoiceNo);
    if (old) {
      duplicates++;
      const fill = {};
      if (!old.items?.length && inv.items.length) fill.items = inv.items;
      if (!old.store && (known?.name || inv.store)) fill.store = known?.name || inv.store;
      if (Object.keys(fill).length) {
        const next = { ...old, ...fill, updatedAt: ctx.now };
        if (fill.items) delete next.incomplete;
        byNo.set(inv.invoiceNo, next);
        (added.has(inv.invoiceNo) ? added : updates).set(inv.invoiceNo, next);
      }
      continue;
    }
    let owner = ownerForBuyer(inv.buyerId, ctx.companyId);
    if (!owner) { needsOwner++; owner = ctx.otherOwner; }
    const store = known?.name || inv.store;
    const rec = {
      id: ctx.newId(), date: inv.date, amount: inv.amount, store, sellerId: inv.sellerId, buyerId: inv.buyerId,
      invoiceNo: inv.invoiceNo, category: known?.category || suggestCategory(inv.items, store), owner,
      payment: ctx.payment, claimStatus: owner === 'company' ? '未報' : '', items: inv.items, note: '',
      source: 'carrier', createdAt: ctx.now, updatedAt: ctx.now,
    };
    byNo.set(inv.invoiceNo, rec);
    added.set(inv.invoiceNo, rec);
  }
  const list = [...added.values()];
  return { added: list, updates: [...updates.values()], duplicates, needsOwner, total: list.reduce((a, t) => a + t.amount, 0) };
}

// Restore is a merge: the newer copy of a record wins. The only local records removed are loose taps the backup had merged.
export function mergeBackup(local, incoming) {
  const byId = new Map(local.tx.map((t) => [t.id, t]));
  const byNo = new Map(local.tx.filter((t) => t.invoiceNo).map((t) => [t.invoiceNo, t]));
  const puts = new Map();
  const removes = [];
  const byRemote = new Map(local.tx.filter((t) => t.remoteId).map((t) => [t.remoteId, t]));
  let added = 0, updated = 0, skipped = 0;

  for (const t of incoming.transactions) {
    const holder = t.remoteId ? byRemote.get(t.remoteId) : undefined;
    // An unmerged tap must not come back next to the record it was merged into.
    if (holder && t.source === 'tap' && holder.source !== 'tap') { skipped++; continue; }
    const match = byId.get(t.id) || (t.invoiceNo ? byNo.get(t.invoiceNo) : undefined) || (t.source === 'tap' ? holder : undefined);
    let next = t;
    if (match) {
      const clash = t.invoiceNo && byNo.get(t.invoiceNo);
      if (!(t.updatedAt > match.updatedAt) || (clash && clash.id !== match.id)) { skipped++; continue; }
      next = { ...t, id: match.id };
      updated++;
      if (match.invoiceNo) byNo.delete(match.invoiceNo);
    } else added++;
    // The other way round: the backup knows this tap was merged, so drop the loose copy here.
    if (holder && holder.id !== next.id && holder.source === 'tap' && next.source !== 'tap') {
      removes.push(holder.id);
      byId.delete(holder.id);
      puts.delete(holder.id);
    }
    byId.set(next.id, next);
    if (next.invoiceNo) byNo.set(next.invoiceNo, next);
    if (next.remoteId) byRemote.set(next.remoteId, next);
    puts.set(next.id, next);
  }

  const stores = new Map(local.stores.map((s) => [s.key, s]));
  const storePuts = incoming.stores.filter((s) => !stores.has(s.key) || s.updatedAt > stores.get(s.key).updatedAt);
  return { puts: [...puts.values()], removes, storePuts, added, updated, skipped };
}
