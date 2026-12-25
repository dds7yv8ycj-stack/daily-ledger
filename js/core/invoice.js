// Taiwan e-invoice QR parsing. Works on raw bytes so Big5 text survives.
import { plausibleDate, todayStr } from './dates.js';
import { MAX_AMOUNT } from './rules.js';

const HEAD = 77;
const COLON = 0x3a;
const ascii = (bytes) => String.fromCharCode(...bytes);

export function classifyQr(bytes) {
  if (bytes.length >= 2 && bytes[0] === 0x2a && bytes[1] === 0x2a) return 'right';
  if (bytes.length >= HEAD && /^[A-Z]{2}\d{15}/.test(ascii(bytes.slice(0, 17)))) return 'left';
  return null;
}

function split(bytes) {
  const out = [];
  let from = 0;
  for (let i = 0; i <= bytes.length; i++) {
    if (i === bytes.length || bytes[i] === COLON) {
      out.push(bytes.slice(from, i));
      from = i + 1;
    }
  }
  return out;
}

function trimEnd(bytes) {
  let n = bytes.length;
  while (n && (bytes[n - 1] === 0x20 || bytes[n - 1] === 0x0a || bytes[n - 1] === 0x0d || bytes[n - 1] === 0)) n--;
  return bytes.slice(0, n);
}

const concat = (...parts) => Uint8Array.from(parts.flatMap((p) => Array.from(p)));
const NUMBER = /^-?\d+(\.\d+)?$/;

// Sellers disagree about which side carries the ":" at the left/right boundary.
function join(left, right) {
  if (!right.length) return left;
  if (!left.length) return right[0] === COLON ? right.slice(1) : right;
  const lc = left[left.length - 1] === COLON;
  const rc = right[0] === COLON;
  if (lc && rc) return concat(left, right.slice(1));
  if (!lc && !rc && split(left).length % 3 === 0 && !NUMBER.test(ascii(split(right)[0]))) {
    return concat(left, [COLON], right);
  }
  return concat(left, right);
}

function decode(bytes, label) {
  return new TextDecoder(label, { fatal: true }).decode(bytes);
}

function fromBase64(text) {
  const raw = atob(text.trim());
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  try { return decode(bytes, 'utf-8'); } catch { return decode(bytes, 'big5'); }
}

// Returns the "name, qty, price, ..." fields, or null when the text cannot be decoded.
function itemFields(bytes, encoding) {
  try {
    if (encoding === '0') return decode(bytes, 'big5').split(':');
    if (encoding === '1') return decode(bytes, 'utf-8').split(':');
    if (encoding === '2') {
      const text = ascii(bytes);
      if (!text) return [];
      if (!text.includes(':')) return fromBase64(text).split(':');
      return text.split(':').map((f, i) => (i % 3 === 0 && f ? fromBase64(f) : f));
    }
  } catch { /* undecodable: do not guess */ }
  return null;
}

export function parseInvoice(leftBytes, rightBytes = null, { today = todayStr() } = {}) {
  const fail = { ok: false };
  if (!leftBytes || leftBytes.length < HEAD) return fail;
  const head = ascii(leftBytes.slice(0, HEAD));
  if (!/^[\x20-\x7e]+$/.test(head)) return fail;
  const m = /^([A-Z]{2}\d{8})(\d{3})(\d{2})(\d{2})(\d{4})([0-9A-Fa-f]{8})([0-9A-Fa-f]{8})(\d{8})(\d{8}).{24}$/.exec(head);
  if (!m) return fail;
  const [, invoiceNo, rocYear, month, day, , , totalHex, buyerId, sellerId] = m;
  const date = `${Number(rocYear) + 1911}-${month}-${day}`;
  const total = parseInt(totalHex, 16);
  if (!plausibleDate(date, today) || total > MAX_AMOUNT) return fail;

  const rest = leftBytes.slice(HEAD);
  const parts = rest[0] === COLON ? split(rest.slice(1)) : [];
  let items = [];
  let incomplete = true;
  if (parts.length >= 4) {
    const totalItems = /^\d+$/.test(ascii(parts[2]).trim()) ? Number(ascii(parts[2])) : null;
    const encoding = ascii(parts[3]).trim();
    const leftItems = trimEnd(concat(...parts.slice(4).map((p, i) => (i ? concat([COLON], p) : p))));
    const right = rightBytes ? trimEnd(rightBytes.slice(2)) : new Uint8Array();
    const fields = itemFields(join(leftItems, right), encoding);
    let broken = fields === null;
    const list = fields ? [...fields] : [];
    while (list.length && !list[list.length - 1].trim()) list.pop();
    for (let i = 0; i < list.length; i += 3) {
      const [name, qty, price] = [list[i], list[i + 1], list[i + 2]].map((v) => (v ?? '').trim());
      if (!name || !NUMBER.test(qty) || !NUMBER.test(price)) { broken = true; break; }
      items.push({ name, qty: Number(qty), price: Number(price) });
    }
    incomplete = broken || totalItems === null || items.length < totalItems;
    // Without the right code the last price may be cut off mid-number: leave it blank.
    if (incomplete && !right.length && items.length && leftItems[leftItems.length - 1] !== COLON) {
      items[items.length - 1].price = null;
    }
  }

  return {
    ok: true,
    data: { invoiceNo, date, amount: total > 0 ? total : null, buyerId, sellerId, items, incomplete },
  };
}
