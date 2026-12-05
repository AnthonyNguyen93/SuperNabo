import { TransactionType, WalletType, type Category, type Transaction, type Wallet } from '@/types';
import type { PhoneTrade } from './phoneNotebook';
import { containsPhrase } from '@/lib/utils/autoCategorize';
import { marketplacePhone } from '@/lib/utils/phonePurchases';

export const defaultManualTriageThreshold = 3_000_000;
export function needsManualBankTriage(tx: Pick<Transaction, 'type' | 'amount' | 'note'>, threshold: number) {
  return tx.type === TransactionType.EXPENSE && tx.amount >= threshold &&
    ['shopee', 'tiktok shop', 'tiktok', 'lazada', 'tiki'].some(shop => containsPhrase(tx.note || '', shop));
}

export type TriageChoice = { flow: 'FAMILY'; categoryId: string } | { flow: 'RESALE' } |
  { flow: 'INTERNAL'; counterWalletId: string; matchingTransactionId?: string };

export function pairedBankAlerts(tx: Transaction, otherWalletId: string, transactions: Transaction[]) {
  return transactions.filter(other => other.id !== tx.id && other.walletId === otherWalletId &&
    other.triageStatus === 'PENDING_TRIAGE' && !other.phoneTradeId && other.type !== TransactionType.TRANSFER &&
    other.type !== tx.type && other.amount === tx.amount && other.date === tx.date);
}

export function planBankTriage(tx: Transaction, choice: TriageChoice,
  wallets: Wallet[], categories: Category[], transactions: Transaction[], now: string) {
  if (tx.triageStatus !== 'PENDING_TRIAGE' || tx.phoneTradeId ||
    tx.type === TransactionType.TRANSFER || !tx.walletId) throw Error('Giao dịch đã được xử lý.');
  const wallet = wallets.find(row => row.id === tx.walletId);
  if (!wallet) throw Error('Không tìm thấy ví giao dịch.');
  const confirmed: Transaction = { ...tx, flowType: choice.flow, triageStatus: 'CONFIRMED', updatedAt: now };
  let pairedId: string | undefined;
  if (choice.flow === 'FAMILY') {
    if (!categories.some(row => row.id === choice.categoryId && row.type === tx.type)) throw Error('Chọn danh mục phù hợp.');
    confirmed.categoryId = choice.categoryId;
  } else if (choice.flow === 'RESALE') {
    const allowed = tx.type === TransactionType.EXPENSE ? [WalletType.CHECKING, WalletType.CREDIT] : [WalletType.CHECKING, WalletType.CASH];
    if (!allowed.includes(wallet.type) || wallet.isArchived || (wallet.currency || 'VND') !== 'VND') throw Error('Ví này chưa hỗ trợ giao dịch mua bán máy.');
    confirmed.categoryId = undefined;
  } else {
    const counter = wallets.find(row => row.id === choice.counterWalletId && !row.isArchived);
    if (!counter || counter.id === wallet.id || (counter.currency || 'VND') !== (wallet.currency || 'VND')) {
      throw Error('Chọn ví đối ứng cùng loại tiền.');
    }
    if (choice.matchingTransactionId) {
      const pair = pairedBankAlerts(tx, counter.id, transactions).find(row => row.id === choice.matchingTransactionId);
      if (!pair) throw Error('Giao dịch đối ứng đã thay đổi.');
      pairedId = pair.id;
    }
    confirmed.type = TransactionType.TRANSFER;
    confirmed.walletId = tx.type === TransactionType.EXPENSE ? wallet.id : counter.id;
    confirmed.toWalletId = tx.type === TransactionType.EXPENSE ? counter.id : wallet.id;
    confirmed.categoryId = undefined;
  }
  return { confirmed, pairedId };
}

export function prefillPhoneTrade(tx: Transaction, wallet: Wallet, existing?: PhoneTrade): Partial<PhoneTrade> {
  if (tx.type === TransactionType.INCOME) {
    return { ...existing, status: 'sold', sold: tx.date, sale: tx.amount, saleWalletId: wallet.id, saleTransactionId: tx.id };
  }
  const phone = existing ?? marketplacePhone(tx.note || '');
  return { ...phone, id: existing?.id || (tx.source === 'PARSER_EMAIL' ? `gmail-purchase:${tx.id}` : undefined),
    purchased: tx.date.slice(0, 10), cost: tx.amount, card: wallet.name,
    purchaseWalletId: wallet.id, linkedTransactionId: tx.id };
}
