import { h, toast } from './ui.js';
import { getTx, getCompany } from './db.js';
import { companyView } from './views/company.js';
import { stopCamera } from './scan.js';
import { homeView } from './views/home.js';
import { listView, listFilter } from './views/list.js';
import { detailView } from './views/detail.js';
import { formView } from './views/form.js';
import { addView, draft } from './views/add.js';
import { moreView, helpView, installView } from './views/more.js';
import { claimsView } from './views/claims.js';
import { importView } from './views/importer.js';
import { backupView } from './views/backup.js';
import { autoView } from './views/auto.js';
import { pendingView } from './views/pending.js';
import { dupsView } from './views/dups.js';
import { syncNow } from './sync.js';

const ROUTES = {
  setup: ['home', () => companyView({ firstRun: true })], company: ['more', () => companyView()],
  home: ['home', homeView], list: ['list', listView], tx: ['list', detailView], add: ['add', addView], more: ['more', moreView],
  help: ['more', helpView], install: ['more', installView], claims: ['more', claimsView], import: ['more', importView], backup: ['more', backupView],
  auto: ['more', autoView], pending: ['home', pendingView], dups: ['home', dupsView],
  confirm: ['add', () => (draft ? formView(draft) : addView())],
  edit: ['list', async (id) => { const t = await getTx(id); return t ? formView(t, { editing: true }) : detailView(id); }],
};

const main = document.getElementById('main');
let turn = 0;

async function render({ keepScroll = false } = {}) {
  stopCamera();
  document.querySelectorAll('dialog').forEach((d) => d.close('no'));
  const [name, arg] = location.hash.slice(1).split('/');
  const [tabName, view] = ROUTES[name] || ROUTES.home;
  const mine = ++turn;
  for (const a of document.querySelectorAll('.tabs a')) {
    if (a.dataset.tab === tabName) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  try {
    const node = await view(arg);
    if (mine !== turn) return;
    main.replaceChildren(node);
  } catch (e) {
    console.error(e);
    if (mine === turn) main.replaceChildren(h('p', { class: 'error' }, '畫面開不起來。請關掉 App 再開一次。'));
  }
  if (!keepScroll) window.scrollTo(0, 0);
}

// Tapping the 明細 tab clears filters left over from a drill-down.
document.querySelector('.tabs a[data-tab="list"]').addEventListener('click', () => {
  listFilter({});
  if (location.hash === '#list') render();
});
window.addEventListener('hashchange', () => render());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopCamera();
  else {
    // The date may have changed while the app sat in the background.
    if (['', '#home'].includes(location.hash)) render({ keepScroll: true });
    autoSync();
  }
});

// Quietly fetches new taps; redraws only screens where nothing the user is typing can be lost.
async function autoSync() {
  const { changed } = await syncNow();
  const busy = main.contains(document.activeElement) && document.activeElement.matches('input, textarea, select');
  if (changed && !busy && !document.querySelector('dialog') && ['', '#home', '#list', '#dups', '#pending'].includes(location.hash)) {
    await render({ keepScroll: true });
  }
}
window.addEventListener('pagehide', stopCamera);
window.addEventListener('unhandledrejection', () => toast('沒有成功，請再試一次'));

navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch((e) => console.warn(e));
// First open: ask for the company tax ID once. Skipping is remembered too.
async function start() {
  const known = await getCompany().catch(() => '');
  if (known === undefined && ['', '#home'].includes(location.hash)) location.replace('#setup'); // hashchange renders
  else render();
}
start();
autoSync();
