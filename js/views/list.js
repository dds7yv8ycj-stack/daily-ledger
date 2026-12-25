import { h, money, pageHead, select, tag, ownerName, toast } from '../ui.js';
import { allTx, save } from '../db.js';
import { setOwner } from '../core/tap.js';
import { filterTx, groupByDate } from '../core/stats.js';
import { CATEGORIES } from '../core/rules.js';
import { todayStr, shiftAnchor, periodRange, shortDate, weekdayName } from '../core/dates.js';

const EMPTY = { q: '', owner: '', category: '', claim: '', payment: '', period: '', from: '', to: '' };
let filter = { ...EMPTY };
export const listFilter = (next) => { filter = { ...EMPTY, ...next }; };

const PERIODS = [['', '全部期間'], ['week', '本週'], ['week-1', '上週'], ['month', '本月'], ['month-1', '上月'], ['custom', '自訂日期']];

function range() {
  if (!filter.period) return {};
  if (filter.period === 'custom') return { from: filter.from, to: filter.to };
  const [mode, back] = filter.period.split('-');
  const r = periodRange(mode, back ? shiftAnchor(mode, todayStr(), -1) : todayStr());
  return { from: r.start, to: r.end };
}

function txRow(t, query, onSwap) {
  const q = query.trim().toLowerCase();
  const names = (t.items || []).map((i) => i.name);
  const hits = q ? names.filter((n) => n.toLowerCase().includes(q)) : [];
  const detail = (hits.length ? hits : names).join('、');
  const other = t.owner === 'company' ? 'personal' : 'company';
  return h('div', { class: 'tx-wrap' }, h('a', { class: 'tx', href: `#tx/${t.id}` },
    h('span', { class: 'tx-main' },
      h('span', { class: 'tx-store' }, t.store || (t.sellerId ? `統編 ${t.sellerId}` : '未填店家')),
      detail ? h('span', { class: 'tx-items' }, detail) : null,
      h('span', { class: 'tx-meta' }, tag(t.owner), t.category, t.claimStatus ? `・${t.claimStatus}` : '')),
    h('span', { class: 'tx-amount' }, money(t.amount))),
    h('button', { type: 'button', class: `swap ${other}`, onclick: () => onSwap(t, other) }, `改${ownerName(other)}`));
}

export async function listView() {
  let all = await allTx();
  const swap = async (t, owner) => {
    const next = setOwner(t, owner, Date.now());
    await save([next]);
    all = all.map((x) => (x.id === next.id ? next : x));
    toast(`已改成${ownerName(owner)}`);
    paint();
  };
  const results = h('div', {});
  const custom = h('div', { class: 'range' });
  const chip = h('div', {});

  const paint = () => {
    custom.hidden = filter.period !== 'custom';
    chip.replaceChildren(...(filter.payment
      ? [h('button', { type: 'button', class: 'chip', onclick: () => { filter.payment = ''; paint(); } }, `只看${filter.payment}　移除`)]
      : []));
    const found = filterTx(all, { ...filter, ...range() });
    if (!found.length) {
      results.replaceChildren(h('p', { class: 'muted center' }, all.some((t) => !t.pending) ? '找不到符合的紀錄' : '還沒有紀錄'));
      return;
    }
    results.replaceChildren(
      h('p', { class: 'summary' }, `${found.length} 筆，合計 `, h('b', {}, money(found.reduce((a, t) => a + t.amount, 0)))),
      ...groupByDate(found).map((g) => h('section', { class: 'day' },
        h('h2', {}, h('span', {}, `${g.date.slice(0, 4) === todayStr().slice(0, 4) ? '' : g.date.slice(0, 4) + '/'}${shortDate(g.date)} ${weekdayName(g.date)}`),
          h('span', {}, money(g.total))),
        h('div', { class: 'card list' }, g.items.map((t) => txRow(t, filter.q, swap))))));
  };
  const set = (key) => (v) => { filter[key] = v; paint(); };

  const dateInput = (key, label) => h('label', {}, label,
    h('input', { type: 'date', value: filter[key], onchange: (e) => set(key)(e.target.value) }));
  custom.append(dateInput('from', '從'), dateInput('to', '到'));

  paint();
  return h('div', {},
    pageHead('明細'),
    h('input', { type: 'search', class: 'search', placeholder: '搜尋店名、品名、發票號碼、備註', 'aria-label': '搜尋', value: filter.q, oninput: (e) => set('q')(e.target.value) }),
    h('div', { class: 'filters' },
      select('歸屬', [['', '個人與公司'], ['personal', '個人'], ['company', '公司']], filter.owner, set('owner')),
      select('分類', [['', '全部分類'], ...CATEGORIES.map((c) => [c, c])], filter.category, set('category')),
      select('期間', PERIODS, filter.period, set('period')),
      select('報帳狀態', [['', '報帳不限'], ['未報', '公司未報'], ['已報', '公司已報']], filter.claim, set('claim'))),
    custom, chip, results);
}
