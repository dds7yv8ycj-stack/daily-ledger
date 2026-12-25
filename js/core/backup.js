import { isValidDate } from './dates.js';
import { CATEGORIES, PAYMENTS, MAX_AMOUNT, isTaxId } from './rules.js';

export function makeBackup(transactions, stores, now = Date.now(), { companyId = '' } = {}) {
  return JSON.stringify({ app: 'expense-app', version: 1, exportedAt: now, transactions, stores, companyId });
}

const isStr = (v) => typeof v === 'string';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const TEXT = ['id', 'store', 'sellerId', 'buyerId', 'invoiceNo', 'note'];

function cleanTx(t) {
  const ok = isObj(t) && TEXT.every((k) => isStr(t[k])) && t.id &&
    isValidDate(t.date) && Number.isInteger(t.amount) && t.amount >= 0 && t.amount <= MAX_AMOUNT &&
    CATEGORIES.includes(t.category) && ['personal', 'company'].includes(t.owner) && PAYMENTS.includes(t.payment) &&
    (t.owner === 'company' ? ['未報', '已報'] : ['', undefined]).includes(t.claimStatus) &&
    Array.isArray(t.items) && t.items.every((i) => isObj(i) && isStr(i.name) && isNum(i.qty) && (i.price === null || isNum(i.price))) &&
    ['scan', 'manual', 'carrier'].includes(t.source) && isNum(t.createdAt) && isNum(t.updatedAt);
  if (!ok) return null;
  return {
    id: t.id, date: t.date, amount: t.amount, store: t.store, sellerId: t.sellerId, buyerId: t.buyerId, invoiceNo: t.invoiceNo,
    category: t.category, owner: t.owner, payment: t.payment, claimStatus: t.claimStatus || '',
    items: t.items.map((i) => ({ name: i.name, qty: i.qty, price: i.price })),
    note: t.note, source: t.source, createdAt: t.createdAt, updatedAt: t.updatedAt,
    ...(t.incomplete === true ? { incomplete: true } : {}),
  };
}
const cleanStore = (s) => (isObj(s) && isStr(s.key) && s.key && isStr(s.name) && CATEGORIES.includes(s.category) && isNum(s.updatedAt)
  ? { key: s.key, name: s.name, category: s.category, updatedAt: s.updatedAt }
  : null);

export function parseBackup(text) {
  const bad = (error) => ({ ok: false, error });
  let data;
  try { data = JSON.parse(String(text).replace(/^\ufeff/, '')); } catch { return bad('這不是備份檔'); }
  if (!isObj(data) || data.app !== 'expense-app' || !Array.isArray(data.transactions) || !Array.isArray(data.stores)) return bad('這不是本 App 的備份檔');
  if (data.version !== 1) return bad('備份檔版本不支援，請更新 App');
  const transactions = data.transactions.map(cleanTx);
  const stores = data.stores.map(cleanStore);
  const companyId = data.companyId ?? '';
  if (companyId !== '' && !(isStr(companyId) && isTaxId(companyId))) return bad('備份檔內容有誤，未匯入任何資料');
  if (transactions.includes(null) || stores.includes(null)) return bad('備份檔內容有誤，未匯入任何資料');
  const ids = transactions.map((t) => t.id);
  const numbers = transactions.map((t) => t.invoiceNo).filter(Boolean);
  if (new Set(ids).size !== ids.length || new Set(numbers).size !== numbers.length) return bad('備份檔有重複資料，未匯入任何資料');
  return { ok: true, transactions, stores, companyId };
}
