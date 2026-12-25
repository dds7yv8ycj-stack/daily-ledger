import { h, money, pageHead, segmented, toast, exportFile } from '../ui.js';
import { allTx, save } from '../db.js';
import { claimsCsv } from '../core/csv.js';
import { todayStr } from '../core/dates.js';

let status = '未報';

export async function claimsView() {
  let company = (await allTx()).filter((t) => t.owner === 'company' && !t.pending);
  const picked = new Set();
  const list = h('div', {});
  const info = h('p', { class: 'summary' });
  const all = h('input', { type: 'checkbox', onchange: () => { picked.clear(); if (all.checked) shown().forEach((t) => picked.add(t.id)); paint(); } });
  const done = h('button', { type: 'button', class: 'btn primary', onclick: () => mark('已報') }, '標為已報');
  const undo = h('button', { type: 'button', class: 'btn', onclick: () => mark('未報') }, '標為未報');
  const csv = h('button', {
    type: 'button', class: 'btn wide',
    onclick: () => exportFile(`公司報帳-${todayStr()}.csv`, claimsCsv(target()), 'text/csv'),
  });

  const shown = () => company.filter((t) => !status || t.claimStatus === status).sort((a, b) => b.date.localeCompare(a.date));
  const target = () => (picked.size ? shown().filter((t) => picked.has(t.id)) : shown());

  async function mark(next) {
    const now = Date.now();
    const changed = company.filter((t) => picked.has(t.id) && t.claimStatus !== next).map((t) => ({ ...t, claimStatus: next, updatedAt: now }));
    await save(changed);
    company = company.map((t) => changed.find((c) => c.id === t.id) || t);
    picked.clear();
    toast(`${changed.length} 筆已標為${next}`);
    paint();
  }

  function paint() {
    const rows = shown();
    all.checked = rows.length > 0 && rows.every((t) => picked.has(t.id));
    const sel = rows.filter((t) => picked.has(t.id));
    const sum = target().reduce((a, t) => a + t.amount, 0);
    info.replaceChildren(sel.length ? `已選 ${sel.length} 筆 ` : `共 ${rows.length} 筆 `, h('b', {}, money(sum)));
    done.disabled = undo.disabled = !sel.length;
    csv.disabled = !rows.length;
    csv.textContent = `匯出 CSV（${target().length} 筆）`;
    list.replaceChildren(rows.length
      ? h('div', { class: 'card list' }, rows.map((t) => h('label', { class: 'pick' },
        h('input', {
          type: 'checkbox', checked: picked.has(t.id),
          onchange: (e) => { e.target.checked ? picked.add(t.id) : picked.delete(t.id); paint(); },
        }),
        h('span', { class: 'tx-main' },
          h('span', { class: 'tx-store' }, t.store || '未填店家'),
          h('span', { class: 'tx-meta' }, `${t.date}・${t.claimStatus}`)),
        h('span', { class: 'tx-amount' }, money(t.amount)))))
      : h('p', { class: 'muted center' }, status ? `沒有${status}的公司支出` : '還沒有公司支出'));
  }
  paint();

  return h('div', {},
    pageHead('公司報帳', '#more'),
    segmented('報帳狀態', [['未報', '未報'], ['已報', '已報'], ['', '全部']], status, (v) => { status = v; picked.clear(); paint(); }),
    h('div', { class: 'selectbar' }, h('label', { class: 'check' }, all, '全選'), info),
    list,
    h('div', { class: 'row' }, done, undo),
    csv);
}
