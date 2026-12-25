export function safeCell(value) {
  let s = String(value ?? '');
  if (/^\s*[=+\-@]/.test(s) || /^[\t\r\n]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function claimsCsv(list) {
  const rows = [['日期', '店家', '發票號碼', '賣方統編', '分類', '付款方式', '金額', '報帳狀態', '品項', '備註']];
  const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
  for (const t of sorted) {
    const items = (t.items || []).map((i) => `${i.name}×${i.qty}`).join('、');
    rows.push([t.date, t.store, t.invoiceNo, t.sellerId, t.category, t.payment, t.amount, t.claimStatus, items, t.note]);
  }
  rows.push(['合計', `${list.length} 筆`, '', '', '', '', list.reduce((a, t) => a + t.amount, 0), '', '', '']);
  return '\ufeff' + rows.map((r) => r.map(safeCell).join(',')).join('\r\n') + '\r\n';
}
