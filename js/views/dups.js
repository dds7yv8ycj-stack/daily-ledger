// A tap and an invoice for what looks like the same purchase.
import { h, money, pageHead, tag, toast } from '../ui.js';
import { allTx, save } from '../db.js';
import { findDuplicates, mergePair, markDifferent } from '../core/tap.js';

const side = (t, label) => h('a', { class: 'side', href: `#tx/${t.id}` },
  h('span', { class: 'tx-main' },
    h('small', {}, label),
    h('span', { class: 'tx-store' }, t.store || '未填店家'),
    t.items.length ? h('span', { class: 'tx-items' }, t.items.map((i) => i.name).join('、')) : null,
    h('span', { class: 'tx-meta' }, tag(t.owner), t.date)),
  h('span', { class: 'tx-amount' }, money(t.amount)));

export async function dupsView() {
  const root = h('div', {});
  const paint = async () => {
    const pairs = findDuplicates(await allTx());
    root.replaceChildren(pageHead('可能重複', '#home'),
      h('p', { class: 'muted' }, pairs.length ? '合併前兩筆都算進金額。合併後用發票資料，付款記信用卡。' : '沒有可能重複的紀錄。'),
      ...pairs.map(({ tap, other }) => h('section', { class: 'card pair' },
        side(tap, '感應付款'),
        side(other, other.source === 'carrier' ? '載具' : '發票'),
        h('div', { class: 'row' },
          h('button', {
            type: 'button', class: 'btn primary',
            onclick: async () => {
              await save([mergePair(tap, other, Date.now())], [], { remove: [tap.id], gone: [tap.remoteId] });
              toast('已合併');
              await paint();
            },
          }, '合併'),
          h('button', {
            type: 'button', class: 'btn',
            onclick: async () => {
              await save([markDifferent(tap, other, Date.now())]);
              await paint();
            },
          }, '不是同一筆')))));
  };
  await paint();
  return root;
}
