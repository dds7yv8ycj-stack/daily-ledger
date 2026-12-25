import { h, pageHead, toast, confirmDialog } from '../ui.js';
import { getSync, setSync } from '../db.js';
import { isScriptUrl } from '../core/tap.js';
import { call, syncNow, syncIdle, PROBLEMS } from '../sync.js';

const when = (ms) => new Date(ms).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

export async function autoView() {
  const root = h('div', {});
  const paint = async (message = '', bad = false) => {
    const config = await getSync();
    const out = h('p', { role: 'status', class: bad ? 'error' : '' }, message);
    root.replaceChildren(pageHead('自動記錄', '#more'), ...(config ? connected(config, out, paint) : setup(out, paint)),
      h('div', { class: 'card text' }, h('ul', {},
        h('li', {}, 'Apple Pay 感應後，由 iPhone 捷徑寫進你自己的 Google 試算表。'),
        h('li', {}, '打開本 App 時自動取回。'),
        h('li', {}, 'Pi 錢包目前不支援。'),
        h('li', {}, '步驟請看「設定教學」。'))));
  };
  await paint();
  return root;
}

async function test(config, out) {
  out.className = '';
  out.textContent = '連線中';
  try {
    await call(config, { action: 'list', after: Number.MAX_SAFE_INTEGER, limit: 1 });
    return true;
  } catch (e) {
    out.className = 'error';
    out.textContent = PROBLEMS[e.code] || PROBLEMS.server;
    return false;
  }
}

async function runSync(paint) {
  await syncIdle();
  const r = await syncNow();
  if (r.error) return paint(PROBLEMS[r.error], true);
  toast(r.added ? `新增 ${r.added} 筆` : '沒有新紀錄');
  return paint();
}

function setup(out, paint) {
  const url = h('input', { type: 'url', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'https://script.google.com/…/exec' });
  const key = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
  const go = h('button', {
    type: 'button', class: 'btn primary wide',
    onclick: async () => {
      const config = { url: url.value.trim(), key: key.value.trim(), cursor: 0 };
      out.className = 'error';
      if (!isScriptUrl(config.url)) { out.textContent = '網址要是 https://script.google.com/macros/s/…/exec'; return; }
      if (!config.key) { out.textContent = '請貼上金鑰'; return; }
      go.disabled = true;
      if (await test(config, out)) {
        await setSync(config);
        await runSync(paint);
      }
      go.disabled = false;
    },
  }, '測試並連線');
  return [h('div', { class: 'card' },
    h('label', { class: 'field' }, h('span', {}, '網址'), url),
    h('label', { class: 'field' }, h('span', {}, '金鑰'), key),
    go, out)];
}

function connected(config, out, paint) {
  if (config.error && !out.textContent) {
    out.className = 'error';
    out.textContent = PROBLEMS[config.error] || PROBLEMS.server;
  }
  const button = (label, onclick, cls = '') => h('button', { type: 'button', class: `btn wide ${cls}`, onclick }, label);
  return [h('div', { class: 'card' },
    h('h2', {}, '已設定'),
    h('p', {}, '上次同步：', h('b', {}, config.lastSync ? when(config.lastSync) : '還沒有成功過')),
    button('立即同步', () => runSync(paint), 'primary'),
    button('測試連線', async () => { if (await test(config, out)) out.textContent = '連線正常'; }),
    button('中斷連線', async () => {
      if (!(await confirmDialog({ title: '中斷連線？', body: '已經記下的紀錄會保留。之後要重貼網址與金鑰。', ok: '中斷', danger: true }))) return;
      await setSync(null);
      await paint('已中斷連線');
    }, 'danger'),
    out)];
}
