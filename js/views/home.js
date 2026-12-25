import { h, icon, money, pageHead, segmented } from '../ui.js';
import { allTx, getSync } from '../db.js';
import { findDuplicates } from '../core/tap.js';
import { PROBLEMS } from '../sync.js';
import { summarize } from '../core/stats.js';
import { todayStr, shiftAnchor, periodLabel, shortDate } from '../core/dates.js';
import { listFilter } from './list.js';

// anchor null means "follow today".
const state = { mode: 'week', anchor: null, cardOnly: false, scope: null };

export async function homeView() {
  const [all, sync] = await Promise.all([allTx(), getSync()]);
  const root = h('div', {});
  const paint = () => {
    const [head, ...rest] = content(all, paint);
    root.replaceChildren(head, ...notices(all, sync), ...rest);
  };
  paint();
  return root;
}

function notices(all, sync) {
  const waiting = all.filter((t) => t.pending).length;
  const doubled = findDuplicates(all).length;
  return [
    waiting ? h('a', { class: 'notice', href: '#pending' }, h('span', {}, h('strong', {}, `待確認 ${waiting} 筆`), h('small', {}, '還沒算進金額')), icon('right')) : null,
    doubled ? h('a', { class: 'notice', href: '#dups' }, h('span', {}, h('strong', {}, `可能重複 ${doubled} 組`), h('small', {}, '合併前金額會重複計算')), icon('right')) : null,
    sync?.error ? h('a', { class: 'sync-status', href: '#auto' }, `自動記錄：${PROBLEMS[sync.error] || PROBLEMS.server}`) : null,
  ].filter(Boolean);
}

function content(all, repaint) {
  if (!all.length) {
    return [
      pageHead('支出'),
      h('section', { class: 'card empty' },
        h('h2', {}, '還沒有紀錄'),
        h('p', {}, '掃一張發票或手動記一筆，這裡就會出現每週、每月的花費。'),
        h('a', { class: 'btn primary', href: '#add' }, '記第一筆'),
        h('a', { class: 'btn', href: '#import' }, '匯入載具明細'),
        h('a', { class: 'btn', href: '#auto' }, '設定自動記錄'),
        h('a', { class: 'link', href: '#install' }, '加到主畫面教學')),
    ];
  }
  const today = todayStr();
  const anchor = state.anchor || today;
  const s = summarize(all, { mode: state.mode, anchor, cardOnly: state.cardOnly });
  const unit = state.mode === 'week' ? '週' : '月';
  const move = (n) => {
    const next = shiftAnchor(state.mode, anchor, n);
    state.anchor = periodLabel(state.mode, next, today) === '本' + unit ? null : next;
    repaint();
  };
  const drill = (extra) => {
    listFilter({ period: 'custom', from: s.range.start, to: s.range.end, payment: state.cardOnly ? '信用卡' : '', ...extra });
    location.hash = '#list';
  };
  const compare = (now, before) => {
    const diff = now - before;
    const change = diff === 0 ? '持平' : `${diff > 0 ? '多' : '少'} ${money(Math.abs(diff))}`;
    return h('p', { class: 'compare' }, `${unit === '週' ? '上週' : '上個月'} ${money(before)}，${change}`);
  };
  const ownerCard = (owner, label, data) => h('button', { type: 'button', class: `card owner ${owner}`, onclick: () => drill({ owner }) },
    h('span', { class: 'owner-head' }, h('span', { class: 'owner-name' }, label), h('span', { class: 'count' }, `${data.count} 筆`)),
    h('span', { class: 'figure' }, money(data.total)),
    owner === 'company' ? h('span', { class: 'unclaimed' }, '未報 ', h('b', {}, money(data.unclaimed))) : null,
    compare(data.total, s.prev[owner]));

  const scope = state.scope || (s.personal.count || !s.company.count ? 'personal' : 'company');
  const cats = s.byCategory[scope];
  const bars = cats.map((c) => {
    const bar = h('i', {});
    bar.style.width = `${Math.max(c.pct, 2)}%`;
    return h('button', { type: 'button', class: 'bar-row', onclick: () => drill({ category: c.category, owner: scope === 'all' ? '' : scope }) },
      h('span', { class: 'bar-label' }, h('span', {}, c.category), h('span', {}, `${money(c.total)}・${c.pct}%`)),
      h('span', { class: 'bar' }, bar));
  });

  return [
    pageHead('支出'),
    segmented('期間單位', [['week', '週'], ['month', '月']], state.mode, (v) => { state.mode = v; state.anchor = null; repaint(); }),
    h('div', { class: 'period' },
      h('button', { type: 'button', class: 'round', 'aria-label': unit === '週' ? '上一週' : '上一個月', onclick: () => move(-1) }, icon('left')),
      h('div', {},
        h('strong', { class: 'period-label' }, periodLabel(state.mode, anchor, today)),
        h('span', { class: 'period-range' }, `${s.range.start.slice(0, 4)}　${shortDate(s.range.start)} – ${shortDate(s.range.end)}`)),
      h('button', { type: 'button', class: 'round', 'aria-label': unit === '週' ? '下一週' : '下一個月', onclick: () => move(1) }, icon('right'))),
    segmented('付款方式', [['all', '全部付款'], ['card', '只看信用卡']], state.cardOnly ? 'card' : 'all', (v) => { state.cardOnly = v === 'card'; repaint(); }),
    ownerCard('personal', '個人', s.personal),
    ownerCard('company', '公司零用金', s.company),
    h('section', { class: `card cats ${scope}` },
      h('h2', {}, '分類'),
      segmented('分類範圍', [['personal', '個人'], ['company', '公司'], ['all', '合計']], scope, (v) => { state.scope = v; repaint(); }),
      bars.length ? bars : h('p', { class: 'muted' }, `這${unit === '週' ? '週' : '個月'}沒有支出`)),
  ];
}
