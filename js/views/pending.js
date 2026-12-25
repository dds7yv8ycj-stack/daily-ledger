// Records that need the user before they count.
import { h, money, pageHead, toast, confirmDialog } from '../ui.js';
import { allTx, deleteTx, save } from '../db.js';
import { parseAmount } from '../core/rules.js';

const clock = (ms) => new Date(ms).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });

export async function pendingView() {
  const root = h('div', {});
  const paint = async () => {
    const list = (await allTx()).filter((t) => t.pending).sort((a, b) => b.createdAt - a.createdAt);
    root.replaceChildren(pageHead('待確認', '#home'),
      h('p', { class: 'muted' }, list.length ? '確認前不算進金額。' : '沒有待確認的紀錄。'),
      ...list.map((t) => card(t, paint)));
  };
  await paint();
  return root;
}

function card(t, paint) {
  const duplicate = t.pending === 'duplicate';
  const amount = h('input', { inputmode: 'numeric', class: 'amount', placeholder: '0', value: t.amount ? String(t.amount) : '' });
  const error = h('p', { class: 'error', role: 'alert' });
  return h('section', { class: 'card pending' },
    h('h2', {}, t.store || '未填店家'),
    h('p', { class: 'muted' }, [`${t.date} ${clock(t.createdAt)}`, t.card].filter(Boolean).join('・')),
    h('p', { class: 'warn' }, duplicate ? '1 分鐘內收到兩次一樣的，是重複嗎？'
      : `看不懂金額：${t.amountText || '（空白）'}`),
    h('label', { class: 'field' }, h('span', {}, '台幣金額'), amount),
    error,
    h('div', { class: 'row' },
      h('button', {
        type: 'button', class: 'btn primary',
        onclick: async () => {
          const value = parseAmount(amount.value);
          if (value === null) { error.textContent = '請填台幣金額（大於 0 的整數）'; return; }
          const { pending, ...record } = t;
          await save([{ ...record, amount: value, updatedAt: Date.now() }]);
          toast(`已記 ${money(value)}`);
          await paint();
        },
      }, duplicate ? '不是重複，要記' : '確認金額'),
      h('button', {
        type: 'button', class: 'btn danger',
        onclick: async () => {
          if (!(await confirmDialog({ title: '刪除這筆？', body: '刪除後同步也不會再出現。', ok: '刪除', danger: true }))) return;
          await deleteTx(t);
          await paint();
        },
      }, '刪除')));
}
