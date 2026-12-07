import type { Category, Transaction } from '@/types';

export function normalizeVi(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}

const words = (text: string) => normalizeVi(text).replace(/[^a-z0-9]+/g, ' ').trim();

export function containsPhrase(text: string, keyword: string): boolean {
  const phrase = words(keyword);
  return Boolean(phrase) && ` ${words(text)} `.includes(` ${phrase} `);
}

export function matchCategory(text: string, type: Category['type'], categories: Category[], member?: string): Category | undefined {
  let result: Category | undefined;
  let score = 0;
  for (const category of categories) {
    if (category.type !== type) continue;
    for (const keyword of category.keywords || []) {
      if (!containsPhrase(text, keyword)) continue;
      const phrase = words(keyword);
      const ownerMatch = (member === 'WIFE' && category.id === 'cat-sal-wife') ||
        (member === 'HUSBAND' && category.id === 'cat-sal-hus');
      const weight = phrase.split(' ').length * 1000 + phrase.length + (ownerMatch ? 0.5 : 0) + (category.isDefault ? 0 : 0.25);
      if (weight > score) {
        score = weight;
        result = category;
      }
    }
  }
  return result;
}

export function fallbackCategory(type: Category['type'], categories: Category[]) {
  return categories.find(category => category.type === type && category.id === (type === 'INCOME' ? 'cat-other-inc' : 'cat-other-exp'));
}

// Xóa danh mục: giao dịch đang dùng danh mục đó phải chuyển sang danh mục
// mặc định cùng loại (Chi tiêu khác / Thu nhập khác), không được bỏ trống
// danh mục như trước (hộp xác nhận đã hứa chuyển, nhưng store chỉ xóa
// danh mục nên giao dịch bị treo categoryId đã xóa).
export function reassignCategoryTransactions(transactions: Transaction[], categoryId: string, fallbackId?: string) {
  if (!fallbackId) return transactions;
  return transactions.map(tx => tx.categoryId === categoryId ? { ...tx, categoryId: fallbackId } : tx);
}

export function internalPurpose(note: string): 'saving' | 'card' | 'cash' | 'internal' | undefined {
  const has = (...phrases: string[]) => phrases.some(phrase => containsPhrase(note, phrase));
  if (has('rút tiền mặt', 'rút atm')) return 'cash';
  if (has('trả thẻ', 'trả nợ thẻ', 'thanh toán thẻ', 'trả nợ tín dụng')) return 'card';
  if (has('gửi tiết kiệm', 'chuyển tiết kiệm', 'chuyển vào quỹ tiết kiệm', 'nạp tiết kiệm', 'gửi quỹ tiết kiệm')) return 'saving';
  if (has('chuyển nội bộ', 'chuyển sang') || (has('chuyển khoản', 'chuyển tiền') && has('sang'))) return 'internal';
}

export function suggestsInternal(note: string): boolean {
  return Boolean(internalPurpose(note)) || ['tiết kiệm', 'tín dụng'].some(phrase => containsPhrase(note, phrase));
}
