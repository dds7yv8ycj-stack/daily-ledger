import { h, icon, pageHead } from '../ui.js';

const LINKS = [
  ['#company', 'pencil', '公司統編', '打了這個統編就算公司零用金'],
  ['#auto', 'phone', '自動記錄', 'Apple Pay 感應後自動記下'],
  ['#claims', 'receipt', '公司報帳', '標記已報、匯出清單'],
  ['#import', 'upload', '匯入載具明細', '從下載的檔案查買了什麼'],
  ['#backup', 'archive', '備份與還原', '換手機或清資料前先備份'],
  ['#help', 'help', '使用說明', ''],
  ['#install', 'plus', '加到主畫面', '像一般 App 一樣開啟'],
];

export const moreView = () => h('div', {},
  pageHead('更多'),
  h('nav', { class: 'card list' }, LINKS.map(([href, name, title, sub]) => h('a', { class: 'menu', href },
    icon(name), h('span', {}, h('strong', {}, title), sub ? h('small', {}, sub) : null), icon('right')))));

const page = (title, sections) => h('div', {},
  pageHead(title, '#more'),
  sections.map(([heading, lines]) => h('section', { class: 'card text' }, h('h2', {}, heading), h('ul', {}, lines.map((l) => h('li', {}, l))))));

export const helpView = () => page('使用說明', [
  ['記一筆', ['掃發票：左右兩個 QR 碼一起入鏡，品項最完整。', '掃不到時用「選照片辨識」或「手動輸入」。', '同一張發票號碼不會記兩次。']],
  ['個人與公司', ['買方是公司統編的自動算公司零用金。公司統編在「更多 → 公司統編」設定。', '沒打統編算個人。其他統編由你選。', '任何一筆都可以進「編輯」改歸屬。']],
  ['報帳', ['到「更多 → 公司報帳」勾選後標為已報。', '匯出的 CSV 可用 Excel 或 Numbers 開啟。']],
  ['自動記錄', ['到「更多 → 自動記錄」設定。', '看不懂金額的會放在首頁「待確認」。', '和發票金額相同、日期相近的會列在「可能重複」。']],
  ['資料安全', ['沒開自動記錄時，資料只在這支手機。', '開了之後，感應紀錄會先存在你自己的 Google 試算表。', '備份檔不含金鑰，換手機要重新貼。', '刪除 App 或清除網站資料會一起刪掉，請定期備份。']],
]);

export const installView = () => page('加到主畫面', [
  ['iPhone（iOS 16.4 以上）', ['用 Safari 開啟這個網址。', '點下方的「分享」按鈕。', '往下選「加入主畫面」，再按「新增」。', '之後從桌面圖示開啟，沒有網路也能用。']],
  ['注意', ['主畫面 App 與 Safari 的資料是分開的，請固定從桌面圖示記帳。']],
]);
