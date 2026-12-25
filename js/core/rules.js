export const CATEGORIES = ['餐飲', '交通油資', '材料五金', '住宿', '購物', '其他'];
export const PAYMENTS = ['信用卡', '現金', '其他'];
export const MAX_AMOUNT = 100_000_000;

export const isTaxId = (id) => /^\d{8}$/.test(id) && id !== '00000000';

// companyId is the number the owner entered. null means the user has to choose:
// another company's number, or no company number set yet.
export function ownerForBuyer(buyerId, companyId) {
  const id = String(buyerId || '').trim();
  if (id === '' || id === '00000000') return 'personal';
  return id === companyId ? 'company' : null;
}

// Order breaks ties.
const KEYWORDS = [
  ['交通油資', ['加油', '汽油', '柴油', '無鉛', '中油', '台塑石油', '停車', '高鐵', '台鐵', '臺鐵', '捷運', '客運', '計程車', '車資', '車票', '通行費', 'etc', '洗車', '油資']],
  ['住宿', ['住宿', '飯店', '旅館', '旅店', '民宿', '房費', '酒店']],
  ['材料五金', ['五金', '水泥', '螺絲', '螺帽', '油漆', '建材', '電線', '水電', '水管', '鋼筋', '鐵釘', '膠帶', '矽利康', '砂紙', '工具', '鑽頭', '板手', '扳手', '木板', '磁磚', '防水', '手套', '安全帽', '特力屋']],
  ['餐飲', ['餐', '飯', '麵', '便當', '咖啡', '拿鐵', '茶', '飲', '奶', '早午', '鍋', '小吃', '滷', '雞', '豬', '牛肉', '漢堡', '披薩', '蛋餅', '吐司', '麥當勞', '肯德基', '星巴克', '路易莎', '食堂', '餃']],
  ['購物', ['全聯', '家樂福', '好市多', 'costco', '超商', '超市', '量販', '7-eleven', '統一超商', '全家便利', '萊爾富', '購物', '百貨', 'momo', '蝦皮', '屈臣氏', '康是美', '寶雅']],
];

function bestMatch(texts) {
  let best = null, bestScore = 0;
  for (const [category, words] of KEYWORDS) {
    const score = texts.filter((t) => words.some((w) => t.includes(w))).length;
    if (score > bestScore) { best = category; bestScore = score; }
  }
  return best;
}

export function suggestCategory(items, store) {
  const names = (items || []).map((i) => String(i.name || '').toLowerCase()).filter(Boolean);
  return bestMatch(names) || bestMatch([String(store || '').toLowerCase()]) || '其他';
}

export function storeKey(sellerId, store) {
  const id = String(sellerId || '').trim();
  if (/^\d{8}$/.test(id) && id !== '00000000') return 'id:' + id;
  const name = String(store || '').trim();
  return name ? 'name:' + name : '';
}

export function parseAmount(text) {
  const s = String(text ?? '').trim().replace(/,/g, '');
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n > 0 && n <= MAX_AMOUNT ? n : null;
}
