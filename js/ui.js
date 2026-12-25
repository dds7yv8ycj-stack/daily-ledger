// DOM helpers. All text goes in through text nodes, never as HTML.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (key in el && typeof value !== 'string') el[key] = value;
    else if (key === 'value') el.value = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const ICONS = {
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z',
  photo: 'M4 5h16v14H4zM4 16l5-5 5 5 2-2 4 4M15.5 9.5h.01',
  pencil: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  upload: 'M12 16V4M7 9l5-5 5 5M5 20h14',
  archive: 'M4 5h16v4H4zM5 9v11h14V9M10 13h4',
  help: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9.5a2.5 2.5 0 115 0c0 1.700-2.500 2-2.500 3.500M12 17h.01',
  phone: 'M7 3h10v18H7zM11 18h2',
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
};
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

export const money = (n) => (n < 0 ? '-' : '') + 'NT$' + Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const ownerName = (o) => (o === 'company' ? '公司' : '個人');
export const tag = (owner) => h('span', { class: `tag ${owner}` }, ownerName(owner));

export function pageHead(title, back) {
  return h('header', { class: 'head' },
    back ? h('a', { class: 'back', href: back }, icon('left'), '返回') : null,
    h('h1', {}, title));
}

export function segmented(label, options, current, onPick) {
  const box = h('div', { class: 'segmented', role: 'group', 'aria-label': label });
  const paint = (value) => {
    for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.value === value));
  };
  for (const [value, text] of options) {
    box.append(h('button', { type: 'button', 'data-value': value, class: `seg-${value || 'none'}`, onclick: () => { paint(value); onPick(value); } }, text));
  }
  paint(current);
  return box;
}

export function select(label, options, current, onPick) {
  const el = h('select', { 'aria-label': label, onchange: () => onPick(el.value) },
    options.map(([value, text]) => h('option', { value }, text)));
  el.value = current;
  return el;
}

export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 3200);
}

export function confirmDialog({ title, body, ok = '確定', danger = false }) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'confirm' },
      h('h2', {}, title),
      body ? h('p', {}, body) : null,
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn', onclick: () => dlg.close('no') }, '取消'),
        h('button', { type: 'button', class: `btn ${danger ? 'danger solid' : 'primary'}`, onclick: () => dlg.close('yes') }, ok)));
    dlg.addEventListener('close', () => { dlg.remove(); resolve(dlg.returnValue === 'yes'); });
    document.body.append(dlg);
    dlg.showModal();
  });
}

// Must be called directly from a tap: iOS only opens the share sheet on a user gesture.
export async function exportFile(name, text, type) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// A styled button that opens the system file picker.
export function filePicker(label, accept, onFile, cls = 'btn primary') {
  const input = h('input', {
    type: 'file', accept, class: 'sr', 'aria-label': label,
    onchange: async () => {
      const file = input.files[0];
      input.value = '';
      if (file) await onFile(file);
    },
  });
  return h('label', { class: cls }, label, input);
}
