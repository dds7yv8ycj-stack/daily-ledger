import { periodRange, shiftAnchor } from './dates.js';
import { CATEGORIES } from './rules.js';

const sum = (list) => list.reduce((a, t) => a + t.amount, 0);

export function filterTx(list, f = {}) {
  const q = (f.q || '').trim().toLowerCase();
  return list.filter((t) =>
    !t.pending && // waiting for the user: never counted or listed
    (!f.from || t.date >= f.from) &&
    (!f.to || t.date <= f.to) &&
    (!f.owner || t.owner === f.owner) &&
    (!f.category || t.category === f.category) &&
    (!f.payment || t.payment === f.payment) &&
    (!f.claim || (t.owner === 'company' && t.claimStatus === f.claim)) &&
    (!q || [t.store, t.invoiceNo, t.note, ...(t.items || []).map((i) => i.name)].some((s) => String(s || '').toLowerCase().includes(q))));
}

function byCategory(list) {
  const total = sum(list);
  return CATEGORIES
    .map((category) => ({ category, total: sum(list.filter((t) => t.category === category)) }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total)
    .map((c) => ({ ...c, pct: Math.round((c.total / total) * 100) }));
}

export function summarize(all, { mode, anchor, cardOnly }) {
  const range = periodRange(mode, anchor);
  const prevRange = periodRange(mode, shiftAnchor(mode, anchor, -1));
  const base = cardOnly ? all.filter((t) => t.payment === '信用卡') : all;
  const now = filterTx(base, { from: range.start, to: range.end });
  const before = filterTx(base, { from: prevRange.start, to: prevRange.end });
  const personal = now.filter((t) => t.owner === 'personal');
  const company = now.filter((t) => t.owner === 'company');
  return {
    range,
    personal: { total: sum(personal), count: personal.length },
    company: { total: sum(company), count: company.length, unclaimed: sum(company.filter((t) => t.claimStatus !== '已報')) },
    byCategory: { personal: byCategory(personal), company: byCategory(company), all: byCategory(now) },
    prev: {
      personal: sum(before.filter((t) => t.owner === 'personal')),
      company: sum(before.filter((t) => t.owner === 'company')),
    },
  };
}

export function groupByDate(list) {
  const sorted = [...list].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  const groups = [];
  for (const t of sorted) {
    let g = groups[groups.length - 1];
    if (!g || g.date !== t.date) groups.push((g = { date: t.date, total: 0, items: [] }));
    g.items.push(t);
    g.total += t.amount;
  }
  return groups;
}
