import { TransactionType, WalletType } from '@/types';
import type { FlowType, Transaction, Wallet } from '@/types';

export function transactionFlow(tx: Transaction): FlowType {
  if (tx.type === TransactionType.TRANSFER || tx.flowType === 'INTERNAL') return 'INTERNAL';
  return tx.flowType === 'RESALE' ? 'RESALE' : 'FAMILY';
}

export function inFinancialReport(tx: Transaction, includeResale: boolean): boolean {
  if (tx.triageStatus === 'PENDING_TRIAGE') return false;
  const flow = transactionFlow(tx);
  // Recognized notebook profit is attribution only; the combined view contains the underlying sales and purchases.
  return flow === 'FAMILY' ? !(includeResale && tx.phoneTradeRole === 'profit') : includeResale && flow === 'RESALE';
}

export function savingsContribution(tx: Transaction, walletById: Map<string, Wallet>) {
  if (tx.type !== TransactionType.TRANSFER || !tx.toWalletId) return 0;
  const toSavings = walletById.get(tx.toWalletId)?.type === WalletType.SAVINGS;
  const fromSavings = tx.walletId && walletById.get(tx.walletId)?.type === WalletType.SAVINGS;
  return toSavings && !fromSavings ? tx.amount : 0;
}

export function freeCash(wallets: Wallet[]) {
  let cash = 0;
  let cardDebt = 0;
  let reserved = 0;
  wallets.forEach(wallet => {
    if (wallet.type === WalletType.CREDIT) cardDebt += Math.max(0, -wallet.balance);
    if (wallet.isArchived || ![WalletType.CHECKING, WalletType.CASH].includes(wallet.type)) return;
    cash += wallet.balance;
    reserved += Math.max(0, Number(wallet.cardPaymentReserve) || 0);
  });
  return { cash, cardDebt, reserved, free: cash - cardDebt - reserved };
}
