import { TransactionType, WalletType, type Transaction, type Wallet } from '@/types';
import { containsPhrase, normalizeVi } from '@/lib/utils/autoCategorize';
import type { PhoneTrade } from '@/lib/utils/phoneNotebook';

const marketplaces = ['shopee', 'tiktok shop', 'lazada', 'tiki'];
const otherPhonePayments = ['ốp', 'ốp lưng', 'case', 'phụ kiện', 'cường lực', 'sạc', 'đặt cọc', 'trả góp', 'hoàn tiền', 'trả hàng', 'refund'];
const editions: Record<string, string> = { promax: 'Pro Max', prm: 'Pro Max', pm: 'Pro Max', pro: 'Pro', plus: 'Plus', mini: 'mini', air: 'Air', e: 'e' };

export function marketplacePhone(note: string) {
  if (!marketplaces.some(shop => containsPhrase(note, shop)) || otherPhonePayments.some(item => containsPhrase(note, item))) return;
  const text = normalizeVi(note);
  const phones = Array.from(text.matchAll(/\b(?:iphone|ip)\s*(\d{1,2})\s*(pro\s*max|prm|pm|pro|plus|mini|air|e)?\b/g));
  if (phones.length !== 1 || /\b(?:[2-9]|\d{2,})\s*(?:may|cai|chiec)\b|\bx\s*(?:[2-9]|\d{2,})\b/.test(text)) return;
  const [match, generation, edition = ''] = phones[0];
  if (Number(generation) < 4) return;
  const suffix = editions[edition.replace(/\s+/g, '')];
  const afterModel = text.slice(phones[0].index + match.length);
  const storage = /^[\s/-]*(64|128|256|512|1024|2048|1(?=\s*tb)|2(?=\s*tb))\s*(gb|tb)?(?![\w]|[.,]\d)/.exec(afterModel);
  return {
    model: `iPhone ${generation}${suffix ? suffix === 'e' ? suffix : ` ${suffix}` : ''}`,
    version: storage ? `${storage[1]} ${storage[2]?.toUpperCase() || 'GB'}` : '',
  };
}

export function emailPhonePurchase(tx: Transaction, wallet?: Wallet): PhoneTrade | undefined {
  if (tx.source !== 'PARSER_EMAIL' || tx.type !== TransactionType.EXPENSE || tx.flowType !== 'RESALE' ||
      (tx.phoneTradeId && tx.phoneTradeRole !== 'purchase') || !tx.walletId) return;
  const phone = marketplacePhone(tx.note || '');
  if (!phone) return;
  return {
    id: tx.phoneTradeId || `gmail-purchase:${tx.id}`, ...phone, brand: 'Apple', condition: '', activated: '',
    purchased: tx.date.slice(0, 10), cost: tx.amount, fees: 0, card: wallet?.name || '', status: 'holding',
    sold: '', sale: 0, cashback: 0, notes: '', purchaseWalletId: tx.walletId, linkedTransactionId: tx.id,
  };
}

export function isVndPurchaseWallet(wallet: Wallet) {
  return !wallet.isArchived && (wallet.type === WalletType.CHECKING || wallet.type === WalletType.CREDIT) &&
    (wallet.currency || 'VND') === 'VND';
}
