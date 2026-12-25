import { h, pageHead, filePicker, confirmDialog, toast, exportFile } from '../ui.js';
import { allTx, allStores, allGone, save, getCompany } from '../db.js';
import { makeBackup, parseBackup } from '../core/backup.js';
import { mergeBackup } from '../core/merge.js';
import { todayStr } from '../core/dates.js';

export async function backupView() {
  // Read up front so the export runs inside the tap.
  let [tx, stores, gone, companyId] = await Promise.all([allTx(), allStores(), allGone(), getCompany()]);
  const out = h('p', { role: 'status' });
  const count = h('p', {}, `目前有 ${tx.length} 筆紀錄。`);

  async function restore(file) {
    out.className = 'error';
    out.textContent = '';
    if (file.size > 20_000_000) { out.textContent = '檔案太大'; return; }
    const parsed = parseBackup(await file.text());
    if (!parsed.ok) { out.textContent = parsed.error; return; }
    [tx, stores] = await Promise.all([allTx(), allStores()]);
    const m = mergeBackup({ tx, stores }, parsed);
    const yes = await confirmDialog({
      title: '還原備份？',
      body: `備份有 ${parsed.transactions.length} 筆。會新增 ${m.added} 筆、更新 ${m.updated} 筆、相同略過 ${m.skipped} 筆。現有資料不會被刪除。`,
      ok: '還原',
    });
    if (!yes) return;
    // The backup's company number only fills an empty setting; it never replaces one.
    await save(m.puts, m.storePuts, { remove: m.removes, gone: parsed.gone, companyId: (await getCompany()) ? '' : parsed.companyId });
    [tx, stores, gone, companyId] = await Promise.all([allTx(), allStores(), allGone(), getCompany()]);
    count.textContent = `目前有 ${tx.length} 筆紀錄。`;
    out.className = '';
    out.textContent = `還原完成：新增 ${m.added} 筆，更新 ${m.updated} 筆。`;
    toast('還原完成');
  }

  return h('div', {},
    pageHead('備份與還原', '#more'),
    h('div', { class: 'card' },
      h('h2', {}, '備份'),
      count,
      h('p', { class: 'muted' }, '存到「檔案」或傳給自己，換手機時可以還原。'),
      h('button', { type: 'button', class: 'btn primary', onclick: () => exportFile(`記帳備份-${todayStr()}.json`, makeBackup(tx, stores, Date.now(), { gone, companyId }), 'application/json') }, '匯出備份')),
    h('div', { class: 'card' },
      h('h2', {}, '還原'),
      h('p', { class: 'muted' }, '和現有資料合併，不會清掉原本的紀錄。'),
      filePicker('選擇備份檔', '.json,application/json', restore, 'btn'),
      out));
}
