import { h, icon, pageHead, toast } from '../ui.js';
import { allTx, allStores, getCompany } from '../db.js';
import { parseInvoice } from '../core/invoice.js';
import { storeKey, suggestCategory, ownerForBuyer } from '../core/rules.js';
import { decodePhoto, openCamera } from '../scan.js';
import { blankDraft } from './form.js';

export let draft = null;

function manual() {
  draft = blankDraft();
  location.hash = '#confirm';
}

// stillHere() is false once the user has moved to another screen while we were decoding.
async function useCodes(left, right, onFail, stillHere) {
  const r = left ? parseInvoice(left, right) : { ok: false };
  if (!r.ok) return onFail();
  const inv = r.data;
  const [all, stores, companyId] = await Promise.all([allTx(), allStores(), getCompany()]);
  if (!stillHere()) return;
  const same = all.find((t) => t.invoiceNo === inv.invoiceNo);
  if (same) {
    toast('這張發票記過了，已開啟原本那筆');
    location.hash = `#tx/${same.id}`;
    return;
  }
  const known = stores.find((s) => s.key === storeKey(inv.sellerId, ''));
  const owner = ownerForBuyer(inv.buyerId, companyId);
  draft = {
    ...blankDraft(), source: 'scan', date: inv.date, amount: inv.amount, invoiceNo: inv.invoiceNo,
    sellerId: inv.sellerId, buyerId: inv.buyerId === '00000000' ? '' : inv.buyerId, owner,
    store: known?.name || '', category: known?.category || suggestCategory(inv.items, ''),
    items: inv.items, incomplete: inv.incomplete,
  };
  location.hash = '#confirm';
}

export function addView() {
  const message = h('div', { role: 'alert' });
  const stillHere = () => message.isConnected;
  const unreadable = () => {
    const box = h('div', { class: 'card' },
      h('p', { class: 'error' }, '讀不出來，請手動輸入'),
      h('p', { class: 'muted' }, '照片要拍到左邊的 QR 碼，清楚、不反光。'),
      h('button', { type: 'button', class: 'btn', onclick: manual }, '手動輸入'));
    message.replaceChildren(box);
  };
  const choice = (name, title, sub, props) => h(props.tag || 'button', { class: `choice ${props.class || ''}`, ...(props.tag ? {} : { type: 'button', onclick: props.onclick }) },
    icon(name), h('span', {}, h('strong', {}, title), h('small', {}, sub)), props.child);

  const photo = h('input', {
    type: 'file', accept: 'image/*', class: 'sr', 'aria-label': '選照片辨識',
    onchange: async () => {
      const file = photo.files[0];
      photo.value = '';
      if (!file) return;
      message.replaceChildren(h('p', { class: 'muted center' }, '辨識中'));
      try {
        const { left, right } = await decodePhoto(file);
        message.replaceChildren();
        await useCodes(left, right, unreadable, stillHere);
      } catch (e) {
        console.warn(e);
        unreadable();
      }
    },
  });

  return h('div', {},
    pageHead('記一筆'),
    choice('camera', '掃發票', '用相機對準兩個 QR 碼', {
      class: 'main',
      onclick: () => { message.replaceChildren(); openCamera((l, r) => useCodes(l, r, unreadable, stillHere), manual); },
    }),
    choice('photo', '選照片辨識', '從相簿挑發票照片', { tag: 'label', child: photo }),
    choice('pencil', '手動輸入', '沒有發票也能記', { onclick: manual }),
    message);
}
