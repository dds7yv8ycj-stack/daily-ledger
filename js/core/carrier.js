// Carrier (載具) detail files. The carrier number is never read into the result.
import { plausibleDate, todayStr } from './dates.js';
import { MAX_AMOUNT } from './rules.js';

class BadFile extends Error {}
const stop = (line, why) => { throw new BadFile(line ? `第 ${line} 行${why}` : why); };

export function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return null;
  for (const label of ['utf-8', 'big5']) {
    try {
      const text = new TextDecoder(label, { fatal: true }).decode(bytes);
      return text.includes('\0') ? null : text.replace(/^\ufeff/, '');
    } catch { /* try next */ }
  }
  return null;
}

function date(text, line, today) {
  const s = text.trim().split(/[ T]/)[0];
  const m = /^(\d{3,4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(s) || /^(\d{4}|1\d{2})(\d{2})(\d{2})$/.exec(s);
  if (m) {
    const year = m[1].length === 3 ? Number(m[1]) + 1911 : Number(m[1]);
    const out = `${year}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    if (plausibleDate(out, today)) return out;
  }
  return stop(line, '的日期看不懂');
}

const number = (text) => {
  const s = String(text ?? '').trim().replace(/,/g, '');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
};
function amount(text, line) {
  const n = number(text);
  if (n === null || !Number.isInteger(n) || n < 0 || n > MAX_AMOUNT) stop(line, '的金額看不懂');
  return n;
}
function invoiceNo(text, line) {
  const s = text.trim().replace('-', '').toUpperCase();
  if (!/^[A-Z]{2}\d{8}$/.test(s)) stop(line, '的發票號碼看不懂');
  return s;
}
const taxId = (text) => (/^\d{8}$/.test(String(text || '').trim()) ? text.trim() : '');
const isVoid = (status) => /作廢|註銷/.test(status || '');

function collector() {
  const seen = new Map();
  let repeats = 0;
  return {
    seen,
    add(rec, voided, line) {
      const old = seen.get(rec.invoiceNo);
      if (!old) {
        const entry = { rec, voided };
        seen.set(rec.invoiceNo, entry);
        return entry;
      }
      if (old.rec.amount !== rec.amount || old.rec.date !== rec.date) stop(line, '的發票與前面同號資料不一致');
      return null;
    },
    repeat() { repeats++; },
    result(format) {
      const all = [...seen.values()];
      if (!all.length) stop(0, '檔案裡沒有發票資料');
      return {
        ok: true,
        format,
        repeats,
        invoices: all.filter((e) => !e.voided).map((e) => e.rec),
        voided: all.filter((e) => e.voided).map(({ rec }) => ({ invoiceNo: rec.invoiceNo, date: rec.date, amount: rec.amount, store: rec.store })),
      };
    },
  };
}

function parsePipe(lines, today) {
  const out = collector();
  const skip = new Set();
  lines.forEach((raw, index) => {
    const line = index + 1;
    const text = raw.trim();
    if (!text || /^(表頭|明細)=/.test(text) || /^M\|載具名稱\|/.test(text) || /^D\|發票號碼\|/.test(text)) return;
    const f = text.split('|');
    if (f[0] === 'M' && f.length >= 9) {
      const rec = {
        invoiceNo: invoiceNo(f[6], line), date: date(f[3], line, today), amount: amount(f[7], line),
        store: f[5].trim(), sellerId: taxId(f[4]), buyerId: '', items: [],
      };
      if (out.add(rec, isVoid(f[8]), line)) skip.delete(rec.invoiceNo);
      else { skip.add(rec.invoiceNo); out.repeat(); }
    } else if (f[0] === 'D' && f.length >= 4) {
      const no = invoiceNo(f[1], line);
      const entry = out.seen.get(no);
      if (!entry) stop(line, '的明細找不到對應發票');
      if (skip.has(no)) return;
      const price = number(f[2]);
      const name = f.slice(3).join('|').replace(/\|+$/, '').trim();
      if (price === null || !name) stop(line, '的明細看不懂');
      entry.rec.items.push({ name, qty: 1, price });
    } else {
      stop(line, '的格式不認得');
    }
  });
  return out.result('pipe');
}

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (quoted) stop(0, '檔案的引號不完整');
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const COLUMNS = {
  date: ['發票日期', '消費日期', '日期'],
  no: ['發票號碼', '發票字軌號碼'],
  amount: ['總金額', '發票金額', '發票總金額', '消費金額', '總計'],
  store: ['商店店名', '商店名稱', '店名', '賣方名稱', '商家名稱'],
  seller: ['商店統編', '賣方統編', '賣方統一編號'],
  buyer: ['買方統編', '買方統一編號'],
  status: ['發票狀態', '狀態'],
  item: ['品項名稱', '消費品項', '商品名稱', '品名', '品項'],
  qty: ['數量'],
  price: ['單價'],
  subtotal: ['小計', '品項金額'],
};

function parseTable(text, today) {
  const rows = parseCsv(text);
  const headAt = rows.findIndex((r) => r.some((c) => c.trim()));
  const head = (rows[headAt] || []).map((c) => c.trim());
  const col = {};
  for (const [key, names] of Object.entries(COLUMNS)) {
    const name = names.find((n) => head.includes(n));
    col[key] = name ? head.indexOf(name) : -1;
  }
  if (col.amount < 0 && col.item < 0) col.amount = head.indexOf('金額');
  if (col.date < 0 || col.no < 0 || col.amount < 0) stop(0, '認不得這個檔案格式（需要有發票日期、發票號碼、總金額欄位）');

  const out = collector();
  rows.forEach((r, index) => {
    if (index <= headAt || !r.some((c) => c.trim())) return;
    const line = index + 1;
    const get = (key) => (col[key] < 0 ? '' : (r[col[key]] ?? '').trim());
    const rec = {
      invoiceNo: invoiceNo(get('no'), line), date: date(get('date'), line, today), amount: amount(get('amount'), line),
      store: get('store'), sellerId: taxId(get('seller')), buyerId: taxId(get('buyer')), items: [],
    };
    const entry = out.add(rec, isVoid(get('status')), line) || out.seen.get(rec.invoiceNo);
    const name = get('item');
    if (name) {
      const qtyText = get('qty'), priceText = get('price'), subText = get('subtotal');
      const qty = qtyText ? number(qtyText) : 1;
      const unit = priceText ? number(priceText) : null;
      const sub = subText ? number(subText) : null;
      if (qty === null || (priceText && unit === null) || (subText && sub === null)) stop(line, '的明細看不懂');
      if (unit !== null) entry.rec.items.push({ name, qty, price: unit });
      else entry.rec.items.push({ name, qty: sub === null ? qty : 1, price: sub });
    }
  });
  return out.result('csv');
}

export function parseCarrier(bytes, { today = todayStr() } = {}) {
  try {
    const text = decodeText(bytes);
    if (text === null) stop(0, '讀不懂檔案的文字編碼（支援 UTF-8 與 Big5）');
    if (!text.trim()) stop(0, '檔案是空的');
    const lines = text.split(/\r\n|\n|\r/);
    const first = lines.find((l) => l.trim()).trim();
    return /^([MD]\||表頭=|明細=)/.test(first) ? parsePipe(lines, today) : parseTable(text, today);
  } catch (e) {
    if (e instanceof BadFile) return { ok: false, error: e.message };
    throw e;
  }
}
