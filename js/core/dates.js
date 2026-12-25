// All dates are local-calendar strings "YYYY-MM-DD", never derived from UTC.
const pad = (n) => String(n).padStart(2, '0');
export const fmtDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = (now = new Date()) => fmtDate(now);

export function toDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], 12);
  return fmtDate(d) === s ? d : null;
}
export const isValidDate = (s) => toDate(s) !== null;

export function addDays(s, n) {
  const d = toDate(s);
  d.setDate(d.getDate() + n);
  return fmtDate(d);
}
export function weekRange(s) {
  const start = addDays(s, -((toDate(s).getDay() + 6) % 7));
  return { start, end: addDays(start, 6) };
}
export function monthRange(s) {
  const d = toDate(s);
  return {
    start: fmtDate(new Date(d.getFullYear(), d.getMonth(), 1, 12)),
    end: fmtDate(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)),
  };
}
export const periodRange = (mode, anchor) => (mode === 'month' ? monthRange(anchor) : weekRange(anchor));

export function shiftAnchor(mode, anchor, n) {
  if (mode === 'week') return addDays(anchor, 7 * n);
  const d = toDate(anchor);
  return fmtDate(new Date(d.getFullYear(), d.getMonth() + n, 1, 12));
}
export function periodLabel(mode, anchor, today) {
  const start = periodRange(mode, anchor).start;
  if (start === periodRange(mode, today).start) return mode === 'week' ? '本週' : '本月';
  if (start === periodRange(mode, shiftAnchor(mode, today, -1)).start) return mode === 'week' ? '上週' : '上月';
  const d = toDate(start);
  return mode === 'month' ? `${d.getFullYear()}年${d.getMonth() + 1}月` : `${d.getMonth() + 1}/${d.getDate()} 那週`;
}
export const shortDate = (s) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
export const weekdayName = (s) => '週' + '日一二三四五六'[toDate(s).getDay()];

// Invoices older than the e-invoice era or in the future are treated as unreadable.
export function plausibleDate(s, today = todayStr()) {
  return isValidDate(s) && s >= '2006-01-01' && s <= addDays(today, 1);
}
