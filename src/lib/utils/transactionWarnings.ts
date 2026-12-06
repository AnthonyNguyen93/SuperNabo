import { TransactionType, WalletType, type Wallet } from '@/types';
import { recalculateWalletBalances, type BalanceMovement } from '@/lib/sync/merger';

export function transactionWarnings(wallets: Wallet[], movements: BalanceMovement[], original?: BalanceMovement) {
  const oldMovement = original ? recalculateWalletBalances(
    wallets.map(wallet => ({ ...wallet, initialBalance: 0 })), [original],
  ) : [];
  const before = wallets.map(wallet => ({
    ...wallet, initialBalance: wallet.balance - (oldMovement.find(row => row.id === wallet.id)?.balance ?? 0),
  }));
  const next = recalculateWalletBalances(before, movements);
  const negative = next.filter(wallet => !wallet.isArchived && wallet.type !== WalletType.CREDIT && wallet.balance < 0 &&
    wallet.balance < (before.find(row => row.id === wallet.id)?.initialBalance ?? 0));
  const cardCredits = next.filter(wallet => wallet.type === WalletType.CREDIT && wallet.balance > 0 &&
    wallet.balance > Math.max(0, before.find(row => row.id === wallet.id)?.initialBalance ?? 0) &&
    movements.some(movement => movement.type === TransactionType.TRANSFER && movement.toWalletId === wallet.id));
  return { negative, cardCredits };
}

export function balanceConfirmationKey(wallets: Wallet[]) {
  return wallets.map(wallet => `${wallet.id}:${wallet.balance}`).join('|');
}
