// The owner's company tax ID lives only on this phone (and in their own backup file).
import { h, pageHead, toast } from '../ui.js';
import { getCompany, setCompany } from '../db.js';
import { isTaxId } from '../core/rules.js';

// firstRun: the skippable screen shown once when the app is first opened.
export async function companyView({ firstRun = false } = {}) {
  const current = (await getCompany()) || '';
  const input = h('input', { inputmode: 'numeric', maxlength: '8', autocomplete: 'off', class: 'amount', value: current, 'aria-label': '公司統編' });
  const error = h('p', { class: 'error', role: 'alert' });
  const leave = () => location.replace(firstRun ? '#home' : '#more');
  return h('div', {},
    pageHead(firstRun ? '輸入公司統編' : '公司統編', firstRun ? null : '#more'),
    h('form', {
      class: 'card', novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        const id = input.value.trim();
        // Clearing the field is allowed later on; the first screen has 略過 for that.
        if (!isTaxId(id) && (id || firstRun)) { error.textContent = '統編是 8 個數字'; return; }
        await setCompany(id);
        if (!firstRun) toast(id ? '已儲存，只影響之後的紀錄' : '已清除');
        leave();
      },
    },
    h('p', {}, '只存在這支手機和你的備份檔，不會上傳。'),
    input,
    error,
    h('button', { type: 'submit', class: 'btn primary big' }, '儲存'),
    firstRun ? h('button', { type: 'button', class: 'btn big skip', onclick: async () => { await setCompany(''); leave(); } }, '略過') : null));
}
