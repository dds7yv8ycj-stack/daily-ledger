import { h, money, pageHead, tag, confirmDialog, toast } from '../ui.js';
import { getTx, deleteTx } from '../db.js';
import { weekdayName } from '../core/dates.js';

const SOURCE = { scan: '掃發票', manual: '手動輸入', carrier: '載具匯入', tap: '感應付款' };

export async function detailView(id) {
  const t = await getTx(id);
  if (!t) return h('div', {}, pageHead('找不到這筆', '#list'));
  const fields = [
    ['日期', `${t.date}（${weekdayName(t.date)}）`], ['分類', t.category], ['付款', t.payment],
    t.owner === 'company' ? ['報帳', t.claimStatus] : null,
    ['發票號碼', t.invoiceNo], ['賣方統編', t.sellerId], ['買方統編', t.buyerId], ['卡片', t.card], ['備註', t.note], ['來源', SOURCE[t.source]],
  ].filter((f) => f && f[1]);

  return h('div', {},
    pageHead('明細內容', '#list'),
    h('section', { class: `card hero ${t.owner}` },
      tag(t.owner),
      h('p', { class: 'hero-store' }, t.store || '未填店家'),
      h('p', { class: 'figure' }, money(t.amount))),
    h('section', { class: 'card' },
      h('h2', {}, '買了什麼'),
      t.incomplete ? h('p', { class: 'warn' }, '明細不完整') : null,
      t.items.length
        ? h('ul', { class: 'items' },
          h('li', { class: 'items-head' }, h('span', {}, '品名'), h('span', { class: 'qty' }, '數量'), h('span', { class: 'price' }, '單價')),
          t.items.map((i) => h('li', {},
          h('span', {}, i.name),
          h('span', { class: 'qty' }, `×${i.qty}`),
          h('span', { class: 'price' }, i.price === null ? '—' : money(i.price)))))
        : h('p', { class: 'muted' }, '沒有品項資料')),
    h('dl', { class: 'card fields' }, fields.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
    h('div', { class: 'row' },
      h('a', { class: 'btn primary', href: `#edit/${t.id}` }, '編輯'),
      h('button', {
        type: 'button', class: 'btn danger',
        onclick: async () => {
          if (!(await confirmDialog({ title: '刪除這筆紀錄？', body: `${t.store || '未填店家'} ${money(t.amount)}，刪除後無法復原。`, ok: '刪除', danger: true }))) return;
          await deleteTx(t);
          toast('已刪除');
          location.replace('#list');
        },
      }, '刪除')));
}
