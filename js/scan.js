import { prepareZXingModule, readBarcodes } from '../vendor/zxing/reader/index.js';
import { classifyQr, parseInvoice } from './core/invoice.js';
import { h, icon } from './ui.js';

const wasm = new URL('../vendor/zxing/reader/zxing_reader.wasm', import.meta.url).href;
prepareZXingModule({ overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasm : prefix + path) } });

const OPTIONS = { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 8 };

async function codes(source, width, height, maxSide, canvas) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, canvas.width, canvas.height);
  const found = await readBarcodes(g.getImageData(0, 0, canvas.width, canvas.height), OPTIONS);
  const out = {};
  for (const r of found) {
    const kind = classifyQr(r.bytes);
    if (kind && !out[kind]) out[kind] = r.bytes;
  }
  return out;
}

export async function decodePhoto(file) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const out = {};
  // Large photos sometimes decode only after downscaling.
  for (const side of [2800, 1800, 1100]) {
    const got = await codes(bitmap, bitmap.width, bitmap.height, side, canvas);
    out.left ||= got.left;
    out.right ||= got.right;
    if (out.left && out.right) break;
  }
  bitmap.close?.();
  return out;
}

let close = null;
export const stopCamera = () => close?.();

// onDone(left, right) is called once; the camera is already stopped by then.
export async function openCamera(onDone, onManual) {
  stopCamera();
  let stream = null, timer = 0, stopped = false, left = null, right = null, leftNo = '';
  const video = h('video', { playsinline: true, muted: true, autoplay: true });
  video.muted = true;
  const status = h('p', { class: 'cam-status', role: 'status' }, '正在開啟相機');
  const done = h('button', { type: 'button', class: 'btn primary', hidden: true, onclick: () => finish() }, '先用左碼確認');
  const overlay = h('div', { class: 'camera', role: 'dialog', 'aria-label': '掃發票' },
    video,
    h('div', { class: 'cam-frame' }),
    h('button', { type: 'button', class: 'cam-close', 'aria-label': '關閉相機', onclick: () => stop() }, icon('close')),
    h('div', { class: 'cam-bar' }, status, done,
      h('button', { type: 'button', class: 'btn ghost', onclick: () => { stop(); onManual(); } }, '改用手動輸入')));

  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    overlay.remove();
    close = null;
  }
  function finish() {
    if (stopped) return;
    stop();
    onDone(left, right);
  }
  close = stop;
  document.body.append(overlay);

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false,
    });
  } catch {
    status.textContent = '無法使用相機。請到「設定」允許相機，或改用「選照片辨識」。';
    return;
  }
  if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
  video.srcObject = stream;
  await video.play().catch(() => {});
  status.textContent = '把兩個 QR 碼放進框內';

  const canvas = document.createElement('canvas');
  let waitUntil = 0;
  const tick = async () => {
    if (stopped) return;
    try {
      if (video.videoWidth) {
        const got = await codes(video, video.videoWidth, video.videoHeight, 1600, canvas);
        if (stopped) return;
        if (got.left) {
          const r = parseInvoice(got.left);
          const no = r.ok ? r.data.invoiceNo : '';
          if (no !== leftNo) { right = null; leftNo = no; waitUntil = 0; }
          left = got.left;
        }
        right = got.right || right;
        if (left) {
          const r = parseInvoice(left, right);
          // Nothing more to wait for: unreadable, complete, or both codes already in hand.
          if (!r.ok || right || !r.data.incomplete) return finish();
          waitUntil ||= Date.now() + 6000;
          status.textContent = '已讀到左碼，對準右碼可補齊品項';
          done.hidden = false;
          if (Date.now() > waitUntil) return finish();
        }
      }
    } catch (e) {
      console.error(e);
      status.textContent = '辨識元件無法啟動，請改用手動輸入。';
      return;
    }
    timer = setTimeout(tick, 200);
  };
  tick();
}
