// Contactless-payment records received from the user's own spreadsheet.
import { isValidDate, toDate } from './dates.js';
import { MAX_AMOUNT, storeKey, suggestCategory } from './rules.js';

export const isScriptUrl = (url) => /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url);

// Whole New Taiwan dollars only. Other currencies and anything odd return null: no converting, no guessing.
export function parseTapAmount(text) {
  const s = String(text ?? '').replace(/＄/g, '$').replace(/[\u00a0\u202f]/g, ' ').trim();
  const m = /^(?:NT\$|NTD|TWD|\$)? ?(\d{1,3}(?:,\d{3})+|\d+)(?:\.0{1,2})? ?(?:元|TWD|NTD)?$/.exec(s);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ''));
  return n > 0 && n <= MAX_AMOUNT ? n : null;
}

const text = (v) => (typeof v === 'string' ? v : '');

export function planSync(existing, gone, records, stores) {
  const known = new Set([...gone, ...existing.map((t) => t.remoteId).filter(Boolean)]);
  const byKey = new Map(stores.map((s) => [s.key, s]));
  const out = [];
  for (const r of records) {
    if (!r || !text(r.id) || known.has(r.id)) continue;
    const date = text(r.time).slice(0, 10);
    const at = Date.parse(text(r.time));
    if (!isValidDate(date) || Number.isNaN(at)) continue;
    known.add(r.id);
    const merchant = text(r.merchant).trim();
    const memory = byKey.get(storeKey('', merchant)) || (merchant ? stores.find((s) => s.name === merchant) : undefined);
    const amount = parseTapAmount(r.amount);
    const pending = amount === null ? 'amount' : r.possibleDuplicate ? 'duplicate' : null;
    out.push({
      id: 'tap-' + r.id, remoteId: r.id, date, amount: amount ?? 0,
      store: memory?.name || merchant, merchant, sellerId: '', buyerId: '', invoiceNo: '',
      category: memory?.category || suggestCategory([], merchant), owner: 'personal', payment: '信用卡', claimStatus: '',
      items: [], note: '', source: 'tap', card: text(r.card), amountText: text(r.amount),
      // Receipt time, not sync time, so any later edit (also one in a backup) counts as newer.
      createdAt: at, updatedAt: at,
      ...(pending ? { pending } : {}),
    });
  }
  return out;
}

const isInvoice = (t) => !t.remoteId && (t.source === 'scan' || t.source === 'carrier' || (t.source === 'manual' && !!t.invoiceNo));
const pairKey = (t) => t.invoiceNo || t.id;
const days = (a, b) => Math.abs(Math.round((toDate(a) - toDate(b)) / 86400000));

export function findDuplicates(all) {
  const invoices = all.filter((t) => !t.pending && isInvoice(t));
  const byAmount = new Map();
  for (const t of invoices) byAmount.set(t.amount, [...(byAmount.get(t.amount) || []), t]);
  const pairs = [];
  for (const tap of all) {
    if (tap.source !== 'tap' || tap.pending || !tap.amount) continue;
    for (const other of byAmount.get(tap.amount) || []) {
      if (days(tap.date, other.date) <= 1 && !tap.notSame?.includes(pairKey(other))) pairs.push({ tap, other });
    }
  }
  return pairs.sort((a, b) => b.tap.createdAt - a.tap.createdAt);
}

// The invoice record survives; the tap only adds "paid by card" and its remote id.
export function mergePair(tap, other, now) {
  return {
    ...other, store: other.store || tap.store, payment: '信用卡', note: other.note || tap.note,
    remoteId: tap.remoteId, card: tap.card, merchant: tap.merchant, updatedAt: now,
  };
}

export const markDifferent = (tap, other, now) => ({ ...tap, notSame: [...(tap.notSame || []), pairKey(other)], updatedAt: now });

export const setOwner = (t, owner, now) => ({
  ...t, owner, claimStatus: owner === 'company' ? t.claimStatus || '未報' : '', updatedAt: now,
});
