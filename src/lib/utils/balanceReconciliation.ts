import { TransactionType, type Transaction, type Wallet } from '@/types';

export type ReconciliationKind = 'salary' | 'sale' | 'bonus' | 'expense' | 'transfer';

export function balanceDifference(actualBalance: number, currentAppBalance: number) {
  return actualBalance - currentAppBalance;
}

export function reconciliationTransaction(wallet: Wallet, actualBalance: number, kind: ReconciliationKind,
  date: string, counterWallet?: Wallet): Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'> {
  const delta = balanceDifference(actualBalance, wallet.balance);
  if (!Number.isSafeInteger(actualBalance) || !Number.isSafeInteger(delta) || delta === 0) throw Error('Số dư đã khớp hoặc số tiền không hợp lệ.');
  const income = delta > 0;
  if (kind === 'transfer') {
    if (!counterWallet || counterWallet.id === wallet.id || counterWallet.isArchived ||
      (counterWallet.currency || 'VND') !== (wallet.currency || 'VND')) throw Error('Chọn ví đối ứng cùng loại tiền.');
    return { type: TransactionType.TRANSFER, flowType: 'INTERNAL', amount: Math.abs(delta), date,
      walletId: income ? counterWallet.id : wallet.id, toWalletId: income ? wallet.id : counterWallet.id,
      source: 'MANUAL', member: wallet.owner, note: 'Khớp số dư · Chuyển khoản' };
  }
  if (income === (kind === 'expense')) throw Error('Loại giao dịch chưa khớp với chênh lệch.');
  const details = {
    salary: { categoryId: wallet.owner === 'WIFE' ? 'cat-sal-wife' : wallet.owner === 'HUSBAND' ? 'cat-sal-hus' : 'cat-other-inc', note: 'Lương' },
    sale: { note: 'Tiền bán máy' },
    bonus: { categoryId: 'cat-bonus', note: 'Cashback/Thưởng' },
    expense: { categoryId: 'cat-other-exp', note: 'Chi tiêu ghi bù' },
  }[kind];
  return { ...details, type: income ? TransactionType.INCOME : TransactionType.EXPENSE,
    amount: Math.abs(delta), walletId: wallet.id, flowType: kind === 'sale' ? 'RESALE' : 'FAMILY',
    date, source: 'MANUAL', member: wallet.owner };
}
