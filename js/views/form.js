// One form for scanned drafts, manual entry and editing.
import { h, icon, pageHead, segmented, select, toast } from '../ui.js';
import { allTx, allStores, save, newId, getCompany } from '../db.js';
import { CATEGORIES, PAYMENTS, ownerForBuyer, parseAmount, storeKey, suggestCategory } from '../core/rules.js';
import { isValidDate, todayStr } from '../core/dates.js';

export const blankDraft = () => ({
  date: todayStr(), amount: null, store: '', sellerId: '', buyerId: '', invoiceNo: '', category: '',
  owner: 'personal', payment: '信用卡', claimStatus: '', items: [], note: '', source: 'manual',
});

export async function formView(draft, { editing = false } = {}) {
  const [all, stores, companyId] = await Promise.all([allTx(), allStores(), getCompany()]);
  const memory = new Map(stores.map((s) => [s.key, s]));
  const d = { ...draft, items: draft.items.map((i) => ({ ...i })) };
  let categoryPicked = editing;

  const field = (label, control, extra) => h('label', { class: 'field' }, h('span', {}, label), control, extra);
  const input = (key, props = {}, after) => h('input', {
    name: key, value: d[key] ?? '', autocomplete: 'off', ...props,
    oninput: (e) => { d[key] = e.target.value; after?.(); },
  });

  const category = select('分類', CATEGORIES.map((c) => [c, c]), d.category || '其他', (v) => { d.category = v; categoryPicked = true; });
  const applyGuess = () => {
    const known = memory.get(storeKey(d.sellerId, d.store));
    if (!categoryPicked) category.value = d.category = known?.category || suggestCategory(d.items, d.store);
  };

  const store = input('store', { placeholder: '店名' }, applyGuess);
  const seller = input('sellerId', { inputmode: 'numeric', maxlength: '8' }, () => {
    const known = memory.get(storeKey(d.sellerId, ''));
    if (known && !d.store) store.value = d.store = known.name;
    applyGuess();
  });

  const ownerHint = h('p', { class: 'warn', role: 'status' });
  const claimBox = h('div', { class: 'field' });
  let ownerControl = h('div', {});
  const paintOwner = () => {
    const next = segmented('歸屬', [['personal', '個人'], ['company', '公司零用金']], d.owner || '', (v) => { d.owner = v; paintOwner(); });
    ownerControl.replaceWith(next);
    ownerControl = next;
    ownerHint.hidden = !!d.owner;
    ownerHint.textContent = companyId
      ? `買方統編 ${d.buyerId} 不是公司統編，請選個人或公司`
      : '還沒設定公司統編，請選個人或公司。可到「更多 → 公司統編」設定。';
    claimBox.hidden = d.owner !== 'company';
    claimBox.replaceChildren(h('span', {}, '報帳'), segmented('報帳狀態', [['未報', '未報'], ['已報', '已報']], d.claimStatus || '未報', (v) => { d.claimStatus = v; }));
  };
  const buyer = input('buyerId', { inputmode: 'numeric', maxlength: '8', placeholder: '沒打統編可空白' }, () => {
    // The number decides again whenever it changes; the user can still override afterwards.
    d.owner = ownerForBuyer(d.buyerId, companyId);
    paintOwner();
  });

  const itemBox = h('div', { class: 'item-rows' });
  const addItemRow = (item) => {
    const num = (key, label) => h('label', { class: 'item-num' }, h('span', {}, label), h('input', {
      inputmode: 'decimal', 'aria-label': label, value: item[key] ?? '',
      oninput: (e) => { item[key] = e.target.value; },
    }));
    const row = h('div', { class: 'item-row' },
      h('input', { class: 'item-name', 'aria-label': '品名', placeholder: '品名', value: item.name, oninput: (e) => { item.name = e.target.value; applyGuess(); } }),
      num('qty', '數量'), num('price', '單價'),
      h('button', {
        type: 'button', class: 'round small', 'aria-label': '移除品項',
        onclick: () => { d.items.splice(d.items.indexOf(item), 1); row.remove(); applyGuess(); },
      }, icon('close')));
    itemBox.append(row);
    return row;
  };
  d.items.forEach(addItemRow);

  const error = h('p', { class: 'error', role: 'alert' });
  let saving = false;
  const fail = (message, link) => error.replaceChildren(message, ...(link ? [' ', h('a', { class: 'link', href: link }, '開啟原筆')] : []));

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const amount = editing && draft.amount === 0 && String(d.amount).trim() === '0' ? 0 : parseAmount(d.amount);
    const invoiceNo = d.invoiceNo.replace(/[\s-]/g, '').toUpperCase();
    const sellerId = d.sellerId.trim(), buyerId = d.buyerId.trim();
    if (amount === null) return fail('請填金額（大於 0 的整數）');
    if (!isValidDate(d.date)) return fail('請選日期');
    if (!d.owner) return fail('請選這筆是個人還是公司');
    if (invoiceNo && !/^[A-Z]{2}\d{8}$/.test(invoiceNo)) return fail('發票號碼是 2 個英文字母加 8 個數字');
    if (buyerId && !/^\d{8}$/.test(buyerId)) return fail('買方統編是 8 個數字');
    if (sellerId && !/^\d{8}$/.test(sellerId)) return fail('賣方統編是 8 個數字');

    const items = [];
    for (const i of d.items) {
      const name = String(i.name).trim();
      const qtyText = String(i.qty ?? '').trim(), priceText = String(i.price ?? '').trim().replace(/,/g, '');
      if (!name && !priceText) continue;
      const qty = qtyText ? Number(qtyText) : 1;
      const price = priceText ? Number(priceText) : null;
      if (!name || !Number.isFinite(qty) || (price !== null && !Number.isFinite(price))) return fail('品項要有品名，數量與單價要是數字');
      items.push({ name, qty, price });
    }
    saving = true;
    const current = await allTx();
    const same = invoiceNo && current.find((t) => t.invoiceNo === invoiceNo && t.id !== d.id);
    if (same) { saving = false; return fail('這個發票號碼已經記過了。', `#tx/${same.id}`); }

    const now = Date.now();
    const name = d.store.trim();
    const record = {
      id: d.id || newId(), date: d.date, amount, store: name, sellerId, buyerId, invoiceNo,
      category: category.value, owner: d.owner, payment: d.payment,
      claimStatus: d.owner === 'company' ? d.claimStatus || '未報' : '',
      items, note: d.note.trim(), source: d.source, createdAt: d.createdAt || now, updatedAt: now,
    };
    // Editing the item list by hand settles whether it is complete.
    for (const k of ['remoteId', 'card', 'merchant', 'amountText', 'notSame']) if (d[k] !== undefined) record[k] = d[k];
    if (d.incomplete && JSON.stringify(items) === JSON.stringify(draft.items)) record.incomplete = true;
    // Also remember under the name Apple Pay sends, so the next tap picks up the user's name for the shop.
    const keys = new Set([storeKey(sellerId, name), record.merchant ? storeKey('', record.merchant) : '']);
    await save([record], name ? [...keys].filter(Boolean).map((key) => ({ key, name, category: record.category, updatedAt: now })) : []);
    toast('已儲存');
    location.replace(editing ? `#tx/${record.id}` : '#home');
  }

  applyGuess();
  const form = h('form', { class: 'form', novalidate: true, onsubmit: submit },
    h('div', { class: 'card' },
      field('金額', input('amount', { inputmode: 'numeric', class: 'amount', placeholder: '0' })),
      h('div', { class: 'field' }, h('span', {}, '歸屬'), ownerControl, ownerHint),
      field('日期', input('date', { type: 'date' })),
      field('店家', store),
      field('分類', category),
      h('div', { class: 'field' }, h('span', {}, '付款'),
        segmented('付款方式', PAYMENTS.map((p) => [p, p]), d.payment, (v) => { d.payment = v; })),
      claimBox),
    h('div', { class: 'card' },
      h('h2', {}, '品項'),
      d.incomplete ? h('p', { class: 'warn' }, '明細不完整') : null,
      itemBox,
      h('button', {
        type: 'button', class: 'btn',
        onclick: () => { const item = { name: '', qty: 1, price: '' }; d.items.push(item); addItemRow(item).querySelector('input').focus(); },
      }, icon('plus'), '加品項')),
    h('div', { class: 'card' },
      field('發票號碼', input('invoiceNo', { autocapitalize: 'characters', maxlength: '11', placeholder: 'AB12345678' })),
      field('買方統編', buyer),
      field('賣方統編', seller),
      field('備註', h('textarea', { name: 'note', rows: '2', value: d.note, oninput: (e) => { d.note = e.target.value; } }))),
    error,
    h('button', { type: 'submit', class: 'btn primary big' }, '儲存'));

  // A draft made before the company number was set is matched again here.
  if (!editing && !d.owner) d.owner = ownerForBuyer(d.buyerId, companyId);
  // The owner control can only replace its placeholder once it is inside the form.
  paintOwner();

  return h('div', {}, pageHead(editing ? '編輯' : d.source === 'scan' ? '確認內容' : '手動輸入', editing ? `#tx/${d.id}` : '#add'), form);
}
