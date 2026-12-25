import { h, money, pageHead, segmented, filePicker, toast } from '../ui.js';
import { allTx, allStores, save, newId, getCompany } from '../db.js';
import { parseCarrier } from '../core/carrier.js';
import { planImport } from '../core/merge.js';

export function importView() {
  const out = h('div', { 'aria-live': 'polite' });

  async function load(file) {
    out.replaceChildren();
    if (file.size > 10_000_000) return fail('檔案太大（上限 10 MB）');
    const parsed = parseCarrier(new Uint8Array(await file.arrayBuffer()));
    if (!parsed.ok) return fail(parsed.error);
    await preview(parsed);
  }
  const fail = (message) => out.replaceChildren(h('div', { class: 'card' },
    h('p', { class: 'error' }, message), h('p', { class: 'muted' }, '沒有匯入任何資料。')));

  async function preview(parsed) {
    const choice = { payment: '其他', otherOwner: '' };
    const plan = async () => {
      const [all, stores, companyId] = await Promise.all([allTx(), allStores(), getCompany()]);
      return { all, companyId, p: planImport(all, parsed.invoices, { stores, companyId, payment: choice.payment, otherOwner: choice.otherOwner || 'personal', newId, now: Date.now() }) };
    };
    const { all, p, companyId } = await plan();
    const duplicates = p.duplicates + parsed.repeats;
    const total = parsed.invoices.reduce((a, i) => a + i.amount, 0);
    const known = new Set(all.map((t) => t.invoiceNo));

    const go = h('button', {
      type: 'button', class: 'btn primary big',
      onclick: async () => {
        go.disabled = true;
        const { p: final } = await plan();
        await save([...final.added, ...final.updates]);
        toast(`已匯入 ${final.added.length} 筆`);
        out.replaceChildren(h('div', { class: 'card' },
          h('p', {}, `匯入完成：新增 ${final.added.length} 筆，補齊 ${final.updates.length} 筆。`),
          h('a', { class: 'btn primary', href: '#list' }, '看明細')));
      },
    }, p.added.length || p.updates.length ? '確認匯入' : '沒有可匯入的新資料');
    const ready = () => { go.disabled = (!p.added.length && !p.updates.length) || (p.needsOwner > 0 && !choice.otherOwner); };
    ready();

    const stat = (label, value) => h('div', {}, h('dt', {}, label), h('dd', {}, value));
    const sections = [
      h('div', { class: 'card' },
        h('h2', {}, '匯入前預覽'),
        h('dl', { class: 'stats' },
          stat('發票筆數', `${parsed.invoices.length} 筆`),
          stat('總額', money(total)),
          stat('重複（不新增）', `${duplicates} 筆`),
          stat('會新增', `${p.added.length} 筆 ${money(p.total)}`),
          p.updates.length ? stat('補齊店名或品項', `${p.updates.length} 筆`) : null)),
      h('div', { class: 'card' },
        h('h2', {}, '付款方式'),
        h('p', { class: 'muted' }, '載具檔沒有付款方式，預設記「其他」。如果這批是刷卡，可整批改成信用卡。'),
        segmented('付款方式', [['其他', '其他'], ['信用卡', '整批改信用卡']], choice.payment, (v) => { choice.payment = v; })),
      p.needsOwner ? h('div', { class: 'card' },
        h('h2', {}, '其他統編'),
        h('p', { class: 'warn' }, companyId
          ? `${p.needsOwner} 筆的買方統編不是公司統編，請選歸屬。`
          : `${p.needsOwner} 筆有買方統編，但還沒設定公司統編（更多 → 公司統編）。請選歸屬。`),
        segmented('歸屬', [['personal', '個人'], ['company', '公司零用金']], '', (v) => { choice.otherOwner = v; ready(); })) : null,
      parsed.voided.length ? h('div', { class: 'card' },
        h('h2', {}, `作廢發票 ${parsed.voided.length} 筆（略過）`),
        h('ul', { class: 'voided' }, parsed.voided.map((v) => h('li', {},
          h('span', {}, `${v.date} ${v.store}`),
          h('small', {}, `${v.invoiceNo}・${money(v.amount)}${known.has(v.invoiceNo) ? '（明細中已有，請自行確認）' : ''}`))))) : null,
      go,
    ];
    out.replaceChildren(...sections.filter(Boolean));
  }

  return h('div', {},
    pageHead('匯入載具明細', '#more'),
    h('div', { class: 'card' },
      h('p', {}, '選擇從財政部電子發票平台下載的消費明細檔（CSV 或文字檔）。'),
      h('p', { class: 'muted' }, '檔案只在手機上讀取，載具號碼不會儲存。'),
      filePicker('選擇檔案', '.csv,.txt,text/csv,text/plain', load)),
    out);
}
